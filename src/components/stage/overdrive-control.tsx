import { useId } from "react";
import { Star, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SOLO_COST, type SoloView } from "@/lib/midi-stage/solo";
import type { Status } from "@/lib/midi-stage/types";
import "./overdrive-control.css";

const nextCue = {
  hit: "Hit the gold note",
  great: "Great or better",
  perfect: "Perfect on the star",
  hold: "Finish the hold",
};

const lossCue = {
  miss: "Missed note",
  release: "Hold cut short",
  timing: "Timing slipped",
  extra: "Extra hit",
  end: "Song ended",
};

function soloLine(solo: SoloView) {
  switch (solo.status) {
    case "short": return "Too few notes";
    case "playing": return nextCue[solo.next];
    case "won": return "Solo complete";
    case "lost": return solo.reason ? lossCue[solo.reason] : "Solo missed";
    case "ready":
      if (solo.difficulty === "expert") return "Great+ · Perfect 2, 4, 6";
      if (solo.difficulty === "standard") return `${solo.total} hits · Last Perfect`;
      return `${solo.total} clean hits`;
  }
}

export function OverdriveControl({ charge, active, status, demo, countIn, onActivate, padButton, solo, onSolo }: {
  padButton?: string;
  charge: number;
  active: boolean;
  status: Status;
  demo: boolean;
  countIn: boolean;
  onActivate: () => void;
  solo?: SoloView;
  onSolo: () => void;
}) {
  const hintId = useId();
  const charged = charge >= 30;
  const playingSolo = solo?.status === "playing";
  const available = charged && !active && !playingSolo && status === "playing" && !demo && !countIn;
  const canSolo = available && solo?.status === "ready";
  const soloLabel = playingSolo ? solo.id : solo?.status === "won" ? "Solo won"
    : solo?.status === "lost" ? "Solo missed" : "Take solo";
  const showBonus = solo && solo.status !== "lost" && solo.status !== "short";
  const message = demo ? "Autoplay · boost unavailable"
    : active ? status === "paused" ? "Boost paused" : "Double your current multiplier"
    : playingSolo ? status === "paused" ? "Solo paused" : `${solo.done} of ${solo.total} complete`
    : charged && status === "paused" ? "Charge saved"
    : solo?.status === "ready" ? `${solo.id} solo costs ${SOLO_COST}%`
    : charged ? "Ready to boost" : "Ready at 30%";
  const rule = solo && soloLine(solo);
  const hint = solo?.status === "ready"
    ? `Spend ${SOLO_COST}% charge on ${solo.id} for ${solo.bonus.toLocaleString()} points. ${rule}. Gold stars require Perfect. Finish all holds and avoid extra hits.`
    : rule;
  // Do not display 30% while both actions are still locked.
  const percent = Math.floor(charge);
  return (
    <section className="stage-overdrive" data-active={active} data-ready={available} data-solo={solo?.status} aria-label="Overdrive">
      <div className="stage-overdrive-copy">
        <strong><Zap size={14} aria-hidden="true" /> Overdrive</strong>
        <span role="status">{message}
          {solo && solo.status !== "ready" && <span className="sr-only">. {soloLabel}. {rule}</span>}
        </span>
      </div>
      <div className="stage-overdrive-charge">
        <meter min={0} max={100} value={charge} aria-label="Overdrive charge"
          aria-valuetext={`${percent} percent${charged ? ", charged" : ", ready at 30 percent"}`} />
        <span aria-hidden="true">{percent}%</span>
      </div>
      <Button type="button" variant={available ? "primary" : "secondary"} disabled={!available}
        onClick={onActivate} aria-label="Activate Overdrive" aria-keyshortcuts="Shift+Enter">
        {active ? "Boost active" : solo ? "Boost" : "Activate"}
        {(!active || !solo) && <kbd aria-hidden="true">{padButton ?? "⇧ Enter"}</kbd>}
        {solo && <small>2× multiplier</small>}
      </Button>
      {solo && <>
        <Button type="button" className="stage-solo-button" variant="secondary" disabled={!canSolo}
          onClick={onSolo} aria-label="Take solo" aria-keyshortcuts="Q" aria-describedby={hintId} title={hint}>
          <span>{soloLabel}{showBonus && <b>+{solo.bonus.toLocaleString()}</b>}</span>
          {solo.status === "ready" && <kbd aria-hidden>{padButton ? "R3" : "Q"}</kbd>}
          {(solo.status === "won" || playingSolo && solo.next === "perfect") && <Star size={16} fill="currentColor" aria-hidden />}
          <small>{rule}</small>
        </Button>
        <span id={hintId} className="sr-only">{hint}</span>
      </>}
    </section>
  );
}
