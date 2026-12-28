import { memo, type CSSProperties } from "react";
import { Star } from "lucide-react";
import type { Finish } from "@/lib/midi-stage/show-finish";
import { ShowPoster } from "./show-poster";
import "./finale-art.css";

// A fixed scatter keeps the paper in place across HUD refreshes.
export const Confetti = memo(function Confetti() {
  return <span className="finale-paper" aria-hidden>
    {Array.from({ length: 48 }, (_, i) => <i key={i} style={{
      left: (i * 37) % 101 + "%", top: (i * i * 17 + 37 * i) % 103 + "%",
      "--roll": (i * 49) % 180 + "deg", "--delay": (i * 79) % 660 + "ms",
    } as CSSProperties} />)}
  </span>;
});

function EmptyMic() {
  return (
    <svg className="finale-mic" viewBox="0 0 200 176" fill="none" stroke="currentColor" strokeLinecap="round">
      <ellipse cx="104" cy="165" rx="91" ry="9" fill="currentColor" opacity=".35" stroke="none" />
      <path d="M112 54V151M72 166L112 151L149 166M112 151L96 169" stroke="#141927" strokeWidth="9" />
      <path d="M110 55V150M71 163L110 150L149 163" strokeWidth="2" />
      <path d="M136 58C173 99 104 133 138 156S202 155 219 189" stroke="#111421" strokeWidth="4" />
      <g transform="rotate(23 105 48)">
        <path d="M77 37L137 42V54L77 59Z" fill="#151829" strokeWidth="2" />
        <rect x="49" y="32" width="37" height="32" rx="15" fill="#1d2332" strokeWidth="2" />
        <path d="M62 32V64M69 32V64M76 35V61M49 48H85M51 41H84M51 55H84M91 42L132 45" strokeWidth="2" />
      </g>
    </svg>
  );
}

export function Pressing() {
  return <span className="finale-record" aria-hidden>
    <span><Star fill="currentColor" strokeWidth={1} /></span>
  </span>;
}

export const FinaleArt = memo(function FinaleArt({ finish, venueId }: { finish: Finish; venueId: string }) {
  const retry = finish === "retry";
  return <div className="finale-art" aria-hidden>
    <ShowPoster venueId={venueId} />
    <span className="finale-cone" />
    {!retry && <Confetti />}
    {retry ? <EmptyMic /> : <Pressing />}
  </div>;
});
