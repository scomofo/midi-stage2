import { useMemo, useRef, useState, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { makeChart, formatTime } from "@/lib/midi-stage/engine";
import type { Song, Player } from "@/lib/midi-stage/types";
import type { PracticeSection } from "@/lib/midi-stage/practice";
import { practiceLoopGrid, makePracticeLoop } from "@/lib/midi-stage/practice-loop";
import { formatLoopTime } from "./practice-time";
import "./practice-loop-editor.css";

type Props = {
  id: string;
  song: Song;
  players: Player[];
  selected: PracticeSection | null;
  busy: boolean;
  onApply: (loop: PracticeSection) => void;
  onCancel: () => void;
};

function firstAt(times: number[], time: number) {
  let low = 0, high = times.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (times[mid]! < time) low = mid + 1;
    else high = mid;
  }
  return low;
}

function nearest(grid: number[], time: number) {
  const i = Math.min(grid.length - 1, firstAt(grid, time));
  return i > 0 && time - grid[i - 1]! < grid[i]! - time ? i - 1 : i;
}

// Draw activity from playable onsets, including merged rhythm targets.
// Keep the lanes and mappings of the full arrangement, just as the Judge does.
function activity(song: Song, players: Player[]) {
  const times = players.filter(player => player.enabled)
    .flatMap(player => makeChart(song, player).notes.map(note => note.time))
    .sort((a, b) => a - b);
  const bins = new Uint32Array(192);
  for (const time of times) {
    const bin = Math.max(0, Math.min(bins.length - 1, Math.floor(time / song.duration * bins.length)));
    bins[bin] = bins[bin]! + 1;
  }
  const peak = Math.max(1, ...bins);
  const bars = Array.from(bins, (count, index) => {
    const height = 5 + 37 * Math.sqrt(count / peak);
    return count ? `M${4 * index + 2} 44v-${Math.round(height)}` : "";
  }).join("");
  return { times, bars };
}

export function PracticeLoopEditor({ id, song, players, selected, busy, onApply, onCancel }: Props) {
  const grid = useMemo(() => practiceLoopGrid(song), [song]);
  const { times, bars } = useMemo(() => activity(song, players), [song, players]);
  const last = grid.length - 1;
  const [[a, b], setRange] = useState(() => {
    // Opening from a named passage includes the whole passage. Otherwise
    // put the first playable attack in view, even after a long silent intro.
    const from = selected?.start ?? times[0] ?? 0;
    const start = Math.max(0, firstAt(grid, from + 1e-8) - 1);
    const end = selected ? firstAt(grid, selected.end - 1e-8) : start + 8;
    return [start, Math.min(last, Math.max(start + 1, end))] as const;
  });
  const drag = useRef<{ pointer: number; mode: 0 | 1 | "slide"; offset: number; span: number } | null>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const endInput = useRef<HTMLInputElement>(null);
  if (last < 1) return null;
  const from = grid[a]!, to = grid[b]!;
  // Match the half-open window and sub-microsecond tolerance in makeChart.
  const count = firstAt(times, to - 1e-6) - firstAt(times, from - 1e-6);
  const left = from / song.duration * 100, right = to / song.duration * 100;

  function move(edge: 0 | 1, index: number) {
    if (busy) return;
    if (edge === 0) setRange([Math.max(0, Math.min(index, b - 1)), b]);
    else setRange([a, Math.min(last, Math.max(a + 1, index))]);
  }

  function seek(event: PointerEvent<HTMLDivElement>) {
    if (busy || !event.isPrimary) return;
    const track = event.currentTarget;
    const rect = track.getBoundingClientRect();
    const time = (event.clientX - rect.left) / rect.width * song.duration;
    if (event.type === "pointerdown") {
      if (event.button !== 0) return;
      // Preserve the offset inside a flag. On a long recording even
      // half the width of the letter can represent several seconds.
      const marker = (event.target as Element).closest<HTMLElement>(".loop-marker");
      const mode = marker ? (marker.dataset.edge === "0" ? 0 : 1)
        : time > from && time < to ? "slide" : time <= from ? 0 : 1;
      const offset = marker || mode === "slide" ? time - (mode === 1 ? to : from) : 0;
      drag.current = { pointer: event.pointerId, mode, offset, span: b - a };
      track.setPointerCapture(event.pointerId);
      (mode === 1 ? endInput : startInput).current?.focus({ preventScroll: true });
    }
    if (drag.current?.pointer !== event.pointerId) return;
    const { mode, offset, span } = drag.current;
    const index = nearest(grid, time - offset);
    if (mode === "slide") {
      const start = Math.max(0, Math.min(last - span, index));
      setRange([start, start + span]);
    } else move(mode, index);
  }

  function shift(steps: number) {
    const delta = Math.max(-a, Math.min(last - b, steps));
    setRange([a + delta, b + delta]);
  }

  return (
    <section id={id} className="loop-editor" aria-label="Custom practice loop"
      onKeyDown={event => {
        if (event.key === "Escape") { event.stopPropagation(); onCancel(); }
      }}>
      <div className="loop-heading">
        <h3>Set your loop</h3>
        <span aria-live="polite" className={count ? "" : "loop-empty"}>
          {count ? `${count.toLocaleString()} ${count === 1 ? "note" : "notes"} · ${(to - from).toFixed(2)} s` : "No notes here for your lineup"}
        </span>
      </div>
      <p className="loop-hint" id={`${id}-help`}>Drag A or B to a beat. Drag the shaded area to move both. Taller bars mean more notes.</p>
      <div className="loop-track" onPointerDown={seek} onPointerMove={seek}
        onLostPointerCapture={() => { drag.current = null; }}>
        <svg viewBox="0 0 768 46" preserveAspectRatio="none" aria-hidden>
          <path d={bars} />
        </svg>
        <div className="loop-fill" style={{ left: `${left}%`, right: `${100 - right}%` }} />
        <svg viewBox="0 0 768 46" preserveAspectRatio="none" aria-hidden
          className="loop-active" style={{ clipPath: `inset(0 ${100 - right}% 0 ${left}%)` }}>
          <path d={bars} />
        </svg>
        {([0, 1] as const).map(edge => (
          <div key={edge} className="loop-marker" data-edge={edge} style={{ left: `${edge ? right : left}%` }}>
            <input type="range" aria-label={edge ? "Loop end" : "Loop start"}
              ref={edge ? endInput : startInput} min={edge ? a + 1 : 0} max={edge ? last : b - 1}
              value={edge ? b : a} aria-valuetext={formatLoopTime(edge ? to : from)}
              aria-describedby={`${id}-help`} disabled={busy} onChange={event => move(edge, event.target.valueAsNumber)} />
            <span aria-hidden>{edge ? "B" : "A"}</span>
          </div>
        ))}
      </div>
      <div className="loop-axis" aria-hidden><span>00:00</span><span>{formatTime(song.duration)}</span></div>
      <div className="loop-endpoints">
        {([0, 1] as const).map(edge => {
          const i = edge ? b : a;
          const label = edge ? "end" : "start";
          return (
            <div className="loop-point" key={edge}>
              <button type="button" disabled={busy || i === (edge ? a + 1 : 0)} aria-label={`Move ${label} one beat earlier`}
                onClick={() => move(edge, i - 1)}><ChevronLeft size={16} aria-hidden /></button>
              <span><b>{edge ? "B" : "A"}</b>{formatLoopTime(grid[i]!)}</span>
              <button type="button" disabled={busy || i === (edge ? last : b - 1)} aria-label={`Move ${label} one beat later`}
                onClick={() => move(edge, i + 1)}><ChevronRight size={16} aria-hidden /></button>
            </div>
          );
        })}
        <div className="loop-shift">
          <button type="button" disabled={busy || a === 0} aria-label="Previous loop" title="Previous loop"
            onClick={() => shift(a - b)}><ArrowLeft size={16} aria-hidden /></button>
          <button type="button" disabled={busy || b === last} aria-label="Next loop" title="Next loop"
            onClick={() => shift(b - a)}><ArrowRight size={16} aria-hidden /></button>
        </div>
      </div>
      <div className="loop-actions">
        <span>Press Start set when you’re ready. Each repeat starts with a count-in.</span>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="button" size="sm" disabled={busy || !count} onClick={() => {
          const loop = makePracticeLoop(grid, a, b);
          if (loop) onApply(loop);
        }}>Use loop</Button>
      </div>
    </section>
  );
}
