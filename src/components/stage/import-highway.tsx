import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { AudioEngine } from "@/lib/midi-stage/audio";
import { sharedChartToSong, type SharedChart } from "@/lib/midi-stage/chart-format";
import { formatTime, keyLabel, KEYS, lowerBound, makeChart } from "@/lib/midi-stage/engine";
import { lineupForSong } from "@/lib/midi-stage/lineup";
import { songClock, tempoIndex } from "@/lib/midi-stage/tempo-clock";
import { LABELS } from "@/lib/midi-stage/song-score";
import type { Chart, Instrument, Player, Song } from "@/lib/midi-stage/types";
import { Button } from "@/components/ui/button";
import { AudioSourcePreview } from "./audio-source-preview";

type Props = {
  chart: SharedChart;
  players: Player[];
  speed: number;
  disabled: boolean;
  review: boolean;
  file?: File;
  solo?: Instrument;
  onSolo: (part?: Instrument) => void;
};

/** Follow the chart clock when listening or scrubbing. Dense MIDI ramps
 * share a single SVG path and never require thousands of DOM elements. */
function TempoStrip({ chart, speed, time, disabled, onSeek }: {
  chart: SharedChart; speed: number; time: number; disabled: boolean; onSeek: (time: number) => void;
}) {
  const { tempoMap: points, duration } = chart;
  const strip = useRef<HTMLDivElement>(null);
  const jump = (at: number) => {
    onSeek(at);
    strip.current?.scrollIntoView({ block: "nearest" });
  };
  const index = tempoIndex(points, time);
  const next = points[index + 1];
  const curve = useMemo(() => {
    let min = Infinity, max = 0;
    for (const point of points) {
      min = Math.min(min, point.bpm);
      max = Math.max(max, point.bpm);
    }
    const height = (bpm: number) => (5 + 22 * (max - bpm) / (max - min || 1)).toFixed(1);
    const path = [`M0 ${height(points[0]!.bpm)}`];
    for (let i = 1; i < points.length; i++) {
      const point = points[i]!;
      path.push(`H${(point.time / duration * 360).toFixed(2)}V${height(point.bpm)}`);
    }
    return path.join("") + "H360";
  }, [points, duration]);
  const bpm = (value: number) => Number((value * speed).toFixed(1));
  const x = Math.min(1, Math.max(0, time / duration)) * 360;
  return (
    <div ref={strip} role="group" aria-label="Tempo map" className="scroll-mb-3 rounded-sm bg-elevated px-3 py-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <strong className="font-mono text-sm text-accent" data-preview-bpm>{bpm(points[index]!.bpm)} BPM</strong>
            <span className="text-label text-muted">{points.length - 1} {points.length === 2 ? "change" : "changes"}</span>
          </div>
          <p className="text-meta text-fg tabular-nums">
            {next ? `Next · ${bpm(next.bpm)} BPM at ${formatTime(next.time)}` : "Final tempo"}
            {speed !== 1 && ` · ${Math.round(speed * 100)}% speed`}
          </p>
        </div>
        <Button type="button" variant="secondary" size="icon" aria-label="Previous tempo" title="Previous tempo"
          disabled={disabled || index === 0} onClick={() => jump(points[index - 1]!.time)}>
          <SkipBack size={17} aria-hidden />
        </Button>
        <Button type="button" variant="secondary" size="icon" aria-label="Next tempo" title="Next tempo"
          disabled={disabled || !next} onClick={() => next && jump(next.time)}>
          <SkipForward size={17} aria-hidden />
        </Button>
      </div>
      <svg className="mt-1 block w-full" viewBox="0 0 360 32" fill="none" aria-hidden>
        <path d={curve + "V32H0Z"} fill="var(--color-accent)" opacity=".1" />
        <path d={curve} stroke="var(--color-accent)" strokeWidth="2" strokeLinejoin="round" />
        <path d={`M${x} 0v32`} stroke="var(--color-tungsten)" strokeWidth="3" />
      </svg>
    </div>
  );
}

// Show the same lanes, keyboard mapping, fret positions and playable tails
// as the full chart. Render a short moving window rather than a song of SVG.
function Road({ chart, song, time, part, speed, span }: {
  chart: Chart; song: Song; time: number; part: Instrument; speed: number; span: number;
}) {
  const { lanes, notes } = chart;
  const width = 384, line = 128, horizon = 7;
  const y = (at: number) => line - (at - time) * (line - horizon) / span;
  const laneWidth = Math.min(150, (width - 12) / lanes.length);
  const left = (width - laneWidth * lanes.length) / 2;
  const x = (lane: number) => left + (lane + .5) * laneWidth;
  const noteWidth = Math.min(58, laneWidth - 7);
  const beats = song.beats.slice(lowerBound(song.beats, time), lowerBound(song.beats, time + span));
  const first = lowerBound(notes, time), last = lowerBound(notes, time + span);
  const holds = (seconds: number) => part !== "drums" && seconds / speed >= .35;
  const visible = notes.slice(first, Math.min(last, first + 240));
  // A hold can start before the visible window. Laptop lanes cannot
  // contain overlapping targets, so only the latest per lane can ring.
  const tracks = useMemo(() => {
    const byLane = lanes.map((): Chart["notes"] => []);
    for (const n of notes) byLane[n.lane]!.push(n);
    return byLane;
  }, [lanes, notes]);
  for (const track of tracks) {
    const n = track[lowerBound(track, time) - 1];
    if (!n) continue;
    if (time - n.time < .064 || (holds(n.duration) && n.time + n.duration > time)) visible.push(n);
  }
  return (
    <svg viewBox="0 0 384 166" className="block w-full rounded-lg bg-bg font-sans" role="img"
      aria-label="Note highway" data-part={part} data-targets={notes.length} data-time={time.toFixed(3)}>
      {lanes.map((lane, i) => <g key={i}>
        <rect x={x(i) - laneWidth / 2 + 1} y={horizon} width={laneWidth - 2} height={line - horizon + 9}
          fill={lane.color} opacity={.06} />
        <rect x={x(i) - noteWidth / 2} y={line - 5} width={noteWidth} height={10} rx={4}
          fill="none" stroke={lane.color} strokeWidth={1.5} />
        <text x={x(i)} y={154} textAnchor="middle" fontSize={15} fontWeight={700} fill="var(--color-fg)">
          {lane.guitarString ? lane.short : keyLabel(KEYS[part][i]!)}
        </text>
      </g>)}
      {beats.map(b => <path key={b.time} stroke="#fff" opacity={b.bar ? .36 : .14}
        d={`M${left} ${y(b.time)}h${laneWidth * lanes.length}`} />)}
      <path stroke="#f4e8d8" strokeWidth={1.5} opacity={.72} d={`M${left} ${line}h${laneWidth * lanes.length}`} />
      {visible.map(n => {
        const color = lanes[n.lane]!.color, head = Math.min(line, y(n.time));
        const tail = Math.max(horizon, y(n.time + n.duration));
        return <g key={n.id}>
          {holds(n.duration) && tail < head && <path stroke={color} strokeWidth={6} opacity={.72}
            d={`M${x(n.lane)} ${head}V${tail}`} />}
          <rect x={x(n.lane) - noteWidth / 2} y={head - 6} width={noteWidth} height={12} rx={4}
            fill={head === line ? "#fff" : color} />
          <text x={x(n.lane)} y={head + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="#10131d">
            {n.guitarPosition?.fret ?? lanes[n.lane]!.short}
          </text>
        </g>;
      })}
    </svg>
  );
}

export function ImportHighway({ chart, players, speed, disabled, review, file, solo, onSolo }: Props) {
  const song = useMemo(() => sharedChartToSong(chart), [chart]);
  const available = useMemo(() => lineupForSong(song, players)
    .filter(p => song.parts.some(part => part.type === p.type && part.notes.length)), [song, players]);
  const current = available.filter(p => p.enabled);
  const selected = available.find(p => p.id === solo) ?? current[0] ?? available[0];
  const highway = useMemo(() => selected && makeChart(song, selected), [song, selected]);
  const audio = useRef<HTMLAudioElement>(null);
  const engine = useRef<AudioEngine | null>(null);
  const [time, setTime] = useState(0);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);
  const native = file && !review;
  const synth = !file && !review;
  const first = highway?.notes[0]?.time ?? 0;
  const clock = useMemo(() => songClock(song), [song]);
  const span = clock.timeAt(clock.beatAt(time) + 4) - time;

  function pause() {
    engine.current?.stop();
    audio.current?.pause();
    setRunning(false);
  }

  useEffect(() => () => {
    const playback = engine.current;
    engine.current = null;
    playback?.stop();
    void playback?.ctx?.close();
  }, []);

  useEffect(() => {
    if (disabled) pause();
  }, [disabled]);

  useEffect(() => {
    if (!running) return;
    let frame = 0, last = -Infinity;
    const draw = (stamp: number) => {
      if (stamp - last >= 30) {
        const player = engine.current;
        const at = audio.current ? audio.current.currentTime + (song.audioOffset ?? 0)
          : player?.running ? player.songAt() : -1;
        if (at >= song.duration) {
          pause();
          setTime(song.duration);
          return;
        }
        if (at >= 0) setTime(at);
        last = stamp;
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [running, song]);

  async function play() {
    if (!selected) return;
    const playback = engine.current ??= new AudioEngine();
    setFailed(false);
    setRunning(true);
    try {
      // A private transport plays every part without grades, saves or MIDI.
      // Rhythm files without their recording only contain timing targets.
      const guide = song.matching === "rhythm";
      await playback.begin({ song, players: guide ? [{ ...selected, enabled: true }] : [], guide,
        speed, countIn: false, replayEvents: [],
        seek: time >= song.duration ? 0 : time });
    } catch {
      if (engine.current !== playback) return;
      pause();
      setFailed(true);
    }
  }

  if (!selected || !highway?.notes.length) return null;
  const strings = selected.type === "guitar" && song.guitarMode === "strings";
  const label = chart.origin === "audio-vocals-rhythm" ? "Vocals" : song.matching === "rhythm" ? "Rhythm" : LABELS[selected.id];
  const changeTime = (at: number) => {
    pause();
    if (audio.current) audio.current.currentTime = Math.max(0, at - (song.audioOffset ?? 0));
    setTime(at);
  };
  return (
    <div className="mx-auto mt-3 max-w-[480px] space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {available.length > 1 ? <label className="flex items-center gap-2 text-sm font-semibold text-fg">
          Play as
          <select className="min-h-9 max-w-48 rounded-md border border-border bg-bg px-2 text-sm text-fg"
            aria-label="Play as" disabled={disabled} value={!solo && current.length > 1 ? "" : selected.id}
            onChange={event => onSolo(available.find(p => p.id === event.target.value)?.id)}>
            {current.length > 1 && <option value="">Current lineup ({current.length})</option>}
            {available.map(p => <option key={p.id} value={p.id}>{LABELS[p.id]}</option>)}
          </select>
        </label> : <span className="text-sm text-fg">{label} highway</span>}
        <span className="font-mono text-meta text-accent">{highway.notes.length.toLocaleString()} {highway.notes.length === 1 ? "target" : "targets"}</span>
      </div>
      <Road chart={highway} song={song} time={time} part={selected.id} speed={speed} span={span} />
      {strings && <p className="text-xs text-tungsten">Numbers show frets. Connect guitar MIDI for pitch scoring.</p>}
      {!solo && current.length > 1 && <p className="text-xs text-muted">Showing {label}. All {current.length} selected parts will play.</p>}
      {!native && <div className="flex items-center gap-3">
        {synth && <Button type="button" size="sm" variant="secondary" disabled={disabled}
          aria-label={running ? "Pause highway" : "Play highway"} onClick={running ? pause : play}>
          {running ? <Pause size={14} /> : <Play size={14} />}{running ? "Pause" : "Listen"}
        </Button>}
        <input type="range" className="min-w-0 flex-1 accent-accent" aria-label="Highway position"
          disabled={disabled} min={0} max={song.duration} step="0.01" value={time}
          onChange={event => changeTime(Number(event.target.value))} />
        <span className="font-mono text-meta text-muted">{formatTime(time)}</span>
      </div>}
      {chart.tempoMap.length > 1 && <TempoStrip chart={chart} speed={speed} time={time} disabled={disabled} onSeek={changeTime} />}
      {first - time >= span && <button type="button" className="text-xs text-accent underline"
        disabled={disabled} onClick={() => changeTime(Math.max(0, first - .75))}>Jump to the first note</button>}
      {native && <AudioSourcePreview file={file} disabled={disabled} sourceRef={audio} speed={speed}
        onPlayingChange={setRunning} onSeek={at => setTime(at + (song.audioOffset ?? 0))} />}
      {failed && <p role="status" className="text-xs text-tungsten">Preview audio couldn’t start. You can still browse the chart.</p>}
    </div>
  );
}
