import { ArrowRight, Star } from "lucide-react";
import { MEMBERS } from "@/lib/midi-stage/bandmates";
import { SOLOS, SOLO_GOALS, type SoloReport as Report } from "@/lib/midi-stage/solo";
import type { Difficulty } from "@/lib/midi-stage/types";
import { Portrait } from "./band-portraits";
import "./solo-report.css";

const lines = {
  keys: "That’s the take. I’m marking the tape.",
  drums: "I nearly missed my cue watching you finish that.",
  bass: "I could feel that one through the floorboards.",
  guitar: "I was all set to play the lead. You can have it.",
};
const advice = {
  miss: "Watch the gold rims. Play every note in a marked chord.",
  release: "Stay down until the gold tail reaches the line.",
  timing: "Aim for Perfect on every star. Watch the strike line.",
  extra: "Leave a little space. An extra hit breaks the solo.",
  end: "Call me in a little earlier next time.",
};
const challenge = {
  standard: "Five hits. Finish with a Perfect.",
  expert: "Six hits. Great or better. Perfect on 2, 4 and 6.",
};

export function SoloReport({ report, onDifficulty, busy }: {
  report: Report; onDifficulty: (difficulty: Difficulty) => void; busy: boolean;
}) {
  const { wins, attempts, points, last } = report;
  const won = last.status === "won";
  const next = !wins || last.difficulty === "expert" ? null : last.difficulty === "chill" ? "standard" : "expert";
  const title = next === "expert" ? "Expert" : "Standard";
  return (
    <section className="session-solo-report" data-won={won} aria-label="Solo results">
      <header>
        <Star size={19} aria-hidden fill={wins ? "currentColor" : "none"} />
        <strong>{wins}/{attempts} {attempts === 1 ? "solo" : "solos"} landed</strong>
        <b>+{points.toLocaleString()} pts</b>
      </header>
      <div>
        <Portrait id={last.partner} />
        <p><strong>{MEMBERS[last.partner].name}</strong> {won ? lines[last.partner] : advice[last.reason ?? "end"]}</p>
      </div>
      {report.paired && <p className="solo-assists">
        {report.assists ? `${report.assists} charge ${report.assists === 1 ? "assist" : "assists"} from ${MEMBERS[last.partner].name}`
          : "For a charge assist · " + SOLO_GOALS[last.partner]}
      </p>}
      {next && <button type="button" onClick={() => onDifficulty(next)} disabled={busy}
        aria-label={"Try " + title + " solo"}>
        <span><strong>Try {title} · +{SOLOS[next].bonus.toLocaleString()} pts</strong>{challenge[next]}</span>
        <ArrowRight size={18} aria-hidden />
      </button>}
    </section>
  );
}
