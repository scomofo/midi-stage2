import { memo, useMemo } from "react";
import { LIVE_ID } from "@/lib/midi-stage/house-encore";
import { VENUES } from "@/lib/midi-stage/career";
import type { Song } from "@/lib/midi-stage/types";
import "./show-poster.css";

// Bin adjacent bars together so imported tracks with thousands of beats still
// have a small, stable print on the ticket. Nothing touches the audio buffer.
function densityBars(song: Song) {
  const markers = song.beats.filter((beat) => beat.bar && beat.time > 0 && beat.time < song.duration);
  const barCount = markers.length + 1;
  const size = Math.max(1, Math.ceil(barCount / 24));
  const counts = Array<number>(Math.ceil(barCount / size)).fill(0);
  for (const part of song.parts) {
    let bar = 0;
    for (const note of part.notes) {
      while (bar < markers.length && note.time >= markers[bar]!.time) bar++;
      counts[Math.floor(bar / size)]++;
    }
  }
  const peak = Math.max(1, ...counts);
  return counts.map((value) => 10 + 90 * value / peak);
}

export const ShowPoster = memo(function ShowPoster({ song, venueId, className }: {
  song?: Song;
  venueId?: string;
  className?: string;
}) {
  const venue = VENUES.find((place) => place.id === venueId) ?? VENUES[0]!;
  const bars = useMemo(() => song ? densityBars(song) : [], [song]);
  return (
    <span className={`show-poster ${className ?? ""}`} aria-hidden="true">
      {song?.id === LIVE_ID ? (
        <span className="show-portraits"><i /><i /><i /><i /></span>
      ) : <img alt="" src={`/art/venues/${venue.id}.jpg`} width="600" height="264" />}
      {bars.length > 1 && (
        <span className="show-poster-bars">
          {bars.map((height, i) => <i key={i} style={{ height: `${height}%` }} />)}
        </span>
      )}
    </span>
  );
});
