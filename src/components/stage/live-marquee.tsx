import { type CSSProperties } from "react";
import { Check, Play } from "lucide-react";
import type { LiveBill } from "@/lib/midi-stage/live-set";
import { ShowPoster } from "./show-poster";
import "./live-marquee.css";

// A single print of the front row. The raised hands can jump without moving
// the band, the highway or the ticket when a player rallies the room.
function FrontRow() {
  return (
    <svg className="live-front-row" viewBox="0 0 600 100" preserveAspectRatio="none" fill="currentColor">
      <path d="M0 50q18-5 19 19l18 8q-7-30 15-30t16 28l18 6q19-8 23 6l17-8q-6-25 11-24t13 23l20 7q26-13 39 4l14-6q-5-25 10-26t13 25l39 7q25-20 45 1l30-8q-4-29 13-28t13 29l19 6q27-16 43 1l22-10q-9-26 10-28t14 27l23 5q8-16 25-8l13-5q-6-30 15-30t15 30l15-6q-3-22 20-20v55H0Z" />
      <g>
        <path d="M83 100 71 44l-5-9-2-20q2-4 4-1l4 13 3-2h7l2-12q3-3 4 1l-1 21-4 11 19 54Zm59 0 30-37 4-18-1-11 6-7 12 2 2 4-3 13-8 6-1 16-19 32ZM452 100l-27-29-9-16-11-8-2-11 5-5 13-1 4 6-2 12 13 19 33 17Z" />
        <path d="m503 100 16-59-4-11 1-21q2-4 4 0l2 14 10-1 6-16q3-2 4 2l-4 21-7 13-9 58ZM28 100 12 61 1 52 0 28l8 6 4 8 11 12 24 46ZM577 100l2-34 10-24-3-11 4-12 10-2v26l-9 29 3 28Z" />
      </g>
    </svg>
  );
}

type Props = { bill: LiveBill; slots: readonly string[]; played: number; rallies: number; speed: number };

export function LiveMarquee({ bill, slots, played, rallies, speed }: Props) {
  const next = bill.tracks[played];
  const beat = next ? 60 / (next.bpm * speed) : 0.6;
  return (
    <div className="live-marquee" aria-hidden="true" style={{ "--beat": beat + "s" } as CSSProperties}>
      <div className="live-house">
        <ShowPoster venueId={bill.venueId} />
        <span className="live-beams"><i /><i /><i /><i /></span>
        {rallies > 0 && <span className="live-shout" key={rallies} />}
        {!next && <span className="live-streamers">
          {Array.from({ length: 32 }, (_, i) => <i key={i} style={{
            left: (i * 43 % 100) + "%", top: (i * 17 % 88) + "%",
            animationDelay: -(i * 47 % 130) / 100 + "s",
          }} />)}
        </span>}
        <FrontRow />
      </div>
      {next ? <div className="live-running-order">
        {bill.tracks.map((song, i) => (
          <span key={song.id} data-cue={i < played ? "played" : i === played ? "next" : "later"}>
            {i < played ? <Check size={14} strokeWidth={3} /> : i === played ? <Play size={12} fill="currentColor" /> : null}
            {slots[i] ?? "Encore"}
          </span>
        ))}
      </div> : <div className="live-curtain-call">Take a bow</div>}
    </div>
  );
}
