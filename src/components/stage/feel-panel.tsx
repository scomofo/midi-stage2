import { X } from "lucide-react";
import type { ReactNode } from "react";
import type { FrameSummary, PlaySample } from "@/lib/midi-stage/stage-quality";
import { Button } from "@/components/ui/button";
import {
  FEEL_COPY,
  GOBO_COPY,
  GOBO_MOTION_COPY,
  GOBO_MOTIONS,
  GOBO_PATTERNS,
  HEAD_COPY,
  HEAD_CUES,
  matchFeelPreset,
  type Feel,
  type FeelPreset,
  type GraphicsQuality,
  withPreset,
} from "@/lib/midi-stage/feel";
import { cn } from "@/lib/utils";
import { ShowPoster } from "./show-poster";
import "./feel-panel.css";

const PRESETS: FeelPreset[] = ["calm", "house", "arena"];
const QUALITY = {
  auto: { label: "Auto", hint: "Reduces background detail if the frame rate drops." },
  full: { label: "Full", hint: "Keeps the stage and crowd at full detail." },
  performance: { label: "Performance", hint: "Simplifies the background to prioritise notes and input." },
} satisfies Record<GraphicsQuality, { label: string; hint: string }>;

function SliderRow({
  label,
  value,
  onChange,
  onPreview,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  onPreview?: () => void;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="flex items-center justify-between text-[10px] font-semibold tracking-[0.16em] text-muted">
        {label}
        <span className="font-mono tabular-nums text-fg">{Math.round(value * 100)}</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(value * 100)}
        aria-label={label}
        aria-valuetext={`${Math.round(value * 100)} percent`}
        className="feel-range"
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={onPreview}
        onKeyUp={onPreview}
        suppressHydrationWarning
      />
    </label>
  );
}

function ToggleRow({
  label,
  hint,
  on,
  onToggle,
}: {
  label: string;
  hint: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={cn(
        "flex min-h-11 items-center justify-between rounded-lg px-3 text-left shadow-[0_0_0_1px_rgba(239,232,220,0.1)]",
        on ? "bg-elevated" : "bg-surface",
      )}
    >
      <span>
        <strong className="block text-[13px] font-medium">{label}</strong>
        <span className="mt-0.5 block text-[11px] text-muted">{hint}</span>
      </span>
      <span className="text-[10px] tracking-[0.14em] text-accent">{on ? "ON" : "OFF"}</span>
    </button>
  );
}

function LiveMeter({ label, value, tone }: { label: string; value: number; tone: "accent" | "tungsten" }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between text-[10px] font-semibold tracking-[0.16em] text-muted">
        {label}
        <span className="font-mono tabular-nums text-fg">{pct}</span>
      </span>
      <div className="feel-meter" aria-hidden="true">
        <i className={tone === "tungsten" ? "tungsten" : undefined} style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="text-[10px] font-semibold tracking-[0.16em] text-subtle">{title}</div>
      {children}
    </div>
  );
}

export function FeelPanel({
  venueId,
  recent,
  stability,
  feel,
  reduced,
  tapping,
  live,
  onChange,
  onPreview,
  onToggleTap,
  onClose,
}: {
  venueId?: string;
  recent?: PlaySample;
  stability?: FrameSummary;
  feel: Feel;
  reduced: boolean;
  tapping: boolean;
  live: { bloom: number; trauma: number };
  onChange: (feel: Feel) => void;
  onPreview: (kind: "perfect" | "miss") => void;
  onToggleTap: () => void;
  onClose: () => void;
}) {
  function patch(partial: Partial<Omit<Feel, "preset">>) {
    const next = { ...feel, ...partial };
    onChange({ ...next, preset: matchFeelPreset(next) });
  }

  const quality = feel.quality ?? "auto";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <div className="text-[10px] font-semibold tracking-[0.2em] text-accent">THE ROOM</div>
          <h2 id="room-title" className="stage-panel-title">
            How the house answers.
          </h2>
          <p className="mt-2 max-w-[34ch] text-[13px] leading-relaxed text-muted text-pretty">
            Drag a fader and watch the stage. Hits keep tapping so you can hear the room without playing.
          </p>
        </div>
        <Button size="icon" variant="ghost" className="size-11 shrink-0" aria-label="Close the room" onClick={onClose}>
          <X className="size-5" />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <div className="grid grid-cols-3 gap-2">
          {PRESETS.map((name) => {
            const active = feel.preset === name;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onChange(withPreset(name, feel));
                  onPreview("perfect");
                }}
                className={cn(
                  "rounded-xl px-2 py-3 text-left shadow-[0_0_0_1px_rgba(239,232,220,0.1)] transition-[background,box-shadow] duration-150",
                  active ? "bg-elevated shadow-[0_0_0_1px_rgba(143,212,196,0.45)]" : "bg-surface hover:bg-elevated",
                )}
              >
                <span className="room-preview" data-motion={reduced ? "calm" : name}>
                  <ShowPoster venueId={venueId} />
                </span>
                <strong className="block text-[13px] font-medium">{FEEL_COPY[name].label}</strong>
                <span className="mt-1 block text-[10px] leading-snug text-muted">{FEEL_COPY[name].line}</span>
              </button>
            );
          })}
        </div>

        {feel.preset === "custom" ? (
          <div className="text-[10px] tracking-[0.16em] text-tungsten">CUSTOM MIX</div>
        ) : null}

        {reduced ? (
          <p className="rounded-lg bg-surface px-3 py-2 text-[12px] leading-relaxed text-muted shadow-[0_0_0_1px_rgba(239,232,220,0.08)]">
            Your system asked for less motion. Sparks and shake stay off.
          </p>
        ) : null}

        <div className="room-quality" role="radiogroup" aria-labelledby="room-quality-title" aria-describedby="room-quality-help">
          <strong id="room-quality-title">Graphics quality</strong>
          <div className="room-quality-options">
            {(Object.keys(QUALITY) as GraphicsQuality[]).map((value) => (
              <label key={value}>
                <input type="radio" name="room-quality" value={value} checked={quality === value}
                  onChange={() => onChange({ ...feel, quality: value })} />
                {QUALITY[value].label}
              </label>
            ))}
          </div>
          <p id="room-quality-help" aria-live="polite">{QUALITY[quality].hint}</p>
          {recent && <div className="room-performance" title="Game frames per second during the last full second of play">
            <span>Recent play</span>
            <span>{recent.detail === "still" ? "Still stage" : recent.mode === "auto"
              ? `Auto · ${recent.detail}` : QUALITY[recent.mode].label}</span>
            <strong>{recent.fps} FPS</strong>
          </div>}
          {stability && <details className="room-stability">
            <summary>Frame timing <span>{stability.frames.toLocaleString()} frames</span></summary>
            <dl>
              <div><dt>95% within</dt><dd>{stability.p95} ms</dd></div>
              <div><dt>Longest gap</dt><dd>{stability.longest} ms</dd></div>
            </dl>
            <p>Time between game frames across this take. Smaller gaps mean smoother play.
              Pauses and gaps over one second are excluded.</p>
          </details>}
        </div>

        <label className="room-scenery">
          <span>
            <strong>High-contrast highway</strong>
            <small id="room-contrast-help">Bright notes, striped holds and a white strike line on dark lanes.</small>
          </span>
          <input type="checkbox" aria-label="High-contrast highway" aria-describedby="room-contrast-help"
            checked={feel.highContrast === true}
            onChange={(event) => patch({ highContrast: event.target.checked })} />
        </label>

        <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface px-3 py-3 shadow-[0_0_0_1px_rgba(239,232,220,0.08)]">
          <LiveMeter label="LIVE BLOOM" value={live.bloom} tone="accent" />
          <LiveMeter label="LIVE SHAKE" value={live.trauma} tone="tungsten" />
        </div>

        <label className="room-scenery">
          <span>
            <strong>Tour scenery</strong>
            <small>Turn off to use the original club backdrop.</small>
          </span>
          <input type="checkbox" aria-label="Tour scenery" checked={feel.tour !== false}
            onChange={(event) => patch({ tour: event.target.checked })} />
        </label>

        <label className="room-scenery">
          <span>
            <strong>Concert camera</strong>
            <small>{reduced || feel.preset === "calm" ? "Camera movement is off in quiet modes."
              : feel.tour === false ? "Turn on Tour scenery to follow the band."
              : "Follow the band as the song changes. The lanes stay fixed."}</small>
          </span>
          <input type="checkbox" aria-label="Concert camera" checked={feel.camera !== false}
            onChange={(event) => patch({ camera: event.target.checked })} />
        </label>

        <ToggleRow
          label="Keep tapping"
          hint="The stage hits itself on the beat so you can watch."
          on={tapping}
          onToggle={onToggleTap}
        />

        <ToggleRow
          label="Timing sounds"
          hint="Add a short sound for each judgment over the band."
          on={feel.gradeSounds === true}
          onToggle={() => patch({ gradeSounds: !feel.gradeSounds })}
        />

        <Section title="THE HOUSE">
          <div className="grid grid-cols-1 gap-3">
            <SliderRow label="LIGHTS" value={feel.lights} onChange={(lights) => patch({ lights })} />
            <SliderRow label="CROWD" value={feel.crowd} onChange={(crowd) => patch({ crowd })} />
            {feel.tour !== false && feel.crowd >= .03 && feel.preset !== "calm" && (
              <p className="text-sm text-muted motion-reduce:hidden">Land four notes in a row within 20 ms of the strike line to get the crowd clapping.</p>
            )}
            <SliderRow label="TRAILS" value={feel.trails} onChange={(trails) => patch({ trails })} />
          </div>
          <div className="flex flex-col gap-2">
            <div className="text-[10px] font-semibold tracking-[0.16em] text-muted">HEADS</div>
            <div className="grid grid-cols-5 gap-1.5">
              {HEAD_CUES.map((name) => {
                const active = feel.heads === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${HEAD_COPY[name].label}. ${HEAD_COPY[name].line}`}
                    onClick={() => patch({ heads: name })}
                    className={cn(
                      "flex min-h-11 flex-col items-center justify-center rounded-lg px-1 py-2 shadow-[0_0_0_1px_rgba(239,232,220,0.1)]",
                      active ? "bg-elevated shadow-[0_0_0_1px_rgba(143,212,196,0.45)]" : "bg-surface hover:bg-elevated",
                    )}
                  >
                    <span className="text-[9px] font-medium tracking-[0.08em]">{HEAD_COPY[name].label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] leading-snug text-subtle">
              {reduced ? "Heads hold park. Your system asked for less." : HEAD_COPY[feel.heads].line}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <div className="text-[10px] font-semibold tracking-[0.16em] text-muted">GOBOS</div>
            <div className="grid grid-cols-5 gap-1.5">
              {GOBO_PATTERNS.map((name) => {
                const active = feel.gobo === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${GOBO_COPY[name].label} gobo. ${GOBO_COPY[name].line}`}
                    onClick={() => patch({ gobo: name })}
                    className={cn(
                      "flex min-h-11 flex-col items-center gap-1.5 rounded-lg px-1 py-2 shadow-[0_0_0_1px_rgba(239,232,220,0.1)]",
                      active ? "bg-elevated shadow-[0_0_0_1px_rgba(143,212,196,0.45)]" : "bg-surface hover:bg-elevated",
                    )}
                  >
                    <span className={cn("gobo-swatch", name)} aria-hidden="true" />
                    <span className="text-[9px] font-medium tracking-[0.08em] text-muted">{GOBO_COPY[name].label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] leading-snug text-subtle">{GOBO_COPY[feel.gobo].line}</p>
            <div className="text-[10px] font-semibold tracking-[0.16em] text-muted">WHEEL</div>
            <div className="grid grid-cols-5 gap-1.5">
              {GOBO_MOTIONS.map((name) => {
                const active = feel.goboMotion === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${GOBO_MOTION_COPY[name].label}. ${GOBO_MOTION_COPY[name].line}`}
                    onClick={() => patch({ goboMotion: name })}
                    className={cn(
                      "flex min-h-11 flex-col items-center justify-center rounded-lg px-1 py-2 shadow-[0_0_0_1px_rgba(239,232,220,0.1)]",
                      active ? "bg-elevated shadow-[0_0_0_1px_rgba(143,212,196,0.45)]" : "bg-surface hover:bg-elevated",
                    )}
                  >
                    <span className="text-[9px] font-medium tracking-[0.08em]">{GOBO_MOTION_COPY[name].label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] leading-snug text-subtle">
              {reduced ? "Motion is held. Your system asked for less." : GOBO_MOTION_COPY[feel.goboMotion].line}
            </p>
          </div>
        </Section>

        <Section title="THE HIT">
          <div className="grid grid-cols-1 gap-3">
            <SliderRow
              label="SPARKS"
              value={feel.juice}
              onChange={(juice) => patch({ juice })}
              onPreview={() => onPreview("perfect")}
            />
            <SliderRow
              label="BLOOM"
              value={feel.bloom}
              onChange={(bloom) => patch({ bloom })}
              onPreview={() => onPreview("perfect")}
            />
            <SliderRow
              label="PUNCH"
              value={feel.punch}
              onChange={(punch) => patch({ punch })}
              onPreview={() => onPreview("perfect")}
            />
            <SliderRow
              label="SHAKE"
              value={feel.shake}
              onChange={(shake) => patch({ shake })}
              onPreview={() => onPreview(feel.hitsShake ? "perfect" : "miss")}
            />
          </div>
        </Section>

        <Section title="THE HUD">
          <div className="flex flex-col gap-2">
            <ToggleRow
              label="Pocket hits shake"
              hint="Off keeps perfects planted. On is the arena jolt."
              on={feel.hitsShake}
              onToggle={() => {
                patch({ hitsShake: !feel.hitsShake });
                onPreview(!feel.hitsShake ? "perfect" : "miss");
              }}
            />
            <ToggleRow
              label="Score floaters"
              hint="The +n that lifts off the strike line."
              on={feel.floaters}
              onToggle={() => {
                patch({ floaters: !feel.floaters });
                onPreview("perfect");
              }}
            />
            <ToggleRow
              label="Grade callouts"
              hint="Show the grade and how early or late you played."
              on={feel.callouts}
              onToggle={() => {
                patch({ callouts: !feel.callouts });
                onPreview("perfect");
              }}
            />
          </div>
        </Section>
      </div>

      <div className="flex gap-2 border-t border-border bg-bg px-5 py-4">
        <Button className="flex-1" onClick={() => onPreview("perfect")}>
          Try a perfect
        </Button>
        <Button variant="secondary" className="flex-1" onClick={() => onPreview("miss")}>
          Try a miss
        </Button>
      </div>
    </div>
  );
}
