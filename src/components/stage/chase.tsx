import type { CSSProperties } from "react";
import { Flag, Rewind, Users } from "lucide-react";
import { MEMBERS } from "@/lib/midi-stage/bandmates";
import { chaseMargin, type Chase } from "@/lib/midi-stage/chase-run";
import type { ChaseResult } from "@/lib/midi-stage/live-set";
import { rivalScoreAt } from "@/lib/midi-stage/rival-take";
import { Portrait } from "./band-portraits";
import "./chase.css";

export type ChaseOptions = {
  imported: boolean;
  best: number;
  active?: Chase;
  pick: (kind?: Chase["kind"]) => void;
};

export function ChasePicker({ options, busy }: { options: ChaseOptions; busy: boolean }) {
  const { imported, best, active, pick } = options;
  if (!imported && !best) return null;
  return <div className="chase-picker" role="group" aria-label="Score chase">
    {imported && <button type="button" disabled={busy} aria-pressed={active?.kind === "band"}
      onClick={() => pick(active?.kind === "band" ? undefined : "band")}>
      <Users size={17} aria-hidden />Race the band
    </button>}
    {best > 0 && <button type="button" disabled={busy} aria-pressed={active?.kind === "best"}
      onClick={() => pick(active?.kind === "best" ? undefined : "best")}>
      <Rewind size={16} aria-hidden />Chase my best
    </button>}
    <span role="status">{active
      ? <>{active.name} · {active.pace.events.length ? "Beat " : "Finish target "}<b>{active.pace.score.toLocaleString()}</b></>
      : best > 0 ? "Best · " + best.toLocaleString() : "Finish a set to chase your best."}</span>
  </div>;
}

export function ChaseBar({ chase, time, score }: { chase: Chase; time: number; score: number }) {
  const { id, pace, kind, name } = chase;
  const live = pace.events.length > 0;
  const points = live ? rivalScoreAt(pace, time) : pace.score;
  const delta = score - points;
  const color = id ? MEMBERS[id].color : kind === "band" ? "var(--color-tungsten)" : "var(--color-accent)";
  const share = live ? score + points ? score / (score + points) : .5 : Math.min(1, score / points);
  return <div role="group" aria-label="Score chase" className="tour-next rival-race chase-bar"
    data-target={pace.score} data-kind={kind} data-points={points} data-score={score}
    style={{ "--member": color } as CSSProperties}>
    {id ? <Portrait id={id} /> : kind === "best" ? <Rewind size={19} aria-hidden /> : <Users size={19} aria-hidden />}
    <strong>{name} <b>{points.toLocaleString()}</b></strong>
    <div className="rival-track" aria-hidden><i style={{ width: 100 * share + "%" }} /></div>
    <strong>You <b>{score.toLocaleString()}</b></strong>
    <em data-behind={delta < 0}>{!delta ? "Tied" : (delta > 0 ? "Ahead " : live ? "Behind " : "To tie ") + Math.abs(delta).toLocaleString()}</em>
    <span className="rival-goal"><Flag size={14} aria-hidden />{live ? "Beat " + pace.score.toLocaleString() : "Finish target"}</span>
  </div>;
}

export function ChaseReport({ result, score, options, busy }: {
  result?: ChaseResult; score: number; options: ChaseOptions; busy: boolean;
}) {
  if (!result && !options.best) return null;
  return <section className="chase-report" aria-label="Score chase result" data-target={result?.target} data-score={score}>
    <div>
      <span>{result ? result.name + " · " + result.target.toLocaleString() : "My best"}</span>
      <strong>{result ? chaseMargin(score - result.target) : options.best.toLocaleString()}</strong>
    </div>
    {options.best > 0 && <button type="button" disabled={busy} onClick={() => options.pick("best")}>
      <Rewind size={16} aria-hidden />Chase my best
    </button>}
  </section>;
}
