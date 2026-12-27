import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { AudioEngine } from "@/lib/midi-stage/audio";
import { INTERVAL_SECONDS, rallyEnergy, type ConcertBreak, type Performance } from "@/lib/midi-stage/live-performance";
import type { LiveBill, LiveTrack } from "@/lib/midi-stage/live-set";
import { LiveSetCard } from "./live-set-card";
import "./live-break.css";

type Props = {
  show: Performance;
  audio: AudioEngine;
  input: RefObject<((velocity: number) => void) | null>;
  speed: number;
  difficulty: string;
  lineup: string;
  choices: LiveTrack[];
  standard?: LiveBill;
  onEdit: (bill: LiveBill) => void;
  onWatch?: () => void;
  filmWarning?: string;
  onNext: (interval?: ConcertBreak) => void;
  onLeave: () => void;
  saveFailed: boolean;
};

// The handoff has its own clock. It owns input only while the last chart is
// stopped and hands it back before the next four-beat count-in.
export function LiveBreak({ show, audio, input, speed, difficulty, lineup, onNext, onLeave, saveFailed,
  choices, standard, onEdit, onWatch, filmWarning }: Props) {
  const { phase, bill, results, error } = show;
  const bridge = phase === "break" && !error;
  const modal = useRef<HTMLDialogElement>(null);
  const clock = useRef({ left: INTERVAL_SECONDS * 1000, deadline: 0, paused: false, done: false });
  const [paused, setPaused] = useState(false);
  const [remaining, setRemaining] = useState(INTERVAL_SECONDS);
  const rally = useRef<ConcertBreak["taps"]>([]);
  const [taps, setTaps] = useState(0);

  // Record on the intermission clock so a paused break doesn't leave a
  // long silence in the film. A slow frame at zero can't extend the break.
  const elapsed = (now: number) => {
    const c = clock.current;
    const remaining = c.paused ? c.left : c.deadline - now;
    return Math.max(0, INTERVAL_SECONDS - Math.max(0, remaining) / 1000);
  };

  const pause = useCallback(() => {
    const c = clock.current;
    if (c.done || c.paused) return;
    audio.stop();
    if (!bridge) return;
    c.left = Math.max(0, c.deadline - performance.now());
    c.paused = true;
    setPaused(true);
  }, [audio, bridge]);
  function toggle() {
    const c = clock.current;
    if (!c.paused) return pause();
    c.deadline = performance.now() + c.left;
    c.paused = false;
    setPaused(false);
  }
  const next = useCallback(() => {
    if (clock.current.done) return;
    clock.current.done = true;
    onNext(bridge ? {
      duration: elapsed(performance.now()), energy: results[results.length - 1].energy, taps: rally.current,
    } : undefined);
  }, [onNext, bridge, results]);
  const stomp = useCallback((velocity: number) => {
    const time = elapsed(performance.now());
    const call = rally.current;
    // One chord is one tap. Ignore automatic key repeats and held pedals.
    if (!bridge || clock.current.paused || clock.current.done || time - (call.at(-1)?.time ?? -1) < .085 || call.length >= 4) return;
    call.push({ time, velocity });
    setTaps(call.length);
    audio.crowdStomp(bill.venueId, velocity);
    if (call.length === 4) audio.crowdCheer(1.35, .95);
  }, [bridge, audio, bill]);

  useLayoutEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-live-primary]")?.focus({ preventScroll: true });
    input.current = stomp;
    const c = clock.current;
    c.deadline = performance.now() + c.left;
    const visibility = () => { if (document.hidden) pause(); };
    visibility();
    const timer = bridge ? window.setInterval(() => {
      if (c.paused || c.done) return;
      if (document.hidden) return pause();
      const seconds = (c.deadline - performance.now()) / 1000;
      if (seconds <= 0) next();
      else setRemaining(Math.ceil(seconds));
    }, 80) : undefined;
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", visibility);
      input.current = null;
      dialog.close();
    };
  }, [input, pause, bridge, stomp, next]);

  const display = results.map((result, i) => i === results.length - 1 && taps
    ? { ...result, energy: rallyEnergy(result.energy, taps) } : result);
  return (
    <dialog ref={modal} className="live-break" aria-label="Live concert" onCancel={e => {
      e.preventDefault();
      if (bridge) toggle();
      else onLeave();
    }} onKeyDown={e => {
      if (bridge && e.code === "KeyA" && !e.altKey && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (!e.repeat) stomp(112);
      }
    }}>
      <LiveSetCard bill={bill} results={display} remaining={remaining} paused={paused} speed={speed}
        choices={choices} standard={standard} onEdit={onEdit} onWatch={onWatch}
        difficulty={difficulty} lineup={lineup} countIn={4} onPause={toggle} onLeave={onLeave}
        onSkip={next} onAgain={next} onRally={() => stomp(112)} rallies={taps} error={error} />
      {saveFailed && <p role="status">Career progress is available for this visit only.</p>}
      {filmWarning && <p role="status">{filmWarning}</p>}
    </dialog>
  );
}
