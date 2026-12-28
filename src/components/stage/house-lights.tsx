import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  AudioLines,
  Film,
  Pause,
  Piano,
  Play,
  RotateCcw,
  SkipForward,
  Upload,
  Volume2,
} from "lucide-react";
import { getPerformerAtlas } from "@/lib/midi-stage/performer-assets";
import { useStageMidi } from "./use-stage-midi";
import { useGamepad } from "./use-gamepad";
import { OpeningTitle } from "./opening-title";
import { MENU, PAD_LABELS } from "@/lib/midi-stage/gamepad";
import { HouseSession, openingFrame, type HouseFrame } from "@/lib/midi-stage/house-session";
import type { InputTime } from "@/lib/midi-stage/input-clock";
import { rememberHouseTake } from "@/lib/midi-stage/house-encore";
import {
  BREAK,
  CADENCE,
  EIGHTH,
  TOTAL_STEPS,
  ANSWER,
  HOUSE_RIFF,
  type Riff,
  WARM_UP,
  WRITE,
  canPlay,
  displayRiff,
  midiKey,
  newTake,
  replay,
  type HouseKey,
} from "@/lib/midi-stage/house-lights";
import "./house-lights.css";

const Sleeve = memo(function Sleeve({ feature }: { feature: string }) {
  return (
    <div className="art">
      <svg
        aria-hidden="true"
        className="sleeve"
        viewBox="0 0 540 560"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern
            id="hl-stripe"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(30)"
          >
            <rect width="14" height="28" fill="#ffc344" />
          </pattern>
          <radialGradient id="hl-vinyl">
            <stop offset=".2" stopColor="#151424" />
            <stop offset=".68" stopColor="#1b1c32" />
            <stop offset=".87" stopColor="#141620" />
            <stop offset="1" stopColor="#111321" />
          </radialGradient>
          <pattern
            id="hl-dots"
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(35)"
          >
            <circle cx="2" cy="2" r="1.5" fill="#171429" />
          </pattern>
          <path id="hl-flare" d="M0 -27Q1 -2 19 0Q1 2 0 27Q-1 2 -19 0Q-1 -2 0 -27" />
          <path id="hl-arc" d="M 242 402 A63 63 0 1 1 368 402 A63 63 0 1 1 242 402" />
        </defs>
        <path d="M-60 315L620 139V660H-60Z" fill="url(#hl-stripe)" />
        <path d="M-80 570L540 160V660H-80Z" fill="#3729a8" />
        <path d="M273 562H-20V472L544 160V562" fill="url(#hl-dots)" opacity=".32" />
        <g transform="rotate(-6 305 402)">
          <circle cx="305" cy="408" r="234" fill="#141327" />
          <circle cx="305" cy="402" r="234" fill="#f9e9c5" />
          <circle cx="305" cy="402" r="232" fill="url(#hl-vinyl)" />
          {Array.from({ length: 33 }, (_, i) => (
            <circle
              key={i}
              cx="305"
              cy="402"
              r={98 + i * 3.85}
              stroke="#636378"
              fill="none"
              opacity={i % 6 ? ".29" : ".55"}
              strokeWidth={i % 6 ? 0.65 : 1.5}
            />
          ))}
          <path
            d="M305 402L101 315A221 221 0 0 1 158 235ZM305 402L509 489A221 221 0 0 1 452 569Z"
            fill="#9c9fec"
            opacity=".1"
          />
          <path
            d="M305 402L135 257A224 224 0 0 1 143 248ZM305 402L475 547A224 224 0 0 1 467 556Z"
            fill="#e7e2ff"
            opacity=".1"
          />
          <circle cx="305" cy="402" r="90" fill="#fc563d" stroke="#ead29c" strokeWidth="1.5" />
          <circle cx="305" cy="402" r="77" fill="none" stroke="#161424" strokeWidth="1.1" />
          <g className="spin">
            <text fontFamily="var(--font-mono)" fontSize="11" letterSpacing="2.7px" fill="#131825">
              <textPath href="#hl-arc">HOUSE LIGHTS • SIDE A • HOUSE LIGHTS • SIDE A • </textPath>
            </text>
            <path
              d="M305 350L316 385L352 372L329 402L352 432L316 419L305 454L294 419L258 432L281 402L258 372L294 385Z"
              fill="#ffce42"
            />
          </g>
          <circle cx="305" cy="402" r="8" fill="#121521" />
        </g>
        <g fill="#fff1c8">
          <use href="#hl-flare" transform="translate(455 225) rotate(16) scale(1.28)" />
          <use href="#hl-flare" transform="translate(486 209) rotate(16) scale(.6)" />
          <use href="#hl-flare" transform="translate(128 309) rotate(16) scale(.7)" />
        </g>
        <g transform="translate(86 425) rotate(-12)">
          <circle cy="35" r="49" fill="#101124" />
          <circle cy="30" r="48" fill="#98f2cf" />
          <circle cy="30" r="43" stroke="#151725" fill="none" strokeWidth="1.2" />
          <text
            y="32"
            fontFamily="var(--font-sleeve)"
            fontWeight="800"
            fontSize="33"
            textAnchor="middle"
          >
            12
          </text>
          <text
            y="51"
            fontFamily="var(--font-mono)"
            fontSize="14"
            letterSpacing="2"
            textAnchor="middle"
          >
            BARS
          </text>
        </g>
      </svg>
      <h1>
        HOUSE
        <br />
        LIGHTS
      </h1>
      <div className="hl-artists" data-feature={feature} aria-hidden="true" />
    </div>
  );
});

const SHORTCUTS = ["rest", "A", "S"] as const;
const PITCHES = ["rest", "E", "G"] as const;

function instructions(
  { status, step, take, error, saved }: HouseFrame,
  comparison: boolean,
  [, low, high]: readonly string[],
) {
  const bar = Math.floor(step / 8);
  const demo = take.mode === "demo";
  // During a comparison the question is whether listeners recognize a
  // rhythm. Do not give away the answer or change the replay prompt.
  const neutral = comparison && (take.reply === "player" || take.reply === "fixed");
  const player = take.reply === "player" && !neutral;
  if (error)
    return [
      "Audio unavailable",
      "Let’s get sound back.",
      "Allow audio in this browser and try again. You can also open Studio.",
    ];
  if (status === "ready")
    return [
      "Soundcheck",
      "Give the band a riff.",
      `Try ${low} and ${high} or tap the pads. Start a take and play your rhythm at the red light. The band will answer.`,
    ];
  if (status === "starting") return ["Soundcheck", "Tuning up…", "Getting your audio ready."];
  if (status === "paused")
    return [
      "Paused",
      "Hold that thought.",
      "Resume from this beat, or reset to start a fresh take.",
    ];
  if (status === "complete") {
    if (player)
      return [
        "Side A / Take complete",
        "You wrote the hook.",
        `Play your riff with the band at your first gig, or try another take here on ${low} and ${high}.`,
      ];
    if (neutral)
      return [
        "Side A / Take complete",
        "That’s a take.",
        `Play the hook with the band at your first gig, or try another rhythm here on ${low} and ${high}.`,
      ];
    return [
      "Side A / Take complete",
      "Now it’s your turn.",
      saved
        ? "The band used its own riff this time. Your last riff is still ready for your first gig."
        : `Play the house riff at your first gig, or start a new take and tap ${low} or ${high} during “Your riff”.`,
    ];
  }
  if (bar < 2)
    return [
      "01 / Listen",
      "Hear the house riff.",
      "Two notes and a little space. Watch the pattern twice before you try the keys.",
    ];
  if (bar < 4)
    return demo
      ? [
          "02 / Warm up",
          "Listen for the bass.",
          "Here’s the backing groove. A new example riff comes next.",
        ]
      : [
          "02 / Warm up",
          `Try ${low} and ${high} now.`,
          "Tap the keys or pads. This is practice. Play again when the light turns red.",
        ];
  if (bar < 6)
    return demo
      ? [
          "03 / Example",
          "Here’s a new riff.",
          "The order of the notes changes. Listen for that change in the reply.",
        ]
      : [
          `03 / Your riff   ${bar - 3}/2`,
          "Play your own rhythm.",
          `Tap ${low} or ${high}. The band hears the last bar you play. Even one note works.`,
        ];
  if (bar === 6)
    return [
      "04 / Break",
      "Leave a little space.",
      player
        ? "Your riff is set. Listen for the guitar to pick it up."
        : demo
          ? "Listen for the guitar to pick up the second example."
          : neutral
            ? "Listen for the guitar after the drum break."
            : "No notes in the last two bars. The band will use its own riff this time.",
    ];
  if (bar < 9)
    return [
      "05 / Answer",
      player ? "That’s your riff." : "The guitar answers.",
      player
        ? "The guitar plays your notes back on the beat. The rest of the band joins in next."
        : "Follow the guitar’s rhythm. Listen for the full band on the next downbeat.",
    ];
  if (bar < 11)
    return [
      "06 / Chorus",
      "Everybody in.",
      player
        ? "The whole band is playing your hook. Hear it again an octave higher."
        : "The band doubles the riff an octave higher. The bass and drums open up behind it.",
    ];
  return [
    "07 / Last chord",
    "Let it ring.",
    "Let the last chord fade. Then try a different rhythm.",
  ];
}

const clock = (seconds: number) => "00:" + String(seconds).padStart(2, "0");

// One automatic entrance per page load. Returning from Studio goes straight to the pads.
let openingSeen = false;

export function HouseLights({
  onStudio,
  onImport,
  onGig,
}: {
  onStudio: () => void;
  onImport: () => void;
  onGig: (riff: Riff) => void;
}) {
  const [frame, setFrame] = useState(openingFrame);
  const [initialized, setInitialized] = useState(false);
  const [opening, setOpening] = useState<"auto" | "replay" | null>(() =>
    openingSeen ? null : "auto",
  );
  const dismissOpening = useCallback(() => setOpening(null), []);
  const session = useRef<HouseSession | null>(null);
  const pads = useRef<(HTMLButtonElement | null)[]>([]);
  const tap = useCallback((key: HouseKey, event?: InputTime) => {
    if (!session.current?.tap(key, event)) return;
    const pad = pads.current[key];
    if (!pad) return;
    pad.getAnimations().forEach((animation) => animation.cancel());
    pad.animate([{ filter: "brightness(1.38)" }, { filter: "brightness(1)" }], { duration: 150 });
  }, []);

  const midi = useStageMidi(
    {
      onNoteOn(note, _velocity, _token, _source, event) {
        if (opening) dismissOpening();
        const key = midiKey(note);
        if (key) tap(key, event);
      },
      onNoteOff() {},
      onDisconnect() {
        session.current?.pause();
      },
    },
    "A and S on your keyboard, or use the pads",
  );

  useEffect(() => {
    openingSeen = true;
    const game = new HouseSession((next) => {
      rememberHouseTake(next);
      setFrame(next);
    });
    session.current = game;
    setInitialized(true);
    const pause = () => game.pause();
    const hide = () => {
      if (document.hidden) pause();
    };
    const keys = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing)
        return;
      if (e.code === "Escape") pause();
      if (e.code === "KeyA" || e.code === "KeyS") {
        e.preventDefault();
        tap(e.code === "KeyA" ? 1 : 2, e);
      }
    };
    window.addEventListener("keydown", keys);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", hide);
      session.current = null;
      game.dispose();
    };
  }, [tap]);

  const { status, take, step, saved } = frame;
  const running = status === "playing";
  // Decode the stage cast during the opening take. Never block audio on art.
  useEffect(() => {
    if (running) getPerformerAtlas();
  }, [running]);
  const paused = status === "paused";
  const done = status === "complete";
  const idle = status === "ready" || done;
  const playable = running && canPlay(take, step);
  const first = take.mode === "replay" ? BREAK : 0;
  const pattern = displayRiff(take, step);
  const cursor =
    (running || paused) && (step < BREAK || (step >= ANSWER && step < CADENCE)) ? step % 8 : -1;
  const [comparison, setComparison] = useState(false);
  const fixedReply = take.reply === "fixed" && done;
  const padUsed = useRef(false);
  const gamepad = useGamepad({
    buttons(down) {
      if (!initialized || gamepad.settings.route === "off" || !down || status === "starting") return;
      if (opening) dismissOpening();
      // A gamepad event alone may not unlock a browser audio context.
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      if (down & (1 << MENU)) {
        padUsed.current = true;
        mainAction();
      } else if (down & 3) {
        padUsed.current = true;
        tap(down & 1 ? 1 : 2);
      }
    },
    disconnect() {
      if (padUsed.current) session.current?.pause();
      padUsed.current = false;
    },
  });
  const pad = gamepad.status === "ready" && gamepad.settings.route !== "off" ? PAD_LABELS[gamepad.settings.layout] : null;
  const labels = pad ? ["rest", pad[0], pad[1]] : midi.connected ? PITCHES : SHORTCUTS;
  const [cue, heading, hint] = instructions(frame, comparison, labels);
  const feature =
    step < WARM_UP
      ? "cover"
      : step < BREAK
        ? "keys"
        : step < ANSWER
          ? "drums"
          : step < ANSWER + 16
            ? "guitar"
            : "band";
  const seconds = (TOTAL_STEPS - first) * EIGHTH;
  const showTitle = idle && opening !== null;

  function mainAction() {
    if (running) session.current?.pause();
    else if (paused) void session.current?.play();
    else if (idle) {
      const reply = new URLSearchParams(location.search).get("reply");
      setComparison(reply === "fixed" || reply === "personal");
      void session.current?.play(newTake(reply === "fixed" ? "fixed" : "live"));
    }
  }

  return (
    <main
      className="house-lights"
      data-status={status}
      data-bar={Math.min(12, Math.floor(step / 8) + 1)}
      data-reply={take.reply}
    >
      <div className="wrap">
        <header>
          <div className="logo stage-mark">
            <AudioLines aria-hidden="true" />
            MIDI / STAGE <b>2</b>
          </div>
          <button
            type="button"
            className="hl-reel"
            disabled={!idle}
            onClick={() => setOpening(showTitle ? null : "replay")}
          >
            {showTitle ? (
              <SkipForward size={16} aria-hidden="true" />
            ) : (
              <Film size={16} aria-hidden="true" />
            )}
            {showTitle ? "Skip opening" : "Replay opening"}
          </button>
          <div className="hl-destinations">
            <button
              type="button"
              className="hl-import"
              aria-haspopup="dialog"
              title="Build a playable note highway from an audio, MIDI or chart file"
              onClick={onImport}
            >
              <Upload size={18} aria-hidden="true" /> Import songs
            </button>
            <button type="button" className="studio" onClick={onStudio}>
              Open Studio <ArrowUpRight size={18} />
            </button>
          </div>
        </header>
        <div className="jacket" data-opening={showTitle ? opening : undefined}>
          <Sleeve feature={feature} />
          {showTitle && <OpeningTitle auto={opening === "auto"} dismiss={dismissOpening} />}
          <section className="side" aria-label="House Lights">
            <div className="row eyebrow">
              <strong className={"hl-cue" + (playable ? (step < WRITE ? " warm" : " live") : "")}>
                {cue}
              </strong>
              <span>
                {clock(done ? Math.round(seconds) : Math.floor((step - first) * EIGHTH))} /{" "}
                {clock(Math.round(seconds))}
              </span>
            </div>
            <div className="line">
              <div
                className="hl-progress"
                style={{ transform: "scaleX(" + (step - first) / (TOTAL_STEPS - first) + ")" }}
              />
            </div>
            <div aria-live="polite" aria-atomic="true">
              <h2>{heading}</h2>
              <p className="hl-hint">{hint}</p>
            </div>
            <div
              className="hl-grid"
              role="img"
              aria-label={"Notes, eight steps. " + pattern.map((n) => labels[n]).join(" ")}
            >
              {pattern.map((note, i) => (
                <div key={i} className={"cell" + (cursor === i ? " here" : "")}>
                  <div className={"tile s" + (note === 2 ? " on" : "")}>
                    {note === 2 ? labels[2] : ""}
                  </div>
                  <div className={"tile a" + (note === 1 ? " on" : "")}>
                    {note === 1 ? labels[1] : ""}
                  </div>
                  <div className="beat">{i % 2 ? "&" : i / 2 + 1}</div>
                </div>
              ))}
            </div>
            <div className="pads">
              {([1, 2] as const).map((key) => {
                const shortcut = SHORTCUTS[key];
                const pitch = PITCHES[key];
                return (
                  <button
                    key={key}
                    type="button"
                    className={"hl-pad " + (key === 1 ? "hl-one" : "hl-two")}
                    aria-label={`Play ${pitch} with ${shortcut}`}
                    aria-keyshortcuts={shortcut}
                    ref={(el) => {
                      pads.current[key] = el;
                    }}
                    disabled={!initialized || (!idle && !playable)}
                    onPointerDown={(e) => {
                      if (e.button === 0) tap(key, e);
                    }}
                    onClick={(e) => {
                      if (e.detail === 0) tap(key, e);
                    }}
                  >
                    {labels[key]}
                    <span>{pad ? `${pitch}4 · Key ${shortcut}` : midi.connected ? `Key ${shortcut}` : `${pitch}4`}</span>
                  </button>
                );
              })}
            </div>
            <div className="actions">
              <button
                type="button"
                className="hl-go"
                onClick={mainAction}
                disabled={!initialized || status === "starting"}
              >
                {running ? (
                  <Pause size={16} fill="currentColor" />
                ) : (
                  <Play size={16} fill="currentColor" />
                )}
                {running
                  ? "Pause"
                  : paused
                    ? "Resume"
                    : done
                      ? "New take"
                      : status === "starting"
                        ? "Starting…"
                        : "Start take"}
              </button>
              {idle ? (
                <button
                  type="button"
                  className="hl-example"
                  disabled={!initialized}
                  onClick={() =>
                    void session.current?.play(
                      fixedReply
                        ? replay(HOUSE_RIFF, "fixed")
                        : saved
                          ? replay(saved)
                          : newTake("demo"),
                    )
                  }
                >
                  <Volume2 size={17} />
                  {comparison && (saved || fixedReply)
                    ? "Replay the riff"
                    : saved
                      ? "Replay my riff"
                      : "Hear example"}
                </button>
              ) : (
                <button
                  type="button"
                  className="hl-example"
                  onClick={() => session.current?.reset()}
                >
                  <RotateCcw size={16} />
                  Reset
                </button>
              )}
              {done && (
                <button type="button" className="gig" onClick={() => onGig(saved ?? HOUSE_RIFF)}>
                  Play first gig <ArrowUpRight size={16} />
                </button>
              )}
            </div>
          </section>
        </div>
        <footer>
          <div className="timeline">Side A &nbsp; / &nbsp; 100 BPM &nbsp; / &nbsp; 4/4</div>
          <div className="midi-info">
            <span role="status">
              {midi.error ||
                (pad ? `Gamepad · ${pad[0]} and ${pad[1]} play E and G · ${running ? pad[9] + " pauses" : paused ? pad[9] + " resumes" : "Click Start take for sound"}` : midi.connected
                  ? "MIDI live · Play E and G in any octave"
                  : midi.connecting
                    ? "Waiting for permission…"
                    : midi.last)}
            </span>
            {!midi.connected && (
              <button
                type="button"
                className="midi"
                disabled={!initialized || midi.connecting || running || status === "starting"}
                onClick={() => {
                  session.current?.unlock();
                  void midi.connect();
                }}
              >
                <Piano size={18} />
                Connect MIDI
              </button>
            )}
          </div>
        </footer>
      </div>
    </main>
  );
}
