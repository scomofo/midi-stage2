import { useLayoutEffect, useState, type RefObject } from "react";
import { knockBuffer } from "@/lib/midi-stage/door-knock";

export type KnockInput = RefObject<((velocity: number) => void) | null>;

// A four-hit exchange, separate from both the scoring engine and the replay.
// Keep the exact intervals until the answer, then forget the whole phrase.
export function KnockPad({ input, room, volume, connected }: {
  input: KnockInput; room: string; volume: number; connected: boolean;
}) {
  const [step, setStep] = useState(0);
  const [silent, setSilent] = useState(!volume);
  useLayoutEffect(() => {
    let context: AudioContext | undefined;
    let call: AudioBuffer | undefined, reply: AudioBuffer | undefined;
    const taps: { time: number; strength: number }[] = [];
    const timers: number[] = [];
    let muted = !volume;
    function reset() {
      timers.forEach(timer => clearTimeout(timer));
      timers.length = taps.length = 0;
      setStep(0);
    }
    function stop() {
      reset();
      if (context) void context.close().catch(() => {});
      context = call = reply = undefined;
    }
    function play(strength: number, delay = 0, origin?: number) {
      if (muted) return;
      try {
        if (!context) {
          context = new AudioContext({ latencyHint: "interactive" });
          call = knockBuffer(context, room, false);
          reply = knockBuffer(context, room, true);
        }
        if (context.state === "suspended") void context.resume().catch(() => setSilent(true));
        const hit = context.createBufferSource();
        hit.buffer = (delay ? reply : call)!;
        const gain = context.createGain();
        gain.gain.value = volume * strength;
        hit.connect(gain).connect(context.destination);
        hit.start((origin ?? context.currentTime) + delay / 1000);
      } catch {
        muted = true;
        setSilent(true);
      }
    }
    input.current = velocity => {
      const time = performance.now();
      // An incoming MIDI chord or key bounce is a single knock.
      if (taps.length === 4 || time - (taps.at(-1)?.time ?? -Infinity) < 60) return;
      timers.forEach(timer => clearTimeout(timer));
      timers.length = 0;
      const strength = 0.36 + 0.64 * velocity / 127;
      taps.push({ time, strength });
      play(strength);
      setStep(taps.length);
      if (taps.length < 4) {
        timers.push(window.setTimeout(reset, 2600));
        return;
      }
      const first = taps[0].time;
      // Schedule the entire reply against one audio quantum, even if
      // creating the four source nodes spans several render callbacks.
      const origin = context?.currentTime;
      taps.forEach((tap, i) => {
        const delay = 450 + tap.time - first;
        play(tap.strength, delay, origin);
        timers.push(window.setTimeout(() => setStep(5 + i), delay));
      });
      timers.push(window.setTimeout(reset, 1100 + time - first));
    };
    const key = (event: KeyboardEvent) => {
      if (event.code !== "KeyA" || event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      if (!event.repeat) input.current?.(112);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("blur", stop);
    return () => {
      input.current = null;
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", stop);
      stop();
    };
  }, [input, room, volume]);

  const responding = step > 4;
  const count = responding ? step - 4 : step;
  return (
    <button type="button" className="knock-pad" data-step={step} aria-label="Knock four times" aria-keyshortcuts="A"
      aria-disabled={step >= 4} onClick={() => input.current?.(112)}>
      <kbd>A</kbd>
      <span>
        <strong>{responding ? "The room answers" : "Knock four times"}</strong>
        <small>{silent ? "Sound off" : connected ? "Tap here, A or MIDI" : "Tap here or press A"}</small>
      </span>
      <span className="knock-meter" aria-hidden="true" data-reply={responding}>
        {[1, 2, 3, 4].map(i => <i key={i} data-lit={count >= i} />)}
      </span>
      <span className="sr-only" role="status">{step ? (responding ? "Reply" : "Knock") + " " + count + " of 4" : ""}</span>
    </button>
  );
}
