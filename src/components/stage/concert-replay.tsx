import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Film, Pause, Play, RotateCcw, Star, Volume2, VolumeX, X } from "lucide-react";
import { VENUES } from "@/lib/midi-stage/career";
import { formatTime } from "@/lib/midi-stage/engine";
import type { Feel } from "@/lib/midi-stage/feel";
import type { Take } from "@/lib/midi-stage/performance-take";
import { getPerformerAtlas } from "@/lib/midi-stage/performer-assets";
import { StageRenderer } from "@/lib/midi-stage/renderer";
import { ReplayAudio, type ReplayAudioOptions } from "@/lib/midi-stage/replay-audio";
import { chapterAt, highlightTime, ReplayTimeline } from "@/lib/midi-stage/replay-timeline";
import "./concert-replay.css";

export type ReplayProps = Pick<ReplayAudioOptions, "song" | "players" | "volume" | "loadBacking"> & {
  take: Take;
  feel: Feel;
  onClose: () => void;
};

type Phase = "loading" | "playing" | "paused" | "ended" | "error";
type Transport = {
  toggle: () => void;
  seek: (t: number, play?: boolean) => void;
  mute: (quiet: boolean) => void;
  scrub: (active: boolean) => void;
};

function activity(take: Take) {
  const bins = new Array<number>(144).fill(0);
  for (const event of take.events) {
    if (!event.points) continue;
    const i = Math.min(bins.length - 1, Math.max(0, Math.floor(event.time * bins.length / take.duration)));
    bins[i] += event.points;
  }
  const peak = Math.max(1, ...bins);
  return bins.map(n => 3 + 21 * Math.sqrt(n / peak));
}

export default function ConcertReplay({ song, players, volume, feel, take, onClose, loadBacking }: ReplayProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const transport = useRef<Transport | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [time, setTime] = useState(0);
  const [muted, setMuted] = useState(volume === 0);
  const [error, setError] = useState("");
  const [idle, setIdle] = useState(false);
  const lastActive = useRef(performance.now());
  const venue = VENUES.find(v => v.id === take.venue) ?? VENUES[0];
  const highlight = useMemo(() => highlightTime(take), [take]);
  const bars = useMemo(() => activity(take), [take]);
  const playing = phase === "playing";
  const reveal = () => { lastActive.current = performance.now(); setIdle(false); };

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    modal.focus({ preventScroll: true });
    const renderer = new StageRenderer(canvas.current!);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timeline = new ReplayTimeline(take);
    const crowd = feel.preset === "calm" ? 0 : feel.crowd;
    const audio = new ReplayAudio({ song, players, speed: take.speed, volume, crowd, loadBacking,
      stemMix: take.mix, notes: take.notes, cheers: take.cheers });
    const base = { song, players, judges: new Map(), speed: take.speed, demo: false, feel, activeVenue: venue,
      tour: feel.tour !== false, particles: [], flashes: [], callouts: [], pressed: new Map(), trauma: 0 };
    let valid = true, position = 0, ticket = 0, raf = 0, lastPaint = -Infinity;
    let state: Phase = "loading";
    let dragging = false, continueAfterDrag = false;
    function change(next: Phase) {
      state = next;
      setPhase(next);
      reveal();
    }
    function draw() {
      if (!valid) return;
      const frame = timeline.sample(position);
      const running = state === "playing";
      renderer.drawReplay({ ...base, ...frame, status: running ? "playing" : "paused", reduced: motion.matches,
        applause: crowd && !motion.matches ? frame.applause : undefined,
        music: running && !motion.matches && feel.preset !== "calm" ? audio.readStageEnergy() : undefined });
    }
    function tick(stamp: number) {
      if (!valid || state !== "playing") return;
      position = audio.position();
      if (position >= song.duration) change("ended");
      else raf = requestAnimationFrame(tick);
      draw();
      if (stamp - lastPaint >= 80 || position >= song.duration) {
        lastPaint = stamp;
        setTime(position);
        if (stamp - lastActive.current > 3200 && !motion.matches && !dragging && !modal.querySelector("button:hover")) setIdle(true);
      }
    }
    async function play(at: number) {
      const request = ++ticket;
      cancelAnimationFrame(raf);
      position = at;
      setTime(position);
      change("loading");
      setError("");
      try {
        await audio.play(at);
        if (!valid || request !== ticket) return;
        change("playing");
        raf = requestAnimationFrame(tick);
      } catch (e) {
        if (!valid || request !== ticket) return;
        setError(e instanceof Error ? e.message : "Unable to play this take.");
        change("error");
        draw();
      }
    }
    function pause() {
      if (state !== "playing" && state !== "loading") return;
      ticket++;
      cancelAnimationFrame(raf);
      position = audio.pause();
      setTime(position);
      change("paused");
      draw();
    }
    function seek(at: number, resume = state === "playing" || state === "loading") {
      const next = Math.min(song.duration, Math.max(0, at));
      if (resume && next < song.duration) { void play(next); return; }
      pause();
      position = next;
      setTime(next);
      change(next === song.duration ? "ended" : "paused");
      draw();
    }
    transport.current = {
      toggle: () => state === "playing" || state === "loading" ? pause() : void play(state === "ended" ? 0 : position),
      seek,
      mute: quiet => { audio.setVolume(quiet ? 0 : volume || 0.55); setMuted(quiet); },
      scrub: active => {
        if (active === dragging) return;
        dragging = active;
        if (active) {
          continueAfterDrag = state === "playing" || state === "loading";
          pause();
        } else if (continueAfterDrag && position < song.duration) void play(position);
      },
    };
    const resize = () => { renderer.resize(); draw(); };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas.current!);
    const interrupt = () => { continueAfterDrag = false; pause(); };
    const visibility = () => { if (document.hidden) interrupt(); };
    window.addEventListener("blur", interrupt);
    document.addEventListener("visibilitychange", visibility);
    motion.addEventListener("change", draw);
    resize();
    void getPerformerAtlas().ready.then(draw);
    void play(0);
    return () => {
      valid = false;
      transport.current = null;
      window.removeEventListener("blur", interrupt);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", draw);
      observer.disconnect();
      cancelAnimationFrame(raf);
      audio.dispose();
      modal.close();
    };
  }, [song, players, volume, feel, take, venue, loadBacking]);

  const chapter = chapterAt(song, time);
  const elapsed = formatTime(time / take.speed);
  const total = formatTime(song.duration / take.speed);
  const toggleLabel = playing || phase === "loading" ? "Pause replay" : phase === "ended" ? "Play replay again" : "Resume replay";
  return (
    <dialog ref={dialog} className="replay-viewer" aria-label="Concert replay" data-idle={idle && playing}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onPointerEnter={reveal} onPointerMove={reveal} onFocus={reveal}
      onKeyDown={e => {
        reveal();
        if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") e.preventDefault();
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          if (!e.repeat) transport.current?.toggle();
        } else if (!(e.target instanceof HTMLInputElement) && (e.code === "ArrowLeft" || e.code === "ArrowRight")) {
          e.preventDefault();
          transport.current?.seek(time + (e.code === "ArrowLeft" ? -5 : 5) * take.speed);
        }
      }}>
      <canvas ref={canvas} className="replay-canvas" aria-label={`Performance of ${song.name} at ${venue.name}`}
        onClick={() => { reveal(); transport.current?.toggle(); }} />
      <header className="replay-slate">
        <div>
          <span><Film size={15} aria-hidden="true" />Concert replay <b>/</b> {venue.name}</span>
          <h2>{song.name}</h2>
        </div>
        <button type="button" aria-label="Close replay" title="Close replay (Esc)" onClick={onClose}><X /></button>
      </header>
      <footer className="replay-deck">
        <div className="replay-caption">
          <strong>{phase === "ended" ? "Set complete" : chapter || "Full set"}</strong>
          <span>{players.filter(p => p.enabled).map(p => p.label).join(" + ")} · {Math.round(take.speed * 100)}% tempo</span>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="replay-track">
          <div aria-hidden="true" className="replay-activity">
            {bars.map((n, i) => <i key={i} data-played={i / bars.length <= time / song.duration} style={{ height: n }} />)}
          </div>
          <i aria-hidden="true" className="replay-mark" style={{ left: `${highlight / song.duration * 100}%` }} />
          <input type="range" min={0} max={song.duration} step="any" value={time} aria-label="Replay position"
            aria-valuetext={`${elapsed} of ${total}`}
            onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); transport.current?.scrub(true); }}
            onLostPointerCapture={() => transport.current?.scrub(false)}
            onChange={event => transport.current?.seek(event.currentTarget.valueAsNumber)} />
        </div>
        <div className="replay-buttons">
          <button type="button" className="replay-toggle" aria-label={toggleLabel} title={toggleLabel} onClick={() => transport.current?.toggle()}>
            {playing || phase === "loading" ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </button>
          <button type="button" title="Restart replay" aria-label="Restart replay" onClick={() => transport.current?.seek(0, true)}><RotateCcw /></button>
          <button type="button" aria-label={muted ? "Unmute replay" : "Mute replay"} title={muted ? "Unmute" : "Mute"}
            onClick={() => transport.current?.mute(!muted)}>{muted ? <VolumeX /> : <Volume2 />}</button>
          <span className="replay-clock">{elapsed} <b>/</b> {total}</span>
          <span className="replay-state" role="status">{phase === "loading" ? "Loading…" : phase === "paused" ? "Paused" : ""}</span>
          <button type="button" className="replay-highlight" aria-label="Jump to highlight"
            onClick={() => transport.current?.seek(highlight, phase === "ended" || playing)}>
            <Star size={16} fill="currentColor" />Jump to highlight <span>{formatTime(highlight / take.speed)}</span>
          </button>
        </div>
      </footer>
    </dialog>
  );
}
