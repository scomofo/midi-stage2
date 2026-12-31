import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, Check, Download, Link2, Lock, Play, UsersRound, X } from "lucide-react";
import { BAND_ORDER, type BandBonds } from "@/lib/midi-stage/band-bonds";
import { MEMBERS } from "@/lib/midi-stage/bandmates";
import { SOLO_GOALS } from "@/lib/midi-stage/solo";
import { RIVALS, rivalOpen, type Rival } from "@/lib/midi-stage/rivals";
import type { CareerData } from "@/lib/midi-stage/career";
import { getPerformerAtlas } from "@/lib/midi-stage/performer-assets";
import { paintMovePreview } from "@/lib/midi-stage/tour-band";
import type { Instrument, Song } from "@/lib/midi-stage/types";
import { Button } from "@/components/ui/button";
import { Portrait } from "./band-portraits";
import "./band-room.css";

type Props = {
  career: CareerData;
  onBook: (rival: Rival) => void;
  initial: Instrument;
  band?: BandBonds;
  songs: readonly Pick<Song, "id" | "name">[];
  onPartner: (id?: Instrument) => void;
  saveFailed: boolean;
  calm: boolean;
  tour: boolean;
  onClose: () => void;
};

function StagePhoto({ id, partner, still }: { id: Instrument; partner?: Instrument; still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"photo" | "playing" | "error">("photo");
  const { name, move } = MEMBERS[id];
  const withPartner = partner && partner !== id ? MEMBERS[partner].name : null;

  useLayoutEffect(() => {
    if (mode !== "playing") return;
    const ctx = canvas.current!.getContext("2d");
    const atlas = getPerformerAtlas();
    let cancelled = false, frame = 0, start: number | undefined;
    function draw(now: number) {
      if (cancelled) return;
      if (!ctx || !atlas.image) { setMode("error"); return; }
      start ??= now;
      const t = (now - start) / 1000;
      if (!still && t >= 2.4) { setMode("photo"); return; }
      ctx.clearRect(0, 0, 480, 480);
      paintMovePreview(ctx, atlas.image, id, still ? .8 : t, partner);
      if (!still) frame = requestAnimationFrame(draw);
    }
    void atlas.ready.then(() => { if (!cancelled) frame = requestAnimationFrame(draw); });
    return () => { cancelled = true; cancelAnimationFrame(frame); };
  }, [id, mode, partner, still]);

  return <div className="band-photo">
    {mode === "playing"
      ? <canvas ref={canvas} width={480} height={480} role="img"
          aria-label={name + " · " + move + (withPartner ? " with " + withPartner : "")} />
      : <Portrait id={id} />}
    <button type="button" onClick={() => setMode(mode === "playing" ? "photo" : "playing")}>
      {mode === "playing" ? <X size={16} /> : <Play size={15} fill="currentColor" />}
      {mode === "error" ? "Try preview again" : mode === "playing" ? "Back to portrait"
        : (still ? "View pose" : "Watch move") + (withPartner ? " with " + withPartner : "")}
    </button>
  </div>;
}

function SignedCard({ id, titles }: { id: Instrument; titles: string[] }) {
  const [status, setStatus] = useState<"ready" | "drawing" | "failed">("ready");
  async function download() {
    if (status === "drawing") return;
    setStatus("drawing");
    try {
      const { makeBandCard } = await import("./band-card-print");
      const image = await makeBandCard(id, titles);
      const url = URL.createObjectURL(image);
      const link = document.createElement("a");
      link.href = url;
      link.download = "MIDI-Stage-" + MEMBERS[id].name + ".png";
      try { link.click(); } finally { setTimeout(() => URL.revokeObjectURL(url), 10000); }
      setStatus("ready");
    } catch { setStatus("failed"); }
  }
  return <button type="button" className="band-claim" onClick={download} aria-disabled={status === "drawing"}>
    <Download size={16} aria-hidden />{status === "failed" ? "Try saving again" : status === "drawing" ? "Preparing…" : "Save signed card"}
  </button>;
}

function Profile({ id, band, songs, calm, tour, saveFailed, onPartner, career, onBook }: Omit<Props, "initial" | "onClose"> & { id: Instrument }) {
  const member = MEMBERS[id];
  const record = career.rivals?.[id];
  const rival = { id, signature: !!record };
  const tracks = (band?.songs[id] ?? []).map(key => songs.find(s => s.id === key)?.name.trim() || "Imported song");
  const [page, setPage] = useState(tracks.length);
  const index = Math.min(page, tracks.length);
  const paired = band?.partner === id;
  const still = calm || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const moveGoal = id === "bass" ? "A 12-note streak triggers the move. Four holds also earn a memory." : member.goal;
  return <>
    <div className="band-spread">
      <StagePhoto id={id} partner={band?.partner} still={still} />
      <article>
        <div className="band-kicker">{member.role} &nbsp; / &nbsp; {member.move}</div>
        <h3>{member.name}</h3>
        <div className="band-note" aria-live="polite">
          <blockquote>“{index ? member.notes[index - 1] : member.intro}”</blockquote>
          <span title={tracks[index - 1]}>{index ? "On " + tracks[index - 1] : "First meeting"}</span>
        </div>
        <section aria-label="Shared songs">
          <div><strong>Shared songs · {tracks.length}/5</strong>
            {tracks.length === 5 ? <SignedCard id={id} titles={tracks} /> : <span><Lock size={13} aria-hidden /> Signed card at 5</span>}
          </div>
          <div className="band-tracks">
            {["First meeting", ...Array.from({ length: 5 }, (_, i) => tracks[i])].map((song, n) =>
              <button type="button" key={n} disabled={!song} title={song ?? "Meet the goal on another song"}
                aria-label={n ? "Memory " + n + (song ? " · " + song : " · Locked") : "First meeting"}
                aria-pressed={index === n} onClick={() => setPage(n)}>
                {!n ? "Intro" : song ? "0" + n : <Lock size={14} aria-hidden />}
              </button>)}
          </div>
        </section>
        {rivalOpen(career, rival) && <button className="band-duel" type="button" onClick={() => onBook(rival)}>
          <span>{record?.signature ? "Poster earned · Play again" : record ? "Signature unlocked" : "Head to Head"}</span>
          <strong>{record ? RIVALS[id].name : "Challenge " + member.name}</strong><ArrowRight size={16} />
        </button>}
        <details className="band-motion-credits">
          <summary>Motion credits</summary>
          <p>
            {id === "bass" ? "Sol’s bass technique adapts guitar finger movement" :
              id === "drums" ? "Dex’s arm and finger movements were adapted" :
              id === "guitar" ? "Jules’s picking and fretting movements were adapted" :
              "Mira’s wrist and finger movements were adapted"} from{" "}
            <a href="https://mmip.cs.ucy.ac.cy/" target="_blank" rel="noopener noreferrer">MMIP (Multi-Modal Instrument Performances)</a>{" "}
            by the University of Cyprus and CYENS – Centre of Excellence. The adapted motion is licensed under{" "}
            <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0</a>.
          </p>
        </details>
      </article>
    </div>
    <footer>
      <div>
        <strong>{moveGoal}</strong>
        <p>{tracks.length < 5 ? "Meet the goal on different songs. Earn at least one star per full set."
          : "You’ve filled all five slots. Your signed card is ready."}</p>
        <p><strong>Partner assist · </strong>{SOLO_GOALS[id]} {member.name} can restore up to 10% charge.</p>
        <p role="status">{saveFailed ? "Changes last for this visit only. Your browser couldn’t save them."
          : !tour ? "Turn on Tour scenery to see the band on stage."
          : still ? "Motion is off. You can view a still pose here."
          : paired ? member.name + " will join the others’ moves from your next set."
          : "Your stage partner echoes the others’ moves half a beat later."}</p>
      </div>
      <Button type="button" className="band-pair" disabled={!tracks.length} aria-pressed={paired} onClick={() => onPartner(paired ? undefined : id)}>
        {!tracks.length ? <Lock size={16} /> : paired ? <Check size={18} /> : <Link2 size={18} />}
        {paired ? "Unpair " + member.name : tracks.length ? "Pair with " + member.name : "Pair after 1 song"}
      </Button>
    </footer>
  </>;
}

export default function BandRoom({ initial, onClose, ...props }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [member, setMember] = useState(initial);
  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  return (
    <dialog ref={dialog} className="band-room" style={{ "--member": MEMBERS[member].color } as CSSProperties} aria-label="Meet the band"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={event => {
        if ((event.ctrlKey || event.metaKey) && event.code === "KeyK") event.preventDefault();
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const n = (BAND_ORDER.indexOf(member) + (event.key === "ArrowLeft" ? 3 : 1)) % 4;
        setMember(BAND_ORDER[n]);
        dialog.current?.querySelectorAll<HTMLButtonElement>("nav button")[n]?.focus();
      }}>
      <header>
        <UsersRound size={23} aria-hidden />
        <h2 className="stage-panel-title">Meet the band</h2>
        <span className="band-status">{props.band?.partner ? "Stage partner · " + MEMBERS[props.band.partner].name : "World Tour"}</span>
        <span className="band-switch" aria-hidden="true">
          <kbd><ArrowLeft size={14} /></kbd><kbd><ArrowRight size={14} /></kbd> Switch member
        </span>
        <Button type="button" size="icon" variant="ghost" aria-label="Close band" onClick={onClose}><X /></Button>
      </header>
      <nav aria-label="Band members" aria-keyshortcuts="ArrowLeft ArrowRight">
        {BAND_ORDER.map(id =>
          <button type="button" key={id} style={{ "--member": MEMBERS[id].color } as CSSProperties} onClick={() => setMember(id)} aria-pressed={id === member}>
            <Portrait id={id} /><span>{MEMBERS[id].name}</span>
            {id === props.band?.partner && <Link2 size={16} aria-label="Partner" />}
            <small>{props.band?.songs[id]?.length ?? 0}/5</small>
          </button>)}
      </nav>
      <Profile {...props} key={member} id={member} />
    </dialog>
  );
}
