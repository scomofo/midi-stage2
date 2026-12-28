import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Check, ChevronDown, Timer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AudioEngine } from "@/lib/midi-stage/audio";
import { TapClock, type InputTime } from "@/lib/midi-stage/input-clock";
import {
  analyzeTaps, BEAT_SECONDS, COUNT_IN, KEYBOARD_ID, GAMEPAD_ID, MAX_OFFSET_MS, midiProfileId, TAP_COUNT,
  type InputOffsets, type TapAnalysis, type TimedTap,
} from "@/lib/midi-stage/input-calibration";
import type { MidiInputInfo } from "./use-stage-midi";
import "./input-timing.css";

export type TimingCapture = {
  profile: string;
  poll?: () => void;
  tap: (id: string, event?: InputTime) => void;
  cancel: () => void;
};

type Props = {
  gamepad?: boolean;
  inputs: MidiInputInfo[];
  audio: AudioEngine;
  capture: RefObject<TimingCapture | null>;
  offsets: InputOffsets;
  onApply: (id: string, ms: number) => boolean;
  muted: boolean;
  unavailable: boolean;
};

function signed(ms: number) {
  return `${ms > 0 ? "+" : ""}${ms} ms`;
}

function observed(ms?: number) {
  return ms === undefined ? "—" : ms < 1 ? "<1 ms" : `${Math.round(ms)} ms`;
}

function TimingReadout({ gamepad, analysis }: { gamepad: boolean; analysis: TapAnalysis | null }) {
  const delivery = analysis?.delivery;
  const label = gamepad ? "Gamepad poll interval" : "Browser event delay";
  const detail = gamepad
    ? "Time between gamepad checks when Studio detects each press."
    : "Time from each browser event’s timestamp until Studio reads it.";
  return (
    <div className="timing-readout" role="group" aria-label={label}>
      <div>
        <strong>{label}</strong>
        <p>{analysis?.count && !delivery ? "No usable browser timestamps for these taps." : detail} Hardware latency is unknown.</p>
      </div>
      <dl>
        <div><dt>Median</dt><dd>{observed(delivery?.medianMs)}</dd></div>
        <div><dt>Peak</dt><dd>{observed(delivery?.peakMs)}</dd></div>
        <div><dt>Measured</dt><dd>{analysis?.count ? `${delivery?.count ?? 0}/${analysis.count}` : "—"}</dd></div>
      </dl>
    </div>
  );
}

function summary(result: TapAnalysis, saved: number) {
  if (result.reason === "few") return `Heard ${result.count} of ${TAP_COUNT} taps. Try again with at least six.`;
  if (result.reason === "unstable") return "The taps varied too much. Try again with a steady pulse.";
  if (result.reason === "range") return "The delay is outside the adjustment range. Try wired audio and repeat.";
  const ms = result.offsetMs!;
  const timing = ms === 0 ? "Your taps are centred on the click." :
    `Your taps landed ${Math.abs(ms)} ms ${ms > 0 ? "late" : "early"}.`;
  if (ms === saved) return `${timing} Your current setting matches.`;
  return `${timing} Apply ${signed(ms)} to compensate.`;
}

function TimingTest({ audio, capture, muted, profile, saved, onApply }: Pick<Props, "audio" | "capture" | "muted" | "onApply"> & {
  profile: string;
  saved: number;
}) {
  const [draft, setDraft] = useState(String(saved));
  const [message, setMessage] = useState("");
  const [beat, setBeat] = useState<number | null>(null);
  const [analysis, setAnalysis] = useState<TapAnalysis | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  const running = beat !== null;
  const result = running ? null : analysis;
  const keyboard = profile === KEYBOARD_ID;
  const gamepad = profile === GAMEPAD_ID;
  const value = Number(draft);
  const valid = draft !== "" && Number.isInteger(value) && Math.abs(value) <= MAX_OFFSET_MS;

  useLayoutEffect(() => () => capture.current?.cancel(), [capture]);
  useLayoutEffect(() => {
    if (muted) capture.current?.cancel();
  }, [muted, capture]);

  async function start() {
    if (capture.current || muted) return;
    const taps: TimedTap[] = [];
    const clock = new TapClock();
    const voices: { stop: () => void }[] = [];
    let frame = 0;
    let firstBeat = Infinity;

    // A cancelled audio permission/resume request must never start a late
    // click track over a song or a second attempt.
    function stop() {
      if (capture.current !== test) return;
      capture.current = null;
      cancelAnimationFrame(frame);
      for (const voice of voices) voice.stop();
      setBeat(null);
    }
    function cancel() {
      stop();
      setAnalysis(null);
      setMessage("Timing test cancelled. Your setting is unchanged.");
    }
    const test: TimingCapture = {
      profile,
      poll: gamepad ? () => clock.poll() : undefined,
      cancel,
      tap(id, event) {
        if (id !== profile || !Number.isFinite(firstBeat)) return;
        const reading = clock.read(event);
        if (!reading) return;
        const time = audio.contextAt(reading.stamp);
        if (time < firstBeat - BEAT_SECONDS / 2 || taps.length >= 128) return;
        taps.push({ time, gapMs: reading.gapMs });
        setAnalysis(analyzeTaps(firstBeat, taps));
      },
    };
    capture.current = test;
    setBeat(-COUNT_IN - 1);
    setAnalysis(null);
    setMessage("");
    setDraft(String(saved));
    surface.current?.focus({ preventScroll: true });
    surface.current?.scrollIntoView({ block: "nearest" });

    function update() {
      if (capture.current !== test) return;
      if (audio.ctx?.state !== "running") {
        cancel();
        return;
      }
      const phase = (audio.contextAt() - firstBeat) / BEAT_SECONDS;
      if (phase >= TAP_COUNT - 0.5) {
        stop();
        const result = analyzeTaps(firstBeat, taps);
        setAnalysis(result);
        setMessage(summary(result, saved));
        if (result.offsetMs !== null) setDraft(String(result.offsetMs));
        return;
      }
      setBeat(Math.max(-COUNT_IN - 1, Math.floor(phase)));
      frame = requestAnimationFrame(update);
    }

    try {
      await audio.init();
      if (capture.current !== test) return;
      firstBeat = audio.ctx!.currentTime + 0.25 + COUNT_IN * BEAT_SECONDS;
      // Schedule against Web Audio once. Animation frames only paint progress.
      for (let i = -COUNT_IN; i < TAP_COUNT; i++) {
        const voice = audio.click(firstBeat + i * BEAT_SECONDS, i === 0 || i === 4);
        if (voice) voices.push(voice);
      }
      update();
    } catch {
      if (capture.current !== test) return;
      stop();
      setMessage("Audio couldn’t start. Enable sound and try again.");
    }
  }

  function apply(ms: number) {
    if (running || !Number.isInteger(ms) || Math.abs(ms) > MAX_OFFSET_MS) return;
    const persisted = onApply(profile, ms);
    setDraft(String(ms));
    setAnalysis(null);
    setMessage(`${ms ? `Applied ${signed(ms)}` : "Timing reset"}${persisted ? " in this browser." : " for this visit only. Browser storage is unavailable."}`);
  }

  return (
    <div className="timing-test" ref={surface} tabIndex={-1} role="group" aria-label="Timing test">
      <div className="timing-monitor">
        <div className="timing-monitor-top">
          <strong>{result ? "Tap offsets · ms" : beat === null ? "Timing check" : beat < -COUNT_IN ? "Get ready" :
            beat < 0 ? `Listen · ${-beat}` : `Tap · ${beat + 1} of ${TAP_COUNT}`}</strong>
          <span>{analysis ? `${analysis.count}/${TAP_COUNT} taps` : "100 BPM"}</span>
        </div>
        {result ? <p>Each tap compared with the click. Minus means early, plus means late.</p>
          : <p>Listen for four clicks. Then {keyboard ? <>press <kbd>Space</kbd></> : gamepad ? "tap the bottom face button" : "play any one MIDI note"} on each of the next eight.</p>}
        <div className="timing-beats" data-result={!!result} role="list" aria-label="Tap offsets in milliseconds" aria-hidden={!result}>
          {Array.from({ length: TAP_COUNT }, (_, i) => {
            const ms = analysis?.samples[i];
            const missed = ms == null && (beat === null ? !!analysis : beat > i);
            return (
              <span key={i} role="listitem" data-current={beat === i} data-hit={ms != null} data-missed={missed}>
                {result && <span className="sr-only">Beat {i + 1} </span>}
                {ms == null ? missed ? "–" : i + 1 : result ? `${ms > 0 ? "+" : ""}${ms}` : <Check size={15} />}
                {result && missed && <span className="sr-only">missed</span>}
              </span>
            );
          })}
        </div>
        {running
          ? <Button type="button" variant="secondary" onClick={() => capture.current?.cancel()}>Cancel test</Button>
          : <Button type="button" disabled={muted} onClick={() => void start()}>Start timing test</Button>}
        {muted && <p>Raise the master volume to hear the clicks.</p>}
      </div>
      <div className="timing-adjust">
        <div className="timing-monitor-top">
          <label htmlFor="timing-offset">Timing offset</label>
          <span>Active {signed(saved)}</span>
        </div>
        <p>Use a positive value for late taps and a negative value for early taps. Only scoring changes.</p>
        <div className="timing-controls">
          <input id="timing-offset" type="number" step={1} min={-MAX_OFFSET_MS} max={MAX_OFFSET_MS}
            aria-label="Timing offset in milliseconds" disabled={running} value={draft} aria-invalid={!valid}
            onChange={(e) => { setDraft(e.target.value); setMessage(""); setAnalysis(null); }} />
          <span>ms</span>
          <Button type="button" disabled={!valid || running || value === saved} onClick={() => apply(value)}>Apply timing</Button>
          <Button type="button" variant="ghost" disabled={running || (!saved && draft === "0")} onClick={() => apply(0)}>
            <RotateCcw size={14} aria-hidden="true" />Reset timing
          </Button>
        </div>
        <p className="timing-feedback" role="status">
          {!valid ? `Use a whole number from −${MAX_OFFSET_MS} to +${MAX_OFFSET_MS} ms.`
            : message || (running ? "Follow the sound. Your score won’t change."
              : "This estimates your timing with this setup. Test again if you change speakers or headphones.")}
        </p>
      </div>
      <TimingReadout gamepad={gamepad} analysis={analysis} />
    </div>
  );
}

export function InputTiming({ inputs, audio, capture, offsets, onApply, muted, unavailable, gamepad }: Props) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(KEYBOARD_ID);
  const connected = selected === KEYBOARD_ID || (selected === GAMEPAD_ID && gamepad) || inputs.some((input) => midiProfileId(input.id) === selected);
  const active = [KEYBOARD_ID, ...(gamepad ? [GAMEPAD_ID] : []), ...inputs.map((input) => midiProfileId(input.id))].filter((id) => offsets[id]).length;
  return (
    <section className="input-timing" aria-label="Input timing">
      <div className="timing-header">
        <Timer size={18} aria-hidden="true" />
        <div>
          <h3>Input timing</h3>
          <p>{active ? `${active} timing ${active === 1 ? "adjustment" : "adjustments"} active` : "Check your input timing against a click."}</p>
        </div>
        <Button type="button" aria-expanded={open && !unavailable} aria-controls="timing-editor" variant="secondary"
          disabled={unavailable} onClick={() => setOpen(!open)}>
          Calibrate timing <ChevronDown size={15} aria-hidden="true" />
        </Button>
      </div>
      <div id="timing-editor" hidden={!open}>
        {open && !unavailable && (
          <>
            <label className="timing-source">
              Timing input
              <select value={selected} onChange={(e) => setSelected(e.target.value)}>
                <option value={KEYBOARD_ID}>Computer keyboard</option>
                {gamepad && <option value={GAMEPAD_ID}>Gamepad</option>}
                {!connected && <option value={selected}>{selected === GAMEPAD_ID ? "Gamepad unavailable" : "Disconnected MIDI device"}</option>}
                {inputs.map(({ id, name, manufacturer }) => (
                  <option key={id} value={midiProfileId(id)}>{name}{manufacturer ? ` · ${manufacturer}` : ""}</option>
                ))}
              </select>
            </label>
            {connected ? <TimingTest key={selected} profile={selected} saved={offsets[selected] ?? 0}
              audio={audio} capture={capture} muted={muted} onApply={onApply} />
              : <p role="status">{selected === GAMEPAD_ID ? "Gamepad unavailable." : "MIDI disconnected."} Reconnect this device or select another input.</p>}
          </>
        )}
      </div>
    </section>
  );
}
