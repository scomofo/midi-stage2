import { useState, type CSSProperties, type Ref } from "react";
import { ArrowRight, Check, Download, Lock, Star, Trophy } from "lucide-react";
import { BAND_ORDER } from "@/lib/midi-stage/band-bonds";
import { MEMBERS } from "@/lib/midi-stage/bandmates";
import { getTourProgress, VENUES, type CareerData } from "@/lib/midi-stage/career";
import { RIVALS, rivalOpen, rivalTake, type Rival, type RivalResult } from "@/lib/midi-stage/rivals";
import { Portrait } from "./band-portraits";
import type { Instrument } from "@/lib/midi-stage/types";
import "./rival-show.css";

export type BookRival = (rival: Rival) => void;

const accent = (id: Instrument) => ({ "--member": MEMBERS[id].color } as CSSProperties);
function goalLine({ id, signature }: Rival) {
  return "Score above " + rivalTake({ id, signature }).score.toLocaleString() + " and earn 3 stars." +
    (signature ? " " + RIVALS[id].goal : "");
}

function Print({ id, score, sweep = false }: { id: Instrument; score: number; sweep?: boolean }) {
  const [state, setState] = useState<"ready" | "saving" | "failed">("ready");
  const title = sweep ? "All Four" : MEMBERS[id].name;
  async function save() {
    setState("saving");
    try {
      const { makeRivalPrint } = await import("./rival-print");
      const url = URL.createObjectURL(await makeRivalPrint(id, score, sweep));
      const link = document.createElement("a");
      link.href = url;
      link.download = "MIDI-Stage-" + title.replace(" ", "-") + "-Head-to-Head.png";
      try { link.click(); } finally { window.setTimeout(() => URL.revokeObjectURL(url), 15000); }
      setState("ready");
    } catch { setState("failed"); }
  }
  return <button type="button" className="rival-print" disabled={state === "saving"} onClick={save}>
    <Download size={16} aria-hidden />{state === "failed" ? "Retry download" : state === "saving" ? "Printing…" : "Save " + title + " poster"}
  </button>;
}

export function RivalBoard({ data, onBook, onBand, onQualify }: {
  data: CareerData; onBook: BookRival; onBand: (id: Instrument) => void; onQualify: (venue: string) => void;
}) {
  const [id, choose] = useState(BAND_ORDER.find(i => !data.rivals?.[i]?.signature &&
    rivalOpen(data, { id: i, signature: false })) ?? "keys");
  const [first, setFirst] = useState(false);
  const wins = data.rivals?.[id];
  const signature = !!wins && !first;
  const rival = { id, signature };
  const open = rivalOpen(data, rival);
  const show = RIVALS[id], member = MEMBERS[id];
  const room = VENUES.find(v => v.id === show.venueId)!;
  const reachable = getTourProgress(data).unlocked.includes(room);
  const invited = !!data.band?.songs[id]?.length;
  const best = signature ? wins?.signature : wins?.duel;
  const posters = BAND_ORDER.map(i => data.rivals?.[i]?.signature ?? 0).filter(Boolean);
  return <section aria-label="Head to Head" className="rival-board" style={accent(id)}>
    <div className="rival-heading">
      <div><span className="tour-label">World Tour &nbsp; / &nbsp; Rival performances</span>
        <h3>Head to Head</h3></div>
      <div className="rival-sweep"><strong><Trophy size={17} aria-hidden /> {posters.length}/4 signature wins</strong>
        {posters.length === 4 ? <Print id={id} sweep score={posters.reduce((a, b) => a + b, 0)} /> :
          <small>Win all four for the band poster.</small>}</div>
    </div>
    <div className="rival-picks" role="group" aria-label="Choose a rival">
      {BAND_ORDER.map(i => {
        const record = data.rivals?.[i];
        const ready = rivalOpen(data, { id: i, signature: false });
        return <button key={i} style={accent(i)} aria-pressed={id === i} type="button"
          onClick={() => { choose(i); setFirst(false); }}>
          <Portrait id={i} />
          <span className="rival-rank">{record?.signature ? <Trophy size={16} /> : record ? <Star size={15} fill="currentColor" />
            : ready ? <span className="rival-pip" /> : <Lock size={14} />}
            {record?.signature ? "Won both" : record ? "Signature" : ready ? "Invited" : "Locked"}</span>
          <strong>{MEMBERS[i].name}<small>{MEMBERS[i].role}</small></strong>
        </button>;
      })}
    </div>
    <div className="rival-ticket">
      <div className="rival-paper">
        <span>{room.name}</span>
        <h4>{show.title}</h4>
        <p>“{wins?.signature && signature ? show.win : signature ? show.dare : show.invite}”</p>
        <b>{member.name} &nbsp; / &nbsp; {member.role}</b>
      </div>
      <div className="rival-details">
        {open ? <>
          <div className="rival-rounds">
            <button type="button" aria-pressed={!signature} onClick={() => setFirst(true)}>
              {wins ? <Check size={16} /> : "01"} Duel</button>
            <button type="button" aria-pressed={signature} disabled={!wins} onClick={() => setFirst(false)}>
              {wins?.signature ? <Check size={16} /> : wins ? "02" : <Lock size={14} />} Signature</button>
          </div>
          <strong>{signature ? show.name : "Beat " + member.name + "’s take"}</strong>
          <p>{goalLine(rival)}</p>
          <small>{best ? "Best win · " + best.toLocaleString() + " pts" : signature ? "Reward · " + member.name + " poster" : "Unlocks " + show.name + " · " + show.goal}</small>
          <div className="rival-actions">
            <button type="button" className="rival-cta" onClick={() => onBook(rival)}>
              {signature ? member.name + "’s signature" : "Challenge " + member.name} <ArrowRight size={17} aria-hidden />
            </button>
            {wins?.signature && <Print id={id} score={wins.signature} />}
          </div>
        </> : <>
          <strong>Earn an invitation</strong>
          <p data-done={invited}>{invited ? <Check size={16} /> : <Lock size={14} />}Share a song with {member.name}.</p>
          <p data-done={data.clearedVenueIds.includes(room.id)}>{data.clearedVenueIds.includes(room.id) ? <Check size={16} /> : <Lock size={14} />}Earn 3 stars at {room.name}.</p>
          <small>{invited ? "Your shared song is already on file." : member.goal + " Earn a star in the same full set."}</small>
          <div className="rival-actions">
            {reachable && <button type="button" className="rival-cta" onClick={() => onQualify(room.id)}>Load First Rehearsal <ArrowRight size={17} /></button>}
            <button type="button" className="rival-print" onClick={() => onBand(id)}>Meet {member.name} <ArrowRight size={17} /></button>
          </div>
          {!reachable && <small>Follow the tour map to open this venue.</small>}
        </>}
      </div>
    </div>
    <p className="rival-rules">Play {member.role} at Standard, 100% tempo. You’ll race a simulated take on the same chart. Solos and Overdrive count. A tie goes to {member.name}.</p>
  </section>;
}

export function RivalReady({ rival, heading }: { rival: Rival; heading: Ref<HTMLHeadingElement> }) {
  const { id, signature } = rival;
  return <div className="rival-ready" style={accent(id)}>
    <Portrait id={id} />
    <div><span>Head to Head · {signature ? RIVALS[id].name : "Duel"}</span>
      <h2 ref={heading} id="session-heading" className="stage-panel-title" tabIndex={-1}>You vs. {MEMBERS[id].name}</h2>
      <p>{goalLine(rival)}</p></div>
  </div>;
}

export type Race = Rival & { points: number; goal: string; met: boolean };
export function RivalInvitation({ id, onBook, busy }: { id: Instrument; onBook: BookRival; busy: boolean }) {
  const member = MEMBERS[id];
  return <section className="rival-report" style={accent(id)} aria-label="New rival invitation">
    <div><Portrait id={id} /><div><span>Head to Head · Invitation</span>
      <strong>{member.name} · {RIVALS[id].title}</strong></div></div>
    <p>“{RIVALS[id].invite}”</p>
    <button type="button" className="rival-cta" disabled={busy} onClick={() => onBook({ id, signature: false })}>
      Challenge {member.name} <ArrowRight size={17} aria-hidden />
    </button>
  </section>;
}

export function RivalRace({ race, score }: { race: Race; score: number }) {
  const { id, points } = race;
  const delta = score - points;
  const lead = !delta ? "Tied" : (delta > 0 ? "Ahead " : "Behind ") + Math.abs(delta).toLocaleString();
  return <div className="tour-next rival-race" aria-label="Rival scores" role="group" style={accent(id)}>
    <Portrait id={id} />
    <strong>{MEMBERS[id].name} <b>{points.toLocaleString()}</b></strong>
    <div className="rival-track" aria-hidden>
      <i style={{ width: (score + points ? 100 * score / (points + score) : 50) + "%" }} />
    </div>
    <strong>You <b>{score.toLocaleString()}</b></strong>
    <em data-behind={delta < 0}>{lead}</em>
    <span className="rival-goal">{race.met && <Check size={15} />}{race.goal}</span>
  </div>;
}

export function RivalReport({ result, onBook, busy }: { result: RivalResult; onBook: BookRival; busy: boolean }) {
  const { id, signature, won, score, target, goal, first, stars } = result;
  const member = MEMBERS[id], show = RIVALS[id];
  const margin = score - target;
  const message = won ? signature ? show.win : show.dare
    : margin < 0 ? "Another " + (1 - margin).toLocaleString() + " points would put you ahead."
    : !margin ? "A tie goes to " + member.name + ". One more point would do it."
    : stars < 3 ? "You beat my score. Bring it home with three stars."
    : "You beat my score. Now try it again with the signature move.";
  return <section className="rival-report" aria-label="Head to Head result" data-won={won} style={accent(id)}>
    <div><Portrait id={id} /><div><span>{signature ? show.name : "Head to Head"} · {member.role}</span>
      <strong>You {score.toLocaleString()} &nbsp; / &nbsp; {member.name} {target.toLocaleString()}</strong></div></div>
    <p>{message}</p>
    <small>{stars}/5 stars{signature && " · " + goal.label}{won && " · Won by " + margin.toLocaleString()}</small>
    {won && signature ? <Print id={id} score={result.best} /> :
      won ? <button type="button" className="rival-cta" disabled={busy} onClick={() => onBook({ id, signature: true })}>
        {member.name}’s signature <ArrowRight size={17} aria-hidden /></button>
      : <small>{signature ? show.goal + " " : ""}Earn 3 stars and beat {target.toLocaleString()}.</small>}
    {won && <small>{signature ? first ? "Signature poster earned" : "Best win · " + result.best.toLocaleString() + " pts"
      : (first ? "Unlocked " : "Rematch · ") + show.name + " · " + show.goal}</small>}
  </section>;
}
