import { useEffect, useState, type RefObject } from "react";
import { Gamepad2 } from "lucide-react";
import { PAD_LABELS, type PadAssignment, type PadRoute } from "@/lib/midi-stage/gamepad";
import type { Player } from "@/lib/midi-stage/types";
import type { useGamepad } from "./use-gamepad";
import "./gamepad-check.css";

type Device = ReturnType<typeof useGamepad>;

function PadDiagram({ pressed, labels }: { pressed: RefObject<number>; labels: readonly string[] }) {
  const [mask, setMask] = useState(0);
  useEffect(() => {
    let frame = 0, last = -1;
    function paint() {
      if (last !== pressed.current) setMask(last = pressed.current);
      frame = requestAnimationFrame(paint);
    }
    paint();
    return () => cancelAnimationFrame(frame);
  }, [pressed]);

  function key(i: number, x: number, y: number, width = 24, height = 24, label = labels[i]) {
    return (
      <g key={i} transform={`translate(${x} ${y})`} data-pressed={!!(mask & (1 << i))}>
        <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={i < 4 || i === 10 || i === 11 ? width / 2 : 5} />
        <text textAnchor="middle" y="4">{label}</text>
      </g>
    );
  }
  return (
    <svg className="pad-diagram" viewBox="0 0 300 198" aria-hidden="true" focusable="false">
      <path d="M77 36C41 36 27 49 18 87L5 154C0 190 26 206 50 179L81 146Q150 138 219 146L250 179C274 206 300 190 295 154L282 87C273 49 259 36 223 36Z" />
      {key(6, 62, 13, 42, 22)}{key(7, 238, 13, 42, 22)}
      {key(4, 62, 38, 60, 21)}{key(5, 238, 38, 60, 21)}
      {key(12, 62, 64)}{key(13, 62, 116)}{key(14, 36, 90)}{key(15, 88, 90)}
      {key(0, 238, 116)}{key(1, 264, 90)}{key(2, 212, 90)}{key(3, 238, 64)}
      {key(8, 129, 72, 36, 20, "−")}{key(9, 171, 72, 36, 20, "≡")}
      {key(10, 113, 119, 34, 34)}{key(11, 187, 119, 34, 34)}
    </svg>
  );
}

export function GamepadCheck({ device, players, assignment, lanes, locked, strings }: {
  device: Device;
  players: Player[];
  assignment?: PadAssignment;
  lanes: string[];
  locked: boolean;
  strings: boolean;
}) {
  const { settings, status, change, unsaved, pressed } = device;
  const labels = PAD_LABELS[settings.layout];
  const ready = status === "ready";
  const chosen = players.find(p => p.id === assignment?.id);
  const off = settings.route === "off";
  const missing = !off && settings.route !== "auto" && !chosen;
  return (
    <section className="pad-check" aria-labelledby="pad-title">
      <div className="pad-heading">
        <Gamepad2 size={22} aria-hidden />
        <div>
          <h3 id="pad-title">Gamepad</h3>
          <p role="status">{status === "unavailable" ? "Gamepad input is unavailable in this browser."
            : status === "unsupported" ? "Use a controller with a standard button layout."
            : !ready ? "Connect a standard controller and press a face button to wake it."
            : off ? "Connected · Gamepad controls are off."
            : chosen ? `Connected · Playing ${chosen.label}`
            : missing ? "That part is unavailable. Choose Auto or enable the part in your lineup."
            : "This guitar part requires MIDI pitch input."}</p>
        </div>
      </div>
      {ready && <div className="pad-setup">
        <PadDiagram pressed={pressed} labels={labels} />
        <div>
          <div className="pad-choices">
            <label>Gamepad part
              <select value={settings.route} disabled={locked}
                onChange={event => change({ ...settings, route: event.target.value as PadRoute })}>
                <option value="auto">Auto{settings.route === "auto" && chosen ? ` · ${chosen.label}` : ""}</option>
                {missing && <option value={settings.route} disabled>Unavailable part</option>}
                {players.filter(p => !strings || p.id !== "guitar").map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                <option value="off">Off</option>
              </select>
            </label>
            <label>Button labels
              <select value={settings.layout} onChange={e => change({ ...settings, layout: e.target.value === "symbols" ? "symbols" : "letters" })}>
                <option value="letters">A B X Y</option>
                <option value="symbols">× ○ □ △</option>
              </select>
            </label>
          </div>
          {assignment && <>
            <div className="pad-keymap" aria-label="Buttons from left to right">
              {lanes.map((name, index) => <span key={index}><kbd>{assignment.labels[index]}</kbd>{name}</span>)}
            </div>
            <p>{assignment.guitar ? "Hold frets and strum with ↑ or ↓. " : ""}
              {labels[9]} starts or pauses a set. {labels[8]} activates Overdrive. Press L3 or R3 to change songs before a set.
              During play, R3 spends 30% charge to take a solo.</p>
            {lanes.length > 8 && <p>Use the keyboard or MIDI for chords that need opposite D-pad buttons.</p>}
          </>}
          {locked && <p>Reset the set to change parts.</p>}
          {unsaved && <p role="status">Gamepad settings are available for this visit only.</p>}
        </div>
      </div>}
    </section>
  );
}
