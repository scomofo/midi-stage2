import { endingFrame, type FinaleFrame } from "./concert-finale";
import { createTourArt } from "./tour-art";
import { createApron, createFootprints, paintApron, projectPlane } from "./stage-depth";
import type { Truss } from "./performance-light";
import { VenueRim } from "./venue-rim";
import { PlayRate, StageBudget, stageSize, type StageQuality } from "./stage-quality";
import type { Signature } from "./band-cues";
import type { Ovation } from "./ovation";
import { concertShot, type Applause, type Feature, type Recovery, type Strikes, type Stroke } from "./concert-direction";
import { concertLighting, paintIris } from "./concert-lighting";
import { bandMark, replayFrame, type BandView } from "./cinematic-stage";
import { paintCompactPlayer, paintTourBand } from "./tour-band";
import { paintTourCelebration } from "./tour-celebration";
import { paintTourAudience, paintTourLabel, paintTourRig } from "./tour-show";
import type { Callout, ChartNote, Flash, Grade, Instrument, Particle, Player, Song } from "./types";
import { highwayReadability } from "./highway-readability.ts";
import { HIGH_CONTRAST } from "./highway-contrast";
import { laneLettering } from "./highway-type";
import { paintTimingGauge, timingGauge } from "./timing-gauge";
import type { SoloFrame } from "./solo";
import { paintSoloBanner, paintSoloRim, soloPlacement, soloPortrait } from "./solo-art";
import { Judge, clamp, lowerBound, keyLabel, KEYS } from "./engine";
import type { Feel, GoboMotion, GoboPattern, HeadCue } from "./feel";
import { createClubArt, createNoteArt, createPerformerArt } from "./concert-art";
import { getPerformerAtlas, type PerformerAtlas } from "./performer-assets";
import { suggestedStrum } from "./strum-guide";
import { preceding, concertCue, crowdWave, overdriveCue, performerPose, type ConcertCue, type CrowdReaction, type MusicEnergy } from "./concert-cues";
import { nextVisibleLaneTimes, rendererBeatStart, rendererNoteWindow } from "./renderer-window";
import type { Venue } from "./career";
import { paintBackline, paintOverdriveLighting, paintSectionTransition, paintVenueScenery } from "./stage-scenery";

const GRADE_COLOR: Record<Grade, string> = {
  perfect: "#8fd4c4",
  great: "#8aa4c4",
  good: "#e0b27a",
  miss: "#d36a6a",
  extra: "#c48a7a",
  release: "#e0b27a",
};

const GRADE_LABEL: Record<Grade, string> = {
  perfect: "PERFECT",
  great: "GREAT",
  good: "GOOD",
  miss: "MISS",
  extra: "EXTRA",
  release: "HOLD IT",
};

const STRING_GAUGES = [0, 1, 1.15, 1.3, 1.7, 2.1, 2.6] as const;
const BAND_FIGURES = [
  { id: "keys", x: 0.35 },
  { id: "drums", x: 0.45 },
  { id: "guitar", x: 0.58 },
  { id: "bass", x: 0.68 },
] as const;

type Geom = {
  point: (
    lane: number,
    progress: number,
  ) => { x: number; y: number; width: number; scale: number; railW: number };
  n: number;
  hit: number;
  cx: number;
  bw: number;
};

export type DrawState = {
  finale?: FinaleFrame;
  /** Browser animation callback time in ms. Omit for seeks and stills. */
  frameStamp?: number;
  tour?: boolean;
  practice?: boolean;
  /** A viewer-selected wide lens, used only in concert films. */
  crowdView?: boolean;
  bandView?: BandView;
  controller?: { id: Instrument; labels: readonly string[] };
  song: Song;
  players: Player[];
  judges: Map<Instrument, Judge>;
  status: string;
  demo: boolean;
  speed: number;
  t: number;
  now: number;
  energy: number;
  concertEnergy?: number;
  trauma: number;
  bloom: number;
  combo: number;
  crowdReaction?: CrowdReaction | null;
  ovation?: Ovation;
  strikes?: Strikes;
  recovery?: Recovery;
  signature?: Signature;
  solo?: SoloFrame;
  replayApproach?: Partial<Record<Instrument, readonly Stroke[]>>;
  replayHolds?: readonly { id: Instrument; pitch: number; end: number }[];
  applause?: Applause;
  feature?: Feature;
  particles: Particle[];
  flashes: Flash[];
  callouts: Callout[];
  pressed: Map<string, number>;
  reduced: boolean;
  feel: Feel;
  strumGuide?: boolean;
  music?: MusicEnergy;
  overdriveActive?: boolean;
  overdriveMeter?: number;
  activeVenue?: Venue;
};

function hexA(hex: string, a: number) {
  const n = hex.replace("#", "");
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function noise(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const BREAKUP = Array.from({ length: 18 }, (_, i) => ({
  x: (noise(i * 3.17 + 1.4) - 0.5) * 1.85,
  y: (noise(i * 5.91 + 2.2) - 0.5) * 1.85,
  size: 0.1 + noise(i * 2.4) * 0.24,
}));

const MOVING_HEADS = [
  { i: 1, tint: "#c4a882", park: 0.21, spread: 0.12 },
  { i: 2, tint: "#d4b08a", park: 0.35, spread: 0.09 },
  { i: 4, tint: "#8fd4c4", park: 0.5, spread: 0.14 },
  { i: 6, tint: "#8aa4c4", park: 0.65, spread: 0.09 },
  { i: 7, tint: "#c4a882", park: 0.79, spread: 0.12 },
] as const;

function aimHead(
  cue: HeadCue,
  reduced: boolean,
  t: number,
  w: number,
  h: number,
  c: (typeof MOVING_HEADS)[number],
) {
  const originX = w * ((c.i + 0.5) / 9);
  const parkX = c.park * w;
  const parkY = h * 0.845;
  const minX = w * 0.1;
  const maxX = w * 0.9;
  const minY = h * 0.78;
  const maxY = h * 0.9;
  let aimX = parkX;
  let landY = parkY;
  if (!reduced && cue !== "park") {
    if (cue === "fan") {
      const k = 0.5 + 0.5 * Math.sin(t * 0.38);
      const open = 0.55 + 1.05 * k;
      aimX = w * 0.5 + (c.park - 0.5) * w * open;
      landY = parkY + Math.sin(t * 0.38) * 6;
    } else if (cue === "circle") {
      const ang = t * 0.52 + (c.i / 9) * Math.PI * 2;
      aimX = w * (0.5 + Math.cos(ang) * 0.34);
      landY = parkY + Math.sin(ang) * h * 0.032;
    } else if (cue === "cross") {
      const k = 0.5 + 0.5 * Math.sin(t * 0.48);
      const from = c.park;
      const to = 1 - c.park;
      aimX = w * (from + (to - from) * k);
      landY = parkY - Math.abs(Math.sin(t * 0.48)) * 10;
    } else if (cue === "chase") {
      const u = t * 0.42 + c.i * 0.22;
      aimX = w * (0.16 + 0.68 * (0.5 + 0.5 * Math.sin(u)));
      landY = parkY + Math.sin(u * 2) * 8;
    }
  } else if (!reduced) {
    aimX = parkX + Math.sin(t * 0.16 + c.i) * w * 0.008;
  }
  return {
    originX,
    aimX: Math.min(maxX, Math.max(minX, aimX)),
    landY: Math.min(maxY, Math.max(minY, landY)),
  };
}

export class StageRenderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  dpr = 1;
  motes: { x: number; y: number; s: number; p: number }[] = [];
  crowd: { x: number; y: number; s: number; phase: number }[] = [];
  geom = new Map<Instrument, Geom>();
  active: Player[] = [];
  private cue: ConcertCue = { clock: 0, beatPosition: 0, pulse: 0, drive: 0, lift: 0.26, bass: 0, level: 0, primary: "#8fd4c4", secondary: "#c4a882", sectionProgress: null };
  private sceneryKey = "";
  private clubArt: HTMLCanvasElement | null = null;
  private apron?: HTMLCanvasElement;
  private reflections?: { source: HTMLImageElement; width: number; height: number; image: HTMLCanvasElement };
  private rim = new VenueRim();
  private stillStage: { key: string; image: HTMLCanvasElement } | null = null;
  private stillReplay = "";
  private lens?: { image: HTMLCanvasElement; lights: number; aspect: number };
  private budget = new StageBudget();
  private playRate = new PlayRate();
  private stageLayer?: CanvasRenderingContext2D;
  private lastStage?: {
    song: Song; feel: Feel; stamp: number; t: number; speed: number;
    boost: boolean; tour: boolean; venue?: string; decoded: boolean;
  };

  get stageQuality() { return this.budget.quality; }
  get recentPlay() { return this.playRate.recent; }
  get frameSummary() { return this.playRate.summary(); }
  beginSet() { this.playRate.beginSet(); }
  private decks: { key: string; image: HTMLCanvasElement }[] = [];
  private noteArt = new Map<string, HTMLCanvasElement>();
  private performerArt = new Map<Instrument, HTMLCanvasElement>();

  constructor(canvas: HTMLCanvasElement, private bandAtlas: PerformerAtlas = getPerformerAtlas()) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    for (let i = 0; i < 96; i++) {
      this.motes.push({
        x: 0.08 + Math.random() * 0.84,
        y: Math.random(),
        s: 0.5 + Math.random() * 1.7,
        p: Math.random() * Math.PI * 2,
      });
    }
    for (let i = 0; i < 88; i++) {
      const side = Math.random() < 0.72;
      const left = Math.random() < 0.5;
      this.crowd.push({
        x: side
          ? left
            ? Math.random() * 0.2
            : 0.8 + Math.random() * 0.2
          : 0.18 + Math.random() * 0.64,
        y: side ? 0.69 + Math.random() * 0.28 : 0.88 + Math.random() * 0.1,
        s: 0.65 + Math.random() * 1.65,
        phase: Math.random() * Math.PI * 2,
      });
    }
    for (let i = 0; i < 44; i++) {
      const left = Math.random() < 0.5;
      this.crowd.push({
        x: left ? Math.random() * 0.12 : 0.88 + Math.random() * 0.12,
        y: 0.26 + Math.random() * 0.22,
        s: 0.45 + Math.random() * 1.05,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
    // Fractional layout changes can deliver a second ResizeObserver record
    // for exactly the same backing pixels. Resizing clears both the canvas
    // and Auto's pressure history, so leave a matching surface intact.
    if (this.w && this.h && this.dpr === dpr && this.canvas.width === width && this.canvas.height === height) {
      return false;
    }
    this.w = rect.width;
    this.h = rect.height;
    this.dpr = dpr;
    this.canvas.width = width;
    this.canvas.height = height;
    this.clubArt = null;
    this.decks.length = 0;
    this.sceneryKey = "";
    this.stillStage = null;
    this.stillReplay = "";
    this.stageLayer = this.lastStage = undefined;
    this.budget.reset();
    this.playRate.reset();
    return true;
  }

  private scenery(state: DrawState) {
    const venue = state.tour === false ? "classic" : state.activeVenue?.id ?? "garage";
    // Auto shares one backdrop through all quality transitions. Manual
    // Performance can start directly at the smaller physical dimensions.
    const compact = state.feel.quality === "performance" && !state.reduced && state.feel.preset !== "calm";
    const key = compact ? venue + "-compact" : venue;
    if (!this.clubArt || key !== this.sceneryKey) {
      const scale = compact ? stageSize("performance", this.w, this.h, this.dpr).width / this.w : this.dpr;
      this.clubArt = state.tour === false
        ? createClubArt(this.w, this.h, scale)
        : createTourArt(venue, this.w, this.h, scale);
      this.sceneryKey = key;
      this.apron = state.tour === false ? undefined : createApron(venue, this.w * scale);
      this.stillStage = null;
    }
    return this.clubArt;
  }

  hitTest(x: number, y: number): { player: Player; lane: number } | null {
    for (const p of this.active) {
      const g = this.geom.get(p.id);
      if (!g) continue;
      if (y < g.hit - 64 || y > g.hit + 52) continue;
      const left = g.point(0, 1).x;
      const right = g.point(g.n, 1).x;
      if (x < left - 10 || x > right + 10) continue;
      const span = Math.max(1, right - left);
      const lane = Math.min(g.n - 1, Math.max(0, Math.floor(((x - left) / span) * g.n)));
      return { player: p, lane };
    }
    return null;
  }

  draw(state: DrawState) {
    if (state.finale || (state.demo && state.bandView && state.tour !== false && state.t >= 0
      && (state.status === "playing" || state.status === "paused"))) {
      this.active = [];
      this.geom.clear();
      return this.drawReplay(state.finale ? endingFrame(state, state.finale) : state);
    }
    this.stillReplay = "";
    const { ctx } = this;
    const { w, h, dpr } = this;
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const quiet = state.reduced || state.feel.preset === "calm";
    const quality = this.budget.sample(state.feel.quality, !quiet && state.status === "playing" ? state.frameStamp : undefined);
    this.playRate.record(state.status === "playing" ? state.frameStamp : undefined, state.feel.quality ?? "auto", quiet ? "still" : quality);
    // Keep every layer, including the classic room and its adjustable heads,
    // immune to hit-driven camera and lighting changes in quiet modes.
    if (quiet) state = { ...state, reduced: true, bloom: 0, trauma: 0, energy: 0.32 };
    const tour = state.tour !== false;
    const backdrop = this.scenery(state);
    this.cue = concertCue(state.song, state.t, quiet, state.music);

    // With motion parked, the room, band and lights are static. Reuse one
    // raster so drawing the same lights cannot hold up the next MIDI event.
    // Scenery changes (including resize) clear it in scenery(). The highway,
    // targets and judgments below always render against the live song clock.
    const stillKey = quiet && tour ? JSON.stringify([
      state.feel, state.players.filter(p => p.enabled).map(p => p.id),
      !!this.bandAtlas.image, !!state.overdriveActive,
    ]) : null;
    if (!quiet && quality !== "full") {
      this.stillStage = null;
      this.paintScaled(state, quality, false);
    } else if (stillKey && this.stillStage?.key === stillKey) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.stillStage.image, 0, 0);
      ctx.restore();
    } else {
      this.lastStage = undefined;
      this.paintStage(state, backdrop, quiet, tour);
      if (stillKey) {
        const image = this.stillStage?.image ?? document.createElement("canvas");
        image.width = this.canvas.width;
        image.height = this.canvas.height;
        image.getContext("2d")!.drawImage(this.canvas, 0, 0);
        this.stillStage = { key: stillKey, image };
      } else this.stillStage = null;
    }

    // Keep the projection and all feedback in the same coordinates as hitTest.
    if (tour) paintTourLabel(ctx, w, h, state);
    const geom = this.paintHighways(state);
    this.paintCallouts(state, geom);
    if (state.solo) paintSoloBanner(ctx, state.solo.view, soloPlacement(w, h, tour, geom.size, false), soloPortrait());
  }

  // Only the scenery goes through this surface. Never lower the resolution
  // or update rate of the note lanes, hit feedback, labels or pointer map.
  private paintScaled(state: DrawState, quality: StageQuality, film: boolean) {
    const { w, h, dpr, ctx } = this;
    const { width, height } = stageSize(quality, w, h, dpr, this.budget.underLoad);
    const layer = this.stageLayer ??= document.createElement("canvas").getContext("2d")!;
    const surface = layer.canvas;
    if (surface.width !== width || surface.height !== height) {
      surface.width = width;
      surface.height = height;
      this.lastStage = undefined;
    }
    const { t, frameStamp: stamp, speed, song, feel } = state;
    const tour = state.tour !== false;
    const venue = state.activeVenue?.id;
    const decoded = !!this.bandAtlas.image;
    const boost = !!state.overdriveActive;
    const previous = this.lastStage;
    // At 60 Hz, Performance paints the room every other frame. On slow
    // desktops never skip two consecutive 30 Hz frames. Direct redraws,
    // cuts, seeks and a freshly decoded band must show immediately.
    const throttle = !film && quality === "performance" && state.status === "playing" && stamp !== undefined;
    const reuse = throttle && previous && previous.song === song && previous.feel === feel &&
      previous.speed === speed && previous.venue === venue && previous.tour === tour &&
      previous.decoded === decoded && previous.boost === boost && stamp > previous.stamp &&
      stamp - previous.stamp < 32 && t >= previous.t && t - previous.t < .034 * speed;
    if (!reuse) {
      this.ctx = layer;
      try {
        layer.setTransform(width / w, 0, 0, height / h, 0, 0);
        if (film) this.paintFilm(state);
        else this.paintStage(state, this.scenery(state), false, tour);
      } finally {
        this.ctx = ctx;
      }
      this.lastStage = throttle ? { song, feel, stamp, t, speed, boost, tour, venue, decoded } : undefined;
    }
    ctx.drawImage(surface, 0, 0, w, h);
  }

  /** A separate projection for the concert film. Never enter the highway,
   * hit-testing or feedback passes, even when a controller is connected. */
  drawReplay(state: DrawState) {
    const { ctx, w, h, dpr } = this;
    if (!w || !h) return;
    const quiet = state.reduced || state.feel.preset === "calm";
    const tour = state.tour !== false;
    const quality = this.budget.sample(state.feel.quality, !quiet && state.status === "playing" ? state.frameStamp : undefined);
    this.lastStage = undefined;
    // Unlike play mode, a parked replay has no moving notes. Leave the
    // canvas alone until the artwork, viewport, venue or lighting changes.
    const portrait = state.solo && soloPortrait();
    const still = quiet ? JSON.stringify([state.feel, tour, state.activeVenue?.id, state.crowdView, state.bandView,
      state.players.filter(p => p.enabled).length, !!this.bandAtlas.image, state.solo?.view, !!portrait]) : "";
    if (still && still === this.stillReplay) return;
    this.stillReplay = still;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (quiet || quality === "full") this.paintFilm(state);
    else this.paintScaled(state, quality, true);
    if (state.solo) paintSoloBanner(ctx, state.solo.view, soloPlacement(w, h, tour, state.players.length, true), portrait);
  }

  private paintFilm(state: DrawState) {
    const { w, h, ctx } = this;
    const quiet = state.reduced || state.feel.preset === "calm";
    const tour = state.tour !== false;
    const frame = replayFrame(w, h, state);
    state = quiet
      ? { ...state, reduced: true, bloom: 0, combo: 0, energy: 0.32, feature: undefined, overdriveActive: false }
      : { ...state, feature: frame.feature };
    this.cue = concertCue(state.song, state.t, quiet, state.music);
    ctx.save();
    ctx.translate(frame.x, frame.y);
    ctx.scale(frame.zoom, frame.zoom);
    ctx.save();
    // Tour scenery is composed for a shallow stage above the lanes. Move
    // the floor down to the apron, then draw each musician at uniform scale.
    const pivot = (w / 2 - frame.x) / (frame.width * frame.zoom);
    if (tour) {
      ctx.scale(frame.width / w, frame.height / h);
      projectPlane(ctx, w, h, frame.zoom, pivot, "wall", Math.max(0, -frame.y / (frame.height * frame.zoom)));
    } else ctx.translate((frame.width - w) / 2, 0);
    const { lighting, truss } = this.paintRoom(state, this.scenery(state), quiet, tour, frame);
    ctx.restore();
    this.paintBand(state, frame, truss);
    if (this.apron && !frame.close) paintApron(ctx, this.apron, frame.width, frame.height, frame.zoom, pivot);
    ctx.restore();
    paintIris(ctx, w, frame.height, lighting);
    if (!frame.close) {
      ctx.save();
      // The garage has no raised stands. Frame the clapping hands above
      // the playback controls while keeping the band’s faces unobstructed.
      const garage = state.activeVenue?.id === "garage";
      const offset = state.crowdView ? .041 : .225;
      ctx.translate(0, h * (offset - (garage ? .05 : 0)));
      paintTourAudience(ctx, w, h, state, this.cue, true);
      ctx.restore();
    }
    this.paintVignette(state);
    if (state.finale?.fade) {
      ctx.save();
      ctx.fillStyle = "#090912";
      ctx.globalAlpha = .58 * state.finale.fade;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  private paintStage(state: DrawState, backdrop: HTMLCanvasElement, quiet: boolean, tour: boolean) {
    const { ctx, w, h } = this;
    const shake = quiet ? 0 : state.trauma * state.trauma * state.feel.shake;
    const ox = shake ? (noise(state.now * 41) - 0.5) * 8 * shake : 0;
    const oy = shake ? (noise(state.now * 53 + 2) - 0.5) * 6 * shake : 0;
    const punch = quiet ? 0 : state.bloom * 0.012 * state.feel.punch;
    ctx.save();
    if (shake) {
      ctx.fillStyle = "#080b12";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.translate(w * 0.5 + ox, h * 0.5 + oy);
    ctx.scale(1 + punch, 1 + punch);
    ctx.translate(-w * 0.5, -h * 0.5);
    // Move the room and band together around the downstage edge. Audience
    // silhouettes in the foreground stay close to the player for parallax.
    ctx.save();
    let zoom = 1, pivot = 0.5;
    if (tour && !quiet && state.feel.camera !== false && (state.status === "playing" || state.status === "paused")) {
      const shot = concertShot(state.song, state.t, state.speed, state.feel.preset === "arena");
      zoom = shot.zoom;
      pivot = shot.pivot;
      if (shot.feature && !state.ovation) state = { ...state, feature: shot.feature };
      ctx.translate(w * shot.pivot * (1 - shot.zoom), h * 0.342 * (1 - shot.zoom));
      ctx.scale(shot.zoom, shot.zoom);
    }
    ctx.save();
    projectPlane(ctx, w, h, zoom, pivot, "wall");
    const { lighting, truss } = this.paintRoom(state, backdrop, quiet, tour);
    ctx.restore();
    this.paintBand(state, undefined, truss);
    if (this.apron) paintApron(ctx, this.apron, w, h, zoom, pivot);
    ctx.restore();
    paintIris(ctx, w, h, lighting);
    this.paintCrowd(state);
    if (!tour) this.paintVignette(state);
    ctx.restore();
  }

  private paintRoom(state: DrawState, backdrop: HTMLCanvasElement, quiet: boolean, tour: boolean, film?: ReturnType<typeof replayFrame>) {
    const { ctx, w, h } = this;
    const beat = state.song.beats.length ? this.cue.beatPosition : (state.t * state.song.bpm) / 60;
    const boost = state.overdriveActive && state.feel.lights > 0
      ? overdriveCue(beat, state.overdriveMeter ?? 100, quiet, state.feel.lights) : null;
    const lighting = concertLighting(state, this.cue);
    let truss: Truss | undefined;
    if (tour) {
      ctx.drawImage(backdrop, 0, 0, w, h);
      const dim = 0.35 * (1 - state.feel.lights) + (lighting ? 0.12 : state.t < 0 && !quiet ? 0.4 : 0);
      ctx.fillStyle = hexA("#060b17", dim);
      ctx.fillRect(0, 0, w, h);
      truss = paintTourRig(ctx, w, h, state, this.cue, boost, lighting);
      if (!quiet) paintTourCelebration(ctx, w, h, state, this.cue.sectionProgress);
    } else {
      this.paintHouse(state, !film);
      this.paintTruss(state);
      paintSectionTransition(ctx, w, h, this.cue, state.feel.lights * (boost ? 0.32 : 1));
    }
    // The original user-adjustable moving heads and gobos sit over the house rig.
    this.paintSpots(state);
    if (boost) {
      const visibleWidth = tour && film ? w / film.width : 1;
      ctx.save();
      ctx.translate(w * (1 - visibleWidth) / 2, 0);
      paintOverdriveLighting(ctx, w * visibleWidth, tour ? h * 0.68 : h, boost, state.feel.juice, state.activeVenue?.pyroIntensity ?? 1);
      ctx.restore();
    }
    if (!tour) paintBackline(ctx, w, h, state);
    return { lighting, truss };
  }

  private paintHouse(state: DrawState, showPlaque: boolean) {
    const { ctx, w, h } = this;
    const e = Math.min(1, state.energy * 0.8 + this.cue.drive * 0.4);
    const lights = state.feel.lights;
    const bloom = state.bloom;
    const hot = state.combo >= 20;

    const loft = ctx.createLinearGradient(0, 0, 0, h);
    loft.addColorStop(0, "#07050a");
    loft.addColorStop(
      0.16,
      `rgb(${10 + e * 8 * lights},${7 + e * 4 * lights},${14 + e * 7 * lights})`,
    );
    loft.addColorStop(0.5, "#09080c");
    loft.addColorStop(1, "#050407");
    ctx.fillStyle = loft;
    ctx.fillRect(0, 0, w, h);

    if (this.clubArt) {
      ctx.globalAlpha = 0.46 + lights * 0.46;
      ctx.drawImage(this.clubArt, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    paintVenueScenery(ctx, w, h, state, this.cue);

    ctx.strokeStyle = "rgba(239,232,220,0.05)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const y = h * (0.09 + i * 0.04);
      ctx.beginPath();
      ctx.moveTo(w * 0.2, y);
      ctx.lineTo(w * 0.8, y);
      ctx.stroke();
    }

    const cycX = w * 0.5;
    const cycY = h * 0.175;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cycX, cycY, w * 0.36, h * 0.155, 0, 0, Math.PI * 2);
    ctx.clip();
    const primaryTint = state.activeVenue?.primaryColor || this.cue.primary;
    const accentTint = state.activeVenue?.accentColor || this.cue.secondary;
    const cyc = ctx.createRadialGradient(cycX, cycY, 4, cycX, cycY, w * 0.38);
    cyc.addColorStop(
      0,
      hexA(hot ? "#efe8dc" : accentTint, (0.26 + e * 0.18 + bloom * 0.3) * lights),
    );
    cyc.addColorStop(
      0.32,
      hexA(hot ? "#c4a882" : primaryTint, (0.14 + e * 0.12 + bloom * 0.16) * lights),
    );
    cyc.addColorStop(0.7, hexA("#6a7a8a", (0.05 + e * 0.05) * lights));
    cyc.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = cyc;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    if (showPlaque && state.activeVenue) {
      ctx.save();
      const compact = w < 620;
      const fontSize = compact ? 9 : 11;
      ctx.font = `700 ${fontSize}px 'IBM Plex Sans', system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const venueText = compact
        ? state.activeVenue.name.toUpperCase()
        : `✦ ${state.activeVenue.name.toUpperCase()}  ·  ${state.activeVenue.location.toUpperCase()} ✦`;
      const maxWidth = w * (compact ? 0.58 : 0.68);
      const measured = Math.min(maxWidth, ctx.measureText(venueText).width);
      const vWidth = measured + (compact ? 18 : 28);
      const vx = w * 0.5;
      const vy = h * (compact ? 0.083 : 0.075);
      const boxH = compact ? 18 : 22;
      const plaque = ctx.createLinearGradient(vx - vWidth / 2, 0, vx + vWidth / 2, 0);
      plaque.addColorStop(0, "rgba(8,6,12,0.5)");
      plaque.addColorStop(0.5, "rgba(8,10,16,0.9)");
      plaque.addColorStop(1, "rgba(8,6,12,0.5)");
      ctx.fillStyle = plaque;
      ctx.strokeStyle = hexA(state.activeVenue.primaryColor || "#8fd4c4", 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(vx - vWidth / 2, vy - boxH / 2, vWidth, boxH, boxH / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = state.activeVenue.primaryColor || "#8fd4c4";
      ctx.fillText(venueText, vx, vy, maxWidth);
      ctx.restore();
    }

    ctx.strokeStyle = hexA("#c4a882", 0.12 + lights * 0.1);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.2, h * 0.3);
    ctx.lineTo(w * 0.2, h * 0.09);
    ctx.quadraticCurveTo(w * 0.5, h * 0.03, w * 0.8, h * 0.09);
    ctx.lineTo(w * 0.8, h * 0.3);
    ctx.stroke();

    const boards = ctx.createLinearGradient(0, h * 0.38, 0, h);
    boards.addColorStop(0, "rgba(16,12,14,0)");
    boards.addColorStop(0.2, `rgba(30,20,18,${0.16 + lights * 0.1})`);
    boards.addColorStop(1, "rgba(8,6,8,0.74)");
    ctx.fillStyle = boards;
    ctx.fillRect(0, h * 0.38, w, h * 0.62);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, h * 0.42, w, h * 0.58);
    ctx.clip();
    ctx.strokeStyle = "rgba(58,42,34,0.7)";
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.07 + lights * 0.06;
    for (let k = 0; k < 11; k++) {
      const t = k / 10;
      const y = h * 0.42 + h * 0.58 * t * t;
      const inset = (1 - t) * w * 0.2;
      ctx.beginPath();
      ctx.moveTo(inset, y);
      ctx.lineTo(w - inset, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(90,68,52,0.55)";
    const vpX = w * 0.5;
    const vpY = h * 0.18;
    for (let i = -12; i <= 12; i++) {
      if (Math.abs(i) < 5) continue;
      ctx.beginPath();
      ctx.moveTo(vpX + i * 9, vpY);
      ctx.lineTo(vpX + i * w * 0.072, h);
      ctx.stroke();
    }
    ctx.restore();

    const bounce = ctx.createLinearGradient(0, h * 0.72, 0, h);
    bounce.addColorStop(0, "rgba(0,0,0,0)");
    bounce.addColorStop(1, hexA("#c4a882", (0.045 + bloom * 0.05) * lights));
    ctx.fillStyle = bounce;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    ctx.fillStyle = "rgba(4,3,6,0.4)";
    ctx.fillRect(0, h * 0.935, w, h * 0.065);
    ctx.fillStyle = hexA("#c4a882", 0.1 + lights * 0.08);
    ctx.fillRect(0, h * 0.933, w, 1.5);

    this.paintDrapes(state);

    const haze = ctx.createRadialGradient(w * 0.5, h * 0.2, 12, w * 0.5, h * 0.34, w * 0.68);
    haze.addColorStop(0, hexA("#c4a882", (0.06 + e * 0.08 + bloom * 0.1) * lights));
    haze.addColorStop(0.45, hexA("#8fd4c4", (0.03 + e * 0.05 + bloom * 0.06) * lights));
    haze.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    if (!state.reduced && lights > 0.04) {
      for (const m of this.motes) {
        const y = ((m.y + this.cue.clock * 0.008 * m.s) % 1) * h;
        const x = m.x * w + Math.sin(this.cue.clock * 0.32 + m.p) * 8;
        ctx.globalAlpha = (0.05 + e * 0.08 + bloom * 0.07) * lights;
        ctx.fillStyle = m.p > 3 ? "#c4a882" : "#efe8dc";
        ctx.fillRect(x, y, m.s, m.s);
      }
      ctx.globalAlpha = 1;
    }
  }

  private paintDrapes(state: DrawState) {
    const { ctx, w, h } = this;
    const lights = state.feel.lights;
    const paintSide = (side: number) => {
      ctx.save();
      if (side > 0) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      const dw = Math.min(w * 0.145, 128);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(dw * 0.88, 0);
      ctx.quadraticCurveTo(dw * 1.06, h * 0.22, dw * 0.7, h * 0.5);
      ctx.quadraticCurveTo(dw * 0.48, h * 0.78, dw * 0.6, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      const vel = ctx.createLinearGradient(0, 0, dw, 0);
      vel.addColorStop(0, "#10080c");
      vel.addColorStop(0.38, "#1a0e14");
      vel.addColorStop(0.72, "#140a10");
      vel.addColorStop(1, "#0a0608");
      ctx.fillStyle = vel;
      ctx.fill();

      ctx.save();
      ctx.clip();
      for (let i = 0; i < 7; i++) {
        const x = ((i + 0.2 + (i % 2) * 0.12) / 7) * dw * 0.86;
        const fold = ctx.createLinearGradient(x - 11, 0, x + 18, 0);
        fold.addColorStop(0, "rgba(0,0,0,0)");
        fold.addColorStop(0.4, "rgba(5,2,4,0.58)");
        fold.addColorStop(0.68, hexA("#7a444c", 0.07 + lights * 0.09));
        fold.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = fold;
        ctx.fillRect(x - 12, 0, 30, h);
      }
      const kiss = ctx.createLinearGradient(dw * 0.45, 0, dw * 1.02, 0);
      kiss.addColorStop(0, "rgba(0,0,0,0)");
      kiss.addColorStop(0.72, hexA("#c4a882", 0.03 + lights * 0.07));
      kiss.addColorStop(1, hexA("#efe8dc", 0.05 + lights * 0.1));
      ctx.fillStyle = kiss;
      ctx.fillRect(0, 0, dw * 1.05, h);
      ctx.restore();
      ctx.restore();
    };
    paintSide(-1);
    paintSide(1);

    ctx.fillStyle = "#10080c";
    ctx.fillRect(0, 0, w, 22);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const x0 = (i / n) * w - 28;
      const x1 = ((i + 1) / n) * w + 28;
      const xm = (x0 + x1) / 2;
      ctx.beginPath();
      ctx.moveTo(x0, 20);
      ctx.quadraticCurveTo(xm, 48, x1, 20);
      ctx.lineTo(x1, 0);
      ctx.lineTo(x0, 0);
      ctx.closePath();
      const cloth = ctx.createLinearGradient(x0, 20, x1, 20);
      cloth.addColorStop(0, "#0a0608");
      cloth.addColorStop(0.5, "#1c1218");
      cloth.addColorStop(1, "#0a0608");
      ctx.fillStyle = cloth;
      ctx.fill();
    }
    const rail = ctx.createLinearGradient(0, 16, 0, 22);
    rail.addColorStop(0, hexA("#efe8dc", 0.3 + lights * 0.14));
    rail.addColorStop(0.45, hexA("#c4a882", 0.58));
    rail.addColorStop(1, hexA("#6a4a32", 0.45));
    ctx.fillStyle = rail;
    ctx.fillRect(0, 18, w, 3);
  }

  private paintSpots(state: DrawState) {
    const { ctx, w, h } = this;
    const lights = state.feel.lights;
    if (lights < 0.03) return;
    const e = Math.min(1, state.energy * 0.8 + this.cue.drive * 0.4);
    const t = state.reduced ? 0 : this.cue.clock;
    const geometricBloom = state.reduced ? 0 : state.bloom;
    const beat = Math.PI;
    const cue = state.feel.heads ?? "fan";
    const cone = (
      ox: number,
      ax: number,
      ly: number,
      half: number,
      alpha: number,
      tint: string,
    ) => {
      const grd = ctx.createLinearGradient(ox, 28, ax, ly);
      grd.addColorStop(0, hexA(tint, alpha * 0.85));
      grd.addColorStop(0.38, hexA(tint, alpha * 0.28));
      grd.addColorStop(1, hexA(tint, 0));
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(ox - 3, 28);
      ctx.lineTo(ox + 3, 28);
      ctx.lineTo(ax + half, ly);
      ctx.lineTo(ax - half, ly);
      ctx.closePath();
      ctx.fill();
    };

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const compact = this.budget.quality === "performance" && !state.reduced;
    const fullRig = !compact && state.players.filter((p) => p.enabled).length < 3;
    for (const c of MOVING_HEADS) {
      const { originX, aimX, landY } = aimHead(cue, state.reduced, t, w, state.tour === false ? h : h * 0.46, c);
      const pulse = 0.68 + this.cue.pulse * 0.22 + this.cue.drive * 0.1;
      const tint = c.i % 2 ? this.cue.secondary : this.cue.primary;
      const a = (0.12 + e * 0.1 + state.bloom * 0.16) * lights * pulse;
      const half = w * c.spread * (0.9 + geometricBloom * 0.1);
      if (compact) {
        // Keep the moving fixture and projected pattern. At this scale its
        // penumbra and bright core occupy the same few pixels near the lamp.
        cone(originX, aimX, landY, half, a * 1.1, tint);
      } else {
        cone(originX, aimX, landY, half * 1.32, a * 0.28, tint);
        cone(originX, aimX, landY, half, a * 0.55, tint);
        cone(originX, aimX, landY, half * 0.32, a * 0.7, tint);
      }
      ctx.save();
      ctx.translate(aimX, landY);
      ctx.scale(1, 0.26);
      const pool = ctx.createRadialGradient(0, 0, 1, 0, 0, half * 1.25);
      pool.addColorStop(0, hexA(tint, a * 0.55));
      pool.addColorStop(0.5, hexA(tint, a * 0.18));
      pool.addColorStop(1, hexA(tint, 0));
      ctx.fillStyle = pool;
      ctx.fillRect(-half * 1.25, -half * 1.25, half * 2.5, half * 2.5);
      ctx.restore();

      const gobo = state.feel.gobo ?? "breakup";
      const motion = state.feel.goboMotion ?? "drift";
      const phase = this.cue.beatPosition;
      this.paintGobo(
        ctx,
        gobo,
        motion,
        aimX,
        landY,
        half * 0.82,
        13 + geometricBloom * 7,
        tint,
        a,
        phase,
        beat,
        state.reduced,
        1,
      );
      if (fullRig && gobo !== "open") {
        this.paintGobo(
          ctx,
          gobo,
          motion,
          originX + (aimX - originX) * 0.55,
          28 + (landY - 28) * 0.55,
          half * 0.34,
          6,
          tint,
          a * 0.45,
          phase,
          beat,
          state.reduced,
          -1,
        );
        this.paintGobo(
          ctx,
          gobo,
          motion,
          originX + (aimX - originX) * 0.78,
          28 + (landY - 28) * 0.78,
          half * 0.55,
          9,
          tint,
          a * 0.55,
          phase,
          beat,
          state.reduced,
          1,
        );
      }
      if (c.i === 4 && gobo !== "open") {
        this.paintGobo(
          ctx,
          gobo,
          motion,
          w * 0.5,
          h * 0.175,
          w * 0.15,
          h * 0.07,
          tint,
          a * 0.32,
          t * 0.45,
          beat,
          state.reduced,
          1,
        );
      }

      if (!state.reduced) {
        for (let d = 0; d < 6; d++) {
          const u = (d + 0.35) / 6;
          const px = originX + (aimX - originX) * u + Math.sin(t * 0.7 + c.i + d) * 4;
          const py = 28 + (landY - 28) * u;
          ctx.globalAlpha = a * 0.45 * (1 - u);
          ctx.fillStyle = tint;
          ctx.fillRect(px, py, 1.2, 1.2);
        }
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  private paintGobo(
    ctx: CanvasRenderingContext2D,
    pattern: GoboPattern,
    motion: GoboMotion,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    tint: string,
    alpha: number,
    t: number,
    beat: number,
    reduced: boolean,
    dir: number,
  ) {
    if (alpha < 0.02 || rx < 3 || ry < 2) return;
    const live = !reduced && motion !== "still";
    let a = alpha;
    ctx.save();
    ctx.translate(cx, cy);
    if (live && motion === "pulse") {
      const k = 0.5 + 0.5 * Math.abs(Math.sin(t * beat));
      const s = 0.84 + 0.2 * k;
      ctx.scale(s, s);
      a *= 0.68 + 0.32 * k;
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    if (live && motion !== "pulse") {
      if (motion === "drift") {
        ctx.rotate(t * 0.05 * dir);
        ctx.translate(Math.sin(t * 0.31) * rx * 0.07, Math.cos(t * 0.23) * ry * 0.05);
      } else if (motion === "spin") {
        ctx.rotate(t * 0.62 * dir);
      } else if (motion === "sweep") {
        ctx.rotate(t * 0.14 * dir);
        ctx.translate(Math.sin(t * 0.85) * rx * 0.32, Math.sin(t * 0.52 + 1.1) * ry * 0.2);
      }
    }

    if (pattern === "open") {
      const ox = live && motion === "sweep" ? Math.sin(t * 0.7) * rx * 0.18 : 0;
      const oy = live && motion === "spin" ? Math.cos(t * 0.5) * ry * 0.12 : 0;
      const g = ctx.createRadialGradient(ox, oy, 1, 0, 0, rx);
      g.addColorStop(0, hexA(tint, a * 0.62));
      g.addColorStop(0.5, hexA(tint, a * 0.22));
      g.addColorStop(1, hexA(tint, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
      ctx.restore();
      return;
    }

    ctx.fillStyle = hexA(tint, a * 0.16);
    ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
    ctx.fillStyle = hexA(tint, a * 0.72);

    if (pattern === "breakup") {
      for (let i = 0; i < BREAKUP.length; i++) {
        const wobble = live && motion === "drift" ? Math.sin(t * 1.1 + i) * rx * 0.04 : 0;
        const { x, y, size: s } = BREAKUP[i]!;
        const px = x * rx + wobble;
        const py = y * ry;
        ctx.beginPath();
        ctx.ellipse(px, py, rx * s, ry * s * 0.7, i * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pattern === "window") {
      const cols = 3;
      const rows = 2;
      const m = Math.min(rx, ry) * 0.1;
      const pw = (rx * 2 - m * (cols + 1)) / cols;
      const ph = (ry * 2 - m * (rows + 1)) / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = -rx + m + c * (pw + m);
          const y = -ry + m + r * (ph + m);
          ctx.beginPath();
          ctx.roundRect(x, y, pw, ph, Math.min(3, m));
          ctx.fill();
        }
      }
    } else if (pattern === "blinds") {
      const slats = 8;
      const gap = (ry * 2) / slats;
      const open = live && motion === "pulse" ? 0.28 + 0.4 * Math.abs(Math.sin(t * beat)) : 0.52;
      const tilt = live && motion === "sweep" ? Math.sin(t * 0.9) * 0.18 : -0.08;
      ctx.rotate(tilt);
      for (let i = 0; i < slats; i++) {
        if (i % 2) continue;
        ctx.fillRect(-rx, -ry + i * gap + gap * 0.12, rx * 2, gap * open);
      }
    } else if (pattern === "dots") {
      const twinkle = live && motion === "pulse";
      for (let y = -2; y <= 2; y++) {
        for (let x = -2; x <= 2; x++) {
          const ox = x * rx * 0.36;
          const oy = y * ry * 0.36;
          if ((ox * ox) / (rx * rx) + (oy * oy) / (ry * ry) > 0.92) continue;
          const k = twinkle ? 0.65 + 0.35 * Math.abs(Math.sin(t * beat + x + y)) : 1;
          ctx.globalAlpha = k;
          ctx.beginPath();
          ctx.arc(ox, oy, Math.min(rx, ry) * 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private paintCrowd(state: DrawState) {
    const { ctx, w, h } = this;
    if (state.tour !== false) return paintTourAudience(ctx, w, h, state, this.cue);
    const crowd = state.feel.crowd;
    if (crowd < 0.03) return;
    const e = Math.min(1, state.energy * 0.8 + this.cue.drive * 0.4);
    const pulse = 0.7 + this.cue.pulse * 0.3;
    const lift = 1 + state.bloom * 0.65;
    const quiet = state.reduced || state.feel.preset === "calm";
    const geometricBloom = quiet ? 0 : state.bloom;
    const reaction = !quiet && !state.demo && (state.status === "playing" || state.status === "paused")
      ? state.crowdReaction : null;
    const elapsed = reaction ? (state.t - reaction.time) / state.speed : -1;

    for (const c of this.crowd) {
      const gallery = c.y < 0.55;
      const inSideRows = !gallery && (c.x < 0.19 || c.x > 0.81);
      const s = c.s * Math.min(1, w / 600);
      const response = inSideRows && reaction && elapsed > 0 && elapsed < 2.35
        ? crowd * crowdWave(reaction, elapsed, (c.y - 0.69) * 1.5 + c.phase * 0.016 + (c.x > 0.81 ? 0.08 : 0))
        : 0;
      const rise = response * s * 4.5;
      const twinkle = state.reduced
        ? 0.7
        : 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(this.cue.clock * (gallery ? 1.7 : 2.4) + c.phase));
      // Foreground silhouettes stay in the wings, behind the opaque highway.
      if (inSideRows) {
        const sway = quiet ? 0 : Math.sin(this.cue.clock * 1.4 + c.phase) * 2;
        const x = c.x * w + sway;
        const y = c.y * h - rise;
        ctx.globalAlpha = crowd * 0.94;
        ctx.fillStyle = "#080d14";
        ctx.strokeStyle = hexA(c.phase > 3 ? "#c4a882" : "#8fd4c4", 0.28 + e * 0.26 + response * 0.22);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(x, y - s * 14, s * 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - s * 8, y + s * 10);
        ctx.quadraticCurveTo(x - s * 9, y - s * 10, x, y - s * 9);
        ctx.quadraticCurveTo(x + s * 9, y - s * 10, x + s * 8, y + s * 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // The same few raised phones catch more light during the wave.
        if (c.phase > 4.65 || (c.phase > 3.95 && response > 0.025)) {
          const phoneX = x + (c.phase > 5.45 ? 1 : -1) * s * 8;
          const phoneY = y - s * (24 + response * 8);
          const idlePhone = c.phase > 4.65 ? 0.3 + twinkle * 0.55 : 0;
          ctx.globalAlpha = crowd * Math.min(1, idlePhone + response * 0.8);
          ctx.fillStyle = c.phase > 5.45 ? "#efe8dc" : state.activeVenue?.accentColor || "#c4a882";
          const width = s * (1.6 + response * 0.7);
          ctx.fillRect(phoneX - width / 2, phoneY - s * 1.6, width, s * 3.2);
          ctx.globalAlpha = crowd * 0.94;
        }

        if (response > 0.025) {
          // Draw the audience wave in the wings, underneath the instrument
          // layer. Each row lifts and settles from the same song-clock cue.
          const reach = s * (11 + response * 18);
          const drift = Math.sin(this.cue.clock * 5 + c.phase) * s * response * 3;
          ctx.strokeStyle = hexA(state.activeVenue?.accentColor || "#c4a882", response * 0.94);
          ctx.lineWidth = 1 + s * 0.7;
          ctx.beginPath();
          ctx.moveTo(x - s * 6, y - s * 4);
          ctx.lineTo(x - s * 10, y - reach * 0.55);
          ctx.lineTo(x - s * 8 + drift, y - reach);
          ctx.moveTo(x + s * 6, y - s * 4);
          ctx.lineTo(x + s * 10, y - reach * 0.55);
          ctx.lineTo(x + s * 8 + drift, y - reach);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = (0.06 + e * 0.3) * twinkle * pulse * lift * crowd * (gallery ? 0.7 : 1);
      ctx.fillStyle = c.phase > 3.2 ? "#efe8dc" : c.phase > 1.6 ? "#c4a882" : "#8fd4c4";
      ctx.beginPath();
      ctx.arc(
        c.x * w,
        c.y * h - geometricBloom * (gallery ? 2 : 4) - rise,
        c.s * (1 + geometricBloom * 0.24),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private paintTruss(state: DrawState) {
    const { ctx, w, h } = this;
    const lights = state.feel.lights;
    // Rear rail and triangulated bracing make the rig read as a physical
    // truss rather than a single flat strip.
    ctx.fillStyle = "rgba(77,86,88,0.72)";
    ctx.fillRect(0, 7, w, 2);
    ctx.strokeStyle = "rgba(157,166,161,0.24)";
    ctx.lineWidth = 1;
    const trussSegments = Math.max(12, Math.round(w / 72));
    const trussStep = w / trussSegments;
    ctx.beginPath();
    for (let i = 0; i < trussSegments; i++) {
      const x = i * trussStep;
      ctx.moveTo(x, 8);
      ctx.lineTo(x + trussStep, 15);
      ctx.moveTo(x + trussStep, 8);
      ctx.lineTo(x, 15);
    }
    ctx.stroke();
    for (const side of [-1, 1]) {
      const x = w * (side < 0 ? 0.055 : 0.945);
      const support = ctx.createLinearGradient(x - 4, 0, x + 4, 0);
      support.addColorStop(0, "rgba(15,20,24,0.9)");
      support.addColorStop(0.5, "rgba(105,114,113,0.58)");
      support.addColorStop(1, "rgba(12,17,21,0.9)");
      ctx.fillStyle = support;
      ctx.fillRect(x - 3, 16, 6, h * 0.25);
      ctx.strokeStyle = "rgba(151,159,153,0.2)";
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const y = 18 + i * h * 0.05;
        ctx.moveTo(x - 3, y);
        ctx.lineTo(x + 3, y + h * 0.05);
        ctx.moveTo(x + 3, y);
        ctx.lineTo(x - 3, y + h * 0.05);
      }
      ctx.stroke();
    }

    const metal = ctx.createLinearGradient(0, 12, 0, 24);
    metal.addColorStop(0, "rgba(239,232,220,0.22)");
    metal.addColorStop(0.4, "rgba(70,64,72,0.95)");
    metal.addColorStop(1, "rgba(20,18,24,0.9)");
    ctx.fillStyle = metal;
    ctx.fillRect(0, 14, w, 6);
    ctx.fillStyle = "rgba(8,6,10,0.7)";
    ctx.fillRect(0, 20, w, 1.5);

    const cue = state.feel.heads ?? "fan";
    const movers = new Map<number, (typeof MOVING_HEADS)[number]>(
      MOVING_HEADS.map((c) => [c.i, c]),
    );
    for (let i = 0; i < 9; i++) {
      const x = w * ((i + 0.5) / 9);
      const lit = 0.4 + this.cue.pulse * 0.35 + this.cue.drive * 0.25;
      const mover = movers.get(i);
      const tint = i % 2 ? this.cue.secondary : this.cue.primary;
      const glow = (0.22 + lit * 0.55) * (0.32 + state.energy * 0.4 + state.bloom * 0.45) * lights;
      ctx.fillStyle = "rgba(36,32,38,0.96)";
      ctx.fillRect(x - 5, 10, 10, 8);
      if (mover) {
        const { aimX, landY } = aimHead(cue, state.reduced, this.cue.clock, w, h, mover);
        const ang = Math.atan2(landY - 22, aimX - x);
        ctx.save();
        ctx.translate(x, 22);
        ctx.rotate(ang - Math.PI / 2);
        ctx.fillStyle = "rgba(28,24,30,0.96)";
        ctx.fillRect(-10, -3, 4, 11);
        ctx.fillRect(6, -3, 4, 11);
        ctx.fillStyle = "rgba(12,10,14,0.96)";
        ctx.beginPath();
        ctx.roundRect(-5.5, 2, 11, 18, 2);
        ctx.fill();
        ctx.fillStyle = "rgba(239,232,220,0.12)";
        ctx.fillRect(-4.5, 5, 9, 1);
        ctx.fillStyle = hexA(tint, glow);
        ctx.beginPath();
        ctx.ellipse(0, 20.5, 5.6, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hexA("#efe8dc", glow * 0.5);
        ctx.beginPath();
        ctx.ellipse(0, 19.6, 2.4, 1.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(12,10,14,0.96)";
        ctx.beginPath();
        ctx.roundRect(x - 8, 18, 16, 15, 2);
        ctx.fill();
        ctx.fillStyle = "rgba(239,232,220,0.12)";
        ctx.fillRect(x - 7, 20, 14, 1);
        ctx.fillStyle = hexA(tint, glow * 0.7);
        ctx.beginPath();
        ctx.ellipse(x, 34, 7, 3.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hexA("#efe8dc", glow * 0.35);
        ctx.beginPath();
        ctx.ellipse(x, 33.2, 3.2, 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(239,232,220,0.2)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - 9, 22);
        ctx.lineTo(x - 12, 15);
        ctx.moveTo(x + 9, 22);
        ctx.lineTo(x + 12, 15);
        ctx.stroke();
      }
    }
  }

  private paintBand(state: DrawState, film?: ReturnType<typeof replayFrame>, truss?: Truss) {
    const { ctx, w, h } = this;
    const beat = state.song.beats.length ? this.cue.beatPosition : state.t * state.song.bpm / 60;
    const atlas = this.bandAtlas.image;
    if ((film || state.tour !== false) && atlas) {
      const width = film?.width ?? w, height = film?.height ?? h;
      const venue = state.activeVenue?.id;
      const lit = state.tour !== false && venue && state.feel.lights > 0;
      if (lit && !film?.close) {
        if (this.reflections?.source !== atlas || this.reflections.width !== width || this.reflections.height !== height) {
          this.reflections = { source: atlas, width, height, image: createFootprints(atlas, width, height) };
        }
        ctx.save();
        ctx.globalAlpha = (venue === "garage" ? 0.38 : 0.84) * state.feel.lights;
        ctx.drawImage(this.reflections.image, 0, 0.31 * height, width, height * 80 / 790);
        ctx.restore();
      }
      const exposure = lit && !state.reduced && state.feel.preset !== "calm"
        ? this.rim.texture(atlas, venue, state.feel.lights) : undefined;
      paintTourBand(ctx, width, height, state, beat, atlas, !film, exposure, truss, this.stageQuality, film?.coverage);
      return;
    }
    const animated = (state.status === "playing" || (film && state.status === "paused"))
      && state.t >= 0 && !state.reduced && state.feel.preset !== "calm";
    for (const f of BAND_FIGURES) {
      const on = state.players.some((p) => p.id === f.id && p.enabled);
      const mark = film && bandMark(film.width, film.height, f.id);
      const size = mark?.size ?? Math.min(120, w * 0.2, h * 0.24);
      const y = mark ? mark.floor - size * 0.86 : h * 0.25 - size;
      const x = (mark?.center ?? w * f.x) - size / 2;
      ctx.save();
      ctx.globalAlpha = on || film ? 1 : 0.58;
      if (!atlas && animated && on) {
        let strike = 0;
        for (let index = state.flashes.length - 1; index >= 0; index--) {
          const flash = state.flashes[index]!;
          if (flash.player !== f.id || flash.kind !== "hit" || flash.until <= state.now) continue;
          strike = clamp((flash.until - state.now) / 0.16, 0, 1);
          break;
        }
        const pose = performerPose(f.id, beat, strike);
        // The atlas leaves a sixteenth of each cell transparent below the feet.
        const plantedY = y + size * 0.86;
        const plantedX = x + size / 2;
        ctx.translate(plantedX, plantedY);
        ctx.rotate(pose.lean);
        ctx.scale(pose.scaleX, pose.scaleY);
        ctx.translate(-plantedX, -plantedY);
      }
      if (atlas) {
        paintCompactPlayer(ctx, atlas, state, beat, f.id, x, y, size);
      } else {
        let art = this.performerArt.get(f.id);
        if (!art) {
          art = createPerformerArt(f.id);
          this.performerArt.set(f.id, art);
        }
        ctx.drawImage(art, x, y, size, size);
      }
      ctx.restore();
    }
  }

  private paintHighways(state: DrawState) {
    const { ctx, w, h } = this;
    const active = state.players.filter((p) => p.enabled);
    const pw = w / Math.max(1, active.length);
    const hit = h * 0.78;
    const tour = state.tour !== false;
    const wideSolo = tour && active.length === 1 && w >= 1000;
    const boosted = tour && state.overdriveActive && state.feel.lights > 0;
    const far = h * (tour ? 0.345 : 0.2);
    const look = 2.7 * state.speed;
    const geom = new Map<Instrument, Geom>();
    const t = state.t;
    const quiet = state.reduced || state.feel.preset === "calm";
    const contrast = state.feel.highContrast === true;
    const animateSustains = !contrast && !quiet && state.feel.trails > 0;
    const sustainBeat = state.song.beats.length ? this.cue.beatPosition : t * state.song.bpm / 60;
    this.active = active;
    if (this.decks.length > active.length) this.decks.length = active.length;

    active.forEach((p, pi) => {
      const judge = state.judges.get(p.id);
      if (!judge) return;
      const marks = state.solo?.id === p.id ? state.solo.marked : undefined;
      const lanes = judge.lanes;
      const laneCount = lanes.length;
      if (!laneCount) return;
      const strings = p.type === "guitar" && state.song.guitarMode === "strings";
      const buttons = !strings && state.controller?.id === p.id ? state.controller.labels : undefined;
      const cx = pw * (pi + 0.5);
      const bw = Math.min(
        active.length === 1 ? w * 0.72 : pw * 0.9,
        active.length === 1 ? 720 : 520,
      );
      const tw = bw * 0.28;
      const drums = p.type === "drums" && state.song.matching !== "rhythm";
      const apron = wideSolo ? 1.26 : 1.14;
      const point = (lane: number, progress: number) => {
        const f = clamp(progress, -0.08, Math.max(apron, 1.18));
        const depth = Math.pow(Math.max(0, f), 1.72);
        const railW = tw + (bw - tw) * depth;
        const gutter = Math.max(12, railW * 0.06);
        const width = Math.max(railW * 0.8, railW - gutter * 2);
        return {
          x: cx + (lane / laneCount - 0.5) * width,
          y: far + (hit - far) * depth,
          width,
          railW,
          scale: 0.22 + 0.78 * depth,
        };
      };
      const rail = (side: number, progress: number) => {
        const p = point(0, progress);
        return { x: cx + (side - 0.5) * p.railW, y: p.y };
      };
      const progress = (nt: number) => 1 - (nt - t) / look;
      const playerGeom = { point, n: laneCount, hit, cx, bw };
      geom.set(p.id, playerGeom);

      const tl = rail(0, 0);
      const tr = rail(1, 0);
      const bl = rail(0, apron);
      const br = rail(1, apron);

      const hot = !tour && state.combo >= 20;
      const railColor = hot ? "#c4a882" : tour ? "#99e5dc" : "#8fd4c4";
      // Even the flared apron and its glows belong to this player alone.
      ctx.save();
      ctx.beginPath();
      ctx.rect(pi * pw, 0, pw, h);
      ctx.clip();
      const bed = (ctx: CanvasRenderingContext2D) => {
        const track = ctx.createLinearGradient(0, far, 0, hit);
        track.addColorStop(0, strings ? "#303330" : tour ? "#27303c" : "#24343d");
        track.addColorStop(0.3, strings ? "#1c2221" : tour ? "#101826" : "#101c26");
        track.addColorStop(1, strings ? "#0e1518" : tour ? "#0c1322" : "#070d16");
        this.poly(
          [
            [tl.x, tl.y],
            [tr.x, tr.y],
            [br.x, br.y],
            [bl.x, bl.y],
          ],
          track,
          hexA(railColor, tour ? 0.38 : 0.38 + state.bloom * 0.25),
          1.6, ctx,
        );

        if (strings && !contrast) {
          // Quiet, lengthwise ebony grain gives the strings a physical surface.
          // This remains a time highway: no decorative fret wires or inlays
          // compete with its moving beat grid or the authored fret numbers.
          ctx.strokeStyle = "rgba(196,168,130,0.045)";
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          for (let grain = 0; grain < 18; grain++) {
            const lane = (grain + 0.45 + noise(grain + 4) * 0.2) / 18 * laneCount;
            const distant = point(lane, 0);
            const near = point(lane, 1.14);
            ctx.moveTo(distant.x, distant.y);
            ctx.lineTo(near.x, near.y);
          }
          ctx.stroke();
        }

        // Machined rail edges have physical width without moving the hit line.
        for (const side of [0, 1]) {
          const near = rail(side, apron);
          const distant = rail(side, 0);
          const out = side === 0 ? -1 : 1;
          const metal = ctx.createLinearGradient(distant.x, distant.y, near.x, near.y);
          metal.addColorStop(0, strings ? "#7d847a" : "#53696d");
          metal.addColorStop(0.5, strings ? "#29302e" : "#1c303c");
          metal.addColorStop(0.85, strings ? "#b1b8a7" : "#8aafa9");
          metal.addColorStop(1, strings ? "#414941" : "#243943");
          this.poly(
            [
              [distant.x, distant.y],
              [distant.x + out * 3, distant.y],
              [near.x + out * 9, near.y + 4],
              [near.x, near.y],
            ],
            metal, undefined, 1, ctx,
          );
          const tint = boosted ? side === 0 ? "#ffc36a" : "#d5abff" : railColor;
          ctx.strokeStyle = hexA(tint, tour ? 0.94 : 0.55 + state.bloom * 0.3);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(distant.x, distant.y);
          ctx.lineTo(near.x, near.y);
          ctx.stroke();

          if (tour && bw >= 260) {
            // Scale the notch lengths with the projected gutter. Two batched
            // paths give us the large and small divisions on the same rail.
            const startGap = (tw - point(0, 0).width) / 2;
            const endGap = (point(0, apron).railW - point(0, apron).width) / 2;
            for (const major of [true, false]) {
              ctx.beginPath();
              for (let tick = 0; tick < 32; tick++) {
                if ((tick % 4 === 0) !== major) continue;
                const fraction = tick / 32;
                const gap = startGap + (endGap - startGap) * fraction;
                const x = distant.x + (near.x - distant.x) * fraction;
                const y = distant.y + (near.y - distant.y) * fraction;
                ctx.moveTo(x - out * 3, y);
                ctx.lineTo(x - out * gap * (major ? 0.63 : 0.38), y);
              }
              ctx.strokeStyle = hexA(tint, major ? 0.72 : 0.3);
              ctx.lineWidth = major ? 1.8 : 1;
              ctx.stroke();
            }
          }
        }

        for (let i = 0; i < laneCount; i++) {
          const a = point(i, 0);
          const b = point(i + 1, 0);
          const c = point(i + 1, apron);
          const d = point(i, apron);
          this.poly(
            [
              [a.x, a.y],
              [b.x, b.y],
              [c.x, c.y],
              [d.x, d.y],
            ],
            contrast ? i % 2 ? HIGH_CONTRAST.alternate : HIGH_CONTRAST.ink
            : strings
              ? i % 2 ? "rgba(239,232,220,0.018)" : "rgba(0,0,0,0.035)"
              : tour ? i % 2 ? "rgba(3,9,29,0.38)" : "rgba(6,10,23,0.08)"
              : i % 2 ? "rgba(143,212,196,0.07)" : "rgba(0,0,0,0.18)",
            undefined, 1, ctx,
          );
        }
      };
      if (tour) {
        // Rasterize the stationary deck at native backing resolution. Keep
        // one crop per occupied player slot. No assets or text are baked in.
        const key = [active.length, laneCount, strings, contrast, !!boosted].join("/");
        const dpr = this.dpr;
        const left = Math.floor(Math.max(pi * pw, bl.x - 12) * dpr);
        const top = Math.floor(far * dpr) - 3;
        const width = Math.ceil(Math.min((pi + 1) * pw, br.x + 12) * dpr) - left;
        const height = Math.ceil(Math.min(h, bl.y + 6) * dpr) - top;
        let slot = this.decks[pi];
        if (slot?.key !== key) {
          const image = slot?.image ?? document.createElement("canvas");
          image.width = Math.max(1, width);
          image.height = Math.max(1, height);
          const brush = image.getContext("2d")!;
          brush.setTransform(dpr, 0, 0, dpr, -left, -top);
          bed(brush);
          this.decks[pi] = slot = { key, image };
        }
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(slot.image, left, top);
        ctx.restore();
      } else bed(ctx);

      const nextAt = nextVisibleLaneTimes(judge.notes, laneCount, t, look);
      const heldLanes = new Set<number>();
      for (const n of judge.activeHolds) heldLanes.add(n.lane);
      const laneFlashes = new Map<number, Flash>();
      for (const flash of state.flashes) {
        if (flash.player !== p.id || flash.until <= state.now) continue;
        const previous = laneFlashes.get(flash.lane);
        // A press arrives before its judgment. Show the newest outcome rather
        // than letting that earlier press conceal a miss on the same lane.
        if (flash.kind !== "press" || !previous || previous.kind === "press") {
          laneFlashes.set(flash.lane, flash);
        }
      }

      for (let i = 0; i < laneCount; i++) {
        const c = point(i + 1, apron);
        const d = point(i, apron);
        const flash = laneFlashes.get(i);
        const pressing = (state.pressed.get(`${p.id}:${i}`) || 0) > state.now || heldLanes.has(i);
        const soon = Number.isFinite(nextAt[i]) ? progress(nextAt[i]!) : -1;
        if (!contrast && soon > 0.55 && soon < 1.08) {
          const k = clamp((soon - 0.55) / 0.45, 0, 1) * state.feel.trails;
          const aa = point(i, 0.62);
          const bb = point(i + 1, 0.62);
          this.poly(
            [
              [aa.x, aa.y],
              [bb.x, bb.y],
              [c.x, c.y],
              [d.x, d.y],
            ],
            hexA(lanes[i]!.color, tour ? k * 0.12 : 0.08 + k * 0.22),
          );
        }
        if (!contrast && (flash || pressing) && flash?.kind !== "miss" && flash?.kind !== "extra") {
          const aa = point(i, 0.7);
          const bb = point(i + 1, 0.7);
          this.poly(
            [
              [aa.x, aa.y],
              [bb.x, bb.y],
              [c.x, c.y],
              [d.x, d.y],
            ],
            hexA(lanes[i]!.color, (flash ? 0.32 : 0.16) * (tour ? 0.44 : 1)),
          );
        }
        if (strings) {
          const stringTop = point(i + 0.5, 0);
          const stringBottom = point(i + 0.5, apron);
          const string = lanes[i]!.guitarString ?? 1;
          const gauge = STRING_GAUGES[string];
          const wound = string >= 4;
          const steel = ctx.createLinearGradient(0, far, 0, stringBottom.y);
          steel.addColorStop(0, wound ? "#706b55" : "#657477");
          steel.addColorStop(0.65, wound ? "#ae9974" : "#b3c5c5");
          steel.addColorStop(1, wound ? "#d8c39c" : "#e0e9e5");
          // Project the gauge as well as the string's position. Low strings
          // are thicker and warmer; plain high strings have a silver edge.
          this.poly([
            [stringTop.x - gauge * 0.24, stringTop.y],
            [stringTop.x + gauge * 0.24, stringTop.y],
            [stringBottom.x + gauge * 0.72, stringBottom.y],
            [stringBottom.x - gauge * 0.72, stringBottom.y],
          ], "rgba(0,0,0,0.6)");
          this.poly([
            [stringTop.x - gauge * 0.12, stringTop.y],
            [stringTop.x + gauge * 0.12, stringTop.y],
            [stringBottom.x + gauge * 0.5, stringBottom.y],
            [stringBottom.x - gauge * 0.5, stringBottom.y],
          ], steel);
          ctx.beginPath();
          ctx.moveTo(stringTop.x - gauge * 0.09, stringTop.y);
          ctx.lineTo(stringBottom.x - gauge * 0.28, stringBottom.y);
          ctx.strokeStyle = wound ? "rgba(239,232,220,0.48)" : "rgba(239,232,220,0.7)";
          ctx.lineWidth = 0.55;
          ctx.stroke();
        }
      }

      for (let i = 0; i <= laneCount; i++) {
        const a = point(i, 0);
        const b = point(i, apron);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = contrast ? HIGH_CONTRAST.divider : i === 0 || i === laneCount
          ? boosted ? i === 0 ? "#ffc36a" : "#d5abff" : "rgba(239,232,220,0.32)"
          : strings ? "rgba(239,232,220,0.025)" : "rgba(194,209,224,0.17)";
        ctx.lineWidth = i === 0 || i === laneCount ? 1.8 : contrast ? 1.4 : 0.9;
        ctx.stroke();
      }

      const first = rendererBeatStart(state.song.beats, t, look);
      for (
        let bi = first;
        bi < state.song.beats.length && state.song.beats[bi]!.time < t + look;
        bi++
      ) {
        const beat = state.song.beats[bi]!;
        const pr = progress(beat.time);
        if (pr < 0 || pr > 1.14) continue;
        const a = rail(0, pr);
        const b = rail(1, pr);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = beat.bar ? "rgba(239,232,220,0.32)" : "rgba(239,232,220,0.12)";
        ctx.lineWidth = beat.bar ? 1.6 : 0.85;
        ctx.stroke();
      }

      if (contrast) {
        ctx.fillStyle = HIGH_CONTRAST.ink;
        ctx.fillRect(pi * pw, hit + 8, pw, h - hit);
      } else if (tour) {
        const fade = ctx.createLinearGradient(0, hit + 8, 0, h);
        fade.addColorStop(0, "rgba(6,8,17,0)");
        fade.addColorStop(0.5, "rgba(6,8,17,0.7)");
        fade.addColorStop(1, "rgba(6,8,17,0.97)");
        ctx.fillStyle = fade;
        ctx.fillRect(pi * pw, hit + 8, pw, h - hit);
      }
      const a = rail(0, 1);
      const b = rail(1, 1);
      if (strings) {
        // The brushed strike plate belongs to the timing receptor, not a
        // numbered physical fret. Its position never changes the hit line.
        const plateTopLeft = rail(0, 0.982);
        const plateTopRight = rail(1, 0.982);
        const plateBottomLeft = rail(0, 1.03);
        const plateBottomRight = rail(1, 1.03);
        const plate = ctx.createLinearGradient(0, plateTopLeft.y, 0, plateBottomLeft.y);
        plate.addColorStop(0, "#7b847b");
        plate.addColorStop(0.15, "#353e3c");
        plate.addColorStop(0.7, "#141d21");
        plate.addColorStop(1, "#6b7670");
        this.poly([
          [plateTopLeft.x, plateTopLeft.y], [plateTopRight.x, plateTopRight.y],
          [plateBottomRight.x, plateBottomRight.y], [plateBottomLeft.x, plateBottomLeft.y],
        ], plate, "rgba(239,232,220,0.28)", 0.8);
      }
      ctx.save();
      ctx.shadowColor = boosted ? "#ffc36a" : railColor;
      ctx.shadowBlur = contrast ? 0 :
        (28 + state.energy * 22 + state.bloom * 36) * (0.25 + 0.75 * state.feel.trails);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (contrast) {
        ctx.strokeStyle = HIGH_CONTRAST.ink;
        ctx.lineWidth = 9;
        ctx.stroke();
      }
      ctx.strokeStyle = contrast ? HIGH_CONTRAST.strike : "rgba(239,232,220,1)";
      ctx.lineWidth = contrast ? 5 : tour ? 3.5 : 3.4 + state.bloom * 3.2 * state.feel.trails;
      ctx.stroke();
      ctx.restore();

      const beatPulse = quiet ? 0 : 0.5 + 0.5 * Math.abs(Math.sin(sustainBeat * Math.PI));
      const compactHints = !wideSolo && h < 500;
      const hintOffset = wideSolo ? clamp(h * 0.056, 30, 42) : 24;
      const bindingOffset = wideSolo ? clamp(h * 0.091, 49, 68) : 39;
      const lw = point(0, 1).width / laneCount;
      const lettering = laneLettering({
        width: lw, wideSolo, players: active.length, drums, strings, compact: compactHints,
      });
      for (let lane = 0; lane < laneCount; lane++) {
        const mid = point(lane + 0.5, 1);
        const rx = Math.min(lw * 0.36, laneCount === 1 ? 64 : 32);
        const flash = laneFlashes.get(lane);
        const missed = flash?.kind === "miss" || flash?.kind === "extra";
        const pressing =
          (state.pressed.get(`${p.id}:${lane}`) || 0) > state.now || heldLanes.has(lane);
        const soon = Number.isFinite(nextAt[lane]) ? progress(nextAt[lane]!) : -1;
        const live = Boolean(flash || pressing);
        const squash = contrast || quiet || missed || tour ? 1 : live ? 1.28 : soon > 0.88 ? 1.1 : 1 + beatPulse * 0.04;
        const tint = missed ? GRADE_COLOR.miss : lanes[lane]!.color;
        const housingW = Math.max(1, Math.min(rx + 5, lw * 0.46 - 0.6));
        const housingH = Math.min(tour ? 16 : 12, Math.max(5, lw * 0.32));
        const receptorH = Math.min(8, Math.max(3, lw * 0.24));
        const receptorW = Math.min(rx * squash, Math.max(1, lw / 2 - 1.5));
        const outline = (xRadius: number, yRadius: number) => {
          ctx.beginPath();
          if (drums || !tour || strings) {
            ctx.ellipse(mid.x, hit, xRadius, yRadius, 0, 0, Math.PI * 2);
          } else if (p.type === "bass") {
            ctx.roundRect(mid.x - xRadius, hit - yRadius, 2 * xRadius, 2 * yRadius, yRadius * 0.4);
          } else {
            const inset = Math.min(xRadius * 0.32, yRadius * 0.5);
            ctx.moveTo(mid.x - xRadius, hit);
            ctx.lineTo(mid.x - xRadius + inset, hit - yRadius);
            ctx.lineTo(mid.x + xRadius - inset, hit - yRadius);
            ctx.lineTo(mid.x + xRadius, hit);
            ctx.lineTo(mid.x + xRadius - inset, hit + yRadius);
            ctx.lineTo(mid.x - xRadius + inset, hit + yRadius);
            ctx.closePath();
          }
        };
        outline(housingW, housingH);
        ctx.fillStyle = "#060b12";
        ctx.fill();
        ctx.strokeStyle = contrast ? (missed ? HIGH_CONTRAST.error : HIGH_CONTRAST.strike) : tour ? tint : "#647777";
        ctx.lineWidth = contrast ? (lw > 38 ? 3 : 1.8) : tour && lw > 38 ? 2.4 : 1.2;
        ctx.stroke();
        outline(receptorW, tour ? housingH * 0.74 : receptorH / squash);
        ctx.fillStyle = contrast ? (live && !missed ? tint : HIGH_CONTRAST.ink)
          : hexA(tint, missed ? 0 : live ? 0.6 : soon > 0.82 ? 0.28 : 0.12);
        ctx.fill();
        if (!tour) {
          ctx.strokeStyle = hexA(tint, live ? 1 : soon > 0.7 ? 0.9 : 0.75);
          ctx.lineWidth = live ? 2.6 : 1.5;
          ctx.stroke();
        }
        if (missed) {
          const mark = Math.min(6, rx * 0.68);
          ctx.beginPath();
          if (flash.kind === "extra") ctx.arc(mid.x, hit, mark, 0, Math.PI * 2);
          else {
            ctx.moveTo(mid.x - mark, hit - mark);
            ctx.lineTo(mid.x + mark, hit + mark);
            ctx.moveTo(mid.x + mark, hit - mark);
            ctx.lineTo(mid.x - mark, hit + mark);
          }
          ctx.strokeStyle = "#faf4e6";
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (live && !quiet && !contrast) {
          ctx.save();
          ctx.shadowColor = tint;
          ctx.shadowBlur = 18;
          outline(rx * 0.55, 4);
          ctx.fillStyle = hexA("#faf4e6", 0.72);
          ctx.fill();
          ctx.restore();
        }
        const outcome = !heldLanes.has(lane) && !missed && judge.holdOutcomes.get(lane);
        if (outcome && (state.status === "playing" || state.status === "paused")) {
          const age = (t - outcome.time) / state.speed;
          if (age >= 0 && age < 0.45) {
            this.paintHoldOutcome(mid.x, hit, receptorW, outcome.completed, age, animateSustains, contrast);
          }
        }
        const code = !strings && active.length < 3 ? KEYS[p.id][lane] : undefined;
        const button = buttons?.[lane];
        const binding = button ?? (code && keyLabel(code));
        const singleRow = compactHints || (active.length > 2 && (!buttons || lettering.stagger));
        let hint = strings && !compactHints ? `S${lanes[lane]!.guitarString}` : lanes[lane]!.short;
        if (singleRow && binding) {
          // Prioritize the assigned button in tight lanes or short viewports where
          // a second row would compete with the timing gauge.
          const combined = `${hint} · ${binding}`;
          ctx.font = `700 ${lettering.pitch}px 'IBM Plex Sans', system-ui, sans-serif`;
          if (ctx.measureText(combined).width <= lw - 4) hint = combined;
          else if (button) hint = button;
        }
        // Stagger tight pitch labels instead of dropping meaningful sharps or
        // squeezing them illegibly. Both rows finish above the feedback strip.
        const hintY = hit + (lettering.stagger ? 20 + (lane % 2) * 9 : hintOffset);
        const restingColor = binding && !singleRow ? "#c5d1e6" : "#faf4e6";
        this.text(
          hint,
          mid.x,
          hintY,
          lettering.pitch,
          contrast ? HIGH_CONTRAST.strike : tour && !live ? restingColor : lanes[lane]!.color,
          "700",
          lettering.available,
        );
        if (strings && !compactHints) {
          const tuning = lanes[lane]!.name.split(" · ")[1] ?? lanes[lane]!.short.replace(/^\d+\s*/, "");
          this.text(tuning, mid.x, hit + bindingOffset, lettering.tuning, contrast ? HIGH_CONTRAST.face : "#b1b9c6", "600", lw - 2);
        } else if (binding && !singleRow) {
          const y = hit + bindingOffset;
          if (contrast) {
            const width = Math.min(lw - 2, lettering.key * (0.75 * binding.length + 0.65));
            ctx.fillStyle = HIGH_CONTRAST.face;
            ctx.fillRect(mid.x - width / 2, y - lettering.key * 0.59, width, lettering.key * 1.18);
          }
          this.text(binding, mid.x, y, lettering.key, contrast ? HIGH_CONTRAST.ink : "#fff6de", "700", lw - 3);
        }
      }

      const readability = highwayReadability(judge.notes, t, state.speed);
      if (!contrast) this.paintHitEffects(state, p.id, playerGeom, active.length >= 3 || readability.visibleDensity >= 10);
      if (wideSolo) {
        const x = a.x - 80;
        const ink = contrast ? HIGH_CONTRAST.strike : "#b1b9c6";
        this.text(strings ? "STRING" : drums ? (buttons ? "DRUM" : "PAD") : laneCount === 1 ? "TAP" : p.type === "guitar" && state.song.guitarMode ? "FRET" : "PITCH",
          x, hit + hintOffset, 12, ink, "700");
        this.text(strings ? "TUNING" : buttons ? "PAD" : "KEY", x, hit + bindingOffset, 12, ink, "700");
      }
      if (!tour || active.length > 1) {
        const name = (active.length > 1 ? `P${pi + 1}  ·  ` : "") + p.label.toUpperCase();
        const playing = state.status === "playing" || state.status === "paused";
        const text = playing ? `${name}   /   ${judge.stats.combo} STREAK   ${judge.multiplier}×` : name;
        const barWidth = Math.min(pw - 8, 246);
        ctx.fillStyle = "rgba(6,8,17,0.9)";
        ctx.fillRect(cx - barWidth / 2, far - 27, barWidth, 26);
        ctx.font = "600 12px 'IBM Plex Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#93f5da";
        ctx.fillText(text, cx, far - 14, barWidth - 8);
      }

      const visibleNoteProgress = (n: ChartNote) => {
        const isHeld = n.hold === "held";
        const isPop = n.state === 1 && !isHeld && n.hitAt != null && t - n.hitAt < 0.14;
        const pr = isHeld || isPop ? 1 : progress(n.time);
        if (pr < -0.04 || pr > 1.2 || (n.state === 1 && !isHeld && !isPop)) return null;
        return pr;
      };
      const drawChordBridge = (n: ChartNote) => {
        if (!n.chord || !n.lanes || n.lanes.length < 2 || n.lanes[0] !== n.lane) return;
        const pr = visibleNoteProgress(n);
        if (pr == null) return;
        const first = point(n.lanes[0] + 0.5, pr);
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        let sumX = first.x;
        for (let i = 1; i < n.lanes.length; i++) {
          const mate = point(n.lanes[i]! + 0.5, pr);
          ctx.lineTo(mate.x, mate.y);
          sumX += mate.x;
        }
        ctx.strokeStyle = hexA("#efe8dc", n.state === 2 ? 0.12 : 0.55);
        ctx.lineWidth = Math.max(1, first.scale * 1.8);
        ctx.stroke();
        if ((!wideSolo || !state.song.harmony?.length) && pr > 0.42 && n.name && readability.showChordLabels) {
          this.text(
            `${n.roman ? n.roman + "  " : ""}${n.name}`,
            sumX / n.lanes.length,
            first.y - (strings ? 30 : 20),
            active.length > 2 ? 11 : 14,
            n.state === 2 ? "rgba(211,106,106,0.55)" : "#efe8dc",
            "700",
          );
        }
      };
      const drawSustain = (n: ChartNote) => {
        if (!judge.isHold(n) || n.time + n.duration <= t) return;
        const pr = visibleNoteProgress(n);
        if (pr == null) return;
        const isHeld = n.hold === "held";
        const color = lanes[n.lane]!.color;
        const tailProgress = progress(n.time + n.duration);
        const tailPr = clamp(tailProgress, 0, 1);
        const tail = point(n.lane + 0.5, tailPr);
        // Project both edges so even the brightest active trail stays in its lane.
        const ribbon = (halfLane: number, fill: string) => {
          const tl = point(n.lane + 0.5 - halfLane, tailPr);
          const tr = point(n.lane + 0.5 + halfLane, tailPr);
          const bl = point(n.lane + 0.5 - halfLane, pr);
          const br = point(n.lane + 0.5 + halfLane, pr);
          this.poly([[tl.x, tl.y], [tr.x, tr.y], [br.x, br.y], [bl.x, bl.y]], fill);
        };
        ctx.save();
        if (isHeld && animateSustains) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 8 * state.feel.trails;
        }
        const width = readability.sustainScale;
        if (marks?.has(n)) {
          // A pair of gold rails keeps held targets distinct right to the
          // tail cap without covering the lane colour or contrast stripe.
          const edge = (isHeld ? .2 : .14) * width;
          const gap = Math.min(.008, laneCount / bw);
          ribbon(edge + gap * 4.5, "#ffcc59");
          ribbon(edge + gap, "#101326");
        }
        if (contrast && n.state !== 2) {
          // Two bright rails and a dark channel distinguish tails from heads.
          // Held tails widen even with motion and trail effects switched off.
          ribbon((isHeld ? 0.19 : 0.14) * width, isHeld ? HIGH_CONTRAST.strike : HIGH_CONTRAST.hold);
          ribbon((isHeld ? 0.055 : 0.035) * width, HIGH_CONTRAST.ink);
        } else {
          ribbon((isHeld ? 0.2 : 0.13) * width, hexA(color, n.state === 2 ? 0.12 : isHeld ? 0.58 : 0.32));
          ctx.shadowBlur = 0;
          ribbon((isHeld ? 0.065 : 0.045) * width, hexA(color, n.state === 2 ? 0.2 : 1));
          ribbon(0.014 * width, hexA("#fffdf0", n.state === 2 ? 0.08 : isHeld ? 0.94 : 0.55));
        }
        if (isHeld && animateSustains) {
          // The beat moves the chevrons from the strike plate toward the tail.
          // Clip each one to the visible sustain, including clipped passages.
          const spacing = 0.19;
          const phase = (Math.max(0, sustainBeat) % 1) * spacing;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          for (let at = 0.93 - phase; at > tailPr + 0.03; at -= spacing) {
            const left = point(n.lane + 0.33, at + 0.035);
            const tip = point(n.lane + 0.5, at);
            const right = point(n.lane + 0.67, at + 0.035);
            const fade = Math.min(1, (at - tailPr) * 10, (1 - at) * 8);
            ctx.strokeStyle = hexA("#e8fff4", 0.78 * fade * state.feel.trails);
            ctx.lineWidth = 0.65 + tip.scale * 0.95;
            ctx.beginPath();
            ctx.moveTo(left.x, left.y);
            ctx.lineTo(tip.x, tip.y);
            ctx.lineTo(right.x, right.y);
            ctx.stroke();
          }
        }
        // An offscreen end stays open. A visible held end uses a distinct cap.
        if (tailProgress >= 0) {
          const capLeft = point(n.lane + 0.36, tailPr);
          const capRight = point(n.lane + 0.64, tailPr);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(capLeft.x, tail.y);
          ctx.lineTo(capRight.x, tail.y);
          ctx.strokeStyle = contrast && n.state !== 2 ? HIGH_CONTRAST.strike : hexA(color, n.state === 2 ? 0.2 : 0.9);
          ctx.lineWidth = Math.max(2, tail.scale * 5);
          ctx.stroke();
          ctx.strokeStyle = hexA("#efe8dc", n.state === 2 ? 0.1 : isHeld ? 0.95 : 0.72);
          ctx.lineWidth = Math.max(0.8, tail.scale * 1.5);
          ctx.stroke();
          if (isHeld) {
            const half = Math.min((capRight.x - capLeft.x) * 0.35, 4);
            const height = 1.3 + 2 * tail.scale;
            this.poly([[tail.x, tail.y - height], [tail.x + half, tail.y],
              [tail.x, tail.y + height], [tail.x - half, tail.y]], "#efe8dc");
          }
        }
        ctx.restore();
      };
      const drawNote = (n: ChartNote) => {
        const pr = visibleNoteProgress(n);
        if (pr == null) return;
        const isHeld = n.hold === "held";
        const isPop = n.state === 1 && !isHeld && n.hitAt != null && t - n.hitAt < 0.14;
        const popK = isPop && n.hitAt != null ? clamp((t - n.hitAt) / 0.14, 0, 1) : 0;
        const color = lanes[n.lane]!.color;
        const pos = point(n.lane + 0.5, pr);
        const lw = pos.width / laneCount;

        const alpha = n.state === 2 ? 0.22 : isPop ? 0.95 * (1 - popK) : contrast ? 1 : 0.95;
        const grow = (quiet || !isPop ? 1 : 1 + popK * 0.12) * readability.attackScale;
        const mark = marks?.get(n);
        if (strings && n.guitarPosition) {
          // Authored fret numbers are the target; zero is an open string.
          // Keep the face upright so perspective never distorts the number.
          const fret = String(n.guitarPosition.fret);
          const open = n.guitarPosition.fret === 0;
          const faceW = Math.min(lw * 0.86, Math.max(18, 66 * pos.scale * grow));
          const fontSize = Math.max(7, Math.min(24, faceW / (fret.length * 0.68 + 0.3)));
          const faceH = fontSize + Math.max(4, 8 * pos.scale);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          if (open) {
            // A ring is the open-string convention; retain the explicit 0
            // so its meaning remains clear without learning a color code.
            const radius = Math.min(faceW, faceH + 4 * pos.scale) / 2;
            ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
          } else {
            ctx.roundRect(pos.x - faceW / 2, pos.y - faceH / 2, faceW, faceH, Math.min(5, faceW / 4));
          }
          ctx.fillStyle = contrast ? HIGH_CONTRAST.face : isHeld ? "#14272b" : "#0a1017";
          ctx.fill();
          ctx.strokeStyle = contrast ? HIGH_CONTRAST.ink : color;
          ctx.lineWidth = isHeld ? 2.5 : Math.max(1.2, 2 * pos.scale);
          ctx.stroke();
          if (!open && !contrast) {
            ctx.beginPath();
            ctx.moveTo(pos.x - faceW * 0.28, pos.y - faceH / 2 + 2);
            ctx.lineTo(pos.x + faceW * 0.28, pos.y - faceH / 2 + 2);
            ctx.strokeStyle = "rgba(239,232,220,0.45)";
            ctx.lineWidth = Math.max(0.7, pos.scale);
            ctx.stroke();
          }
          ctx.fillStyle = contrast ? HIGH_CONTRAST.ink : "#efe8dc";
          ctx.font = `600 ${fontSize}px 'IBM Plex Mono', ui-monospace, monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(fret, pos.x, pos.y, Math.max(4, faceW - 3));
          if (mark) paintSoloRim(ctx, pos.x, pos.y, faceW, faceH, lw, mark === "perfect" && n.state === 0);
          ctx.restore();
          return;
        }
        const strum =
          !strings && state.strumGuide && (p.type === "guitar" || state.song.matching === "rhythm")
            ? suggestedStrum(state.song, n.time)
            : undefined;
        // The projected lane already narrows toward the band. Applying
        // pos.scale to its width again would erase the far attacks.
        const family = state.song.matching === "rhythm" ? "rhythm" : p.type;
        const limit = laneCount === 1 ? 136 : family === "bass" ? 79 : 68;
        const faceW = Math.min(lw * 0.84, limit * (0.2 + pos.scale * 0.8)) * grow;
        const faceH = (strum ? 34 : family === "bass" ? 19 : 24) * (0.33 + 0.67 * pos.scale) * grow;
        const drawW = faceW * (224 / 164);
        const drawH = Math.min(faceH * (104 / 48), Math.max(9, drawW * (strum ? 1.05 : 0.86)));
        const artKey = `${family}:${color}:${drums}:${drums ? n.lane : ""}:${strum ?? "none"}:${contrast}`;
        let art = this.noteArt.get(artKey);
        if (!art) {
          art = createNoteArt(color, family, n.lane, strum, contrast);
          this.noteArt.set(artKey, art);
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(art, pos.x - drawW / 2, pos.y - drawH / 2, drawW, drawH);
        if (mark) paintSoloRim(ctx, pos.x, pos.y, faceW, drawH * 48 / 104, lw, mark === "perfect" && n.state === 0);
        ctx.restore();
      };

      const notes = judge.notes;
      const candidates = rendererNoteWindow(notes, t, state.speed);
      // Cap both passes just beyond the far edge used by visibleNoteProgress.
      const visibleEnd = Math.min(candidates.end, lowerBound(notes, t + look * 1.041));
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.clip();
      if (contrast || buttons) {
        // Past the receptors, late heads and tails must not obscure the
        // controls. Leave the projection and late scoring window untouched.
        ctx.beginPath();
        ctx.rect(0, 0, w, hit + (lettering.stagger ? 14 : hintOffset - lettering.pitch * 0.6));
        ctx.clip();
      }
      // Tails and chord links belong behind every attack. An old held note can
      // still be in the bounded look-behind, so draw it only once.
      const offscreenStarts = judge.activeHolds.size ? new Set(judge.activeHolds) : null;
      for (let i = visibleEnd - 1; i >= candidates.start; i--) {
        const note = notes[i]!;
        offscreenStarts?.delete(note);
        drawSustain(note);
        drawChordBridge(note);
      }
      if (offscreenStarts) {
        for (const note of offscreenStarts) {
          drawSustain(note);
          drawChordBridge(note);
        }
      }
      for (let i = visibleEnd - 1; i >= candidates.start; i--) {
        drawNote(notes[i]!);
      }
      if (offscreenStarts) for (const note of offscreenStarts) drawNote(note);
      ctx.restore();

      let judgment: Callout | undefined;
      for (const callout of state.callouts) {
        if (callout.player === p.id && callout.until > state.now && (!callout.text || callout.text === callout.grade)) {
          judgment = callout;
        }
      }
      if (judgment && (judgment.grade === "miss" || judgment.grade === "extra" || judgment.grade === "release")) {
        // Local rail brackets keep an error with its player. They sit outside
        // the note lanes and never wash the other highways (or the whole room).
        ctx.save();
        ctx.globalAlpha = clamp((judgment.until - state.now) / 0.24, 0, 1);
        ctx.strokeStyle = GRADE_COLOR[judgment.grade];
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        for (const side of [0, 1]) {
          const from = rail(side, 1);
          const to = rail(side, 1.05);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.lineTo(to.x + (side === 0 ? 1 : -1) * Math.min(10, bw * 0.05), to.y);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    });

    this.geom = geom;

    const harmony = state.song.harmony;
    const index = harmony ? preceding(harmony, Math.max(0, t)) : -1;
    const harm = harmony?.[index];
    if (wideSolo && harm) {
      const next = harmony?.[index + 1];
      const y = h - 24;
      this.text("CHORD", w / 2 - 79, y, 12, "#b1b9c6");
      this.text(harm.name, w / 2, y, 21, "#faf4e6", "700", 92);
      if (next) this.text(`NEXT  /  ${next.name}`, w / 2 + 142, y, 14, "#93f5da", "600", 166);
    } else if (harm && t > 0) {
      // Song-level harmony sits top-center where the eye rests between
      // phrases, not orphaned in the corner away from the play action.
      // A soft pill behind it keeps it readable over the performers.
      const label = `${harm.roman}   ${harm.name}`;
      ctx.font = "700 15px 'IBM Plex Sans', system-ui, sans-serif";
      const tw = ctx.measureText(label).width;
      const px = w / 2, py = h * 0.045;
      const padX = 14, padY = 7;
      ctx.fillStyle = "rgba(8,10,14,0.55)";
      ctx.beginPath();
      ctx.roundRect(px - tw / 2 - padX, py - 7 - padY, tw + padX * 2, 14 + padY * 2, 11);
      ctx.fill();
      ctx.fillStyle = "rgba(239,232,220,0.85)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, px, py);
      ctx.textBaseline = "alphabetic";
    }

    return geom;
  }

  private paintHoldOutcome(x: number, y: number, radius: number, completed: boolean, age: number, animated: boolean, contrast: boolean) {
    const { ctx } = this;
    const span = Math.max(2, Math.min(11, radius * 0.78));
    const height = Math.max(2, Math.min(5, span * 0.52));
    const fade = 1 - age / 0.45;
    ctx.save();
    ctx.globalAlpha = animated ? Math.sqrt(fade) : 1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (completed) {
      ctx.moveTo(x - span * 0.65, y);
      ctx.lineTo(x - span * 0.15, y + height * 0.65);
      ctx.lineTo(x + span * 0.7, y - height);
    } else {
      ctx.moveTo(x - span, y);
      ctx.lineTo(x - span * 0.4, y);
      ctx.lineTo(x - span * 0.2, y - height);
      ctx.moveTo(x + span * 0.2, y + height);
      ctx.lineTo(x + span * 0.4, y);
      ctx.lineTo(x + span, y);
    }
    // An input can still light the receptor when the hold result arrives.
    if (contrast) {
      ctx.strokeStyle = HIGH_CONTRAST.ink;
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.strokeStyle = completed ? "#e8fff4" : "#ffd2a3";
    ctx.lineWidth = contrast ? 2 : Math.max(1, Math.min(1.8, span * 0.26));
    ctx.stroke();
    ctx.restore();
  }

  private paintHitEffects(state: DrawState, player: Instrument, geom: Geom, dense: boolean) {
    if (state.reduced || state.feel.preset === "calm" || state.particles.length === 0) return;
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (const particle of state.particles) {
      if (particle.player !== player || particle.life >= particle.max || (dense && particle.kind === "spark")) continue;
      const life = particle.life / particle.max;
      const fade = 1 - life;
      const anchor = geom.point(particle.lane === undefined ? geom.n / 2 : particle.lane + 0.5, 1);
      const laneWidth = anchor.width / geom.n;
      const scale = clamp(laneWidth / 60, 0.22, 1);
      ctx.globalAlpha = fade * state.feel.juice;

      if (particle.kind === "impact") {
        const radius = Math.min(laneWidth * 0.48, 52);
        const ring = radius * (1 - 0.36 * fade * fade);
        const rise = -life * 13 * scale;
        const strength = particle.size;
        if (strength < 0.4) {
          ctx.fillStyle = particle.color;
          // The near edge stays visible below a held face.
          const offset = Math.min(14, 2 + laneWidth * 0.28);
          ctx.fillRect(anchor.x - radius * 0.52, anchor.y + offset, radius * 1.04, 3);
          continue;
        }
        const glow = ctx.createRadialGradient(anchor.x, anchor.y, 0, anchor.x, anchor.y, radius);
        glow.addColorStop(0, hexA("#fff5d9", 0.46 * strength));
        glow.addColorStop(0.36, hexA(particle.color, 0.54 * strength));
        glow.addColorStop(1, hexA(particle.color, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(anchor.x, anchor.y, radius, radius * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Opposed arcs open around the strike plate. The note face is drawn
        // afterwards, so the impact never paints over the next attack.
        ctx.strokeStyle = hexA(particle.color, 0.78 * strength);
        ctx.lineWidth = 1 + strength * 1.35;
        for (const angle of [-Math.PI, 0]) {
          ctx.beginPath();
          ctx.ellipse(anchor.x, anchor.y + rise, ring, ring * 0.34,
            0, angle + 0.12, angle + Math.PI * 0.79);
          ctx.stroke();
        }
        if (strength >= 0.8 && life < 0.55) {
          const inner = radius * 0.28;
          const outer = ring * 0.96;
          ctx.strokeStyle = "#fff2cb";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(anchor.x - inner, anchor.y - 1);
          ctx.lineTo(anchor.x - outer, anchor.y - 5 * scale);
          ctx.moveTo(anchor.x + inner, anchor.y - 1);
          ctx.lineTo(anchor.x + outer, anchor.y - 5 * scale);
          ctx.stroke();
        }
      } else if (particle.kind === "float") {
        this.text(particle.text ?? "", anchor.x, anchor.y - 22 - life * 25,
          Math.min(particle.size, Math.max(10, laneWidth * 0.45)), particle.color, "700");
      } else {
        const x = anchor.x + particle.x * scale;
        const y = anchor.y + particle.y * Math.max(0.42, scale);
        const trail = 0.032;
        ctx.strokeStyle = particle.color;
        ctx.lineWidth = Math.max(0.65, particle.size * fade * Math.sqrt(scale));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - particle.vx * trail * scale, y - particle.vy * trail * scale);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private paintCallouts(state: DrawState, geom: Map<Instrument, Geom>) {
    const { ctx, w, h } = this;
    if (!state.feel.callouts || !state.callouts.length) return;
    const wing = state.tour !== false && geom.size === 1 && w >= 1000;
    // Chords can emit several judgments in one frame. Keep one grade and one
    // milestone per player instead of stacking labels over incoming notes.
    const latest = new Map<Instrument, Callout>();
    const milestones = new Map<Instrument, Callout>();
    for (const c of state.callouts) {
      if (c.until <= state.now) continue;
      (c.text && c.text !== c.grade ? milestones : latest).set(c.player, c);
    }
    for (const [player, g] of geom) {
      const c = latest.get(player);
      const milestone = milestones.get(player);
      if (!c && !milestone) continue;
      // A full-width solo highway leaves space in the right wing. On
      // smaller stages and in bands, each player gets their own apron.
      const twoRows = h >= 500 && (geom.size <= 2 || state.controller?.id === player
        || (player === "guitar" && state.song.guitarMode === "strings"));
      const top = wing ? h * clamp(w / 1900, 0.54, 0.64) - 24 : g.hit + (twoRows ? 50 : 36);
      const cardH = wing ? clamp(h * 0.14, 72, 90) : Math.min(60, h - 8 - top);
      // Reserve a gap even at the lower edge of the card, where the
      // projected rail comes closest on a short laptop screen.
      const distant = g.point(0, 0);
      const depth = (top + cardH - distant.y) / (g.hit - distant.y);
      const edge = g.cx + (distant.railW + (g.bw - distant.railW) * depth) / 2;
      const cardW = wing ? Math.min(290, w * 0.22, w - edge - 24) : Math.min(228, w / geom.size - 12);
      const cx = wing ? Math.max(w * 0.875, edge + 12 + cardW / 2) : g.cx;
      if (cardW < 32 || cardH < 24) continue;
      const gradeAlpha = !c ? 0 : state.reduced ? 1 : clamp((c.until - state.now) / 0.18, 0, 1);
      const milestoneAlpha = !milestone ? 0 : state.reduced ? 1 : clamp((milestone.until - state.now) / 0.22, 0, 1);
      const judge = state.judges.get(player);
      const gauge = c && judge && !state.demo ? timingGauge(c, judge) : null;
      const size = Math.round(Math.min(wing ? 32 : 21, cardW / 7, cardH * 0.38));
      const detailSize = Math.round(Math.min(wing ? 15 : 13, cardW / 9, cardH * 0.26));
      const titleY = top + cardH * (gauge ? 0.23 : 0.5);

      ctx.save();
      ctx.globalAlpha = Math.max(gradeAlpha, milestoneAlpha);
      ctx.beginPath();
      ctx.roundRect(cx - cardW / 2, top, cardW, cardH, 6);
      ctx.fillStyle = wing ? "rgba(5,9,14,0.84)" : "rgba(5,9,14,0.94)";
      ctx.fill();

      if (c) {
        ctx.globalAlpha = gradeAlpha;
        const color = c.grade === "perfect" ? "#93f5da" : GRADE_COLOR[c.grade];
        ctx.font = `${wing ? "italic " : ""}700 ${size}px 'Barlow Condensed', 'IBM Plex Sans', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = color;
        ctx.fillText(GRADE_LABEL[c.grade], cx - (milestone ? cardW * 0.21 : 0), titleY,
          milestone ? cardW * 0.5 : cardW - 16);
      }
      if (gauge) {
        if (cardH >= 40) {
          paintTimingGauge(ctx, gauge, cx, top + cardH * 0.53,
            Math.min(116, (cardW - 28) / 2), wing ? 5 : 3.5);
        }
        ctx.font = `600 ${detailSize}px 'IBM Plex Mono', monospace`;
        ctx.fillStyle = gauge.centered ? "#93f5da" : "#fff6de";
        ctx.fillText(gauge.label, cx, top + cardH * 0.8, cardW - 12);
      }
      // Reserve the timing row even on four-player streaks. The milestone
      // shares the grade line and can outlast it without inheriting its delta.
      if (milestone) {
        ctx.globalAlpha = milestoneAlpha;
        this.text(milestone.text, cx + (c ? cardW * 0.26 : 0), titleY,
          c ? detailSize : size, "#e0b27a", "700", c ? cardW * 0.39 : cardW - 12);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private paintVignette(state: DrawState) {
    const { ctx, w, h } = this;
    const lights = state.feel.lights;
    // The lens stays in screen space through every camera cut. Cache its
    // four soft gradients together, leaving the live bloom above them.
    const aspect = w / h;
    if (!this.lens || this.lens.lights !== lights || this.lens.aspect !== aspect) {
      const image = this.lens?.image ?? document.createElement("canvas");
      const scale = Math.min(this.dpr, 640 / w, 480 / h);
      image.width = Math.max(1, Math.round(w * scale));
      image.height = Math.max(1, Math.round(h * scale));
      const brush = image.getContext("2d")!;
      brush.scale(image.width / w, image.height / h);
      this.paintLens(brush, w, h, lights);
      this.lens = { image, lights, aspect };
    }
    ctx.drawImage(this.lens.image, 0, 0, w, h);
    if (state.bloom > 0.15 && !state.reduced) {
      const flash = ctx.createRadialGradient(w * 0.5, h * 0.18, 8, w * 0.5, h * 0.22, w * 0.4);
      flash.addColorStop(0, hexA("#efe8dc", state.bloom * 0.1));
      flash.addColorStop(0.45, hexA("#c4a882", state.bloom * 0.05));
      flash.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = flash;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private paintLens(ctx: CanvasRenderingContext2D, w: number, h: number, lights: number) {
    const v = ctx.createRadialGradient(w * 0.5, h * 0.42, h * 0.18, w * 0.5, h * 0.48, h * 0.84);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, `rgba(5,4,7,${0.34 + 0.24 * (1 - lights * 0.4)})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);

    const valance = ctx.createLinearGradient(0, 0, 0, h * 0.12);
    valance.addColorStop(0, "rgba(5,3,6,0.4)");
    valance.addColorStop(1, "rgba(5,3,6,0)");
    ctx.fillStyle = valance;
    ctx.fillRect(0, 0, w, h * 0.12);

    const sides = ctx.createLinearGradient(0, 0, w, 0);
    sides.addColorStop(0, "rgba(5,4,7,0.32)");
    sides.addColorStop(0.12, "rgba(5,4,7,0)");
    sides.addColorStop(0.88, "rgba(5,4,7,0)");
    sides.addColorStop(1, "rgba(5,4,7,0.32)");
    ctx.fillStyle = sides;
    ctx.fillRect(0, 0, w, h);

    const bottom = ctx.createLinearGradient(0, h * 0.82, 0, h);
    bottom.addColorStop(0, "rgba(5,4,7,0)");
    bottom.addColorStop(1, "rgba(5,4,7,0.5)");
    ctx.fillStyle = bottom;
    ctx.fillRect(0, 0, w, h);
  }

  private poly(points: number[][], fill?: string | CanvasGradient, stroke?: string, width = 1, ctx = this.ctx) {
    ctx.beginPath();
    ctx.moveTo(points[0]![0]!, points[0]![1]!);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i]![0]!, points[i]![1]!);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  private text(s: string, x: number, y: number, size: number, color: string, weight = "600", maxWidth?: number) {
    const { ctx } = this;
    ctx.font = `${weight} ${size}px 'IBM Plex Sans', system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s, x, y, maxWidth);
  }
}

export function spawnHitJuice(
  particles: Particle[],
  grade: Grade,
  player: Instrument,
  lane: number | undefined,
  color: string,
  reduced: boolean,
  juice: number,
  score = 0,
) {
  // Errors belong on the struck receptor, with no successful hit spray.
  if (reduced || juice <= 0.05 || lane === undefined ||
      grade === "release" || grade === "miss" || grade === "extra") return;
  const strength = grade === "perfect" ? 1 : grade === "great" ? 0.68 : 0.32;
  const count = grade === "perfect" ? Math.round(18 * clamp(juice, 0, 1)) : 0;
  for (let i = 0; i < count; i++) {
    const seed = lane * 47 + i;
    const side = i % 2 === 0 ? -1 : 1;
    const angle = 0.35 + noise(seed) * 1.03;
    const speed = 160 + noise(seed + 17) * 100;
    particles.push({
      x: 0, y: 0,
      vx: side * Math.cos(angle) * speed,
      vy: -Math.sin(angle) * speed,
      life: 0, max: 0.14 + noise(seed + 37) * 0.04,
      color: i % 4 === 0 ? "#fff2cb" : color,
      size: 1.4 + noise(seed + 23) * 1.6,
      kind: "spark", player, lane,
    });
  }
  particles.push({
    x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 0.1 + strength * 0.08,
    color, size: strength, kind: "impact", player, lane,
  });
  if (score > 0) {
    particles.push({
      x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 0.62,
      color, size: 15, kind: "float", player, lane, text: `+${score}`,
    });
  }
  const overflow = particles.length - 224;
  if (overflow > 0) particles.splice(0, overflow);
}
