import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SharedChart } from "@/lib/midi-stage/chart-format";
import { lowerBound } from "@/lib/midi-stage/engine";
import { editRhythm, rhythmCursor, rhythmHits, rhythmTempoError, withRhythmTempo, type RhythmEdit } from "@/lib/midi-stage/rhythm-review";
import { AudioPartAudition } from "./audio-part-audition";
import { AudioReviewWaveform } from "./audio-review-waveform";
import "./audio-draft-studio.css";

type Snapshot = { chart: SharedChart; cursor: number; tempo: string };

export function RhythmReview({ chart, original, buffer, start, disabled, onFinish }: {
  chart: SharedChart; original: SharedChart; buffer: AudioBuffer; start: number;
  disabled: boolean; onFinish: (result?: SharedChart) => void;
}) {
  const span = Math.min(3, chart.duration);
  const center = (time: number) => Math.max(0, Math.min(time - span / 2, chart.duration - span));
  const [draft, setDraft] = useState<Snapshot>(() => ({
    chart, tempo: String(chart.bpm), cursor: start > 0 ? rhythmCursor(chart, start) : rhythmHits(chart)[0]!.time,
  }));
  const [from, setFrom] = useState(() => center(draft.cursor));
  const [past, setPast] = useState<Snapshot[]>([]);
  const [error, setError] = useState("");
  const [playhead, setPlayhead] = useState<number | null>(null);
  const editor = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const typingTempo = useRef(false);
  const { cursor, tempo } = draft;
  const tempoError = rhythmTempoError(tempo);
  const dirty = draft.chart !== chart || Number(tempo) !== chart.bpm;
  const hits = rhythmHits(draft.chart);
  const index = lowerBound(hits, cursor);
  const selected = hits[index]?.time === cursor;
  const next = selected ? index + 1 : index;
  const first = lowerBound(hits, from);
  const end = from + span;
  const left = (time: number) => `${(time - from) / span * 100}%`;

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    editor.current?.scrollIntoView({ block: "start" });
  }, []);

  function show(snapshot: Snapshot, recenter = false) {
    setDraft(snapshot);
    setError("");
    if (recenter || snapshot.cursor < from || snapshot.cursor >= end) setFrom(center(snapshot.cursor));
  }
  function select(time: number, recenter = false) {
    show({ ...draft, cursor: time }, recenter);
  }
  function commit(snapshot: Snapshot, enteringTempo = false) {
    // Undo one whole tempo entry, including intermediate empty or invalid values.
    if (!enteringTempo || !typingTempo.current) setPast([...past.slice(-29), draft]);
    typingTempo.current = enteringTempo;
    show(snapshot);
  }
  function change(edit: RhythmEdit) {
    try { commit({ ...editRhythm(draft.chart, edit), tempo }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Choose another time."); }
  }

  return <section className="mt-4 space-y-3 border-t border-border pt-3" aria-label="Rhythm editor" ref={editor}>
    <div className="flex items-center justify-between gap-2">
      <h4 ref={title} tabIndex={-1} className="font-display text-2xl font-bold uppercase leading-none">Edit rhythm</h4>
      <Button type="button" size="sm" variant="ghost" disabled={disabled || !past.length} onClick={() => {
        show(past[past.length - 1]!);
        setPast(past.slice(0, -1));
      }}><Undo2 size={15} aria-hidden /> Undo</Button>
      <Button type="button" size="sm" variant="ghost" className="px-2" disabled={disabled || (draft.chart === original && Number(tempo) === original.bpm)}
        onClick={() => commit({ chart: original, cursor: rhythmHits(original)[0]!.time, tempo: String(original.bpm) })}>
        <RotateCcw size={15} aria-hidden /> Restore detected
      </Button>
    </div>
    <p className="text-meta leading-snug text-muted">
      Preview at 100% speed. Pick a marker to adjust a hit or click a gap to add one.
    </p>
    <div>
      <div className="mb-1 flex justify-between font-mono text-label text-muted">
        <span>{from.toFixed(2)} s</span>
        <span className="text-accent">{selected ? `Hit ${index + 1} of ${hits.length}` : `${hits.length} hits`} · {cursor.toFixed(3)} s</span>
        <span>{end.toFixed(2)} s</span>
      </div>
      <button type="button" aria-label="Select a rhythm hit or a gap on the waveform" disabled={disabled}
        className="relative block w-full cursor-crosshair overflow-hidden rounded-sm bg-bg pb-5 focus-visible:outline-2 focus-visible:outline-accent"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const time = event.detail === 0 ? cursor : from + (event.clientX - rect.left) / rect.width * span;
          select(rhythmCursor(draft.chart, time));
        }}>
        <AudioReviewWaveform buffer={buffer} from={from} span={span} audioOffset={chart.audioOffset} />
        {hits.slice(first, lowerBound(hits, end)).map((hit) =>
          <span key={hit.time} aria-hidden className="absolute inset-y-0 w-px bg-fg/25" style={{ left: left(hit.time) }}>
            <span className="absolute bottom-2 size-2 -translate-x-1/2 rotate-45 bg-fg" />
          </span>
        )}
        <span aria-hidden className="absolute inset-y-0 w-0.5 bg-tungsten" style={{ left: left(cursor) }}>
          <span className="absolute bottom-1.5 size-3 -translate-x-1/2 rotate-45 bg-tungsten" />
        </span>
        {playhead !== null && <span aria-hidden className="absolute inset-y-0 w-0.5 bg-accent" style={{ left: left(playhead) }} />}
      </button>
      <input type="range" aria-label="Rhythm position" aria-valuetext={`${cursor.toFixed(3)} seconds`} className="block h-7 w-full accent-accent"
        min={0} max={chart.duration - 0.02} step={0.01} value={cursor} disabled={disabled}
        onChange={(event) => select(event.target.valueAsNumber, true)} />
      <div className="flex items-center justify-between gap-1">
        <Button type="button" variant="secondary" size="icon" disabled={disabled || index === 0}
          aria-label="Previous hit" title="Previous hit" onClick={() => select(hits[index - 1]!.time)}>
          <ChevronLeft size={18} aria-hidden />
        </Button>
        {selected ? <>
          <Button type="button" variant="secondary" className="flex-1 px-2" disabled={disabled || cursor < .01}
            aria-label="Move hit 10 ms earlier" onClick={() => change({ type: "move", index, time: cursor - .01 })}>−10 ms</Button>
          <Button type="button" variant="secondary" className="flex-1 px-2" disabled={disabled || cursor + .01 > chart.duration - .02}
            aria-label="Move hit 10 ms later" onClick={() => change({ type: "move", index, time: cursor + .01 })}>+10 ms</Button>
          <Button type="button" variant="secondary" className="flex-1 px-2" disabled={disabled || hits.length === 1}
            onClick={() => change({ type: "delete", index })}><Trash2 size={15} aria-hidden />Delete hit</Button>
        </> : <Button type="button" variant="secondary" className="flex-1" disabled={disabled}
          onClick={() => change({ type: "add", time: cursor })}><Plus size={16} aria-hidden /> Add hit</Button>}
        <Button type="button" variant="secondary" size="icon" disabled={disabled || next >= hits.length}
          aria-label="Next hit" title="Next hit" onClick={() => select(hits[next]!.time)}>
          <ChevronRight size={18} aria-hidden />
        </Button>
      </div>
      {error && <p role="alert" className="mt-2 text-meta text-tungsten">{error}</p>}
    </div>
    <AudioPartAudition chart={draft.chart} buffer={buffer} instrument="keys" disabled={disabled}
      rhythmWindow={{ from, span }} onPosition={setPlayhead} />
    <div className="flex items-center gap-3 text-meta">
      <label className="flex shrink-0 items-center gap-2 font-semibold">Count-in BPM
        <input type="number" className="w-20 rounded-sm border border-border-strong bg-bg px-2 py-1.5 font-mono text-fg focus-visible:outline-accent"
          min={20} max={400} step="any" aria-invalid={Boolean(tempoError)} disabled={disabled}
          value={tempo} onChange={(event) => commit({ ...draft, tempo: event.target.value }, true)}
          onBlur={() => { typingTempo.current = false; }} />
      </label>
      {tempoError ? <p role="alert" className="text-tungsten">{tempoError}</p>
        : <p className="text-muted">Hit times stay in place.</p>}
    </div>
    <div className="flex gap-2 border-t border-border pt-3">
      <Button type="button" className="flex-1" disabled={disabled || !dirty || Boolean(tempoError)}
        onClick={() => onFinish(withRhythmTempo(draft.chart, tempo))}>Apply corrections</Button>
      <Button type="button" variant="secondary" disabled={disabled} onClick={() => onFinish()}>
        {dirty ? "Discard edits" : "Back to highway"}
      </Button>
    </div>
  </section>;
}
