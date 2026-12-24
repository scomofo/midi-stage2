import type { Riff } from "@/lib/midi-stage/house-lights";
import "./riff-guide.css";

// Keep the original eight slots in view while the two parts trade the phrase.
// Show note names here because different lineups use different physical keys.
export function RiffGuide({
  riff,
  section,
  elapsed,
  bpm,
  running,
}: {
  riff: Riff;
  section: string;
  elapsed: number;
  bpm: number;
  running: boolean;
}) {
  const beats = (elapsed * bpm) / 60;
  const chorus = section === "Full band" || section === "Last chorus";
  const sounding =
    section === "Your riff" || section === "Guitar reply" || (chorus && beats % 16 < 12);
  const slot = running && sounding ? Math.floor(beats * 2) % 8 : -1;
  const notes = riff.map((key) => ["–", "E", "G"][key]);
  const lead =
    section === "Guitar reply"
      ? "Guitar"
      : section === "Breakdown"
        ? "Bass"
        : chorus
          ? "Band"
          : "Keys";
  return (
    <div className="riff-guide" aria-label="House Lights riff" role="group">
      <span className="riff-lead" data-part={lead} aria-hidden="true" />
      <strong>{slot < 0 ? "The riff" : lead}</strong>
      <div className="riff-strip" role="img" aria-label={notes.join(" ")}>
        {notes.map((note, index) => (
          <span key={index} data-note={note} data-current={index === slot}>
            {note}
          </span>
        ))}
      </div>
    </div>
  );
}
