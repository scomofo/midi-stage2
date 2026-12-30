import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Camera, Film, Pause, Play, RotateCcw, Sparkles, Star, Users, Volume2, VolumeX, X } from "lucide-react";
import { finaleLeadIn } from "@/lib/midi-stage/curtain-call";
import { MEMBERS } from "@/lib/midi-stage/bandmates";
import type { BandView } from "@/lib/midi-stage/cinematic-stage";
import { BandCamera } from "./band-camera";
import { VENUES } from "@/lib/midi-stage/career";
import { concertCut, cutAt, singleCut, type CutChapter, type FilmBacking } from "@/lib/midi-stage/concert-cut";
import type { ConcertFilmData } from "@/lib/midi-stage/concert-film";
import { formatTime } from "@/lib/midi-stage/engine";
import { tempoAt } from "@/lib/midi-stage/tempo-clock";
import type { Feel } from "@/lib/midi-stage/feel";
import { LIVE_ID } from "@/lib/midi-stage/house-encore";
import { stageBanter } from "@/lib/midi-stage/live-set";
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
  redraw: () => void;
  toggle: () => void;
  seek: (t: number, play?: boolean) => void;
  mute: (quiet: boolean) => void;
  scrub: (active: boolean) => void;
};

type Cut = ReturnType<typeof singleCut>;
type FilmProps = Pick<ReplayProps, "volume" | "onClose"> & { film: ConcertFilmData; loadBacking: FilmBacking };
type ViewerProps = Omit<ReplayProps, "song" | "take"> & { cut: Cut; film?: ConcertFilmData };

function activity({ chapters, soundtrack }: Cut) {
  const bins = new Array<number>(144).fill(0);
  for (const { take, start, rate } of chapters) {
    for (const event of take.events) {
      if (!event.points) continue;
      const time = start + Math.min(take.duration, Math.max(0, event.time)) / rate;
      const i = Math.min(bins.length - 1, Math.floor(time * bins.length / soundtrack.song.duration));
      bins[i] += event.points;
    }
  }
  const peak = Math.max(1, ...bins);
  return bins.map(n => 3 + 21 * Math.sqrt(n / peak));
}

export default function ConcertReplay({ song, take, ...props }: ReplayProps) {
  const cut = useMemo(() => singleCut(song, take), [song, take]);
  return <Viewer cut={cut} {...props} />;
}

export function ConcertFilm({ film, volume, onClose, loadBacking }: FilmProps) {
  const loader = useRef(loadBacking);
  useLayoutEffect(() => { loader.current = loadBacking; }, [loadBacking]);
  const cut = useMemo(() => concertCut(film, (...args) => loader.current(...args)), [film]);
  return <Viewer cut={cut} film={film} volume={volume} players={film.players} feel={film.feel} onClose={onClose} />;
}

function Viewer({ cut, film, players, volume, feel, onClose, loadBacking }: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const transport = useRef<Transport | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [time, setTime] = useState(0);
  const [muted, setMuted] = useState(volume === 0);
  const [error, setError] = useState("");
  const [idle, setIdle] = useState(false);
  const [crowdView, setCrowdView] = useState(false);
  const pitCamera = useRef(false);
  const [bandView, setBandView] = useState<BandView>();
  const lens = useRef<BandView>(undefined);
  const hasCrowd = feel.tour !== false && feel.crowd >= .03;
  const lastActive = useRef(performance.now());
  const { chapters, soundtrack } = cut;
  const { speed, song: { duration } } = soundtrack;
  const { chapter, time: local, bridge } = cutAt(cut, time);
  const { song, take, index } = chapter;
  const venue = VENUES.find(v => v.id === chapters[0].take.venue) ?? VENUES[0];
  const highlight = chapter.start + useMemo(() => highlightTime(take), [take]) / chapter.rate;
  const bars = useMemo(() => activity(cut), [cut]);
  const solos = useMemo(() => chapters.flatMap(c => (c.take.solos ?? [])
    .filter((moment, i, all) => moment.view.status === "playing" && all[i - 1]?.view.status !== "playing")
    .map(moment => c.start + moment.time / c.rate)), [chapters]);
  const nextSolo = solos.find(start => start > time + .1 * speed) ?? solos[0];
  const responses = useMemo(() => {
    if (feel.tour === false || feel.preset === "calm" || feel.crowd < .03) return [];
    return chapters.flatMap(c => (c.take.ovations ?? []).map(cue => ({
      start: c.start + Math.max(0, cue.time - .9 * c.take.speed) / c.rate,
      contact: c.start + cue.beats[0]! / c.rate,
    })));
  }, [chapters, feel]);
  const response = responses.find(cue => cue.start > time + .1 * speed) ?? responses[0];
  const playing = phase === "playing";
  const reveal = () => { lastActive.current = performance.now(); setIdle(false); };
  function switchCamera() {
    if (!hasCrowd) return;
    pitCamera.current = !pitCamera.current;
    setCrowdView(pitCamera.current);
    transport.current?.redraw();
  }

  function selectLens(view?: BandView) {
    pitCamera.current = false;
    setCrowdView(false);
    lens.current = view;
    setBandView(view);
    transport.current?.redraw();
  }

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    modal.focus({ preventScroll: true });
    const renderer = new StageRenderer(canvas.current!);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timelines = chapters.map(c => new ReplayTimeline(c.take));
    const crowd = feel.preset === "calm" ? 0 : feel.crowd;
    const audio = new ReplayAudio({ ...soundtrack, players, volume, crowd, loadBacking, venueId: venue.id,
      clapEnabled: crowd >= .03 && !motion.matches && feel.tour !== false });
    const base = { players, judges: new Map(), demo: false, feel, activeVenue: venue,
      tour: feel.tour !== false, particles: [], flashes: [], callouts: [], pressed: new Map(), trauma: 0 };
    let valid = true, position = 0, ticket = 0, raf = 0, lastPaint = -Infinity;
    let state: Phase = "loading";
    let dragging = false, continueAfterDrag = false;
    function change(next: Phase) {
      state = next;
      setPhase(next);
      reveal();
    }
    function draw(stamp?: number) {
      if (!valid) return;
      const cue = cutAt(cut, position);
      const frame = timelines[cue.chapter.index].sample(cue.time);
      if (cue.bridge) frame.concertEnergy = cue.bridge.energy;
      const running = state === "playing";
      renderer.drawReplay({ ...base, ...frame, song: cue.chapter.song, speed: cue.chapter.take.speed,
        frameStamp: stamp,
        crowdView: pitCamera.current,
        bandView: lens.current,
        solo: cue.bridge || state === "ended" ? undefined : frame.solo,
        status: running ? "playing" : "paused", reduced: motion.matches,
        applause: crowd && !motion.matches ? frame.applause : undefined,
        ovation: crowd >= .03 && !motion.matches && feel.tour !== false && !cue.bridge ? frame.ovation : undefined,
        music: running && !motion.matches && feel.preset !== "calm" ? audio.readStageEnergy() : undefined });
    }
    function tick(stamp: number) {
      if (!valid || state !== "playing") return;
      position = audio.position();
      if (position >= duration) change("ended");
      else if (position >= audio.segmentEnd) {
        void play(position);
        return;
      } else raf = requestAnimationFrame(tick);
      draw(stamp);
      if (stamp - lastPaint >= 80 || position >= duration) {
        lastPaint = stamp;
        setTime(position);
        if (stamp - lastActive.current > 3200 && !motion.matches && !dragging
          && !modal.querySelector("button:hover, select:hover, select:focus-visible")) setIdle(true);
      }
    }
    async function play(at: number) {
      const request = ++ticket;
      cancelAnimationFrame(raf);
      position = at;
      setTime(position);
      change("loading");
      setError("");
      draw();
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
      // Browsers may round the range maximum when serializing fractional
      // seconds. End must land on the bow, even while playback is paused.
      const next = at >= duration - 1e-6 ? duration : Math.max(0, at);
      if (resume && next < duration) { void play(next); return; }
      pause();
      position = next;
      setError("");
      setTime(next);
      change(next === duration ? "ended" : "paused");
      draw();
    }
    transport.current = {
      redraw: draw,
      toggle: () => state === "playing" || state === "loading" ? pause() : void play(state === "ended" ? 0 : position),
      seek,
      mute: quiet => { audio.setVolume(quiet ? 0 : volume || 0.55); setMuted(quiet); },
      scrub: active => {
        if (active === dragging) return;
        dragging = active;
        if (active) {
          continueAfterDrag = state === "playing" || state === "loading";
          pause();
        } else if (continueAfterDrag && position < duration) void play(position);
      },
    };
    const resize = () => { if (renderer.resize()) draw(); };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas.current!);
    const interrupt = () => { continueAfterDrag = false; pause(); };
    const visibility = () => { if (document.hidden) interrupt(); };
    window.addEventListener("blur", interrupt);
    document.addEventListener("visibilitychange", visibility);
    const motionChange = () => draw();
    motion.addEventListener("change", motionChange);
    resize();
    const atlas = getPerformerAtlas();
    if (!atlas.image) void atlas.ready.then(() => { if (atlas.image) draw(); });
    void play(0);
    return () => {
      valid = false;
      transport.current = null;
      window.removeEventListener("blur", interrupt);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", motionChange);
      observer.disconnect();
      cancelAnimationFrame(raf);
      audio.dispose();
      modal.close();
    };
  }, [cut, chapters, soundtrack, duration, players, volume, feel, venue, loadBacking]);

  const section = chapterAt(song, local);
  const elapsed = formatTime(time / speed);
  const total = formatTime(duration / speed);
  const toggleLabel = playing || phase === "loading" ? "Pause replay" : phase === "ended" ? "Play replay again"
    : phase === "error" ? "Retry replay" : "Resume replay";
  return (
    <dialog ref={dialog} className="replay-viewer" aria-label="Concert replay" data-idle={idle && playing}
      data-film={!!film} data-chapter={index + 1} data-break={!!bridge}
      data-opening={!!film && time - chapter.start < 3}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onPointerEnter={reveal} onPointerMove={reveal} onFocus={reveal}
      onKeyDown={e => {
        reveal();
        if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") e.preventDefault();
        if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement) return;
        if (e.code === "KeyC" && hasCrowd) {
          e.preventDefault();
          if (!e.repeat) switchCamera();
        } else if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          if (!e.repeat) transport.current?.toggle();
        } else if (!(e.target instanceof HTMLInputElement) && (e.code === "ArrowLeft" || e.code === "ArrowRight")) {
          e.preventDefault();
          transport.current?.seek(time + (e.code === "ArrowLeft" ? -5 : 5) * speed);
        }
      }}>
      <canvas ref={canvas} className="replay-canvas" aria-label={`Performance of ${song.name} at ${venue.name}`}
        onClick={() => { reveal(); transport.current?.toggle(); }} />
      {film && (bridge || phase === "ended") && <Intertitle film={film} chapter={chapter} bridge={bridge} />}
      <header className="replay-slate">
        <div>
          <span><Film size={15} aria-hidden="true" />{film ? "Full concert" : "Concert replay"} <b>/</b> {venue.name}</span>
          <h2>{song.name}</h2>
        </div>
        <div className="replay-views">
          {feel.tour !== false && <BandCamera replay view={bandView} crowd={crowdView} onChange={selectLens} />}
          {hasCrowd && <button type="button" aria-pressed={crowdView} title="Toggle crowd view (C)" aria-keyshortcuts="C"
            onClick={switchCamera}>
            <Camera size={18} aria-hidden="true" />Crowd view <kbd aria-hidden="true">C</kbd>
          </button>}
          <button type="button" aria-label="Jump to finale" title="Play the end of this song"
            onClick={() => transport.current?.seek(chapter.start + finaleLeadIn(song) / chapter.rate, true)}>
            <Sparkles size={18} aria-hidden="true" />Finale
          </button>
          <button type="button" aria-label="Close replay" title="Close replay (Esc)" aria-keyshortcuts="Escape" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </header>
      <footer className="replay-deck">
        {film ? <nav className="replay-chapters" aria-label="Concert setlist">
          {chapters.map(c => <button key={c.index} type="button" aria-current={c.index === index ? "step" : undefined}
            aria-label={`Jump to ${c.song.name}`} title={`${c.song.name} · ${formatTime(c.start)}`}
            onClick={() => transport.current?.seek(c.start, phase !== "paused")}>
            <b>{c.song.id === LIVE_ID ? "ENCORE" : String(c.index + 1).padStart(2, "0")}</b>
            <span>{c.song.name}</span>
          </button>)}
        </nav> : <div className="replay-caption">
          <strong>{phase === "ended" ? "Set complete" : section || "Full set"}</strong>
          <span>{players.filter(p => p.enabled).map(p => p.label).join(" + ")} · {Math.round(take.speed * 100)}% tempo
            {song.tempoMap && song.tempoMap.length > 1 && ` · ${Math.round(tempoAt(song, local) * take.speed)} BPM`}</span>
        </div>}
        {error && <p role="alert">{error}{film && " Press play to retry or choose another song."}</p>}
        <div className="replay-track">
          <div aria-hidden="true" className="replay-activity">
            {bars.map((n, i) => <i key={i} data-played={i / bars.length <= time / duration} style={{ height: n }} />)}
            {chapters.slice(1).map(c => <span key={c.index} className="replay-cut" style={{ left: `${100 * c.start / duration}%` }} />)}
          </div>
          <i aria-hidden="true" className="replay-mark" style={{ left: `${highlight / duration * 100}%` }} />
          {solos.map(start => <i key={start} className="replay-solo-mark" aria-hidden="true"
            style={{ left: `${start / duration * 100}%` }} />)}
          {responses.map(cue => <i key={cue.contact} aria-hidden="true" className="replay-clap-mark"
            style={{ left: `${cue.contact / duration * 100}%` }} />)}
          <input type="range" min={0} max={duration} step="any" value={time} aria-label="Replay position"
            aria-valuetext={`${elapsed} of ${total}`}
            onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); transport.current?.scrub(true); }}
            onLostPointerCapture={() => transport.current?.scrub(false)}
            onChange={event => transport.current?.seek(event.currentTarget.valueAsNumber)} />
        </div>
        <div className="replay-buttons">
          <button type="button" className="replay-toggle" aria-label={toggleLabel} title={toggleLabel} onClick={() => transport.current?.toggle()}>
            {playing || phase === "loading"
              ? <Pause size={18} aria-hidden="true" fill="currentColor" />
              : <Play size={18} aria-hidden="true" fill="currentColor" />}
          </button>
          <button type="button" title="Restart replay" aria-label="Restart replay" onClick={() => transport.current?.seek(0, true)}>
            <RotateCcw size={20} aria-hidden="true" />
          </button>
          <button type="button" aria-label={muted ? "Unmute replay" : "Mute replay"} title={muted ? "Unmute" : "Mute"}
            onClick={() => transport.current?.mute(!muted)}>
            {muted ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
          </button>
          <span className="replay-clock">{elapsed} <b>/</b> {total}</span>
          <span className="replay-state" role="status">{phase === "loading" ? "Loading…" : phase === "paused" ? "Paused"
            : film && playing ? bridge ? "Between songs" : section : ""}</span>
          {nextSolo !== undefined && <button type="button" className="replay-highlight replay-solo" aria-label="Jump to solo"
            onClick={() => transport.current?.seek(nextSolo, true)}>
            <Star size={16} aria-hidden="true" />Solo <span>{formatTime(nextSolo / speed)}</span>
          </button>}
          {response && <button type="button" className="replay-highlight replay-crowd" aria-label="Jump to crowd response"
            onClick={() => transport.current?.seek(response.start, true)}>
            <Users size={16} aria-hidden="true" />Crowd response <span>{formatTime(response.contact / speed)}</span>
          </button>}
          <button type="button" className="replay-highlight" aria-label="Jump to highlight"
            onClick={() => transport.current?.seek(highlight, phase === "ended" || playing)}>
            <Star size={16} aria-hidden="true" fill="currentColor" />Jump to highlight <span>{formatTime(highlight / speed)}</span>
          </button>
        </div>
      </footer>
    </dialog>
  );
}

function Intertitle({ film, chapter, bridge }: {
  film: ConcertFilmData;
  chapter: CutChapter;
  bridge: ReturnType<typeof cutAt>["bridge"];
}) {
  // Don't flash a slate when the player jumped straight to the next downbeat.
  if (bridge && bridge.duration < 1.5) return null;
  const completed = film.results.slice(0, chapter.index + 1);
  const next = film.chapters[chapter.index + 1];
  const energy = bridge?.energy ?? completed.at(-1)!.energy;
  if (bridge) completed[chapter.index] = { ...completed[chapter.index], energy };
  const lines = !bridge || bridge.duration >= 3 ? stageBanter(film.bill, completed) : [];
  const total = completed.reduce((score, result) => score + result.score, 0);
  return (
    <section className="replay-intertitle" aria-label={bridge ? "Between songs" : "Final bow"}>
      <div>
        <div className="replay-cue">
          <span>{!next ? "Final bow" : next.song.id === LIVE_ID ? "Stadium encore" : "Up next"}</span>
          <div>
            {bridge && chapter.interval?.taps.map((_, i) =>
              <i key={i} data-lit={bridge.taps > i} aria-hidden="true" />)}
            <span>Crowd {Math.round(energy * 100)}%</span>
          </div>
        </div>
        <h3>{next ? next.song.name : `${total.toLocaleString()} points`}</h3>
        {lines.map(({ id, line }) => <p key={id}><strong>{MEMBERS[id].name}</strong>{line}</p>)}
      </div>
    </section>
  );
}
