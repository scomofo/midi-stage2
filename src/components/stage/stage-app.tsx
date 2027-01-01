import type { GuitarCandidateDecisions, ShortChordCandidate } from "@/lib/midi-stage/guitar-short-chord-audit";
import { hasScoredGuitar, isGuitarOnlySong, lineupForSong } from "@/lib/midi-stage/lineup";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import {
  Disc3,
  Check,
  Lamp,
  Cable,
  SlidersHorizontal,
  Upload,
  Maximize2,
  Minimize2,
  Menu,
  Pause,
  Play,
  Radio,
  Search,
  RotateCcw,
  Volume2,
  X,
  Trophy,
} from "lucide-react";
import { RiffGuide } from "./riff-guide";
import { OverdriveControl } from "@/components/stage/overdrive-control";
import { BandCamera } from "./band-camera";
import type { BandView } from "@/lib/midi-stage/cinematic-stage";
import { ShowPoster } from "./show-poster";
import { checkNewAchievements, tourMastery, encoreBlocker, encoreProgress, getTourProgress, loadCareerData, newCareer, saveCareerData, VENUES, ENCORES, type CareerData, type Achievement } from "@/lib/midi-stage/career";
import { makeEncoreSongs } from "@/lib/midi-stage/encore-songs";
import { makeBSides } from "@/lib/midi-stage/b-sides";
import { activeReturnShow, RETURN_SHOWS, returnProgress } from "@/lib/midi-stage/return-shows";
import { RecordSleeve } from "./return-shows";
import { exportTour, MAX_TOUR_BYTES, mergeTour } from "@/lib/midi-stage/tour-save";
import { Button } from "@/components/ui/button";
import { FeelPanel } from "@/components/stage/feel-panel";
import { SessionOverlay, type SessionResults } from "@/components/stage/session-overlay";
import { StageCountIn } from "@/components/stage/stage-count-in";
import { StageFinder, type StageFinderItem } from "@/components/stage/stage-finder";
import { RehearsalBookmarkCard } from "@/components/stage/rehearsal-bookmark-card";
import { GuitarController } from "@/components/stage/guitar-controller";
import { GuitarStringGuide } from "@/components/stage/guitar-string-guide";
import { getGuitarPreview } from "@/lib/midi-stage/guitar-preview";
import { getGuitarAttackCue, type GuitarAttackCue } from "@/lib/midi-stage/guitar-attack-cue";
import { tempoAt } from "@/lib/midi-stage/tempo-clock";
import { getGuitarPitchFeedback, type GuitarPitchFeedback } from "@/lib/midi-stage/guitar-pitch-feedback";
import "./stage-launcher.css";
import "./tour-console.css";
import { PracticeControls } from "@/components/stage/practice-controls";
import { PracticeTempo } from "@/components/stage/practice-tempo";
import { createTempoPlan, loadTempoPlans, saveTempoPlans, recordTempoTake, recordManualTempoTake, confirmManualTempo, tempoPlanKey, type TempoPlan, type TempoPlans } from "@/lib/midi-stage/practice-tempo";
import { loadAudioBundle, saveAudioAsset, deleteAudioAsset, type AudioAsset } from "@/lib/midi-stage/audio-assets";
import { defaultStemMix, loadStemMixes, saveStemMixes, type StemMix, type SongMixes } from "@/lib/midi-stage/stem-mix";
import { StemMixer } from "@/components/stage/stem-mixer";
import type { AudioImportProgress } from "@/lib/midi-stage/audio-import";
import type { AudioImportMode } from "@/lib/midi-stage/audio-file-types";
import type { FullBandStemFiles } from "@/lib/midi-stage/multi-stem-import";
import { SongLibraryPanel } from "@/components/stage/song-library-panel";
import { addLibraryEntry, chartIdentity, loadSongLibrary, MAX_CHART_IMPORT_BYTES, prepareChartImport, songFromSavedChart, updateSongLibrary, visibleSongLibrary, withSongLibraryLock, type SavedChart } from "@/lib/midi-stage/song-library";
import { SoundcheckPanel } from "@/components/stage/soundcheck-panel";
import { InputTiming, type TimingCapture } from "@/components/stage/input-timing";
import type { InputTime } from "@/lib/midi-stage/input-clock";
import { GAMEPAD_ID, KEYBOARD_ID, midiProfileId, loadInputOffsets, saveInputOffsets, type InputOffsets } from "@/lib/midi-stage/input-calibration";
import { MENU, VIEW, PAD_LABELS, padAssignment, playButtons, type PadAssignment } from "@/lib/midi-stage/gamepad";
import { GamepadCheck } from "./gamepad-check";
import { useGamepad } from "./use-gamepad";
import { bindDrawerFocus } from "./drawer-focus";
import type { SharedChart } from "@/lib/midi-stage/chart-format";
import { isReviewableDrumDraft } from "@/lib/midi-stage/drum-chart-review";
import { isReviewableKeyboardDraft } from "@/lib/midi-stage/keyboard-draft";
import { isReviewableBassDraft } from "@/lib/midi-stage/bass-draft";
import { canReceiveMidi, defaultMidiRoutes, loadMidiRoutes, remapMidiRouteInputIds, saveMidiRoutes, resolveMidiPlayer, type MidiRoute } from "@/lib/midi-stage/midi-routing";
import { loadSessionPreferences, saveSessionPreferences } from "@/lib/midi-stage/preferences";
import { clearRehearsalBookmark, loadRehearsalBookmark, resolveRehearsalBookmark, saveRehearsalBookmark, type RehearsalBookmark } from "@/lib/midi-stage/rehearsal-bookmark";
import { useStageMidi } from "@/components/stage/use-stage-midi";
import { PianoGuide } from "@/components/stage/piano-guide";
import { FINISH_GRACE, beginFinale, sampleFinale, type ConcertFinale } from "@/lib/midi-stage/concert-finale";
import { AudioEngine } from "@/lib/midi-stage/audio";
import {
  Judge,
  KEYS,
  currentHarmony,
  lowerBound,
  expectedPitches,
  approachingPitches,
  formatTime,
  keyLabel,
  makeChart,
  noteName,
  stars,
  defaultPlayers,
} from "@/lib/midi-stage/engine";
import { loadFeel, saveFeel, FEEL_COPY, withPreset, type Feel } from "@/lib/midi-stage/feel";
import { Link } from "@tanstack/react-router";
import { HOUSE_RIFF, type Riff } from "@/lib/midi-stage/house-lights";
import { LIVE_ID, loadGig, firstHouseRiff, decodeRiff } from "@/lib/midi-stage/house-encore";
import { liveBill, savedBill, setlistChoices, type LiveBill } from "@/lib/midi-stage/live-set";
import { openDoors, cueTrack, closeTrack, SetCrowd, type ConcertBreak, type Performance as LivePerformance } from "@/lib/midi-stage/live-performance";
import { finishFilm, loadFilm, saveFilm, type ConcertFilmData } from "@/lib/midi-stage/concert-film";
import { PORTRAITS } from "@/lib/midi-stage/bandmates";
import { LiveBreak } from "./live-break";
import { catalog, replayArrangement } from "@/lib/midi-stage/songs";
import { nextCrowdReaction, type CrowdReaction } from "@/lib/midi-stage/concert-cues";
import { ConcertPerformance } from "@/lib/midi-stage/concert-direction";
import { OvationTracker } from "@/lib/midi-stage/ovation";
import { BandCues } from "@/lib/midi-stage/band-cues";
import { SoloRun, soloSignature, type SoloView } from "@/lib/midi-stage/solo";
import { rivalOpen, rivalSetup, rivalTake, RIVALS, signatureProgress, type Rival } from "@/lib/midi-stage/rivals";
import { rivalScoreAt } from "@/lib/midi-stage/rival-take";
import { RivalRace, type Race } from "./rival-show";
import { ChaseBar } from "./chase";
import { bandChase, personalChase, type Chase } from "@/lib/midi-stage/chase-run";
import { bestKey, TakeRecorder, type Take } from "@/lib/midi-stage/performance-take";
import { nextTourSet } from "@/lib/midi-stage/tour-route";
import { loadTake, removeTakes, saveTake } from "@/lib/midi-stage/take-store";
import type { ReplayProps } from "./concert-replay";
import { StageRenderer, spawnHitJuice } from "@/lib/midi-stage/renderer";
import { nextStrum, suggestedStrum, type StrumDirection } from "@/lib/midi-stage/strum-guide";
import { summarizeTiming } from "@/lib/midi-stage/timing-summary";
import { practiceLoopForId } from "@/lib/midi-stage/practice-loop";
import { practiceSections, practiceSong, type PracticeSection } from "@/lib/midi-stage/practice";
import { recommendPractice } from "@/lib/midi-stage/practice-recommendation";
import type {
  Callout,
  Difficulty,
  Flash,
  JudgeResult,
  GuitarPosition,
  Instrument,
  Particle,
  Player,
  Song,
  Status,
} from "@/lib/midi-stage/types";
import { cn } from "@/lib/utils";

const ConcertReplay = lazy(() => import("./concert-replay"));
const ConcertFilm = lazy(() => import("./concert-replay").then(m => ({ default: m.ConcertFilm })));
const Backstage = lazy(() => import("./backstage"));
const TourReel = lazy(() => import("./tour-reel"));
const BandRoom = lazy(() => import("./band-room"));
const CareerPanel = lazy(async () => ({ default: (await import("./career-panel")).CareerPanel }));

function restoredCatalog(difficulty: Difficulty, riff: Riff, career: CareerData, imports: SavedChart[]) {
  const bonus = career.encoreSongIds.length ? makeEncoreSongs(difficulty) : [];
  const records = career.bSideSongIds?.length ? makeBSides(difficulty) : [];
  return [...catalog(difficulty, riff), ...bonus.filter((s) => career.encoreSongIds.includes(s.id)),
    ...records.filter(s => career.bSideSongIds?.includes(s.id)), ...imports.map(songFromSavedChart)];
}

type Attack = {
  velocity?: number;
  inputPitch?: number;
  profileId?: string;
  event?: InputTime;
};

type Bag = {
  finale?: ConcertFinale;
  audio: AudioEngine;
  renderer: StageRenderer | null;
  song: Song;
  fullSong: Song;
  players: Player[];
  judges: Map<Instrument, Judge>;
  status: Status;
  demo: boolean;
  bandView?: BandView;
  speed: number;
  difficulty: Difficulty;
  practice: PracticeSection | null;
  practicePass: number;
  repeatPractice: boolean;
  tempoKey: string | null;
  volume: number;
  guide: boolean;
  strumGuide: boolean;
  metronome: boolean;
  particles: Particle[];
  flashes: Flash[];
  callouts: Callout[];
  crowdReaction: CrowdReaction | null;
  performance: ConcertPerformance;
  ovations: OvationTracker;
  bandCues?: BandCues;
  solo?: SoloRun;
  rival?: Rival;
  chase?: Chase;
  audience?: SetCrowd;
  recorder?: TakeRecorder;
  energy: number;
  trauma: number;
  reduced: boolean;
  position: number;
  lastFrame: number;
  paintedStatus?: Status;
  sounding: Set<number>;
  wrong: Set<number>;
  padFlash: Map<string, number>;
  pressed: Map<string, number>;
  bloom: number;
  feel: Feel;
  canvasPtrs: Map<number, { player: Player; lane: number; token: string }>;
  fretInputs: Map<string, number>;
  feelOpen: boolean;
  libraryOpen: boolean;
  finderOpen: boolean;
  feelLane: number;
  guitarFeedback: { value: GuitarPitchFeedback; until: number } | null;
};

// Always stop the voice and close its sustain on release, even if an
// obsolete event would no longer be usable as a new strike.
function releaseTime(b: Bag, event?: InputTime) {
  if (b.status !== "playing") return b.position;
  return b.audio.inputAt(event) ?? b.audio.songAt();
}

function crowdParticipates(b: Bag) {
  return !b.demo && !b.reduced && b.feel.tour !== false && b.feel.preset !== "calm" && b.feel.crowd >= .03;
}

function recordCrowdReaction(b: Bag, kind: CrowdReaction["kind"], time: number, combo?: number) {
  if (b.status !== "playing" || b.demo) return;
  b.crowdReaction = nextCrowdReaction(b.crowdReaction, kind, time, b.speed, combo);
}

function updateSolo(b: Bag, time: number, extra?: Instrument) {
  if (!b.solo?.playing) return;
  const result = b.solo.update(time, extra);
  if (result?.status !== "won") return;
  b.bloom = Math.max(b.bloom, .7 * b.feel.bloom);
  b.audio.crowdCheer(1.25, .72);
  b.recorder?.cheer(time, 1.25, .72);
}

function recordPace(b: Bag, time: number) {
  if (!b.recorder) return;
  let score = b.solo?.points ?? 0;
  for (const j of b.judges.values()) score += j.stats.score;
  b.recorder.scoreAt(time, score);
}

function loadBest(key: string) {
  try {
    const score = Number(localStorage.getItem(key));
    return Number.isSafeInteger(score) && score > 0 ? score : 0;
  } catch {
    return 0;
  }
}
function saveBest(key: string, n: number) {
  try {
    localStorage.setItem(key, String(n));
    return true;
  } catch {
    return false;
  }
}

export function StageApp() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startTicket = useRef(0);
  const pendingRehearsal = useRef(false);
  const importTicket = useRef(0);
  const importController = useRef<AbortController | null>(null);
  const libraryRef = useRef<HTMLDivElement>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [importedCharts, setImportedCharts] = useState<SavedChart[]>([]);
  const localSongs = useMemo(() => importedCharts.map(songFromSavedChart), [importedCharts]);
  const audioBuffers = useRef(new Map<string, AudioBuffer>());
  const sessionAudioFiles = useRef(new Map<string, AudioAsset>());
  const decodedSongId = useRef("");
  const decodedMixMode = useRef<StemMix["mode"]>("original");
  const [stemTracks, setStemTracks] = useState<Record<string, Instrument[]>>({});
  const [songMixes, setSongMixes] = useState<SongMixes>({});
  const songMixesRef = useRef<SongMixes>({});
  const savedCharts = useRef<SavedChart[]>([]);
  const visitChartEdits = useRef(new Map<string, SavedChart | null>());
  const [importCandidate, setImportCandidate] = useState<{ entry: SavedChart; warnings: string[]; guitarCandidates?: ShortChordCandidate[]; guitarReviewDecisions?: GuitarCandidateDecisions; kind: "audio" | "midi" | "chart" | "musicxml"; buffer?: AudioBuffer; audioFile?: File; stemFile?: File; stemFiles?: FullBandStemFiles; stemMode?: "drums" | "keys" | "guitar" | "bass" | "vocals" } | null>(null);
  const [chartReviewPending, setChartReviewPending] = useState(false);
  const [audioImportMode, setAudioImportMode] = useState<AudioImportMode>("rhythm");
  const [savingImport, setSavingImport] = useState(false);
  const [readingImport, setReadingImport] = useState(false);
  const [importProgress, setImportProgress] = useState<(AudioImportProgress & { instrument?: keyof FullBandStemFiles }) | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [libraryWarning, setLibraryWarning] = useState<string | null>(null);
  const guitarMidiReadyRef = useRef(false);
  const gamepadUsed = useRef(false);
  const midiOwners = useRef(new Map<string, { playerId: Instrument; token: string }>());
  const [midiRoutes, setMidiRoutes] = useState(defaultMidiRoutes);
  const [inputOffsets, setInputOffsets] = useState<InputOffsets>({});
  const timingCapture = useRef<TimingCapture | null>(null);
  const timingRef = useRef<{ offsets: InputOffsets; delays: Partial<Record<Instrument, number>> }>({ offsets: {}, delays: {} });
  const [preferencesHydrated, setPreferencesHydrated] = useState(false);
  const [soundcheckOpen, setSoundcheckOpen] = useState(false);
  const [unlockingSound, setUnlockingSound] = useState(false);
  const [lastInstrument, setLastInstrument] = useState<Instrument>();
  const [lastPlayed, setLastPlayed] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const [focusStage, setFocusStage] = useState(false);
  const transportRef = useRef<HTMLDivElement>(null);
  const finderTriggerRef = useRef<HTMLButtonElement>(null);
  const practiceRef = useRef<HTMLDivElement>(null);
  const [finderOpen, setFinderOpen] = useState(false);
  const [practicePanel, setPracticePanel] = useState<"loop" | "map" | null>(null);
  const bag = useRef<Bag | null>(null);
  const [ready, setReady] = useState(false);
  const [songId, setSongId] = useState("open-stage");
  const [players, setPlayers] = useState<Player[]>(() => defaultPlayers());
  const [status, setStatus] = useState<Status>("ready");
  const [demoView, setDemoView] = useState<BandView>();
  const [difficulty, setDifficulty] = useState<Difficulty>("standard");
  const [speed, setSpeed] = useState(1);
  const [practiceSelection, setPracticeSelection] = useState<{ songId: string; sectionId: string } | null>(null);
  const [repeatPractice, setRepeatPractice] = useState(true);
  const [practicePass, setPracticePass] = useState(1);
  const [lastPracticeTake, setLastPracticeTake] = useState<{ accuracy: number; score: number } | null>(null);
  const [tempoPlans, setTempoPlans] = useState<TempoPlans>({});
  const tempoPlansRef = useRef<TempoPlans>({});
  const [activeTempoKey, setActiveTempoKey] = useState<string | null>(null);
  const activeTempoKeyRef = useRef<string | null>(null);
  const [tempoWarning, setTempoWarning] = useState<string | null>(null);
  const repeatPracticeRef = useRef(true);
  const pendingTempoRestart = useRef<{ key: string; ticket: number; pass: number; lastTake: { accuracy: number; score: number } } | null>(null);
  const [rehearsalBookmark, setRehearsalBookmark] = useState<RehearsalBookmark | null>(null);
  const [rehearsalWarning, setRehearsalWarning] = useState<string | null>(null);
  const [guide, setGuide] = useState(false);
  const [strumGuide, setStrumGuide] = useState(false);
  const [metronome, setMetronome] = useState(false);
  const [volume, setVolume] = useState(55);
  // Match server markup. The layout effect restores the ticket and canvas together.
  const [careerData, setCareerData] = useState(newCareer);
  const careerDataRef = useRef(careerData);
  const venueAtStart = useRef(careerData.selectedVenueId);
  const returnAtStart = useRef(false);
  const careerSaveFailed = useRef(false);
  const readLatestCareer = useCallback(() => {
    // Keep unsaved results usable during this visit. Otherwise read updates from other tabs.
    return careerSaveFailed.current ? careerDataRef.current : loadCareerData(careerDataRef.current);
  }, []);
  const commitCareer = useCallback((data: CareerData) => {
    careerSaveFailed.current = !saveCareerData(data);
    careerDataRef.current = data;
    setCareerData(data);
  }, []);
  const [careerOpen, setCareerOpen] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [restoreVersion, setRestoreVersion] = useState(0);
  const [duel, setDuel] = useState<Rival>();
  const ticketRef = useRef<Rival | undefined>(undefined);
  const [racePick, setRacePick] = useState<{ key: string; band?: Chase }>();
  const chaseRef = useRef<Chase | undefined>(undefined);
  const [chapter, setChapter] = useState<number | null>(null);
  const [reelOpen, setReelOpen] = useState(false);
  const [bandMember, setBandMember] = useState<Instrument | null>(null);
  const knocks = useRef<((velocity: number) => void) | null>(null);
  const [unlockedToast, setUnlockedToast] = useState<Achievement | null>(null);

  const [hud, setHud] = useState({
    crowd: 40,
    encore: undefined as ReturnType<typeof encoreProgress>,
    score: 0,
    combo: 0,
    multiplier: 1,
    accuracy: 100,
    elapsed: 0,
    remaining: 90,
    countdown: "",
    chord: "",
    gain: 0,
    pop: 0,
    bloom: 0,
    trauma: 0,
    overdriveMeter: 0,
    overdriveActive: false,
    solo: undefined as SoloView | undefined,
    race: undefined as Race | undefined,
    chase: undefined as Chase | undefined,
    nextStrum: "",
    guitarTarget: "",
    guitarShape: [] as GuitarPosition[],
    guitarChord: "",
    followingGuitarShape: [] as GuitarPosition[],
    followingGuitarChord: "",
    hitGuitarTargets: [] as GuitarPosition[],
    guitarFeedback: null as GuitarPitchFeedback | null,
    guitarAttackCue: null as GuitarAttackCue | null,
    guitarPickingDirection: null as StrumDirection | null,
    followingGuitarPickingDirection: null as StrumDirection | null,
  });
  const [overlay, setOverlay] = useState(true);
  const [results, setResults] = useState<SessionResults | null>(null);
  const [bestTake, setBestTake] = useState<Take | null>(null);
  const [movie, setMovie] = useState<ReplayProps | null>(null);
  const [lastFilm, setLastFilm] = useState<ConcertFilmData | null>(null);
  const [screening, setScreening] = useState<ConcertFilmData | null>(null);
  const [filmWarning, setFilmWarning] = useState("");
  const filmVersion = useRef(0);
  const returnFromFilm = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const missing = lastFilm?.chapters.find(({ song }) => !song.original &&
      !localSongs.some(s => s.id === song.id && s.audioAssetId === song.audioAssetId));
    if (missing) {
      filmVersion.current++;
      setLastFilm(null);
      setFilmWarning("Import “" + missing.song.name + "” again to watch the last concert.");
      return;
    }
    if (!careerOpen || lastFilm) return;
    let active = true;
    const version = filmVersion.current;
    void loadFilm(localSongs).then(film => {
      if (active && film && version === filmVersion.current) {
        setLastFilm(film);
        setFilmWarning("");
      }
    });
    return () => { active = false; };
  }, [careerOpen, lastFilm, localSongs]);
  const watching = useRef(false);
  const [show, setShow] = useState<LivePerformance | null>(null);
  const showRef = useRef<LivePerformance | null>(null);
  const publishShow = useCallback((next: LivePerformance | null) => {
    // Event handlers and the render loop must see the same take even before
    // React commits a new chart. Block instrument input during the break.
    showRef.current = next;
    watching.current = !!next && next.phase !== "playing";
    setShow(next);
  }, []);
  const takeRequest = useRef(0);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState("");
  const [piano, setPiano] = useState({
    expected: new Set<number>(),
    sounding: new Set<number>(),
    wrong: new Set<number>(),
    approaching: new Set<number>(),
  });
  const [padFlash, setPadFlash] = useState<Record<string, boolean>>({});
  const [padApproach, setPadApproach] = useState<Record<string, number>>({});
  const [padHeld, setPadHeld] = useState<Record<string, boolean>>({});
  const [selectedFrets, setSelectedFrets] = useState<number[]>([]);
  const [best, setBest] = useState(0);
  const [feel, setFeel] = useState<Feel>(() => withPreset("house"));
  const [feelOpen, setFeelOpen] = useState(false);
  const [feelHydrated, setFeelHydrated] = useState(false);
  const [feelTap, setFeelTap] = useState(true);
  const previewFeelRef = useRef<(kind: "perfect" | "miss") => void>(() => {});

  const [houseRiff, setHouseRiff] = useState<Riff>(HOUSE_RIFF);
  // Unlocking a song must leave the current chart object intact. A new
  // object would rebuild the judges and clear the results that earned it.
  const originals = useMemo(() => catalog(difficulty, houseRiff), [difficulty, houseRiff]);
  const hasEncores = careerData.encoreSongIds.length > 0;
  const encores = useMemo(() => hasEncores ? makeEncoreSongs(difficulty) : [], [difficulty, hasEncores]);
  const hasRecords = Boolean(careerData.bSideSongIds?.length);
  const records = useMemo(() => hasRecords ? makeBSides(difficulty) : [], [difficulty, hasRecords]);
  const builtInSongs = useMemo(() => [...originals, ...encores.filter(s => careerData.encoreSongIds.includes(s.id)),
    ...records.filter(s => careerData.bSideSongIds?.includes(s.id))],
    [originals, encores, records, careerData.encoreSongIds, careerData.bSideSongIds]);
  const songs = useMemo(() => [...builtInSongs, ...localSongs], [builtInSongs, localSongs]);
  const booking = useMemo(() => nextTourSet(careerData, builtInSongs), [careerData, builtInSongs]);
  const importedSelection = importedCharts.find((entry) => entry.id === songId);
  // Editing a different saved song must not rebuild a paused take.
  const selectedImport = useMemo(() => importedSelection ? songFromSavedChart(importedSelection) : null, [importedSelection]);
  const editingBill = careerOpen || show?.phase === "poster";
  const concert = useMemo(() => editingBill ? liveBill(careerData, builtInSongs, firstHouseRiff()?.join("") ?? null) : null,
    [editingBill, careerData, builtInSongs]);
  const liveTrack = show?.current;
  const showingFinale = !liveTrack && !overlay && !!results && status === "ready";
  const song = liveTrack ?? builtInSongs.find((entry) => entry.id === songId) ?? selectedImport ?? builtInSongs[0]!;

  // A new import may be below the fold. Reveal that row without moving
  // focus or scrolling the page away from the transport.
  useEffect(() => {
    const track = menuRef.current?.querySelector<HTMLElement>('.setlist-track[aria-pressed="true"]');
    const list = track?.parentElement;
    if (!track || !list || !list.clientHeight) return;
    const row = track.getBoundingClientRect(), bounds = list.getBoundingClientRect();
    if (row.top < bounds.top) list.scrollTop += row.top - bounds.top - 4;
    else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom + 4;
  }, [song.id]);
  const passages = useMemo(() => practiceSections(song), [song]);
  const practice = useMemo(() => {
    if (liveTrack || practiceSelection?.songId !== song.id) return null;
    return passages.find((section) => section.id === practiceSelection.sectionId)
      ?? practiceLoopForId(song, practiceSelection.sectionId);
  }, [liveTrack, practiceSelection, passages, song]);
  const stageSong = useMemo(() => practice ? practiceSong(song, practice) : song, [song, practice]);
  const ticket = duel && !practice && !show && rivalOpen(careerData, duel) &&
    rivalSetup(duel, song, careerData.selectedVenueId, difficulty, speed, players) ? duel : undefined;
  useLayoutEffect(() => {
    ticketRef.current = ticket;
    if (duel && !ticket) setDuel(undefined);
  }, [ticket, duel]);
  const chaseKey = !practice && !ticket && !show && song.id !== LIVE_ID ? bestKey(song, difficulty, speed, players) : "";
  const chase = useMemo(() => racePick?.key === chaseKey
    ? racePick.band ?? personalChase(chaseKey, best, bestTake) : undefined, [chaseKey, racePick, best, bestTake]);
  useLayoutEffect(() => {
    chaseRef.current = chase;
    if (racePick && racePick.key !== chaseKey) setRacePick(undefined);
  }, [chase, chaseKey, racePick]);
  const tempoKey = useMemo(() => practice ? tempoPlanKey(song, practice, players, difficulty) : null, [song, practice, players, difficulty]);
  const savedRehearsal = useMemo(() => rehearsalBookmark
    ? resolveRehearsalBookmark(rehearsalBookmark, restoredCatalog(rehearsalBookmark.setup.difficulty, houseRiff, careerData, importedCharts))
    : null, [rehearsalBookmark, importedCharts, houseRiff, careerData]);

  const initBag = useCallback(() => {
    timingCapture.current?.cancel();
    startTicket.current++;
    const audio = bag.current?.audio || new AudioEngine();
    audio.stop();
    midiOwners.current.clear();
    gamepadUsed.current = false;
    const b: Bag = {
      audio,
      renderer: bag.current?.renderer || null,
      song: stageSong,
      fullSong: song,
      players: players.map((p) => ({ ...p })),
      judges: new Map(),
      status: "ready",
      demo: false,
      speed,
      difficulty,
      practice,
      practicePass: 1,
      repeatPractice: true,
      tempoKey,
      volume: audio.volume,
      guide: bag.current?.guide ?? false,
      strumGuide: bag.current?.strumGuide ?? false,
      metronome: bag.current?.metronome ?? false,
      particles: [],
      flashes: [],
      callouts: [],
      crowdReaction: null,
      performance: new ConcertPerformance(),
      ovations: new OvationTracker(),
      energy: 0.35,
      trauma: 0,
      reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      position: 0,
      lastFrame: performance.now(),
      sounding: new Set(),
      wrong: new Set(),
      padFlash: new Map(),
      pressed: new Map(),
      bloom: 0,
      feel: bag.current?.feel ?? feel,
      canvasPtrs: new Map(),
      fretInputs: new Map(),
      feelOpen: bag.current?.feelOpen ?? false,
      libraryOpen: bag.current?.libraryOpen ?? false,
      finderOpen: bag.current?.finderOpen ?? false,
      feelLane: bag.current?.feelLane ?? 0,
      guitarFeedback: null,
    };
    bag.current = b;
    setSelectedFrets([]);
    rebuild(b);
  }, [song, stageSong, practice, players, speed, difficulty, tempoKey]);

  function storeTempoPlan(key: string, plan: TempoPlan) {
    const plans = Object.fromEntries(Object.entries({ ...tempoPlansRef.current, [key]: plan }).sort((a, b) => b[1].updated - a[1].updated).slice(0, 40));
    tempoPlansRef.current = plans;
    setTempoPlans(plans);
    setTempoWarning(saveTempoPlans(plans) ? null : "Tempo progress is kept for this visit. Your browser couldn’t save it for next time.");
  }

  function deactivateTempo() {
    pendingTempoRestart.current = null;
    activeTempoKeyRef.current = null;
    setActiveTempoKey(null);
  }

  function rebuild(b: Bag) {
    b.finale = undefined;
    b.rival = undefined;
    b.chase = undefined;
    b.paintedStatus = undefined;
    b.crowdReaction = null;
    b.audience = undefined;
    b.performance = new ConcertPerformance();
    b.ovations = new OvationTracker();
    b.bandCues = undefined;
    b.solo = b.demo || b.practice || b.fullSong.id === LIVE_ID ? undefined :
      new SoloRun(b.difficulty, b.speed, showRef.current?.bill.partner ?? careerDataRef.current.band?.partner);
    b.recorder = undefined;
    b.judges.clear();
    for (const p of b.players.filter((p) => p.enabled)) {
      // Keep the full song's lanes/keyboard mapping while narrowing targets.
      const chart = b.practice
        ? makeChart(b.fullSong, p, b.practice.start, b.practice.end)
        : makeChart(b.song, p);
      if (b.practice) {
        const start = b.practice.start;
        chart.notes = chart.notes.map((note) => ({ ...note, time: note.time - start }));
      }
      b.judges.set(
        p.id,
        new Judge(chart, {
          maxInputDelayMs: b.demo ? 0 : timingRef.current.delays[p.id] ?? 0,
          difficulty: b.difficulty,
          speed: b.speed,
          drums: p.type === "drums",
          onJudge: (r, time) => onJudge(b, p, r, time),
        }),
      );
    }
  }

  function onJudge(b: Bag, p: Player, result: JudgeResult, time: number) {
    const { grade, delta, note, score = 0 } = result;
    b.audience?.react(grade);
    const lane = note?.lane ?? result.lane;
    const pitch = note?.pitch;
    if (b.feel.gradeSounds) b.audio.hitSfx(grade);
    const now = performance.now() / 1000;
    const feelNow = b.feel;
    b.callouts = b.callouts.filter((c) => c.until > now);
    if (feelNow.callouts) {
      b.callouts.push({
        player: p.id,
        grade,
        delta,
        until: now + 0.7,
        text: grade,
      });
    }
    const judge = b.judges.get(p.id);
    const combo = judge?.stats.combo ?? 0;
    const landed = grade === "perfect" || grade === "great" || grade === "good";
    if (b.status === "playing") {
      b.recorder?.judge(p.id, time, result, combo);
      updateSolo(b, time, grade === "extra" ? p.id : undefined);
      recordPace(b, time);
      if (landed) recordCrowdReaction(b, "streak", time, combo);
      b.bandCues?.judge(time, grade, combo);
      const cheer = b.performance.play(p.id, time, b.speed, grade, pitch ?? 60, lane ?? 0, b.demo, note?.time);
      if (crowdParticipates(b)) {
        const cue = b.ovations.judge(b.song, p.id, time, b.speed, result);
        if (cue) {
          b.audio.clapAlong(cue.beats);
          b.recorder?.ovation(cue);
        } else if (cheer && !b.ovations.sample(time, b.speed)) {
          b.audio.crowdCheer(0.88, 0.22 * cheer);
          b.recorder?.cheer(time, 0.88, 0.22 * cheer);
        }
      }
    }
    if (landed && [10, 25, 50, 100, 200].includes(combo)) {
      if (feelNow.callouts) {
        b.callouts.push({
          player: p.id,
          grade: "perfect",
          delta: 0,
          until: now + 0.9,
          text: `${combo} STREAK`,
        });
      }
      if (combo >= 25 && !b.demo && b.status === "playing" && time >= 0) {
        const level = Math.log2(combo / 25);
        b.audio.crowdCheer(0.75 + level * 0.2, 0.32 + level * 0.11);
        b.recorder?.cheer(time, 0.75 + level * 0.2, 0.32 + level * 0.11);
      }
    }
    if (landed) {
      if (lane !== undefined) {
        b.flashes.push({ player: p.id, lane, until: now + 0.16, kind: "hit" });
        b.padFlash.set(`${p.id}:${lane}`, now + 0.16);
      }
      b.energy = Math.min(1, b.energy + (grade === "perfect" ? 0.045 : grade === "great" ? 0.025 : 0.012));
      b.bloom = Math.max(b.bloom, (grade === "perfect" ? 0.42 : grade === "great" ? 0.28 : 0.16) * feelNow.bloom);
      if (feelNow.hitsShake && feelNow.shake > 0) {
        b.trauma = Math.min(0.4, b.trauma + (grade === "perfect" ? 0.16 : 0.1) * feelNow.shake);
      }
      const color = (lane === undefined ? undefined : judge?.lanes[lane]?.color) || "#8fd4c4";
      spawnHitJuice(b.particles, grade, p.id, lane, color, b.reduced || feelNow.preset === "calm", feelNow.juice, feelNow.floaters ? score : 0);
      if (pitch != null) {
        b.sounding.add(pitch);
        setTimeout(() => b.sounding.delete(pitch), 180);
      }
    } else if (grade === "miss" || grade === "extra") {
      b.energy = Math.max(0.08, b.energy - 0.05);
      // Pitch-only MIDI cannot tell us which physical string was played.
      // An extra without an authored lane gets neutral feedback, not low E.
      if (lane !== undefined) b.flashes.push({ player: p.id, lane, until: now + 0.12, kind: grade });
      if (pitch != null) {
        b.wrong.add(pitch);
        setTimeout(() => b.wrong.delete(pitch), 280);
      }
    }
  }

  function hit(b: Bag, p: Player, lane: number, token: string, attack: Attack = {}) {
    const { velocity = 105, inputPitch, profileId, event } = attack;
    if (timingCapture.current || watching.current || b.finale) return;
    const keyboard = token.startsWith("key:") || token.startsWith("pad-key:");
    const profile = profileId ?? (keyboard ? KEYBOARD_ID : undefined);
    const offsetMs = profile ? timingRef.current.offsets[profile] ?? 0 : 0;
    const t = b.status === "playing" ? b.audio.inputAt(event) : b.position;
    if (t === null) return;
    if (b.song.guitarMode === "fret-strum" && p.id === "guitar") {
      if (!token.startsWith("midi:")) holdFret(b, lane, token);
      return;
    }
    const judge = b.judges.get(p.id);
    if (b.song.guitarMode === "strings" && p.id === "guitar") {
      if (!judge || inputPitch == null || !token.startsWith("midi:") || b.demo
        || b.status === "paused" || b.status === "starting" || b.feelOpen || b.libraryOpen || b.finderOpen) return;
      const adjusted = t - offsetMs * b.speed / 1000;
      const scoring = b.status === "playing" && adjusted >= -judge.windows[2]!;
      const matched = scoring
        ? judge.hitPitch(t, inputPitch, token, offsetMs) : null;
      if (scoring) b.guitarFeedback = {
        value: getGuitarPitchFeedback(judge.notes, adjusted, judge.windows[2]!, inputPitch, matched),
        until: performance.now() / 1000 + 2,
      };
      // Only an actual match can acknowledge an authored string target.
      const stringLane = matched?.lane;
      if (stringLane !== undefined) {
        const now = performance.now() / 1000;
        b.padFlash.set(`${p.id}:${stringLane}`, now + 0.16);
        b.flashes.push({ player: p.id, lane: stringLane, until: now + 0.1, kind: "press" });
      }
      if (b.status === "ready") {
        setLastInstrument("guitar");
        setLastPlayed(`Guitar · ${noteName(inputPitch)} · MIDI pitch`);
      }
      b.audio.monitor(token, "guitar", inputPitch, velocity, matched ? matched.duration / b.speed : 1.4);
      if (scoring) b.recorder?.attack(token, p.id, t, inputPitch, velocity, matched?.duration ?? 1.4 * b.speed);
      return;
    }
    if (!judge || lane < 0 || lane >= judge.lanes.length || b.status === "paused" || b.status === "starting" || b.feelOpen || b.libraryOpen || b.finderOpen) return;
    if (b.status === "ready") {
      const source = token.startsWith("midi:") ? "MIDI" : profile === GAMEPAD_ID ? "gamepad" : keyboard ? "computer keyboard" : "touch / pointer";
      setLastInstrument(p.id);
      setLastPlayed(`${p.label} · ${judge.lanes[lane]!.short} · ${source}`);
    }
    const now = performance.now() / 1000;
    b.padFlash.set(`${p.id}:${lane}`, now + 0.16);
    b.pressed.set(`${p.id}:${lane}`, now + 0.18);
    b.flashes.push({ player: p.id, lane, until: now + 0.1, kind: "press" });
    let matched = null;
    const scoring = b.status === "playing" && t - offsetMs * b.speed / 1000 >= -judge.windows[2]! && !b.demo;
    if (scoring) {
      matched = judge.hit(t, lane, token, inputPitch, offsetMs);
    }
    if (!b.demo) {
      // A keyboard lane may span several octaves. Follow the authored note,
      // while keeping the exact pitch of a physical MIDI performance.
      const rhythm = b.song.matching === "rhythm";
      const instrument = rhythm ? "drums" : p.type;
      const pitch = rhythm ? 42 : inputPitch ?? matched?.pitch ?? judge.lanes[lane]!.pitch;
      const duration = rhythm ? 0.06 : matched ? matched.duration / b.speed : 1.4;
      b.audio.monitor(token, instrument, pitch, velocity, duration);
      if (scoring) b.recorder?.attack(token, p.id, t, pitch, velocity, duration * b.speed, instrument);
    }
  }

  function holdFret(b: Bag, lane: number, token: string) {
    if (b.song.guitarMode !== "fret-strum" || !Number.isInteger(lane) || lane < 0 || lane > 4
      || b.demo || b.status === "starting" || b.feelOpen || b.libraryOpen || b.finderOpen) return;
    if (b.fretInputs.get(token) === lane) return;
    if (b.fretInputs.has(token)) releaseFret(b, token);
    b.fretInputs.set(token, lane);
    b.pressed.set(`guitar:${lane}`, Infinity);
    setSelectedFrets([...new Set(b.fretInputs.values())].sort());
  }

  const releaseFret = useCallback((b: Bag, token: string, event?: InputTime) => {
    const lane = b.fretInputs.get(token);
    if (lane === undefined) return;
    b.fretInputs.delete(token);
    if (![...b.fretInputs.values()].includes(lane)) {
      const t = releaseTime(b, event);
      b.judges.get("guitar")?.release(`strum:guitar:${lane}`, t);
      recordPace(b, t);
      b.recorder?.release(`strum:guitar:${lane}`, t);
      b.audio.release(`strum:guitar:${lane}`);
      b.pressed.delete(`guitar:${lane}`);
    }
    setSelectedFrets([...new Set(b.fretInputs.values())].sort());
  }, []);

  const release = useCallback((b: Bag, p: Player, token: string, event?: InputTime) => {
    if (b.song.guitarMode === "fret-strum" && p.id === "guitar") { releaseFret(b, token, event); return; }
    const t = releaseTime(b, event);
    b.judges.get(p.id)?.release(token, t);
    recordPace(b, t);
    b.recorder?.release(token, t);
    b.audio.release(token);
  }, [releaseFret]);

  function strumGuitar(direction: "up" | "down", profile?: string, event?: InputTime) {
    if (timingCapture.current) return;
    const b = bag.current;
    const judge = b?.judges.get("guitar");
    if (!b || !judge || b.song.guitarMode !== "fret-strum" || b.demo || b.status === "paused"
      || b.status === "starting" || b.feelOpen || b.libraryOpen || b.finderOpen) return;
    const frets = [...new Set(b.fretInputs.values())].sort();
    const t = b.status === "playing" ? b.audio.inputAt(event) : b.position;
    if (t === null) return;
    const offsetMs = profile ? timingRef.current.offsets[profile] ?? 0 : 0;
    const scoring = b.status === "playing" && t - offsetMs * b.speed / 1000 >= -judge.windows[2]!;
    const notes = scoring ? judge.strum(t, frets, (lane) => `strum:guitar:${lane}`, offsetMs) : [];
    if (scoring) {
      for (const note of notes) {
        const token = `strum:guitar:${note.lane}`;
        b.audio.monitor(token, "guitar", note.pitch, note.velocity, note.duration / b.speed);
        b.recorder?.attack(token, "guitar", t, note.pitch, note.velocity, note.duration);
      }
      if (!notes.length) {
        b.audio.monitor("guitar:empty-strum", "drums", 37, 35, 0.05);
        b.recorder?.attack("guitar:empty-strum", "guitar", t, 37, 35, 0.05 * b.speed, "drums");
      }
    } else {
      for (const lane of frets) b.audio.monitor(`strum:guitar:${lane}`, "guitar", judge.lanes[lane]!.pitch, 90, 0.6);
      setLastInstrument("guitar");
      setLastPlayed(`Guitar · ${direction} strum · ${frets.length ? frets.map((lane) => lane + 1).join(" + ") : "no frets"}`);
    }
  }

  function playPiano(midi: number, event?: InputTime) {
    const b = bag.current;
    if (!b) return;
    const p = b.players.find((x) => x.id === "keys" && x.enabled);
    if (!p) return;
    const judge = b.judges.get("keys");
    const lane = judge?.lanes.findIndex((l) => l.pc === ((midi % 12) + 12) % 12) ?? -1;
    if (lane >= 0) hit(b, p, lane, `piano:${midi}`, { inputPitch: midi, event });
  }

  function releasePiano(midi: number, event?: InputTime) {
    const b = bag.current;
    if (!b) return;
    const p = b.players.find((x) => x.id === "keys" && x.enabled);
    if (!p) return;
    release(b, p, `piano:${midi}`, event);
  }

  function onCanvasPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const b = bag.current;
    const renderer = b?.renderer;
    if (!b || !renderer) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const found = renderer.hitTest(e.clientX - rect.left, e.clientY - rect.top);
    if (!found) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const token = `canvas:${found.player.id}:${found.lane}:${e.pointerId}`;
    b.canvasPtrs.set(e.pointerId, { player: found.player, lane: found.lane, token });
    hit(b, found.player, found.lane, token, { event: e });
  }

  function onCanvasPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    const b = bag.current;
    if (!b) return;
    const held = b.canvasPtrs.get(e.pointerId);
    if (!held) return;
    b.canvasPtrs.delete(e.pointerId);
    release(b, held.player, held.token, e);
  }

  function onCanvasPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const renderer = bag.current?.renderer;
    if (!renderer) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const found = renderer.hitTest(e.clientX - rect.left, e.clientY - rect.top);
    e.currentTarget.style.cursor = found ? "pointer" : "default";
  }

  function previewFeel(kind: "perfect" | "miss") {
    const b = bag.current;
    if (!b) return;
    const p = b.players.find((x) => x.enabled);
    if (!p) return;
    const judge = b.judges.get(p.id);
    const laneCount = judge?.lanes.length || 1;
    b.feelLane = (b.feelLane + 1) % laneCount;
    const lane = b.feelLane;
    const color = judge?.lanes[lane]?.color || "#8fd4c4";
    const now = performance.now() / 1000;
    if (kind === "perfect") {
      b.bloom = Math.max(b.bloom, 0.5 * b.feel.bloom);
      if (b.feel.hitsShake && b.feel.shake > 0) b.trauma = Math.min(0.4, b.trauma + 0.18 * b.feel.shake);
      b.flashes.push({ player: p.id, lane, until: now + 0.16, kind: "hit" });
      b.padFlash.set(`${p.id}:${lane}`, now + 0.16);
      if (b.feel.callouts) {
        b.callouts.push({ player: p.id, grade: "perfect", delta: 0, until: now + 0.7, text: "perfect" });
      }
      spawnHitJuice(
        b.particles,
        "perfect",
        p.id,
        lane,
        color,
        b.reduced || b.feel.preset === "calm",
        b.feel.juice,
        b.feel.floaters ? 100 : 0,
      );
    } else {
      b.flashes.push({ player: p.id, lane, until: now + 0.12, kind: "miss" });
      if (b.feel.callouts) {
        b.callouts.push({ player: p.id, grade: "miss", delta: 0, until: now + 0.7, text: "miss" });
      }
    }
  }
  useEffect(() => {
    previewFeelRef.current = previewFeel;
  });

  async function playbackForSong(selected: Song, mix: StemMix, isCurrent: () => boolean) {
    const id = selected.audioAssetId;
    if (!id) return {};
    const asset = sessionAudioFiles.current.get(id) ?? await loadAudioBundle(id);
    if (!isCurrent()) throw new DOMException("Playback cancelled.", "AbortError");
    if (!asset) throw new Error(`Original audio is missing. Reimport ${selected.audioName || selected.name} to play this song.`);
    if (decodedSongId.current !== id || decodedMixMode.current !== mix.mode) {
      audioBuffers.current.clear();
      decodedSongId.current = id;
      decodedMixMode.current = mix.mode;
    }
    const { decodeSongAudio } = await import("@/lib/midi-stage/audio-import");
    const decode = async (key: string, file: Blob) => {
      if (!isCurrent()) throw new DOMException("Playback cancelled.", "AbortError");
      const decoded = audioBuffers.current.get(key) ?? await decodeSongAudio(await file.arrayBuffer());
      if (!isCurrent()) throw new DOMException("Playback cancelled.", "AbortError");
      audioBuffers.current.set(key, decoded);
      return decoded;
    };
    if (mix.mode === "original") return { backingBuffer: await decode(id, asset.original) };
    const tracks = Object.keys(asset.stems) as Instrument[];
    if (!tracks.length) throw new Error("Saved stems are missing. Choose Original recording or reimport the stem set.");
    const buffers: Partial<Record<Instrument, AudioBuffer>> = {};
    // Decode sequentially, outside gameplay. Cache only the current song.
    for (const kind of tracks) buffers[kind] = await decode(`${id}/${kind}`, asset.stems[kind]!);
    return { stemBuffers: buffers };
  }

  useEffect(() => {
    const id = song.audioAssetId;
    if (!id) return;
    let current = true;
    void (async () => {
      const asset = sessionAudioFiles.current.get(id) ?? await loadAudioBundle(id);
      if (current) setStemTracks(previous => ({ ...previous, [id]: Object.keys(asset?.stems ?? {}) as Instrument[] }));
    })();
    return () => { current = false; };
  }, [song.audioAssetId, importedCharts]);

  function openHighlights() {
    if (watching.current || !getTourProgress(careerData).complete) return;
    watching.current = true;
    setReelOpen(true);
  }

  function closeHighlights() {
    watching.current = false;
    setReelOpen(false);
  }

  function openBand(id: Instrument) {
    if (watching.current) return;
    watching.current = true;
    setBandMember(id);
  }

  function openConcert(bill: LiveBill) {
    if (watching.current) return;
    editConcert(savedBill(bill, choices));
  }

  function editConcert(bill: LiveBill) {
    const preview = openDoors(bill, songs, difficulty);
    if (!preview) return;
    setCareerOpen(false);
    publishShow(preview);
  }

  function watchConcert() {
    if (!lastFilm || screening) return;
    returnFromFilm.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    watching.current = true;
    bag.current?.audio.stop();
    midiOwners.current.clear();
    // Respect a quieter room and any motion controls chosen since the show.
    const recorded = lastFilm.feel;
    setScreening({ ...lastFilm, feel: {
      ...(feel.preset === "calm" ? feel : recorded),
      quality: feel.quality ?? "auto",
      tour: recorded.tour !== false && feel.tour !== false,
      camera: recorded.camera !== false && feel.camera !== false,
      lights: Math.min(feel.lights, recorded.lights),
      crowd: Math.min(feel.crowd, recorded.crowd),
    } });
  }

  function leaveFilm() {
    watching.current = !!showRef.current;
    setScreening(null);
    requestAnimationFrame(() => returnFromFilm.current?.focus({ preventScroll: true }));
  }

  const nextLiveTrack = useCallback((interval?: ConcertBreak) => {
    const live = showRef.current;
    if (!live || live.phase === "playing") return;
    // Keep this inside the initial click. Subsequent songs reuse the context.
    void bag.current?.audio.init().catch(() => {});
    setSoundcheckOpen(false);
    publishShow(cueTrack(live, interval));
  }, [publishShow]);

  function endConcert() {
    if (showRef.current?.current) {
      startTicket.current++;
      bag.current?.audio.stop();
    }
    publishShow(null);
    setCareerOpen(true);
  }

  function choosePartner(id?: Instrument) {
    const latest = readLatestCareer();
    if (!latest.band || (id && !latest.band.songs[id]?.length)) return;
    commitCareer({ ...latest, band: { songs: latest.band.songs, partner: id } });
  }

  function openBackstage(index: number) {
    if (watching.current || index < 0 || index >= careerData.clearedVenueIds.length + Number(careerData.finaleCleared)) return;
    watching.current = true;
    setChapter(index);
  }

  function closeBackstage() {
    watching.current = false;
    setChapter(null);
  }

  function watchTake(take: Take) {
    const b = bag.current;
    if (!b || watching.current || b.status !== "ready" || b.practice ||
      take.key !== bestKey(b.song, b.difficulty, b.speed, b.players)) return;
    const trigger = document.activeElement;
    watching.current = true;
    b.audio.stop();
    midiOwners.current.clear();
    setMovie({
      take, song: replayArrangement(b.song, take.arrangementVersion), players: b.players, feel: b.feel, volume: b.volume,
      loadBacking: () => playbackForSong(b.song, take.mix, () => watching.current && bag.current === b),
      onClose: () => {
        watching.current = false;
        setMovie(null);
        if (trigger instanceof HTMLElement) requestAnimationFrame(() => trigger.focus({ preventScroll: true }));
      },
    });
  }

  function changeStemMix(mix: StemMix) {
    const next = { ...songMixesRef.current, [song.id]: mix };
    songMixesRef.current = next;
    setSongMixes(next);
    bag.current?.audio.setStemMix(mix);
    if (!saveStemMixes(next)) setToast("Mix kept for this visit. Your browser couldn’t save these settings.");
  }

  function focusSoundcheck() {
    requestAnimationFrame(() => {
      document.getElementById("soundcheck-panel")?.scrollIntoView({ block: "start", behavior: "auto" });
      document.getElementById("soundcheck-title")?.focus({ preventScroll: true });
    });
  }

  const startSession = useCallback(async (demo = false, repeating = false) => {
    const b = bag.current;
    if (!b || watching.current || b.libraryOpen || b.status === "playing" || b.status === "starting") return;
    if (hasScoredGuitar(b.song, b.players) && !demo && !(b.status === "paused" && b.demo) && !guitarMidiReadyRef.current) {
      const live = showRef.current;
      if (live) {
        if (b.status !== "paused") publishShow({ ...live, phase: live.results.length ? "break" : "poster",
          error: "Reconnect guitar MIDI and retry, or return to the tour to change your lineup." });
        else setToast("Reconnect guitar MIDI to resume the concert.");
        return;
      }
      setToast("Connect a guitar MIDI input in Soundcheck, or choose Play along without scoring.");
      setSoundcheckOpen(true);
      focusSoundcheck();
      return;
    }
    if (b.practice && ![...b.judges.values()].some((judge) => judge.notes.length > 0)) {
      setToast("This passage has no notes for your lineup. Choose another passage or instrument.");
      return;
    }
    timingCapture.current?.cancel();
    const ticket = ++startTicket.current;
    const live = showRef.current;
    if (live && (live.current !== b.song || live.phase !== "playing" || demo || b.practice)) return;
    const resuming = b.status === "paused" && !demo;
    const training = b.tempoKey && activeTempoKeyRef.current === b.tempoKey ? tempoPlansRef.current[b.tempoKey] : null;
    const manual = hasScoredGuitar(b.song, b.players) && b.players.filter(p => p.enabled).length === 1;
    if (!resuming && demo && !manual && training?.streak) storeTempoPlan(b.tempoKey!, { ...training, streak: 0 });
    b.guitarFeedback = null;
    if (!resuming) {
      venueAtStart.current = live?.bill.venueId ?? careerDataRef.current.selectedVenueId;
      returnAtStart.current = Boolean(activeReturnShow(careerDataRef.current, venueAtStart.current, b.song.id));
      if (!repeating) {
        b.practicePass = 1;
        setPracticePass(1);
        setLastPracticeTake(null);
      }
      b.demo = demo;
      b.bandView = undefined;
      setDemoView(undefined);
      // If audio setup is interrupted before a practice take starts, Resume
      // still owes the player its count-in rather than jumping to the notes.
      b.position = b.practice || live ? -(4 * 60 / b.song.bpm) : 0;
      b.particles = [];
      b.callouts = [];
      b.flashes = [];
      b.energy = 0.4;
      b.bloom = 0;
      b.pressed.clear();
      b.padFlash.clear();
      b.canvasPtrs.clear();
      b.fretInputs.clear();
      setSelectedFrets([]);
      b.sounding.clear();
      b.wrong.clear();
      midiOwners.current.clear();
      rebuild(b);
      if (!demo && !b.practice) {
        if (!live) {
          b.rival = ticketRef.current;
          if (!b.rival) b.chase = chaseRef.current;
        }
        b.recorder = new TakeRecorder();
        b.bandCues = new BandCues(live ? live.bill.partner : careerDataRef.current.band?.partner);
        if (live) {
          const targets = [...b.judges.values()].reduce((sum, j) => sum + j.notes.length, 0);
          b.audience = new SetCrowd(live, targets);
          b.energy = b.audience.energy;
        }
      }
      setResults(null);
    }
    b.status = "starting";
    setStatus("starting");
    try {
      let playback: { backingBuffer?: AudioBuffer; stemBuffers?: Partial<Record<Instrument, AudioBuffer>> } = {};
      const stemMix = songMixesRef.current[b.song.id] ?? defaultStemMix();
      if (!resuming && live && !b.song.original && live.bill.chase !== "off") {
        if (live.bill.chase === "best") {
          const key = bestKey(b.song, b.difficulty, b.speed, b.players);
          const score = loadBest(key);
          if (score) {
            await b.audio.init();
            const take = await loadTake(key, b.song, b.speed, score);
            if (ticket !== startTicket.current || bag.current !== b || b.status !== "starting") return;
            b.chase = personalChase(key, score, take);
          }
        }
        b.chase ??= bandChase(b.song, b.players, b.difficulty, b.speed);
      }
      if (b.song.audioAssetId) {
        // Unlock in the Start gesture before reading a saved file asynchronously.
        await b.audio.init();
        playback = await playbackForSong(b.song, stemMix, () => ticket === startTicket.current && bag.current === b && b.status === "starting");
        if (ticket !== startTicket.current || bag.current !== b || b.status !== "starting") return;
      }
      await b.audio.begin({
        ...playback,
        venueId: venueAtStart.current,
        stemMix,
        song: b.song,
        players: b.players,
        speed: b.speed,
        seek: resuming ? b.position : 0,
        countIn: !resuming,
        guide: b.guide || b.demo,
        demo: b.demo,
        metronome: b.metronome,
      });
      if (ticket !== startTicket.current || bag.current !== b || b.status !== "starting") return;
      b.status = "playing";
      if (!resuming) b.renderer?.beginSet();
      if (resuming && crowdParticipates(b)) {
        const cue = b.ovations.sample(b.position, b.speed);
        if (cue) b.audio.clapAlong(cue.beats, b.position);
      }
      if (b.audience && !resuming) b.audio.crowdCheer(.95, .55 * b.audience.energy);
      setStatus("playing");
      // Save only after startup succeeds. Active tempo goals also retain the
      // latest started step; explicit guitar play-along retains its setup while
      // ordinary autoplay, browsing and cancelled startup leave it alone.
      if (b.practice && (!b.demo || (training && manual)) && (!repeating || training)) {
        const bookmark: RehearsalBookmark = {
          version: 1,
          songId: b.fullSong.id,
          variation: b.fullSong.variation,
          section: { id: b.practice.id, start: b.practice.start, end: b.practice.end },
          setup: {
            difficulty: b.difficulty,
            speed: b.speed,
            enabledPlayers: b.players.filter((player) => player.enabled).map((player) => player.id),
            guide: b.guide,
            strumGuide: b.strumGuide,
            metronome: b.metronome,
            repeat: b.repeatPractice,
          },
        };
        const saved = saveRehearsalBookmark(bookmark);
        setRehearsalBookmark(bookmark);
        const warning = saved ? null : "Rehearsal kept for this visit. Your browser couldn’t save it for next time.";
        setRehearsalWarning(warning);
        if (warning) setToast(warning);
      }
      setOverlay(false);
      setSoundcheckOpen(false);
      setMenu(false);
      if (!repeating) {
        setPracticePanel(panel => panel === "loop" ? null : panel);
        if (b.song.guitarMode && b.players.filter((player) => player.enabled).every((player) => player.id === "guitar")) {
          setFocusStage(true);
          setPracticePanel(null);
          focusTransport(true);
        } else {
          canvasRef.current?.focus({ preventScroll: true });
          requestAnimationFrame(scrollToPlayback);
        }
      }
    } catch (e) {
      if (ticket !== startTicket.current || bag.current !== b) return;
      b.status = resuming ? "paused" : "ready";
      setStatus(b.status);
      setOverlay(true);
      const message = e instanceof Error ? e.message : "Could not start the set.";
      if (live && !resuming) publishShow({ ...live, phase: live.results.length ? "break" : "poster", error: message });
      else setToast(message);
    }
  }, [publishShow]);

  const triggerSolo = useCallback(() => {
    const b = bag.current;
    if (!b?.solo || b.status !== "playing" || b.demo || b.practice) return;
    b.solo.call(b.judges, b.audio.songAt());
  }, []);

  const triggerOverdrive = useCallback(() => {
    const b = bag.current;
    if (!b || b.fullSong.id === LIVE_ID || b.status !== "playing" || b.demo || b.audio.songAt() < 0) return;
    if (b.solo?.playing || [...b.judges.values()].some((judge) => judge.overdriveActive)) return;
    let triggered = false;
    for (const j of b.judges.values()) {
      if (j.triggerOverdrive()) triggered = true;
    }
    if (triggered) {
      b.audio.overdriveSting();
      b.audio.crowdCheer(1.5, 0.78);
      const time = b.audio.songAt();
      b.recorder?.boost(time);
      b.bandCues?.boost(time);
      recordCrowdReaction(b, "overdrive", time);
      b.bloom = 1.0;
      setToast("Overdrive active · your current multiplier is doubled.");
    }
  }, []);

  const pauseSession = useCallback((message?: string) => {
    const b = bag.current;
    if (!b || b.status !== "playing") return;
    b.position = b.audio.songAt();
    b.recorder?.silence(b.position);
    b.status = "paused";
    b.particles = [];
    b.flashes = [];
    b.callouts = [];
    b.bloom = b.trauma = 0;
    b.guitarFeedback = null;
    b.audio.stop();
    setStatus("paused");
    setOverlay(true);
    if (message) setToast(message);
  }, []);

  const resetReady = useCallback(() => {
    timingCapture.current?.cancel();
    pendingTempoRestart.current = null;
    startTicket.current++;
    const b = bag.current;
    if (!b) return;
    b.audio.stop();
    gamepadUsed.current = false;
    b.status = "ready";
    b.demo = false;
    b.guitarFeedback = null;
    b.practicePass = 1;
    b.position = 0;
    b.particles = [];
    b.callouts = [];
    b.flashes = [];
    b.pressed.clear();
    b.padFlash.clear();
    b.canvasPtrs.clear();
    b.fretInputs.clear();
    setSelectedFrets([]);
    b.sounding.clear();
    b.wrong.clear();
    midiOwners.current.clear();
    rebuild(b);
    setStatus("ready");
    setOverlay(true);
    setResults(null);
    setPracticePass(1);
    setLastPracticeTake(null);
  }, []);

  const revealResults = useCallback(() => {
    const b = bag.current;
    if (!b?.finale) return;
    b.finale = undefined;
    setOverlay(true);
  }, []);

  const finish = useCallback((b: Bag) => {
    if (b.song.guitarMode === "fret-strum") {
      b.fretInputs.clear();
      b.pressed.clear();
      setSelectedFrets([]);
    }
    b.status = "ready";
    b.guitarFeedback = null;
    setStatus("ready");
    let score = 0;
    let perfect = 0;
    let great = 0;
    let good = 0;
    let holdBreaks = 0;
    let holds = 0;
    let holdTargets = 0;
    let miss = 0;
    let extra = 0;
    let combo = 0;
    let overdriveActivated = false;
    let weight = 0;
    let n = 0;
    for (const j of b.judges.values()) {
      const f = j.finish(b.song.duration + 1);
      score += f.score;
      perfect += f.perfect;
      great += f.great;
      good += f.good;
      holdBreaks += f.holdBreaks;
      holds += f.holds;
      for (const note of j.notes) if (j.isHold(note)) holdTargets++;
      miss += f.miss;
      extra += f.extra;
      combo = Math.max(combo, f.maxCombo);
      overdriveActivated ||= j.overdriveActivated;
      weight += f.weight;
      n += f.perfect + f.great + f.good + f.miss + f.extra;
    }
    b.solo?.update(b.song.duration, undefined, true);
    score += b.solo?.points ?? 0;
    b.recorder?.scoreAt(b.song.duration, score);
    const accuracy = n ? (100 * weight) / n : 0;
    // The introductory gig has its own handoff and live bills have a bow.
    // Resolve all scoring and saves now. Only defer the panel itself.
    const finale = showRef.current || b.fullSong.id === LIVE_ID ? undefined : beginFinale({
      demo: b.demo, practice: !!b.practice, hits: perfect + great + good, accuracy, reduced: b.reduced, feel: b.feel,
    }, performance.now() / 1000);
    b.audio.stop(!!finale);
    const key = bestKey(b.song, b.difficulty, b.speed, b.players);
    const previousBest = b.practice ? 0 : loadBest(key);
    const newBest = !b.demo && !b.practice && score > previousBest;
    const bestSaved = !newBest || saveBest(key, score);
    if (newBest && bestSaved) setBest(score);
    const careerMode = b.practice ? "practice" : b.demo ? "autoplay" : "performance";
    const currentCareer = careerMode === "practice" ? careerDataRef.current : readLatestCareer();
    const { updatedData, newlyUnlocked, tour } = checkNewAchievements(currentCareer, careerMode === "performance" ? {
      mode: careerMode,
      songId: b.song.id,
      venueId: venueAtStart.current,
      returnAtStart: returnAtStart.current,
      rival: b.rival,
      solos: b.solo?.report()?.wins,
      accuracy,
      hits: perfect + great + good,
      perfect,
      miss,
      holds,
      holdTargets,
      score,
      maxCombo: combo,
      overdriveActivated,
      isGuitar: Boolean(b.song.guitarMode && b.players.some((player) => player.enabled && player.id === "guitar")),
    } : { mode: careerMode });
    if (updatedData !== currentCareer) commitCareer(updatedData);
    if (newlyUnlocked.length > 0) setUnlockedToast(newlyUnlocked[0]!);
    const record = tour?.returnShow?.earned && RETURN_SHOWS.find(s => s.venueId === tour.venueId);
    if (record || tour?.encore?.earned || tour?.platinum || tour?.rival?.first) {
      b.audio.encoreSting(Boolean(tour?.platinum));
    }
    if (newlyUnlocked.length || record || tour?.encore?.earned || tour?.platinum || tour?.rival?.won) {
      b.audio.crowdCheer(3.2, 1.0);
    } else if (finale && crowdParticipates(b) && b.volume > 0 && b.audio.ctx) {
      b.audio.crowdCheer(.95, .14 + .32 * finale.strength, b.audio.ctx.currentTime + .28);
    }

    const take = b.recorder?.finish(key, b.song, venueAtStart.current, b.speed, score,
      songMixesRef.current[b.song.id] ?? defaultStemMix(), b.bandCues?.partner, b.audience?.opening, b.solo?.moments);
    b.recorder = undefined;
    const completed: SessionResults = {
      chase: b.chase && { name: b.chase.name, target: b.chase.pace.score },
      take,
      solo: b.solo?.report(),
      score,
      accuracy,
      perfect,
      great,
      good,
      holds,
      holdBreaks,
      holdTargets,
      previousBest,
      newBest,
      bestSaved,
      miss,
      extra,
      combo,
      tour,
      demo: b.demo,
      difficulty: b.difficulty,
      speed: b.speed,
      parts: b.players.filter((player) => player.enabled).map((player) => ({
        id: player.id,
        label: player.label,
        timing: summarizeTiming(b.judges.get(player.id)?.stats.offsets ?? []),
      })),
      practice: b.practice ? { ...b.practice, pass: b.practicePass } : undefined,
      recommendation: !b.demo && !b.practice
        ? recommendPractice(practiceSections(b.fullSong), [...b.judges.values()].flatMap((judge) => judge.notes))
        : null,
    };
    const training = b.tempoKey && activeTempoKeyRef.current === b.tempoKey ? tempoPlansRef.current[b.tempoKey] : null;
    let goalComplete = false;
    if (b.practice && training && training.current === b.speed) {
      if (!b.demo) {
        const next = recordTempoTake(training, b.speed, { accuracy, targets: perfect + great + good + miss, miss, extra, holdBreaks });
        storeTempoPlan(b.tempoKey!, next);
        setLastPracticeTake({ accuracy, score });
        if (next.complete) {
          goalComplete = true;
          deactivateTempo();
          setToast(`Target reached: two strong takes at ${Math.round(next.target * 100)}%.`);
        } else if (next.current !== b.speed) {
          if (b.repeatPractice) {
            pendingTempoRestart.current = { key: b.tempoKey!, ticket: startTicket.current, pass: b.practicePass + 1, lastTake: { accuracy, score } };
            setSpeed(next.current);
            return;
          }
          // Repeat-off means stop after this take, even when it earns a step.
          deactivateTempo();
        }
      } else if (hasScoredGuitar(b.song, b.players) && b.players.filter(p => p.enabled).length === 1) {
        storeTempoPlan(b.tempoKey!, recordManualTempoTake(training, b.speed));
      }
    }
    if (b.practice && b.repeatPractice && !b.demo && !goalComplete) {
      setLastPracticeTake({ accuracy, score });
      b.practicePass++;
      setPracticePass(b.practicePass);
      void startSession(false, true);
      return;
    }
    if (take && score > 0 && score >= previousBest && bestSaved) {
      const request = ++takeRequest.current;
      setBestTake(take);
      void saveTake(take).then(saved => {
        if (request === takeRequest.current) {
          setResults(current => current?.take === take ? { ...current, takeSaved: saved } : current);
        }
      });
    } else if (newBest) {
      takeRequest.current++;
      setBestTake(null);
    }
    b.position = b.song.duration;
    const live = showRef.current;
    if (live && b.audience && live.current === b.song) {
      if (record) setToast(`B-side unlocked · ${record.rewardTitle} is ready for your next show.`);
      const energy = b.audience.energy;
      b.audio.crowdCheer(2.25, .25 + .75 * energy);
      setOverlay(false);
      const next = closeTrack(live, b.song, { score, stars: tour?.stars ?? 0, accuracy: accuracy / 100, combo, energy, chase: completed.chase }, take);
      if (next.phase === "bow") {
        const film = finishFilm(next, b);
        if (film) {
          const version = ++filmVersion.current;
          setLastFilm(film);
          setFilmWarning("");
          void saveFilm(film).then(saved => {
            if (!saved && version === filmVersion.current) setFilmWarning("This concert replay is available until you leave this page.");
          });
        } else {
          setFilmWarning("The recording was incomplete. Your previous concert replay is unchanged.");
        }
      }
      publishShow(next);
      return;
    }
    gamepadUsed.current = false;
    b.finale = finale;
    setResults(completed);
    setOverlay(!finale);
  }, [startSession, readLatestCareer, commitCareer, publishShow]);

  // Restore after hydration; never write the server-rendered defaults over a saved setup.
  useLayoutEffect(() => {
    const library = loadSongLibrary();
    const plans = loadTempoPlans();
    tempoPlansRef.current = plans;
    setTempoPlans(plans);
    const { riff, enterGig } = loadGig(window.location.hash);
    if (window.location.hash === "#import") setLibraryOpen(true);
    setHouseRiff(riff);
    const career = loadCareerData();
    careerDataRef.current = career;
    setCareerData(career);
    const availableSongs = restoredCatalog("standard", riff, career, library.entries);
    const saved = loadSessionPreferences(availableSongs.map((entry) => entry.id));
    if (enterGig) {
      // This explicit first gig always uses the two keys just learned.
      // Subsequent visits to Studio restore the player's normal preferences.
      saved.songId = LIVE_ID;
      saved.enabledPlayers = ["keys"];
      saved.difficulty = "chill";
      saved.speed = 0.75;
      saved.guide = true;
      saved.metronome = true;
      saved.focusStage = true;
    }
    savedCharts.current = library.entries;
    setImportedCharts(library.entries);
    const mixes = loadStemMixes(library.entries.map(entry => entry.id));
    songMixesRef.current = mixes;
    setSongMixes(mixes);
    setLibraryWarning(library.warning);
    setSongId(saved.songId);
    const restoredPlayers = defaultPlayers().map((player) => ({ ...player, enabled: saved.enabledPlayers.includes(player.id) }));
    setPlayers(lineupForSong(availableSongs.find((entry) => entry.id === saved.songId) ?? availableSongs[0]!, restoredPlayers));
    setDifficulty(saved.difficulty);
    setSpeed(saved.speed);
    setGuide(saved.guide);
    setStrumGuide(saved.strumGuide);
    setMetronome(saved.metronome);
    setVolume(saved.volume);
    setFocusStage(saved.focusStage);
    setMidiRoutes(loadMidiRoutes());
    setInputOffsets(loadInputOffsets());
    const bookmark = loadRehearsalBookmark();
    const resolved = bookmark ? resolveRehearsalBookmark(bookmark,
      restoredCatalog(bookmark.setup.difficulty, riff, career, library.entries)) : null;
    setRehearsalBookmark(resolved?.bookmark ?? null);
    if (!resolved) clearRehearsalBookmark();
    setPreferencesHydrated(true);
  }, []);

  useLayoutEffect(() => {
    if (!preferencesHydrated) return;
    if (libraryOpen && location.hash === "#import") {
      window.history.replaceState(window.history.state, "", location.pathname + location.search);
    }
  }, [preferencesHydrated, libraryOpen]);

  useLayoutEffect(() => {
    if (!preferencesHydrated) return;
    saveSessionPreferences({ songId, enabledPlayers: players.filter((p) => p.enabled).map((p) => p.id), difficulty, speed, guide, strumGuide, metronome, volume, focusStage });
    // Keep the handoff through React's mount replay. Only consume it when
    // the selected arrangement has actually committed, even without storage.
    if (songId === LIVE_ID && location.hash === "#gig-" + houseRiff.join("")) {
      window.history.replaceState(window.history.state, "", location.pathname + location.search);
    }
  }, [preferencesHydrated, songId, players, difficulty, speed, guide, strumGuide, metronome, volume, focusStage, houseRiff]);

  useEffect(() => {
    if (preferencesHydrated) saveMidiRoutes(midiRoutes);
  }, [preferencesHydrated, midiRoutes]);

  useEffect(() => {
    if (!preferencesHydrated || !rehearsalBookmark || savedRehearsal) return;
    // A removed import or changed passage must never reopen a different chart.
    setRehearsalBookmark(null);
    setRehearsalWarning(null);
    clearRehearsalBookmark();
  }, [preferencesHydrated, rehearsalBookmark, savedRehearsal]);

  // Commit session readiness before the animation loop can publish HUD updates.
  useLayoutEffect(() => {
    const pending = pendingTempoRestart.current;
    pendingTempoRestart.current = null;
    const restart = pending && pending.ticket === startTicket.current && pending.key === tempoKey
      && activeTempoKeyRef.current === tempoKey && repeatPracticeRef.current;
    initBag();
    setStatus("ready");
    setResults(null);
    setOverlay(true);
    setReady(preferencesHydrated);
    const key = bestKey(song, difficulty, speed, players);
    const previous = practice ? 0 : loadBest(key);
    setBest(previous);
    setBestTake(null);
    const request = ++takeRequest.current;
    if (previous && !showRef.current?.current) void loadTake(key, song, speed, previous).then(take => {
      if (request === takeRequest.current) setBestTake(take);
    });
    setPracticePass(1);
    setLastPracticeTake(null);
    if (activeTempoKeyRef.current !== tempoKey) deactivateTempo();
    if (showRef.current?.phase === "playing" && showRef.current.current === song) {
      setOverlay(false);
      void startSession();
    } else if (restart && bag.current) {
      bag.current.practicePass = pending.pass;
      setPracticePass(pending.pass);
      setLastPracticeTake(pending.lastTake);
      void startSession(false, true);
    } else if (pendingRehearsal.current) {
      pendingRehearsal.current = false;
      // Configuration has just rebuilt the bag; apply the promised listening
      // options before begin snapshots them into its scheduled audio events.
      if (bag.current) { bag.current.guide = true; bag.current.metronome = true; }
      void startSession(false);
    }
  }, [initBag, song, practice, difficulty, speed, players, startSession, preferencesHydrated, tempoKey, restoreVersion]);

  useLayoutEffect(() => {
    repeatPracticeRef.current = repeatPractice;
    if (bag.current) bag.current.repeatPractice = repeatPractice;
  }, [repeatPractice, initBag]);

  // Listening controls belong to the live session. Rebuilding here would erase
  // scores and holds while the audio clock continued playing.
  useEffect(() => {
    const b = bag.current;
    if (!b) return;
    b.volume = volume / 100;
    b.guide = guide;
    b.metronome = metronome;
    b.audio.setVolume(b.volume);
  }, [volume, guide, metronome, initBag]);

  useLayoutEffect(() => {
    if (bag.current) bag.current.strumGuide = strumGuide;
  }, [strumGuide, initBag]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const applyMotion = () => {
      const b = bag.current;
      if (!b) return;
      b.reduced = motion.matches;
      if (motion.matches) {
        b.particles = [];
        b.trauma = 0;
        b.bloom = 0;
      }
    };
    applyMotion();
    motion.addEventListener("change", applyMotion);
    return () => motion.removeEventListener("change", applyMotion);
  }, []);

  useLayoutEffect(() => {
    setFeel(loadFeel());
    setFeelHydrated(true);
  }, []);

  useLayoutEffect(() => {
    if (!feelHydrated) return;
    const b = bag.current;
    if (b) {
      b.feel = feel;
      b.audio.setCrowdLevel(feel.preset === "calm" ? 0 : feel.crowd);
    }
    saveFeel(feel);
  }, [feel, feelHydrated]);

  useEffect(() => {
    if (bag.current) bag.current.feelOpen = feelOpen;
  }, [feelOpen]);

  useLayoutEffect(() => {
    if (bag.current) bag.current.libraryOpen = libraryOpen;
  }, [libraryOpen, initBag]);

  useEffect(() => () => {
    importTicket.current++;
    importController.current?.abort();
  }, []);

  useEffect(() => {
    if (!feelOpen || !feelTap) return;
    const bpm = bag.current?.song.bpm || 90;
    const ms = Math.max(640, Math.round((120 / bpm) * 1000));
    previewFeelRef.current("perfect");
    const id = window.setInterval(() => {
      const b = bag.current;
      if (!b || b.status === "playing" || b.reduced) return;
      previewFeelRef.current("perfect");
    }, ms);
    return () => window.clearInterval(id);
  }, [feelOpen, feelTap, song.bpm]);

  const controller = useRef<PadAssignment | undefined>(undefined);
  const pollGamepad = useRef<(() => void) | null>(null);
  const gamepad = useGamepad({
    buttons: padButtons,
    poll: () => timingCapture.current?.poll?.(),
    disconnect() {
      if (timingCapture.current?.profile === GAMEPAD_ID) timingCapture.current.cancel();
      const b = bag.current;
      if (gamepadUsed.current && b && !b.demo) {
        if (b.status === "playing") pauseSession("Gamepad disconnected. Reconnect or resume with the keyboard.");
        else if (b.status === "starting") resetReady();
      }
      gamepadUsed.current = false;
    },
  }, pollGamepad);
  const assignment = useMemo(() => gamepad.status === "ready"
    ? padAssignment(gamepad.settings, players, song) : undefined, [gamepad.status, gamepad.settings, players, song]);
  useLayoutEffect(() => {
    controller.current = assignment;
  }, [assignment]);
  const assignedId = assignment?.id;
  useLayoutEffect(() => {
    // A warm-up note cannot follow a player across a part or device change.
    const b = bag.current;
    const player = b?.players.find(p => p.id === assignedId);
    if (!player || !b) return;
    return () => {
      for (let i = 0; i < 12; i++) release(b, player, `gamepad:${player.id}:${i}`);
    };
  }, [assignedId, initBag, release]);

  function padButtons(down: number, up: number) {
    const b = bag.current;
    if (!b || !ready || gamepad.settings.route === "off") return;
    const mapped = controller.current;
    const player = mapped && b.players.find(p => p.id === mapped.id && p.enabled);
    const blocked = watching.current || careerOpen || b.feelOpen || b.libraryOpen || b.finderOpen || menu;
    if (up && mapped && player) {
      playButtons(mapped, 0, up, lane => release(b, player, `gamepad:${player.id}:${lane}`), () => {});
    }
    if (!down || blocked || b.status === "starting") return;
    if (timingCapture.current) {
      if (down & 1) timingCapture.current.tap(GAMEPAD_ID);
      return;
    }
    if (b.status === "ready" && !soundcheckOpen && !showRef.current && (down & ((1 << 10) | (1 << 11)))) {
      const offset = (down & (1 << 11)) ? 1 : -1;
      const next = songs[(songs.findIndex(s => s.id === song.id) + offset + songs.length) % songs.length];
      if (next) selectSong(next);
      return;
    }
    if (!mapped || !player) return;
    if (down & (1 << MENU)) {
      if (b.status === "playing") pauseSession();
      else {
        if (navigator.userActivation && !navigator.userActivation.hasBeenActive && b.audio.ctx?.state !== "running") {
          setToast("Choose Start set once to enable audio. Then use your gamepad.");
          return;
        }
        if (results) resetReady();
        gamepadUsed.current = true;
        void startSession();
      }
      return;
    }
    if (b.demo || results || (b.status === "paused" && !mapped.guitar)) return;
    if (down & (1 << VIEW)) triggerOverdrive();
    else if (down & (1 << 11)) triggerSolo();
    playButtons(mapped, down, 0, (lane) => {
      if (lane >= (b.judges.get(player.id)?.lanes.length ?? 0)) return;
      if (b.status === "playing") gamepadUsed.current = true;
      hit(b, player, lane, `gamepad:${player.id}:${lane}`, { profileId: GAMEPAD_ID });
    }, direction => {
      if (b.status === "playing") gamepadUsed.current = true;
      strumGuitar(direction, GAMEPAD_ID);
    });
  }


  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new StageRenderer(canvas);
    renderer.resize();
    if (bag.current) bag.current.renderer = renderer;
    const ro = new ResizeObserver(() => renderer.resize());
    ro.observe(canvas);
    let raf = 0;
    const shell = canvas.closest<HTMLElement>(".stage-shell");
    let lastHud = 0;
    const loop = (stamp: number) => {
      pollGamepad.current?.();
      const b = bag.current;
      if (!b || !b.renderer || watching.current) {
        raf = requestAnimationFrame(loop);
        return;
      }
      // Leave the audio clock and active play on every animation frame. An
      // obscured preview can redraw less often, while input keeps polling.
      // Always present a new passage or transport state on its first frame.
      // Throttling applies only to subsequent previews of that same state.
      if (!b.finale && b.paintedStatus === b.status && b.status !== "playing" && !b.feelOpen && !b.flashes.length && !b.pressed.size) {
        const gap = b.libraryOpen || b.finderOpen ? 150 : b.status === "paused" || b.reduced ? 80 : 32;
        if (stamp - b.lastFrame < gap) {
          raf = requestAnimationFrame(loop);
          return;
        }
      }
      const now = stamp / 1000;
      const dt = Math.min(0.1, (stamp - b.lastFrame) / 1000);
      b.lastFrame = stamp;
      let t = b.status === "playing" ? b.audio.songAt() : b.status === "ready" && b.position < b.song.duration
        ? (now * 0.42) % Math.min(14, b.song.duration) : b.position;
      if (b.status === "playing") {
        if (b.audio.ctx && b.audio.ctx.state !== "running") {
          pauseSession("Audio was interrupted. Resume when ready.");
          t = b.position;
        } else {
          for (const p of b.players.filter((p) => p.enabled)) {
            const j = b.judges.get(p.id);
            if (!j) continue;
            if (b.demo) j.advanceDemo(t, p.id);
            j.tick(t);
          }
          updateSolo(b, t);
          recordPace(b, t);
          if (t >= b.song.duration + FINISH_GRACE * b.speed) {
            finish(b);
            t = b.position;
          }
        }
      }
      b.trauma = Math.max(0, b.trauma - dt * 3.2);
      b.bloom = Math.max(0, b.bloom - dt * 4.6);
      if (b.feelOpen && b.status === "ready") {
        const rest = 0.28 + 0.55 * b.feel.lights;
        b.energy += (rest - b.energy) * (1 - Math.exp(-2.4 * dt));
        const floor = 0.2 * b.feel.bloom;
        if (b.bloom < floor) b.bloom += (floor - b.bloom) * (1 - Math.exp(-3.2 * dt));
      } else if (b.status !== "paused") {
        b.energy += ((b.audience?.energy ?? 0.32) - b.energy) * (1 - Math.exp(-0.35 * dt));
      }
      for (const p of b.particles) {
        p.life += dt;
        if (p.kind === "spark") {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 220 * dt;
        }
      }
      b.particles = b.particles.filter((p) => p.life < p.max);
      b.flashes = b.flashes.filter((f) => f.until > now);
      b.callouts = b.callouts.filter((c) => c.until > now);
      for (const [k, until] of b.pressed) if (until < now) b.pressed.delete(k);
      for (const [k, until] of b.padFlash) if (until < now) b.padFlash.delete(k);

      let maxOverdriveMeter = 0;
      let anyOverdriveActive = false;
      if (b.status === "playing" || b.status === "paused") {
        for (const j of b.judges.values()) {
          if (b.status === "playing") j.updateOverdrive(dt);
          if (j.overdriveMeter > maxOverdriveMeter) maxOverdriveMeter = j.overdriveMeter;
          if (j.overdriveActive) anyOverdriveActive = true;
        }
      }

      if (b.status === "playing" && !anyOverdriveActive) b.recorder?.endBoost(t);
      // A selection during pause applies to the next gig. Keep the current
      // stage, ticket, challenge and eventual credit together until reset.
      const finale = b.finale && sampleFinale(b.finale, now, b);
      if (b.finale && !finale) revealResults();
      const venueId = b.status === "ready" && !finale ? careerDataRef.current.selectedVenueId : venueAtStart.current;
      const activeVenue = VENUES.find((v) => v.id === venueId) || VENUES[0];

      // Keep the idle venue off the main thread while we're measuring taps.
      // The transport is stopped, and Soundcheck paints its own beat counter.
      const solo = b.status === "playing" || b.status === "paused" ? b.solo?.frame(t) : undefined;
      if (!timingCapture.current) b.renderer.draw({
        finale, frameStamp: stamp,
        controller: controller.current,
        practice: !!b.practice,
        song: b.song,
        players: b.players,
        judges: b.judges,
        status: b.status,
        demo: b.demo,
        bandView: b.demo ? b.bandView : undefined,
        speed: b.speed,
        t,
        now,
        energy: b.energy,
        concertEnergy: b.audience?.energy,
        trauma: b.trauma,
        bloom: b.bloom,
        combo: Math.max(0, ...[...b.judges.values()].map((j) => j.stats.combo)),
        particles: b.particles,
        flashes: b.flashes,
        callouts: b.callouts,
        crowdReaction: b.crowdReaction,
        strikes: b.performance.strikes,
        recovery: b.performance.recovery,
        solo,
        signature: soloSignature(solo, t, b.speed) ?? b.bandCues?.sample(t, b.speed),
        applause: b.performance.sample(t, b.speed, crowdParticipates(b) && t >= 0 &&
          (b.status === "playing" || b.status === "paused")),
        ovation: crowdParticipates(b) && (b.status === "playing" || b.status === "paused")
          ? b.ovations.sample(t, b.speed) : undefined,
        pressed: b.pressed,
        reduced: b.reduced,
        feel: b.feel,
        strumGuide: b.strumGuide,
        overdriveActive: anyOverdriveActive,
        overdriveMeter: maxOverdriveMeter,
        activeVenue,
        tour: b.feel.tour !== false,
        music: b.status === "playing" && !b.reduced && b.feel.preset !== "calm" && b.feel.lights > 0
          ? b.audio.readStageEnergy() : undefined,
      });
      b.paintedStatus = timingCapture.current ? undefined : b.status;

      if (stamp - lastHud > 80) {
        lastHud = stamp;
        shell?.style.setProperty("--energy", b.energy.toFixed(2));
        let score = b.solo?.points ?? 0;
        let combo = 0;
        let multiplier = 1;
        let maxCombo = 0, perfect = 0, miss = 0, holdBreaks = 0, holds = 0, missedHolds = 0;
        let overdriveActivated = false;
        let weight = 0;
        let n = 0;
        for (const j of b.judges.values()) {
          score += j.stats.score;
          combo = Math.max(combo, j.stats.combo);
          maxCombo = Math.max(maxCombo, j.stats.maxCombo);
          perfect += j.stats.perfect;
          miss += j.stats.miss;
          holdBreaks += j.stats.holdBreaks;
          holds += j.stats.holds;
          missedHolds += j.missedHolds;
          overdriveActivated ||= j.overdriveActivated;
          multiplier = Math.max(multiplier, j.multiplier);
          weight += j.stats.weight;
          n += j.stats.perfect + j.stats.great + j.stats.good + j.stats.miss + j.stats.extra;
        }
        const sessionTime = b.status === "playing" ? t : b.position;
        const beat = 60 / b.song.bpm;
        let countdown = "";
        if (b.status === "playing" && t < 0) {
          const count = Math.ceil(-t / beat);
          countdown = String(Math.max(1, Math.min(4, count)));
        } else if (b.status === "paused") countdown = "PAUSED";
        const harm = currentHarmony(b.song, Math.max(0, sessionTime));
        const strumPlayer = b.strumGuide ? b.players.find((p) => p.enabled && (p.type === "guitar" || b.song.matching === "rhythm")) : undefined;
        const strumJudge = strumPlayer ? b.judges.get(strumPlayer.id) : undefined;
        const strum = strumJudge ? nextStrum(b.song, strumJudge.notes, Math.max(0, sessionTime), strumJudge.windows[2]!) : null;
        const guitarJudge = b.song.guitarMode ? b.judges.get("guitar") : undefined;
        const guitarPreview = guitarJudge ? getGuitarPreview(guitarJudge.notes, sessionTime, guitarJudge.windows[2]!) : null;
        const nextGuitarShape = guitarPreview?.current;
        const nextFrets = nextGuitarShape?.lanes.map((lane) => lane + 1).sort().join(" + ") ?? "";
        const guitarShape = nextGuitarShape?.targets ?? [];
        const accuracy = n ? (100 * weight) / n : 100;
        const scoring = b.status === "playing" && !b.practice && !b.demo;
        const returning = scoring && returnAtStart.current;
        const encore = returning
          ? returnProgress(venueId, { maxCombo, perfect, overdriveActivated, accuracy: n ? accuracy : 0,
              stars: n ? stars(tourMastery({ accuracy, holds, holdTargets: holds + holdBreaks + missedHolds })) : 0 })
          : scoring
          && ENCORES.some((e) => e.venueId === venueId && !careerDataRef.current.encoreSongIds.includes(e.songId))
          ? encoreProgress(venueId, { maxCombo, perfect, miss, overdriveActivated, accuracy, unfinished: holdBreaks })
          : undefined;
        let race: Race | undefined;
        if (b.rival && (scoring || b.status === "paused")) {
          const { id, signature } = b.rival;
          const take = rivalTake(b.rival);
          const goal = signatureProgress(id, { maxCombo, perfect, holds, solos: b.solo?.report()?.wins ?? 0 });
          race = { id, signature, points: rivalScoreAt(take, sessionTime),
            goal: signature ? goal.label : "Beat " + take.score.toLocaleString(),
            met: signature ? goal.met : score > take.score };
        }
        setHud((prev) => ({
          race,
          chase: b.chase,
          crowd: Math.round((b.audience?.energy ?? .4) * 100),
          encore,
          score,
          combo,
          multiplier,
          accuracy,
          elapsed: Math.min(b.song.duration, Math.max(0, sessionTime)),
          remaining: Math.max(0, b.song.duration - Math.max(0, sessionTime)),
          countdown,
          chord: harm ? `${harm.roman}  ${harm.name}` : "",
          gain: b.feel.floaters && score > prev.score ? score - prev.score : b.feel.floaters && stamp - prev.pop < 700 ? prev.gain : 0,
          pop: score > prev.score ? stamp : prev.pop,
          bloom: b.bloom,
          trauma: b.trauma,
          overdriveMeter: maxOverdriveMeter,
          overdriveActive: anyOverdriveActive,
          solo: b.solo?.preview(b.judges, sessionTime),
          guitarShape,
          guitarAttackCue: guitarJudge && b.song.guitarMode === "strings"
            ? getGuitarAttackCue(nextGuitarShape?.time ?? null, sessionTime, b.song.bpm, guitarJudge.windows[2]!, b.song.tempoMap) : null,
          guitarPickingDirection: b.strumGuide && b.song.guitarMode === "strings" && nextGuitarShape
            ? suggestedStrum(b.song, nextGuitarShape.time) : null,
          followingGuitarPickingDirection: b.strumGuide && b.song.guitarMode === "strings" && guitarPreview?.following
            ? suggestedStrum(b.song, guitarPreview.following.time) : null,
          guitarChord: nextGuitarShape?.name ?? "",
          followingGuitarShape: guitarPreview?.following?.targets ?? [],
          followingGuitarChord: guitarPreview?.following?.name ?? "",
          hitGuitarTargets: nextGuitarShape?.hitTargets ?? [],
          guitarFeedback: b.status === "playing" && !b.demo && b.guitarFeedback && b.guitarFeedback.until > now
            ? b.guitarFeedback.value : null,
          guitarTarget: b.song.guitarMode === "strings"
            ? guitarShape.map((position) => `S${position.string} · ${position.fret === 0 ? "OPEN" : `FRET ${position.fret}`}`).join(" / ") || "RIFF COMPLETE"
            : nextGuitarShape ? `${nextGuitarShape.name ? nextGuitarShape.name + " · " : ""}FRETS ${nextFrets}` : "RIFF COMPLETE",
          nextStrum: strum === "down" ? "↓ DOWN" : strum === "up" ? "↑ UP" : "",
        }));
        const expected = new Set<number>();
        const approaching = new Set<number>();
        for (const p of b.players.filter((x) => x.enabled && x.type === "keys")) {
          for (const pitch of expectedPitches(b.song, Math.max(0, t), p)) expected.add(pitch);
          for (const pitch of approachingPitches(b.song, Math.max(0, t), p)) approaching.add(pitch);
        }
        setPiano({ expected, sounding: new Set(b.sounding), wrong: new Set(b.wrong), approaching });
        const flashes: Record<string, boolean> = {};
        const held: Record<string, boolean> = {};
        const approach: Record<string, number> = {};
        const look = 2.7 * b.speed;
        for (const [k, until] of b.padFlash) if (until > now) flashes[k] = true;
        for (const p of b.players.filter((x) => x.enabled)) {
          const j = b.judges.get(p.id);
          if (!j) continue;
          for (const n of j.activeHolds) {
            const key = `${p.id}:${n.lane}`;
            flashes[key] = true;
            held[key] = true;
          }
          const next = Array.from({ length: j.lanes.length }, () => Infinity);
          for (let i = lowerBound(j.notes, t); i < j.notes.length; i++) {
            const note = j.notes[i]!;
            if (note.time >= t + look) break;
            if (note.state === 0 && note.time < next[note.lane]!) next[note.lane] = note.time;
          }
          for (let i = 0; i < j.lanes.length; i++) {
            if (!Number.isFinite(next[i])) continue;
            const pr = 1 - (next[i]! - t) / look;
            if (pr > 0 && pr < 1) approach[`${p.id}:${i}`] = pr;
          }
        }
        setPadFlash(flashes);
        setPadHeld(held);
        setPadApproach(approach);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [finish, pauseSession, revealResults]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const b = bag.current;
      if (!b || watching.current || careerOpen) return;
      const el = e.target as HTMLElement;
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
        e.preventDefault();
        if (showRef.current || feelOpen || libraryOpen || menu || readingImport || savingImport) return;
        if (!e.repeat) changeFinderOpen(!finderOpen);
        return;
      }
      if (finderOpen) return; // The finder owns all keys, including Escape.
      if (b.finale && !timingCapture.current && !libraryOpen && !feelOpen && !menu && !soundcheckOpen
        && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !el.isContentEditable
        && !el.closest("input, select, textarea, [role=dialog]")
        && (e.code === "Escape" || ((e.code === "Enter" || e.code === "Space") && !el.closest("button, a")))) {
        e.preventDefault();
        if (!e.repeat) revealResults();
        return;
      }
      if (e.code === "Escape") {
        e.preventDefault();
        if (timingCapture.current) timingCapture.current.cancel();
        else if (libraryOpen) closeSongLibrary();
        else if (feelOpen) setFeelOpen(false);
        else if (menu) setMenu(false);
        else if (soundcheckOpen) setSoundcheckOpen(false);
        else if (b.status === "playing") pauseSession();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || el.isContentEditable || el.closest("input, select, textarea, [role=dialog]")) return;
      if (feelOpen || libraryOpen || menu) return;
      if (timingCapture.current) {
        if (e.code === "Space" && !el.closest("button, a")) {
          e.preventDefault();
          if (!e.repeat) timingCapture.current.tap(KEYBOARD_ID, e);
        }
        return;
      }
      if (e.code === "Enter" && e.shiftKey) {
        e.preventDefault();
        if (!e.repeat) triggerOverdrive();
        return;
      }
      if (e.code === "KeyQ" && b.status === "playing" && b.solo) {
        e.preventDefault();
        if (!e.repeat) triggerSolo();
        return;
      }
      if ((e.code === "Enter" || e.code === "Space") && el.closest("button, a")) return;
      const activePlayers = b.players.filter((p) => p.enabled);
      if (b.song.guitarMode === "fret-strum" && ["ArrowDown", "ArrowUp", "Space"].includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) strumGuitar(e.code === "ArrowUp" ? "up" : "down", KEYBOARD_ID, e);
        return;
      }
      if (e.code === "Space" && b.song.matching === "rhythm" && activePlayers.length === 1) {
        e.preventDefault();
        const p = activePlayers[0]!;
        if (!e.repeat) hit(b, p, 0, `key:${p.id}:Space`, { event: e });
        return;
      }
      if (e.repeat) return;
      if (e.code === "Enter") {
        e.preventDefault();
        if (b.status === "playing") pauseSession();
        else void startSession(false);
        return;
      }
      if (e.code === "KeyR" && e.shiftKey && b.status !== "playing") {
        if (showRef.current) return;
        resetReady();
        return;
      }
      for (const p of activePlayers) {
        const lane = KEYS[p.id].indexOf(e.code);
        if (lane >= 0) {
          e.preventDefault();
          hit(b, p, lane, `key:${p.id}:${e.code}`, { event: e });
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const b = bag.current;
      if (!b || watching.current) return;
      for (const p of b.players.filter((p) => p.enabled)) {
        if (KEYS[p.id].includes(e.code) || e.code === "Space") release(b, p, `key:${p.id}:${e.code}`, e);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
    };
  }, [revealResults, pauseSession, startSession, resetReady, triggerOverdrive, triggerSolo, careerOpen, feelOpen, libraryOpen, menu, soundcheckOpen, finderOpen, readingImport, savingImport]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!unlockedToast || showingFinale) return;
    const id = setTimeout(() => setUnlockedToast(null), 4000);
    return () => clearTimeout(id);
  }, [unlockedToast, showingFinale]);

  const midi = useStageMidi({
    onNoteOn: (note, velocity, token, source, event) => {
      const b = bag.current;
      if (watching.current) { knocks.current?.(velocity); return; }
      if (!b) return;
      const profile = midiProfileId(source.inputId);
      if (timingCapture.current) {
        timingCapture.current.tap(profile, event);
        return;
      }
      if (b.song.guitarMode === "fret-strum") return;
      const p = resolveMidiPlayer(b.players, midiRoutes, source);
      if (!p) return;
      const judge = b.judges.get(p.id);
      if (b.song.guitarMode === "strings" && p.id === "guitar") {
        if (b.status === "paused" || b.status === "starting" || b.feelOpen || b.libraryOpen || b.finderOpen || b.demo) return;
        const ownedToken = `${token}:${p.id}`;
        midiOwners.current.set(token, { playerId: p.id, token: ownedToken });
        hit(b, p, 0, ownedToken, { velocity, inputPitch: note, profileId: profile, event });
        return;
      }
      const anyLane = judge?.lanes.findIndex((lane) => lane.any) ?? -1;
      const lane = anyLane >= 0 ? anyLane : p.type === "drums"
        ? judge?.lanes.findIndex((l) => l.notes?.includes(note)) ?? -1
        : judge?.lanes.findIndex((l) => l.pc === ((note % 12) + 12) % 12) ?? -1;
      if (lane < 0 || b.status === "paused" || b.status === "starting" || b.feelOpen || b.libraryOpen || b.finderOpen) return;
      const ownedToken = `${token}:${p.id}`;
      midiOwners.current.set(token, { playerId: p.id, token: ownedToken });
      hit(b, p, lane, ownedToken, { velocity, inputPitch: note, profileId: profile, event });
    },
    onNoteOff: (token, event) => {
      const owner = midiOwners.current.get(token);
      midiOwners.current.delete(token);
      const b = bag.current;
      const p = b?.players.find((player) => player.id === owner?.playerId);
      if (b && p && owner) release(b, p, owner.token, event);
    },
    onDisconnect: () => pauseSession(bag.current && hasScoredGuitar(bag.current.song, bag.current.players)
      ? "Guitar MIDI disconnected. Reconnect in Soundcheck, or reset and choose Play along without scoring."
      : "MIDI disconnected. Reconnect your instrument or continue on keyboard."),
  });
  const guitarMidiReady = midi.connected && canReceiveMidi("guitar", players, midiRoutes, midi.inputs);
  const choices = useMemo(() => concert ? setlistChoices(careerData, songs, players, guitarMidiReady) : [],
    [concert, careerData, songs, players, guitarMidiReady]);
  useLayoutEffect(() => {
    // Only a connected source routed to this part can delay declaring a miss.
    // Updating routes during a pause must preserve existing scores and holds.
    const b = bag.current;
    const delays: Partial<Record<Instrument, number>> = {};
    for (const p of players) {
      if (!p.enabled) continue;
      const strings = song.guitarMode === "strings" && p.id === "guitar";
      let delay = Math.max(0, strings ? 0 : inputOffsets[KEYBOARD_ID] ?? 0);
      if (assignedId === p.id) delay = Math.max(delay, inputOffsets[GAMEPAD_ID] ?? 0);
      if (song.guitarMode !== "fret-strum") {
        for (const input of midi.inputs) {
          const ms = inputOffsets[midiProfileId(input.id)] ?? 0;
          if (ms > delay && canReceiveMidi(p.id, players, midiRoutes, [input])) delay = ms;
        }
      }
      delays[p.id] = delay;
      b?.judges.get(p.id)?.setMaxInputDelayMs(b.demo ? 0 : delay);
    }
    timingRef.current = { offsets: inputOffsets, delays };
  }, [inputOffsets, midi.inputs, midiRoutes, players, song, initBag, assignedId]);

  function applyTiming(id: string, ms: number) {
    const next = { ...inputOffsets };
    if (ms) next[id] = ms;
    else delete next[id];
    setInputOffsets(next);
    return saveInputOffsets(next);
  }
  useEffect(() => { guitarMidiReadyRef.current = guitarMidiReady; }, [guitarMidiReady]);

  function changeMidiRoute(id: Instrument, route: MidiRoute) {
    const b = bag.current;
    if (!b || b.status === "playing" || b.status === "starting") return;
    // Release using the original owner before reassignment, including paused holds.
    for (const owner of midiOwners.current.values()) {
      const p = b.players.find((player) => player.id === owner.playerId);
      if (p) release(b, p, owner.token);
    }
    midiOwners.current.clear();
    setMidiRoutes((previous) => ({ ...previous, [id]: route }));
  }

  async function enableSound() {
    const b = bag.current;
    if (!b || unlockingSound || b.status !== "ready") return;
    setUnlockingSound(true);
    try {
      await b.audio.init();
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Sound could not start. Try Enable sound again.");
    } finally {
      setUnlockingSound(false);
    }
  }

  useEffect(() => { if (midi.error) setToast(midi.error); }, [midi.error]);

  // Re-link saved per-device assignments when the browser reports a new opaque
  // id for a remembered device (for example after an OS MIDI backend update).
  // The remap is idempotent, so this settles after one pass.
  useEffect(() => {
    if (!preferencesHydrated || midi.inputs.length === 0) return;
    const { routes, changed, remapped } = remapMidiRouteInputIds(midiRoutes, midi.inputs);
    if (!changed) return;
    setMidiRoutes(routes);
    if (remapped.length > 0) {
      const names = [...new Set(remapped.map((entry) => entry.name))];
      setToast(`MIDI device re-linked: ${names.join(", ")}.`);
    }
  }, [preferencesHydrated, midi.inputs, midiRoutes]);

  useEffect(() => {
    const interrupt = () => {
      timingCapture.current?.cancel();
      const b = bag.current;
      if (!b) return;
      if (b.status === "starting") {
        startTicket.current++;
        b.audio.stop();
        b.status = "paused";
        setStatus("paused");
        setOverlay(true);
      } else pauseSession("Paused while you were away. Resume when ready.");
      // Focus loss cannot deliver reliable key-up events. Release at the frozen
      // song time so unattended notes never earn sustain bonuses on return.
      for (const j of b.judges.values()) for (const token of [...j.held.keys()]) j.release(token, b.position);
      recordPace(b, b.position);
      for (const token of [...b.audio.monitorVoices.keys()]) b.audio.release(token);
      midiOwners.current.clear();
      b.canvasPtrs.clear();
      b.fretInputs.clear();
      setSelectedFrets([]);
      b.pressed.clear();
      b.sounding.clear();
    };
    const visibility = () => { if (document.hidden) interrupt(); };
    window.addEventListener("blur", interrupt);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("blur", interrupt);
      document.removeEventListener("visibilitychange", visibility);
      startTicket.current++;
      bag.current?.audio.stop();
    };
  }, [pauseSession]);

  useEffect(() => {
    if (!feelOpen && !libraryOpen && !menu) return;
    const panel = libraryOpen ? libraryRef.current : feelOpen ? panelRef.current : menuRef.current;
    if (!panel) return;
    const fallback = libraryOpen && importButton.current?.getClientRects().length ? importButton.current : finderTriggerRef.current;
    return bindDrawerFocus(panel, fallback);
  }, [feelOpen, libraryOpen, menu]);

  function changeFinderOpen(open: boolean) {
    if (open) {
      if (bag.current?.status === "starting") resetReady();
      else pauseSession();
      setSoundcheckOpen(false);
    }
    // Mirror immediately so MIDI cannot play while a command is being chosen,
    // and selecting Play can still unlock audio in the original user gesture.
    if (bag.current) bag.current.finderOpen = open;
    setFinderOpen(open);
  }

  function scrollToPlayback() {
    // A sticky transport can already be on screen while the first part of
    // the chart is above it. Align the actual section in focused play.
    const controls = transportRef.current;
    const section = controls?.closest(".stage-focused.stage-performing .stage-layout > section");
    (section ?? controls)?.scrollIntoView({ block: "start" });
  }

  function focusTransport(playback = false) {
    requestAnimationFrame(() => {
      scrollToPlayback();
      if (playback) canvasRef.current?.focus({ preventScroll: true });
      else transportRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    });
  }

  function openPracticePanel(panel: "map" | "loop") {
    setPracticePanel(panel);
    requestAnimationFrame(() => {
      practiceRef.current?.querySelector(".practice-controls")?.scrollIntoView({ block: "start", behavior: "auto" });
      practiceRef.current?.querySelector<HTMLElement>(panel === "map" ? ".song-map button:not(:disabled)" : ".loop-marker input")?.focus({ preventScroll: true });
    });
  }

  function continueRehearsal() {
    if (!savedRehearsal || !ready || status === "playing" || status === "starting") return;
    const { bookmark, song: restoredSong, section } = savedRehearsal;
    resetReady();
    setPlayers((current) => current.map((player) => ({ ...player, enabled: bookmark.setup.enabledPlayers.includes(player.id) })));
    setSongId(restoredSong.id);
    setDifficulty(bookmark.setup.difficulty);
    setSpeed(bookmark.setup.speed);
    setGuide(bookmark.setup.guide);
    setStrumGuide(bookmark.setup.strumGuide);
    setMetronome(bookmark.setup.metronome);
    setRepeatPractice(bookmark.setup.repeat);
    setPracticeSelection({ songId: restoredSong.id, sectionId: section.id });
    setPracticePanel(null);
    setSoundcheckOpen(false);
    setMenu(false);
    setToast(`${section.name} is ready to rehearse. Start when you’re ready.`);
    focusTransport();
  }

  function forgetRehearsal() {
    const cleared = clearRehearsalBookmark();
    setRehearsalBookmark(null);
    setRehearsalWarning(null);
    setToast(cleared ? "Saved rehearsal forgotten." : "Rehearsal hidden for this visit. Your browser couldn’t remove the saved copy.");
    requestAnimationFrame(() => finderTriggerRef.current?.focus({ preventScroll: true }));
  }

  function openMenu() {
    if (bag.current?.status === "starting") resetReady();
    else pauseSession();
    setFocusStage(false);
    setMenu(true);
  }

  function quickStart() {
    resetReady();
    setPracticeSelection(null);
    pendingRehearsal.current = true;
    // Unlock audio in this click before the configured session renders.
    void bag.current?.audio.init().catch(() => {});
    setSongId("first-rehearsal");
    setPlayers(defaultPlayers());
    setDifficulty("chill");
    setSpeed(0.75);
    setGuide(true);
    setMetronome(true);
    setMenu(false);
    setToast("First Rehearsal: solo keys, Chill, 75% tempo. Follow the guide and the click.");
  }

  function cancelSongImport() {
    importTicket.current++;
    importController.current?.abort();
    importController.current = null;
    setReadingImport(false);
    setImportProgress(null);
    setImportCandidate(null);
    setImportError(null);
    setToast("Import cancelled. Choose another song whenever you’re ready.");
  }

  function closeSongLibrary() {
    importTicket.current++;
    importController.current?.abort();
    importController.current = null;
    setReadingImport(false);
    setImportProgress(null);
    setSavingImport(false);
    setImportCandidate(null);
    setLibraryOpen(false);
  }

  function openSongLibrary() {
    importTicket.current++;
    importController.current?.abort();
    importController.current = null;
    setReadingImport(false);
    setImportProgress(null);
    setSavingImport(false);
    if (bag.current?.status === "starting") resetReady();
    else pauseSession();
    setFeelOpen(false);
    setMenu(false);
    setImportError(null);
    setImportCandidate(null);
    setLibraryOpen(true);
  }

  function selectSong(next: Song, solo?: Instrument) {
    setDuel(undefined);
    resetReady();
    setPracticeSelection(null);
    setPlayers((current) => lineupForSong(next, solo
      ? current.map(player => ({ ...player, enabled: player.id === solo })) : current));
    setSongId(next.id);
    setPracticePanel(null);
    setMenu(false);
    closeSongLibrary();
  }

  function loadTourSet(songId: string, venueId: string) {
    const latest = readLatestCareer();
    const next = builtInSongs.find((entry) => entry.id === songId);
    if (!next || !getTourProgress(latest).unlocked.some((venue) => venue.id === venueId)
      || (ENCORES.some((e) => e.songId === songId) && !latest.encoreSongIds.includes(songId))
      || (RETURN_SHOWS.some(s => s.rewardId === songId) && !latest.bSideSongIds?.includes(songId))) return;
    commitCareer({ ...latest, selectedVenueId: venueId });
    setCareerOpen(false);
    selectSong(next);
    focusTransport();
  }

  function bookRival(rival: Rival) {
    const latest = readLatestCareer();
    const { id } = rival;
    const { songId, venueId } = RIVALS[id];
    const next = builtInSongs.find(s => s.id === songId);
    if (!next || !rivalOpen(latest, rival)) {
      setToast("This invitation is no longer available. Check your World Tour progress.");
      return;
    }
    watching.current = false;
    setBandMember(null);
    setCareerOpen(false);
    commitCareer({ ...latest, selectedVenueId: venueId });
    selectSong(next, id);
    setDifficulty("standard");
    setSpeed(1);
    setFocusStage(true);
    setDuel(rival);
    focusTransport();
  }

  function openRecommendedPractice() {
    const recommended = results?.recommendation?.section;
    if (!recommended || results?.demo || results?.practice || bag.current?.status !== "ready") return;
    const section = passages.find((passage) => passage.id === recommended.id
      && passage.start === recommended.start && passage.end === recommended.end);
    if (!section) return;
    resetReady();
    setPracticeSelection({ songId: song.id, sectionId: section.id });
  }

  async function readSongFile(file: File, audioMode = audioImportMode, stemFile?: File, stemMode?: "drums" | "keys" | "guitar" | "bass" | "vocals") {
    if (savingImport) return;
    const ticket = ++importTicket.current;
    importController.current?.abort();
    const controller = new AbortController();
    importController.current = controller;
    setReadingImport(true);
    setImportProgress(null);
    setImportError(null);
    setImportCandidate(null);
    setChartReviewPending(false);
    try {
      if (!file.size) throw new Error("This file is empty. Choose audio, MIDI or an exported Stage chart.");
      let candidate: NonNullable<typeof importCandidate>;
      if (/\.(mp3|wav|wave|flac|ogg|oga|opus|m4a|aac|webm|aif|aiff)$/i.test(file.name)
        || (file.type.startsWith("audio/") && !/midi/i.test(file.type) && !/\.(midi?|json|musicxml|xml|mxl)$/i.test(file.name))) {
        const { importAudioFile } = await import("@/lib/midi-stage/audio-import");
        const { chart, warnings, buffer, guitarCandidates } = await importAudioFile(file, {
          mode: audioMode,
          analysisFile: audioMode === stemMode ? stemFile : undefined,
          signal: controller.signal,
          onProgress: (progress) => {
            if (ticket === importTicket.current) setImportProgress(progress);
          },
        });
        candidate = { entry: { id: chartIdentity(chart), chart, fileName: file.name, addedAt: Date.now(), audio: true }, warnings, buffer, guitarCandidates, audioFile: file, stemFile, stemMode,
          stemFiles: stemFile && audioMode === stemMode && stemMode !== "vocals" ? { [stemMode!]: stemFile } : undefined, kind: "audio" };
      } else if (/\.midi?$/i.test(file.name)) {
        if (file.size > MAX_CHART_IMPORT_BYTES) throw new Error("Choose a MIDI file smaller than 4 MB.");
        const { importMidiFile } = await import("@/lib/midi-stage/midi-file-import");
        const { chart, warnings } = importMidiFile(new Uint8Array(await file.arrayBuffer()), file.name);
        candidate = { entry: { id: chartIdentity(chart), chart, fileName: file.name, addedAt: Date.now() }, warnings, kind: "midi" };
      } else if (/\.(musicxml|xml)$/i.test(file.name)) {
        if (file.size > MAX_CHART_IMPORT_BYTES) throw new Error("Choose a MusicXML file smaller than 4 MB.");
        const { importGuitarMusicXml } = await import("@/lib/midi-stage/musicxml-import");
        const { chart, warnings } = importGuitarMusicXml(await file.text(), file.name);
        candidate = { entry: { id: chartIdentity(chart), chart, fileName: file.name, addedAt: Date.now() }, warnings, kind: "musicxml" };
      } else if (/\.mxl$/i.test(file.name)) {
        throw new Error("Choose an uncompressed MusicXML export (.musicxml or .xml). Compressed .mxl files are not supported yet.");
      } else if (/\.json$/i.test(file.name)) {
        if (file.size > MAX_CHART_IMPORT_BYTES) throw new Error("Choose a chart file smaller than 4 MB.");
        candidate = { ...prepareChartImport(await file.text(), file.name), kind: "chart" };
      } else {
        throw new Error("Choose audio, MIDI, MusicXML guitar tablature (.musicxml, .xml), or a Stage chart (.midistage.json).");
      }
      if (ticket === importTicket.current) setImportCandidate(candidate);
    } catch (error) {
      if (ticket === importTicket.current) setImportError(error instanceof Error ? error.message : "This song could not be imported.");
    } finally {
      if (ticket === importTicket.current) {
        setReadingImport(false);
        setImportProgress(null);
        importController.current = null;
      }
    }
  }

  async function readFullBandStemSet(file: File, stems: FullBandStemFiles) {
    if (savingImport) return;
    const ticket = ++importTicket.current;
    importController.current?.abort();
    const controller = new AbortController();
    importController.current = controller;
    setReadingImport(true);
    setImportProgress(null);
    setImportError(null);
    setImportCandidate(null);
    setChartReviewPending(false);
    try {
      const { importFullBandStemSet } = await import("@/lib/midi-stage/multi-stem-import");
      const { chart, warnings, buffer, guitarCandidates } = await importFullBandStemSet(file, stems, {
        signal: controller.signal,
        onProgress: (instrument, progress) => {
          if (ticket === importTicket.current) setImportProgress({ ...progress, instrument });
        },
      });
      if (ticket === importTicket.current) setImportCandidate({
        entry: { id: chartIdentity(chart), chart, fileName: file.name, addedAt: Date.now(), audio: true },
        warnings,
        guitarCandidates,
        buffer,
        audioFile: file,
        stemFiles: stems,
        kind: "audio",
      });
    } catch (error) {
      if (ticket === importTicket.current) setImportError(error instanceof Error ? error.message : "This full-band stem set could not be imported.");
    } finally {
      if (ticket === importTicket.current) {
        setReadingImport(false);
        setImportProgress(null);
        importController.current = null;
      }
    }
  }

  function publishLibrary(warning: string | null) {
    const entries = visibleSongLibrary(savedCharts.current, visitChartEdits.current);
    setImportedCharts((current) => entries.map((entry) => {
      // Keep the selected song stable when editing another chart during a paused take.
      const previous = current.find((chart) => chart.id === entry.id);
      return previous && previous.audio === entry.audio && previous.fileName === entry.fileName
        && previous.addedAt === entry.addedAt ? previous : entry;
    }));
    const hasVisitAudio = entries.some((entry) => sessionAudioFiles.current.has(entry.id));
    const message = warning ?? (hasVisitAudio
      ? "Some audio is available for this visit only. Browser storage could not save it; reimport those files next time."
      : visitChartEdits.current.size > 0 ? "Some setlist changes are available for this visit only." : null);
    setLibraryWarning(message);
    return message;
  }

  async function addImportedSong(solo?: Instrument) {
    if (!importCandidate || readingImport || savingImport || chartReviewPending) return;
    const candidate = importCandidate;
    const ticket = importTicket.current;
    setSavingImport(true);
    try {
      await withSongLibraryLock(async () => {
        if (ticket !== importTicket.current) return;
        const current = loadSongLibrary();
        if (!current.readFailed) savedCharts.current = current.entries;
        const { id } = candidate.entry;
        const visible = visibleSongLibrary(savedCharts.current, visitChartEdits.current);
        const visitEntry = addLibraryEntry(visible, candidate.entry).find((entry) => entry.id === id)!;
        const duplicate = visible.some((entry) => entry.id === id);

        let savedAudio = candidate.entry.audio !== true;
        if (candidate.audioFile && candidate.buffer) {
          const asset: AudioAsset = { version: 1, original: candidate.audioFile, stems: candidate.stemFiles ?? {} };
          // A single IndexedDB row commits the original and every supplied stem atomically.
          const written = await saveAudioAsset(id, asset);
          // A quota failure while reimporting must not discard a durable copy.
          savedAudio = written || (await loadAudioBundle(id)) !== null;
          if (ticket !== importTicket.current) return;
          if (written) sessionAudioFiles.current.delete(id);
          else sessionAudioFiles.current.set(id, asset);
          audioBuffers.current.clear();
          decodedSongId.current = id;
          decodedMixMode.current = "original";
          audioBuffers.current.set(id, candidate.buffer);
        }
        const stored = updateSongLibrary(
          (entries) => savedAudio ? addLibraryEntry(entries, candidate.entry) : null,
          savedCharts.current,
        );
        savedCharts.current = stored.entries;
        const savedEntry = stored.entries.find((entry) => entry.id === id);
        if (savedEntry && (savedEntry.audio || !visitEntry.audio)) visitChartEdits.current.delete(id);
        else visitChartEdits.current.set(id, visitEntry);
        const message = publishLibrary(stored.warning);
        const selected = visitChartEdits.current.get(id) ?? savedEntry ?? visitEntry;
        const imported = songFromSavedChart(selected);
        selectSong(imported, solo);
        focusTransport();
        setToast(message ?? `${imported.name} ${duplicate ? "is already in your setlist" : "is ready"}. Start the set when you’re ready.`);
      });
    } catch (error) {
      if (ticket === importTicket.current) setImportError(error instanceof Error ? error.message : "This song could not be added.");
    } finally {
      if (ticket === importTicket.current) setSavingImport(false);
    }
  }

  async function removeImportedSong(id: string) {
    if (savingImport) return;
    const ticket = importTicket.current;
    setSavingImport(true);
    try {
      await withSongLibraryLock(async () => {
        const stored = updateSongLibrary((entries) => entries.filter((entry) => entry.id !== id), savedCharts.current);
        savedCharts.current = stored.entries;
        if (stored.saved || !stored.entries.some((entry) => entry.id === id)) visitChartEdits.current.delete(id);
        else visitChartEdits.current.set(id, null);
        audioBuffers.current.delete(id);
        for (const kind of ["drums", "keys", "guitar", "bass"]) audioBuffers.current.delete(`${id}/${kind}`);
        sessionAudioFiles.current.delete(id);
        const mixes = { ...songMixesRef.current };
        delete mixes[id];
        songMixesRef.current = mixes;
        setSongMixes(mixes);
        if (stored.saved) saveStemMixes(loadStemMixes(stored.entries.map((entry) => entry.id)));
        if (bag.current?.fullSong.id === id) { resetReady(); setPracticeSelection(null); setSongId("open-stage"); }
        const message = publishLibrary(stored.warning);
        setToast(message ?? "Song removed from your setlist.");
        if (stored.saved) {
          await deleteAudioAsset(id);
          await removeTakes(id).catch(() => setToast("Song removed. Could not clear its saved replays."));
        }
      });
    } catch (error) {
      setLibraryWarning(error instanceof Error ? error.message : "This song could not be removed.");
    } finally {
      if (ticket === importTicket.current) setSavingImport(false);
    }
  }

  function togglePlayer(id: Instrument) {
    if (isGuitarOnlySong(song)) return;
    if (!song.original && !song.parts.some((part) => part.type === id && part.notes.length > 0)) return;
    setPlayers((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p));
      if (!next.some((p) => p.enabled)) return prev;
      return next;
    });
    resetReady();
  }

  const analysisInstrument = importProgress?.instrument ?? audioImportMode;
  const enabled = players.filter((p) => p.enabled);
  const busy = status === "playing" || status === "starting" || showingFinale;
  const guitarMode = song.guitarMode === "fret-strum";
  const scoredGuitar = hasScoredGuitar(song, players);
  const realGuitar = scoredGuitar && enabled.length === 1;
  const needsGuitarMidi = scoredGuitar && !guitarMidiReady && status !== "playing" && !(status === "paused" && bag.current?.demo);
  const connectGuitar = () => { setSoundcheckOpen(true); focusSoundcheck(); if (!midi.connected) void midi.connect(); };
  const soloKeys = enabled.length === 1 && enabled[0]?.id === "keys";
  const keysMidi = !midi.connected || !soloKeys ? undefined
    : canReceiveMidi("keys", players, midiRoutes, midi.inputs) ? "ready" : "unassigned";
  const inputLabel = scoredGuitar ? guitarMidiReady ? "Guitar MIDI ready" : "Play along · MIDI needed for scoring"
    : assignment ? "Gamepad · " + enabled.find(p => p.id === assignment.id)?.label
    : guitarMode ? "Fret + strum"
    : keysMidi === "unassigned" ? "Check Keys input in Soundcheck"
    : midi.connected ? "MIDI connected" : "Keyboard ready";
  const setupLabel = `${enabled.map((player) => player.label).join(" + ")} · ${difficulty[0]!.toUpperCase()}${difficulty.slice(1)} · ${Math.round(speed * 100)}% tempo · ${inputLabel}`;
  const rehearsalSetupLabel = savedRehearsal ? `${savedRehearsal.bookmark.setup.enabledPlayers.map((id) => players.find((player) => player.id === id)?.label ?? id).join(" + ")} · ${savedRehearsal.bookmark.setup.difficulty} · ${Math.round(savedRehearsal.bookmark.setup.speed * 100)}% tempo` : "";
  const finderItems: StageFinderItem[] = finderOpen ? [
    ...(savedRehearsal ? [{ id: "continue-rehearsal", group: "Stage" as const, icon: "passage" as const, label: "Continue last rehearsal", detail: `${savedRehearsal.song.name} · ${savedRehearsal.section.name} · ${rehearsalSetupLabel}`, keywords: ["saved", "continue", "practice", "bookmark", "return"], disabled: !ready || busy, onSelect: continueRehearsal }] : []),
    { id: "play-focus", group: "Stage", icon: "play", label: status === "paused" ? "Resume in focus" : "Play in focus", detail: status === "paused" ? "Keep your place and score; bring the highway forward" : practice ? `${practice.name} · count-in and a fresh take` : "Bring the highway forward and start this set", keywords: ["start", "play", "resume", "focus", "rehearse"], disabled: !ready || busy, onSelect: () => {
      setFocusStage(true);
      setPracticePanel(null);
      if (results) resetReady();
      void startSession(false);
      focusTransport(true);
    } },
    { id: "explore", group: "Stage", icon: "passage", label: "Explore this song", detail: `${passages.length} passages · choose exactly what to rehearse`, keywords: ["map", "section", "practice"], onSelect: () => openPracticePanel("map") },
    { id: "custom-loop", group: "Stage", icon: "passage", label: "Custom loop", detail: "Mark a start and end beat to repeat", keywords: ["practice", "a-b", "repeat", "range"], onSelect: () => openPracticePanel("loop") },
    { id: "beginner", group: "Stage", icon: "play", label: "Try beginner rehearsal", detail: "Solo keys · Chill · 75% tempo · guide and click", keywords: ["learn", "easy", "first"], disabled: !ready, onSelect: () => { quickStart(); setFocusStage(true); setPracticePanel(null); focusTransport(true); } },
    { id: "soundcheck", group: "Controls", icon: "sound", label: "Check my sound and input", detail: "Audition keys and review MIDI routing", keywords: ["soundcheck", "audio", "midi", "keyboard", "gamepad", "controller", "calibrate", "timing"], onSelect: () => { setSoundcheckOpen(true); focusSoundcheck(); } },
    { id: "room", group: "Controls", icon: "room", label: "Shape the room", detail: "Lights, crowd and effects", keywords: ["feel", "lights", "vfx", "calm", "high contrast", "accessibility"], onSelect: () => { setFeelTap(true); setFeelOpen(true); } },
    { id: "import", group: "Controls", icon: "import", label: "Bring your own song", detail: "Import audio, MIDI, guitar tablature or a Stage chart", keywords: ["import", "library", "upload", "tablature", "musicxml"], onSelect: openSongLibrary },
    { id: "reset", group: "Controls", icon: "reset", label: "Reset this set", detail: "Return to ready with a fresh score", keywords: ["restart", "clear"], onSelect: () => { resetReady(); focusTransport(); } },
    ...songs.map((entry): StageFinderItem => ({ id: `song:${entry.id}`, group: "Songs", icon: "song", label: entry.name, detail: `${entry.id === song.id ? "Current song · " : ""}${Math.round(entry.bpm)} BPM · ${formatTime(entry.duration)}`, keywords: [entry.arrangementDescription ?? ""], onSelect: () => { selectSong(entry); focusTransport(); } })),
    ...passages.map((section): StageFinderItem => ({ id: `passage:${section.id}`, group: "Passages", icon: "passage", label: section.name, detail: `${song.name} · ${formatTime(section.start)}–${formatTime(section.end)}`, keywords: ["practice", "section", song.name], onSelect: () => { resetReady(); setPracticeSelection({ songId: song.id, sectionId: section.id }); setPracticePanel("map"); focusTransport(); } })),
  ] : [];
  const rhythm = song.matching === "rhythm";
  const spaceToHit = rhythm && enabled.length === 1;
  const timelineSections = useMemo(() => {
    const sections = stageSong.sections
      .filter((section) => Number.isFinite(section.time) && section.time >= 0 && section.time < stageSong.duration)
      .slice()
      .sort((a, b) => a.time - b.time)
      .filter((section, index, sorted) => index === 0 || section.time !== sorted[index - 1].time);
    if (sections[0]?.time !== 0) sections.unshift({ time: 0, name: sections.length ? "Opening" : "Full song" });
    return sections;
  }, [stageSong]);
  const elapsed = Math.max(0, Math.min(stageSong.duration, hud.elapsed));
  const liveBpm = Math.round(tempoAt(stageSong, status === "ready" ? 0 : elapsed) * speed);
  const progress = stageSong.duration > 0 ? (elapsed / stageSong.duration) * 100 : 0;
  const currentSectionIndex = timelineSections.reduce((current, section, index) => section.time <= elapsed ? index : current, 0);
  const currentSection = timelineSections[currentSectionIndex];
  const countIn = status === "playing" && /^[1-4]$/.test(hud.countdown) ? Number(hud.countdown) as 1 | 2 | 3 | 4 : 0;
  const currentSectionName = countIn ? "Count-in" : currentSection?.name || "Opening";
  const nextSection = countIn ? currentSection : timelineSections[currentSectionIndex + 1];
  const timelineStatus = results ? "Complete" : status === "ready" ? "Ready" : status === "starting" ? "Starting" : status === "paused" ? "Paused" : countIn ? "Count-in" : bag.current?.demo ? "Autoplay" : "Playing";
  // Sparse ticks stay legible for dense imported charts, while section names remain exact.
  const timelineMarkers = useMemo(() => {
    let lastPosition = 0;
    return timelineSections.filter((section) => {
      const position = stageSong.duration > 0 ? section.time / stageSong.duration : 0;
      if (position - lastPosition < 0.045 || position > 0.97) return false;
      lastPosition = position;
      return true;
    });
  }, [timelineSections, stageSong.duration]);

  const firstGig = song.id === LIVE_ID;
  const stayOnTwoKeys = song.id === "first-rehearsal" && difficulty === "chill" && soloKeys;
  const nextSong = stayOnTwoKeys
    ? songs.find((entry) => entry.id === "paper-planes")!
    : songs[(songs.findIndex((entry) => entry.id === song.id) + 1) % songs.length]!;
  const activeVenueId = status === "ready" ? careerData.selectedVenueId : venueAtStart.current;
  const venue = VENUES.find((place) => place.id === activeVenueId) ?? VENUES[0];
  const unavailable = encoreBlocker(results?.tour?.venueId ?? activeVenueId,
    [...(bag.current?.judges.values() ?? [])].map((j) => j.notes.length), !firstGig);
  return (
    <div data-live={liveTrack ? Math.min(show.results.length + 1, show.bill.tracks.length) : undefined}
      data-calm={feel.preset === "calm" || undefined}
      className={cn("stage-shell flex min-h-dvh flex-col", (focusStage || liveTrack) && "stage-focused", (status === "playing" || liveTrack || showingFinale) && "stage-performing", (guitarMode || realGuitar) && "stage-guitar-mode", realGuitar && "stage-real-guitar")}>
      {show && <img hidden alt="" src={PORTRAITS} />}
      {show && show.phase !== "playing" && bag.current &&
        <LiveBreak show={show} audio={bag.current.audio} input={knocks} speed={speed} difficulty={difficulty}
          standard={concert ?? undefined} choices={choices} onEdit={editConcert}
          onWatch={show.phase === "bow" && lastFilm?.results === show.results ? watchConcert : undefined}
          filmWarning={show.phase === "bow" ? filmWarning : undefined}
          lineup={enabled.map(p => p.label).join(" + ")} onNext={nextLiveTrack} onLeave={endConcert}
          saveFailed={careerSaveFailed.current} />}
      {screening && <Suspense fallback={<div role="status" className="fixed inset-0 z-50 grid place-items-center bg-bg">Opening concert…</div>}>
        <ConcertFilm film={screening} volume={volume / 100} onClose={leaveFilm}
          loadBacking={(chart, take, current) => playbackForSong(chart, take.mix, current)} />
      </Suspense>}
      {movie && <Suspense fallback={<div role="status" className="fixed inset-0 z-50 grid place-items-center bg-bg">Opening replay…</div>}>
        <ConcertReplay {...movie} />
      </Suspense>}
      {reelOpen && <Suspense fallback={<button type="button" className="fixed inset-0 z-50 bg-bg" onClick={closeHighlights}>Opening highlights… Cancel</button>}>
        <TourReel career={careerData} songs={songs} calm={feel.preset === "calm"} onClose={closeHighlights} />
      </Suspense>}
      {bandMember && <Suspense fallback={<div role="status" className="fixed inset-0 z-50 grid place-items-center bg-bg">Meeting the band…</div>}>
        <BandRoom initial={bandMember} band={careerData.band} songs={songs} onPartner={choosePartner}
          career={careerData} onBook={bookRival}
          saveFailed={careerSaveFailed.current} calm={feel.preset === "calm"} tour={feel.tour !== false}
          onClose={() => { watching.current = false; setBandMember(null); }} />
      </Suspense>}
      {chapter !== null && <Suspense fallback={<div role="status" className="fixed inset-0 z-50 grid place-items-center bg-bg">Going backstage…</div>}>
        <Backstage initial={chapter} career={careerData} songs={songs} booking={booking} onClose={closeBackstage}
          input={knocks} volume={volume / 100} connected={midi.connected}
          onLoadSong={(id, room) => { closeBackstage(); loadTourSet(id, room); }} />
      </Suspense>}
      {!liveTrack && <header className="relative z-20 flex items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-4 md:px-6">
        <div className="flex items-center gap-3">
          <span className="eq-bars" aria-hidden="true">
            <i /><i /><i /><i />
          </span>
          <div>
            <div className="stage-mark">
              MIDI <span className="text-accent">/</span> STAGE<span className="hidden lg:inline"> 2</span>
            </div>
            <div className="stage-tagline hidden sm:block text-muted">REAL INSTRUMENTS. REAL PLAY.</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {status === "ready" && (
            <Link to="/" className="hidden items-center gap-2 px-2 py-2 text-sm font-medium text-muted hover:text-fg sm:inline-flex">
              <Disc3 className="size-4 text-accent" aria-hidden="true" /> House Lights
            </Link>
          )}
          <Button size="sm" variant="ghost" className="hidden sm:inline-flex" aria-label="World Tour Career" disabled={!ready} onClick={() => { if (bag.current?.status === "starting") resetReady(); else pauseSession(); setCareerOpen(true); }}>
            <Trophy className="size-3.5 text-accent" />
            <span>World Tour</span>
          </Button>
          <Button size="sm" variant="ghost" aria-label="The room" onClick={() => { if (bag.current?.status === "starting") resetReady(); else pauseSession(); setFeelTap(true); setFeelOpen(true); }}>
            <Lamp className="size-3.5" />
            <span className="hidden sm:inline">The room</span>
          </Button>
          <Button size="sm" variant="primary" onClick={() => void midi.connect()} disabled={midi.connecting} aria-label={midi.connecting ? "Connecting MIDI" : midi.connected ? "MIDI connected" : "Connect MIDI"}>
            <Radio className="size-3.5" />
            <span className="hidden sm:inline">{midi.connecting ? "Connecting…" : midi.connected ? "MIDI connected" : "Connect MIDI"}</span><span className="sm:hidden">MIDI</span>
          </Button>
          <Button size="icon" variant="ghost" className="lg:hidden size-11" aria-label="Open setlist" onClick={openMenu}>
            <Menu className="size-5" />
          </Button>
        </div>
      </header>}

      <div className={cn("stage-layout relative grid flex-1 grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)]", menu ? "z-30" : "z-10")}>
        <aside
          ref={menuRef}
          aria-label="Setlist and lineup"
          className={cn(
            "z-30 flex flex-col gap-5 border-border bg-bg/95 p-4 lg:static lg:border-r lg:bg-transparent",
            "max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:w-[min(320px,88vw)] max-lg:overflow-y-auto max-lg:shadow-[0_0_0_1px_rgba(239,232,220,0.08)]",
            menu ? "max-lg:translate-x-0" : "max-lg:-translate-x-full max-lg:invisible",
            "transition-transform duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
          )}
        >
          <div className="flex items-center justify-between lg:hidden">
            <span className="stage-label text-muted">GREEN ROOM</span>
            <Button size="icon" variant="ghost" className="size-10" aria-label="Close setlist" onClick={() => setMenu(false)}>
              <X className="size-5" />
            </Button>
          </div>
          <div className="tour-bill">
            <ShowPoster song={song} venueId={venue.id} />
            <h1>{venue.name}</h1>
            <p>{venue.location}</p>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="stage-label text-muted">SETLIST</h2>
              <span className="stage-label text-subtle">{String(songs.length).padStart(2, "0")} TRACKS</span>
            </div>
            <Button ref={importButton} variant="secondary" className="mb-3 w-full" disabled={!ready} onClick={openSongLibrary}>
              <Upload className="size-4" /> Import songs
            </Button>
            <div className="setlist-tracks -m-1 flex flex-col gap-2 overflow-y-auto p-1">
              {songs.map((s) => {
                const record = RETURN_SHOWS.find(r => r.rewardId === s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={s.id === song.id}
                    disabled={busy}
                    onClick={() => selectSong(s)}
                    className="setlist-track"
                    title={s.name}
                  >
                    <span className="album" data-art={s.art}>{record
                      ? <RecordSleeve venueId={record.venueId} />
                      : <ShowPoster song={s} venueId={ENCORES.find((e) => e.songId === s.id)?.venueId ?? careerData.selectedVenueId} />}</span>
                    <span className="min-w-0">
                      <strong className="block truncate font-semibold">{s.name}</strong>
                      <small className="mt-0.5 block text-label text-muted tabular-nums">
                        {Math.round(s.bpm)} BPM · {formatTime(Math.ceil(s.duration))}{s.original ? "" : " · IMPORT"}
                        {careerData.encoreSongIds.includes(s.id) && <span className="text-accent"> · ENCORE</span>}
                        {record && <span className="text-tungsten"> · B-SIDE</span>}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
            {libraryWarning ? <p className="mt-2 text-[11px] leading-relaxed text-tungsten">{libraryWarning}</p> : null}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="stage-label text-muted">YOUR LINEUP</h2>
              <span className="stage-label text-subtle">1–4 PLAYERS</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={p.enabled}
                  disabled={busy || isGuitarOnlySong(song) || (!song.original && !song.parts.some((part) => part.type === p.id && part.notes.length > 0))}
                  onClick={() => togglePlayer(p.id)}
                  className="lineup-switch"
                >
                  {p.label}
                  <span>{!song.original && !song.parts.some((part) => part.type === p.id && part.notes.length > 0) ? "NO PART" : p.enabled ? "ON" : "OFF"}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-sm bg-surface p-3 ring-1 ring-border">
            <div className="flex items-center gap-2 text-meta font-medium">
              <span className={cn("size-1.5 rounded-full", midi.connected || assignment ? "bg-accent" : "bg-tungsten")} />
              {midi.connected ? "MIDI live" : assignment ? "Gamepad ready" : "Keyboard ready"}
            </div>
            <p className="mt-1 text-meta leading-relaxed text-muted">{assignment && !midi.connected && !midi.error
              ? "Check buttons and timing in Soundcheck." : midi.last}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (bag.current?.status === "starting") resetReady();
              else pauseSession();
              setFeelTap(true);
              setFeelOpen(true);
              setMenu(false);
            }}
            className="rounded-xl bg-surface p-3 text-left shadow-[0_0_0_1px_rgba(239,232,220,0.08)] hover:bg-elevated"
          >
            <div className="flex items-center justify-between">
              <span className="stage-label text-muted">THE ROOM</span>
              <span className="stage-label text-accent">
                {feel.preset === "custom" ? "CUSTOM" : FEEL_COPY[feel.preset].label.toUpperCase()}
              </span>
            </div>
            <p className="mt-1 text-meta leading-relaxed text-muted">
              {feel.preset === "custom" ? "Your mix. Lights, gobos, and shake." : FEEL_COPY[feel.preset].line}
            </p>
          </button>
        </aside>

        {menu ? (
          <button
            type="button"
            className="fixed inset-0 z-20 bg-bg/50 lg:hidden"
            aria-label="Dismiss setlist"
            onClick={() => setMenu(false)}
          />
        ) : null}

        <section className="flex min-w-0 flex-col px-3 pb-4 md:px-5">
          <div className="tour-headline">
            <div className="stage-song-heading flex flex-wrap items-end justify-between gap-3 py-2">
              <div>
                <div className="stage-song-category stage-label text-subtle">
                  {song.original ? "ORIGINAL SESSION" : "YOUR COLLECTION"} / {song.tag}
                </div>
                <h2 className="mt-1 stage-song-title">{song.name}</h2>
              </div>
              <div className="flex items-baseline gap-4 text-muted">
                <strong className="font-mono text-lg text-fg tabular-nums">
                  <span aria-label="Current tempo">{liveBpm}</span> <span className="stage-label text-muted">BPM</span>
                </strong>
                <span className="font-mono text-sm tabular-nums">{formatTime(Math.ceil(stageSong.duration / speed))}</span>
                <span className="stage-label hidden rounded-xs bg-accent/10 px-2 py-1 text-accent sm:inline">
                  {practice ? "PRACTICE · NO STARS" : bag.current?.demo || results?.demo ? "AUTOPLAY" : "FULL SET · SCORED"}
                </span>
              </div>
            </div>
            <p className="stage-song-description mb-3 max-w-[70ch] text-sm text-pretty text-muted">{song.arrangementDescription}</p>

            <div className="stage-launch-strip">
              <button ref={finderTriggerRef} type="button" className="stage-finder-trigger" aria-label="Open stage finder" aria-keyshortcuts="Control+K Meta+K" aria-haspopup="dialog" aria-expanded={finderOpen} onClick={() => changeFinderOpen(true)}>
                <Search size={19} aria-hidden="true" />
                <span><strong>Stage finder</strong><small>Songs, parts and controls</small></span>
                <kbd aria-hidden="true">⌘ / Ctrl K</kbd>
              </button>
              <p className="stage-launch-setup"><i aria-hidden="true" /><span>{setupLabel}</span></p>
            </div>
          </div>

          {!liveTrack && savedRehearsal && ready && status === "ready" && !results && !practice ? (
            <RehearsalBookmarkCard
              songName={savedRehearsal.song.name}
              sectionId={savedRehearsal.section.id}
              sectionName={savedRehearsal.section.name}
              start={savedRehearsal.section.start}
              end={savedRehearsal.section.end}
              setupLabel={rehearsalSetupLabel}
              warning={rehearsalWarning}
              onContinue={continueRehearsal}
              onDismiss={forgetRehearsal}
            />
          ) : null}

          <div className="tour-console" data-status={status}>
            <div ref={transportRef} role="group" aria-label="Playback controls" className="stage-transport flex flex-wrap items-center justify-between gap-2">
              {liveTrack ? <>
                <div className="live-crowd" data-loud={hud.crowd >= 80} role="meter" aria-label="Crowd energy"
                  aria-valuemin={0} aria-valuemax={100} aria-valuenow={hud.crowd}>
                  <span>Crowd <b>{hud.crowd}%</b></span>
                  <i><i style={{ width: hud.crowd + "%" }} /></i>
                </div>
                <Button variant="secondary" onClick={() => pauseSession()} disabled={status !== "playing"}>
                  <Pause className="size-4" /> Pause
                </Button>
              </> : <>
              <div className="flex flex-wrap gap-2">
                <Button onClick={needsGuitarMidi ? connectGuitar : () => void startSession(false)} disabled={!ready || busy || midi.connecting}>
                  {needsGuitarMidi ? <><Cable className="size-4" /> Connect guitar MIDI</> : status === "paused" ? (
                    <>
                      <Play className="size-4 translate-x-px" /> Resume
                    </>
                  ) : (
                    <>
                      <Play className="size-4 translate-x-px" /> {status === "starting" ? "Starting…" : "Start set"}
                    </>
                  )}
                </Button>
                {realGuitar && status === "ready" ? <Button variant="secondary" onClick={() => void startSession(true)} disabled={!ready || busy}>Play along</Button> : null}
                <Button variant="secondary" onClick={() => pauseSession()} disabled={status !== "playing"}>
                  <Pause className="size-4" /> Pause
                </Button>
                <Button variant="ghost" size="icon" aria-label="Reset set" title="Reset to ready without starting playback" onClick={resetReady}>
                  <RotateCcw className="size-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-1">
                <Button id="soundcheck-trigger" variant="ghost" disabled={busy} aria-expanded={soundcheckOpen} aria-controls="soundcheck-panel" onClick={event => {
                  if (!soundcheckOpen && event.detail === 0) focusSoundcheck();
                  setSoundcheckOpen(value => !value);
                }}>
                  <SlidersHorizontal className="size-4" /> Soundcheck
                </Button>
                <Button variant="ghost" aria-pressed={focusStage} onClick={() => {
                  if (focusStage && window.innerWidth < 1024) openMenu();
                  else {
                    setFocusStage((value) => !value);
                    if (!focusStage) requestAnimationFrame(scrollToPlayback);
                  }
                }}>
                  {focusStage ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                  {focusStage ? "Show setlist" : "Focus stage"}
                </Button>
              </div>
              </>}
            </div>

            {soundcheckOpen && !busy ? (
              <SoundcheckPanel
                players={enabled}
                inputs={midi.inputs}
                routes={midiRoutes}
                audioReady={bag.current?.audio.ctx?.state === "running"}
                unlocking={unlockingSound}
                canPractice={status === "ready" && !results}
                volume={volume}
                lastPlayed={lastPlayed}
                lastInstrument={lastInstrument}
                midiLast={midi.last}
                midiError={midi.error ?? ""}
                connecting={midi.connecting}
                onEnableSound={() => void enableSound()}
                onConnect={() => void midi.connect()}
                onRouteChange={changeMidiRoute}
                onClose={() => setSoundcheckOpen(false)}
              >
                {bag.current && (
                  <GamepadCheck device={gamepad} assignment={assignment} players={enabled} locked={status !== "ready"}
                    strings={song.guitarMode === "strings"} lanes={assignment ? bag.current.judges.get(assignment.id)?.lanes.map(l => l.short) ?? [] : []} />
                )}
                {bag.current && (
                  <InputTiming audio={bag.current.audio} inputs={midi.inputs} capture={timingCapture} gamepad={gamepad.status === "ready" && gamepad.settings.route !== "off"}
                    offsets={inputOffsets} onApply={applyTiming} muted={volume === 0}
                    unavailable={status !== "ready" || !!results || unlockingSound || careerOpen || feelOpen || libraryOpen || finderOpen || menu} />
                )}
              </SoundcheckPanel>
            ) : null}

            <div ref={practiceRef} className="stage-practice-region">
              <PracticeControls
                sections={passages}
                song={song}
                players={players}
                selected={practice}
                panel={practicePanel}
                onPanelChange={setPracticePanel}
                onUseLoop={(section) => {
                  resetReady();
                  repeatPracticeRef.current = true;
                  setRepeatPractice(true);
                  setPracticeSelection({ songId: song.id, sectionId: section.id });
                  setPracticePanel(null);
                  focusTransport();
                }}
                loop={repeatPractice}
                pass={practicePass}
                lastTake={lastPracticeTake}
                busy={status === "starting" || readingImport || savingImport}
                onSelect={(sectionId) => {
                  resetReady();
                  if (practicePanel === "loop") setPracticePanel(null);
                  setPracticeSelection(sectionId ? { songId: song.id, sectionId } : null);
                }}
                onLoopChange={value => { repeatPracticeRef.current = value; if (!value) pendingTempoRestart.current = null; setRepeatPractice(value); }}
                onExit={() => { resetReady(); if (practicePanel === "loop") setPracticePanel(null); setPracticeSelection(null); }}
              />
              {practice && tempoKey ? <PracticeTempo key={tempoKey} plan={tempoPlans[tempoKey] ?? null} speed={speed}
                active={activeTempoKey === tempoKey} busy={status === "playing" || status === "starting" || !ready}
                warning={tempoWarning}
                onBegin={(start, target) => {
                  resetReady();
                  storeTempoPlan(tempoKey, createTempoPlan(start, target));
                  activeTempoKeyRef.current = tempoKey; setActiveTempoKey(tempoKey);
                  setSpeed(start); setRepeatPractice(true); repeatPracticeRef.current = true;
                  setToast("Tempo goal ready. Start this passage when you’re ready.");
                }}
                onResume={() => {
                  const plan = tempoPlansRef.current[tempoKey]; if (!plan || plan.complete) return;
                  resetReady(); activeTempoKeyRef.current = tempoKey; setActiveTempoKey(tempoKey);
                  setSpeed(plan.current); setRepeatPractice(true); repeatPracticeRef.current = true;
                }}
                onStop={deactivateTempo}
                onConfirm={() => {
                  const plan = tempoPlansRef.current[tempoKey]; if (!plan) return;
                  const next = confirmManualTempo(plan); if (next === plan) return;
                  resetReady(); storeTempoPlan(tempoKey, next); setSpeed(next.current);
                  if (next.complete) { deactivateTempo(); setToast("Target tempo confirmed by you. This was an unscored play-along take."); }
                }} /> : null}
            </div>

            <div className="stage-hud grid gap-3 rounded-t-2xl bg-surface px-4 py-3 shadow-[0_0_0_1px_rgba(239,232,220,0.08)]">
              <div className="tour-now">
                <span className="eq-bars" aria-hidden="true"><i /><i /><i /><i /></span>
                <div>
                  <strong title={song.name}>{song.name}</strong>
                  <small>{liveTrack ? firstGig ? "ENCORE" : `LIVE ${show.results.length + 1}/${show.bill.tracks.length}` : enabled.length > 1 ? `${enabled.length} PLAYERS` : enabled[0]?.label} · {difficulty} · {liveBpm} BPM</small>
                </div>
              </div>
              <div className={cn("hud-chip accent", hud.gain > 0 && "pop")}>
                <span>SCORE</span>
                <strong key={hud.pop}>
                  {hud.score.toLocaleString().padStart(6, "0")}
                  {hud.gain > 0 ? <em className="gain">+{hud.gain}</em> : null}
                </strong>
              </div>
              <div className={cn("hud-chip", hud.combo >= 10 && "hot")}>
                <span>{enabled.length > 1 ? "TOP STREAK" : "STREAK"}</span>
                <strong>
                  {hud.combo} <small className="text-label text-subtle">NOTES</small>
                </strong>
              </div>
              <div className="hud-chip">
                <span>{enabled.length > 1 ? "TOP MULTIPLIER" : "MULTIPLIER"}</span>
                <strong>
                  {hud.multiplier}
                  <small className="text-sm">×</small>
                </strong>
              </div>
              <div className="hud-chip">
                <span title="Accuracy of note attacks. Hold completion also counts toward tour stars.">ATTACKS</span>
                <strong>
                  {Math.round(hud.accuracy)}
                  <small className="text-label text-subtle">%</small>
                </strong>
              </div>
              {status === "playing" && hud.encore && !unavailable ? (
                <div className={cn("hud-chip hud-personal-best hidden xl:flex", hud.encore.met && "accent")} data-encore-goal>
                  <span>{hud.encore.label.toUpperCase()}</span>
                  <strong>{hud.encore.value}{hud.encore.met && <Check aria-hidden="true" size={16} />}</strong>
                </div>
              ) : <div className="hud-chip hud-personal-best hidden xl:flex">
                <span>{practice ? "PRACTICE" : "PERSONAL BEST"}</span>
                <strong className="text-muted">{practice ? "Not saved" : best ? best.toLocaleString() : "—"}</strong>
              </div>}
            </div>
          </div>
          <div className="tour-meters">
            <div className="stage-timeline">
              <div className="stage-timeline-heading">
                <span className="stage-playback-state" data-active={status === "playing"}>
                  <i aria-hidden="true" />{timelineStatus}
                </span>
                <div className="stage-section-context">
                  <span className="stage-current-section" title={currentSectionName}>
                    <small>NOW</small> {currentSectionName}
                  </span>
                  {nextSection ? <span className="stage-next-section" title={nextSection.name}><small>NEXT</small> {nextSection.name}</span> : null}
                </div>
              </div>
              <div className="stage-timeline-track" role="progressbar" aria-label={practice ? "Passage progress" : "Song progress"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-valuetext={`${Math.round(progress)}%, ${currentSectionName}`}>
                <div className="stage-timeline-fill" style={{ width: `${progress}%` }} />
                {timelineMarkers.map((section) => (
                  <i key={section.time} className={cn("stage-timeline-marker", section.time <= elapsed && "is-passed")} style={{ left: `${section.time / stageSong.duration * 100}%` }} aria-hidden="true" />
                ))}
              </div>
              <div className="stage-timeline-times">
                <span><span aria-label="Elapsed time">{formatTime(elapsed / speed)}</span> <small>elapsed</small></span>
                <span><span aria-label="Remaining time">{formatTime(Math.max(0, stageSong.duration - elapsed) / speed)}</span> <small>remaining</small></span>
              </div>
            </div>
            {bag.current?.demo && feel.tour !== false && (status === "playing" || status === "paused" || showingFinale) ? (
              <div className="house-camera">
                <div><strong>Band camera</strong><small>Autoplay · No score</small></div>
                <BandCamera view={demoView} onChange={view => {
                  if (bag.current?.demo) bag.current.bandView = view;
                  setDemoView(view);
                }} />
              </div>
            ) : firstGig ? (
              <RiffGuide riff={liveTrack ? decodeRiff(song.variation ?? null) ?? HOUSE_RIFF : houseRiff} section={currentSectionName} elapsed={elapsed}
                bpm={song.bpm} running={status === "playing" && !countIn} />
            ) : <OverdriveControl charge={hud.overdriveMeter} active={hud.overdriveActive}
              solo={results || practice ? undefined : hud.solo} onSolo={triggerSolo}
              padButton={assignment ? PAD_LABELS[gamepad.settings.layout][VIEW] : undefined}
              status={status} demo={bag.current?.demo ?? false} countIn={Boolean(countIn)}
              onActivate={triggerOverdrive} />}
          </div>
          {hud.race && (status === "playing" || status === "paused") ? <RivalRace race={hud.race} score={hud.score} />
          : hud.chase && (status === "playing" || status === "paused") ? <ChaseBar chase={hud.chase} score={hud.score} time={hud.elapsed} />
          : guitarMode || realGuitar || (strumGuide && (rhythm || enabled.some((p) => p.type === "guitar"))) ? (
            <div className="stage-energy-strip tour-next">
              {guitarMode || realGuitar
                ? <span className="stage-strum-cue" aria-label="Next fret shape">{hud.guitarTarget || "HOLD FRETS · THEN STRUM"}</span>
                : <span className="stage-strum-cue" aria-label="Next suggested strum" aria-describedby="strum-guide-help">
                    {hud.nextStrum ? `NEXT STRUM ${hud.nextStrum}` : "STRUM GUIDE"}
                  </span>}
            </div>
          ) : null}

          <div className={cn("stage-playfield", realGuitar && "guitar-playfield")}>
          {realGuitar ? <GuitarStringGuide
            tuning={song.guitarTuning}
            targets={hud.guitarShape}
            chord={hud.guitarChord}
            followingTargets={hud.followingGuitarShape}
            followingChord={hud.followingGuitarChord}
            hitTargets={hud.hitGuitarTargets}
            feedback={bag.current?.guitarFeedback ? hud.guitarFeedback : null}
            attackCue={hud.guitarAttackCue}
            pickingDirection={strumGuide ? hud.guitarPickingDirection : null}
            followingPickingDirection={strumGuide ? hud.followingGuitarPickingDirection : null}
            paused={status === "paused"}
            scored={!bag.current?.demo}
            performing={status === "playing"}
            connected={guitarMidiReady}
            connecting={midi.connecting}
            onConnect={connectGuitar}
            onArcade={() => { const arcade = songs.find((candidate) => candidate.id === "backline-drive-arcade"); if (arcade) selectSong(arcade); }}
            disabled={busy}
          /> : null}

          <div className="stage-viewport relative isolate min-h-[420px] flex-1 overflow-hidden rounded-b-2xl bg-[#07060a] shadow-[0_0_0_1px_rgba(239,232,220,0.08)] md:min-h-[520px]">
            <canvas
              ref={canvasRef}
              className="stage-canvas absolute inset-0 size-full"
              aria-label={realGuitar ? "Six guitar strings from string 6 to string 1. Numbers on the targets are actual frets; zero means an open string. Play the shown pitches through MIDI when they reach the strike line." : guitarMode ? "Five fret lanes. Hold the matching fret buttons, then strum when the gems reach the strike line. Keep holding through long tails." : "Notes travel down each instrument highway. Hit the matching pad when a note reaches the strike line. You can also tap the receptors on the strike line."}
              onPointerDown={onCanvasPointerDown}
              onPointerUp={onCanvasPointerUp}
              onPointerCancel={onCanvasPointerUp}
              onLostPointerCapture={onCanvasPointerUp}
              tabIndex={-1}
              onPointerMove={onCanvasPointerMove}
            />
            {showingFinale && !feelOpen && (
              <button type="button" onClick={revealResults}
                className="absolute bottom-4 right-4 z-10 rounded-full border px-4 py-2 text-sm font-medium"
                style={{ background: "#0b0b14df", color: "#fff3db", borderColor: "#ffcf8d80" }}>
                View results
              </button>
            )}
            {countIn ? <StageCountIn count={countIn} demo={bag.current?.demo ?? false} /> : null}

            {liveTrack && status === "paused" && <section className="live-pause" aria-label="Concert paused">
              <span>Concert paused · Song {show.results.length + 1} / {show.bill.tracks.length}</span>
              <h2>{liveTrack.name}</h2>
              <p>Finished songs keep their scores. Ending now discards this take.</p>
              <div>
                <Button onClick={() => void startSession()}><Play size={16} /> Resume</Button>
                <Button variant="secondary" onClick={() => { resetReady(); void startSession(); }}>Restart song</Button>
                <Button variant="ghost" onClick={endConcert}>End concert</Button>
              </div>
            </section>}
            {!liveTrack && overlay && status !== "playing" && !feelOpen ? (
              <SessionOverlay
                chase={chaseKey ? { active: chase, best, imported: !song.original, pick: kind => {
                  if (results) resetReady();
                  if (!kind) return setRacePick(undefined);
                  const band = kind === "band" ? bandChase(song, players, difficulty, speed) : undefined;
                  if (kind === "band" && !band) return setToast("Choose a part with notes to race the band.");
                  setRacePick({ key: chaseKey, band });
                } } : undefined}
                rival={ticket} onBook={bookRival} onLeaveRival={() => setDuel(undefined)}
                song={song}
                career={careerData}
                booking={booking}
                onBackstage={openBackstage}
                onHighlights={openHighlights}
                calm={feel.preset === "calm"}
                onDifficulty={setDifficulty}
                onBand={openBand}
                activeVenueId={activeVenueId}
                encoreUnavailable={unavailable}
                careerSaveFailed={careerSaveFailed.current}
                onLoadSong={loadTourSet}
                onVisitVenue={(venueId) => {
                  const latest = readLatestCareer();
                  if (!getTourProgress(latest).unlocked.some((venue) => venue.id === venueId)) return;
                  commitCareer({ ...latest, selectedVenueId: venueId });
                  resetReady();
                }}
                mode={results ? "results" : status === "paused" ? "paused" : "ready"}
                songName={song.name}
                rhythm={rhythm}
                guitarMode={guitarMode}
                realGuitar={realGuitar}
                scoredGuitar={scoredGuitar}
                guitarTuning={song.guitarTuning}
                keysMidi={keysMidi}
                guitarMidiReady={guitarMidiReady}
                guitarConnecting={midi.connecting}
                onConnectGuitar={connectGuitar}
                busy={!ready || busy}
                allowPauseFocus={!careerOpen && !feelOpen && !libraryOpen && !menu && !soundcheckOpen && !finderOpen}
                demo={bag.current?.demo ?? false}
                results={results}
                bestTake={bestTake}
                onWatch={watchTake}
                practice={practice ? { ...practice, pass: practicePass } : undefined}
                gamepad={assignment && { layout: PAD_LABELS[gamepad.settings.layout],
                  part: enabled.find(p => p.id === assignment.id)!.label,
                  labels: assignment.labels.slice(0, bag.current?.judges.get(assignment.id)?.lanes.length ?? 0) }}
                controls={enabled.filter((p) => !song.guitarMode || p.id !== "guitar").map((p) => ({ label: rhythm ? "Rhythm" : p.label, keys: (bag.current?.judges.get(p.id)?.lanes || []).map((lane, i) => `${keyLabel(KEYS[p.id][i] || "")}${spaceToHit && KEYS[p.id][i] !== "Space" ? " / SPACE" : ""} · ${lane.short}`) }))}
                onStart={() => void startSession(false)}
                onDemo={() => void startSession(true)}
                onRestart={() => { resetReady(); void startSession(false); }}
                onQuickStart={quickStart}
                onPractice={openRecommendedPractice}
                onBack={() => { resetReady(); if (practice) setPracticeSelection(null); }}
                nextSongName={nextSong.name}
                onNext={() => selectSong(nextSong)}
              />
            ) : null}

          </div>
          </div>

          {guitarMode ? <GuitarController
            selected={selectedFrets}
            held={[0, 1, 2, 3, 4].filter((lane) => padHeld[`guitar:${lane}`])}
            disabled={!ready || Boolean(bag.current?.demo)}
            paused={status === "paused" || status === "starting"}
            onFretDown={(lane, token) => { if (bag.current) holdFret(bag.current, lane, token); }}
            onFretUp={(token, event) => { if (bag.current) releaseFret(bag.current, token, event); }}
            onStrum={(direction, keyboard, event) => strumGuitar(direction, keyboard ? KEYBOARD_ID : undefined, event)}
          /> : null}

          {song.harmony && enabled.some((p) => p.id === "keys") ? (
            <div className="mt-2 rounded-xl bg-surface px-3 py-2 shadow-[0_0_0_1px_rgba(239,232,220,0.08)]">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 stage-label text-muted">
                <span>● TARGET · ✓ HIT · × MISS · TAP TO PLAY</span>
                <span className="font-mono text-accent">{hud.chord || "—"}</span>
              </div>
              <PianoGuide
                expected={piano.expected}
                sounding={piano.sounding}
                wrong={piano.wrong}
                approaching={piano.approaching}
                interactive={enabled.some((p) => p.id === "keys")}
                onPlay={playPiano}
                onRelease={releasePiano}
              />
            </div>
          ) : null}

          <section className="stage-setup" aria-labelledby="stage-setup-heading">
            <div className="stage-setup-heading">
              <h3 id="stage-setup-heading">SESSION SETUP</h3>
              <p id="stage-setup-help">{liveTrack ? "The lineup, difficulty and tempo stay fixed for this concert." : busy ? "Pause to adjust difficulty, tempo, guide or click." : "Volume can change while you play."}{song.audioAssetId ? " Recordings and stems keep their original pitch at every tempo." : ""}</p>
            </div>
            <div className="stage-setup-controls">
              <label className="stage-setup-field">
                DIFFICULTY
                <select
                  value={difficulty}
                  disabled={busy || !!liveTrack}
                  aria-describedby="stage-setup-help"
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                >
                  <option value="chill">Chill</option>
                  <option value="standard">Standard</option>
                  <option value="expert">Expert</option>
                </select>
              </label>
              <label className="stage-setup-field">
                TEMPO
                <select
                  value={String(speed)}
                  disabled={busy || !!liveTrack}
                  aria-describedby="stage-setup-help"
                  onChange={(e) => { deactivateTempo(); setSpeed(Number(e.target.value)); }}
                >
                  {![0.5, 0.75, 1, 1.25].includes(speed) ? <option value={String(speed)}>{Math.round(speed * 100)}%</option> : null}
                  <option value="0.5">50%</option>
                  <option value="0.75">75%</option>
                  <option value="1">100%</option>
                  <option value="1.25">125%</option>
                </select>
              </label>
              <div className="stage-setup-toggles">
                <label className="stage-setup-toggle">
                  <input type="checkbox" checked={guide} disabled={busy} onChange={(e) => setGuide(e.target.checked)} suppressHydrationWarning />
                  {rhythm ? "Hit guide" : "Guide part"}
                </label>
                <label className="stage-setup-toggle">
                  <input type="checkbox" checked={metronome} disabled={busy} onChange={(e) => setMetronome(e.target.checked)} suppressHydrationWarning />
                  Click
                </label>
                {(rhythm || enabled.some((p) => p.type === "guitar")) && (
                  <label className="stage-setup-toggle">
                    <input type="checkbox" checked={strumGuide} onChange={(e) => setStrumGuide(e.target.checked)} aria-describedby="strum-guide-help" suppressHydrationWarning />
                    {realGuitar ? "Picking guide" : "Strum arrows"}
                  </label>
                )}
              </div>
              <label className="stage-setup-volume">
                <span><Volume2 size={14} aria-hidden="true" /> MASTER <output aria-hidden="true">{volume}%</output></span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={volume}
                  aria-label="Master volume"
                  aria-valuetext={`${volume}%`}
                  style={{ ["--volume-level" as string]: `${volume}%` }}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                  }}
                  suppressHydrationWarning
                />
              </label>
            </div>
          </section>

          {song.audioAssetId ? <StemMixer tracks={stemTracks[song.audioAssetId] ?? []} mix={songMixes[song.id] ?? defaultStemMix()}
            lineup={enabled.map(player => player.source)} busy={busy} starting={status === "starting"} onChange={changeStemMix} /> : null}

          {(rhythm || enabled.some((p) => p.type === "guitar")) && (
            <p id="strum-guide-help" className="mt-3 text-xs text-muted">
              {realGuitar ? "↓ Downstroke · ↑ Upstroke. The cockpit suggests picking for this shape and the following shape. Arrows describe your picking hand: down toward string 1, up toward string 6. MIDI does not detect or score direction."
                : <>↓ Downstrum · ↑ Upstrum. Suggested eighth-note pattern; direction is not scored{song.audioAssetId ? " or detected from the recording" : ""}.</>}
            </p>
          )}

          <div className={cn("mt-4 flex-col gap-2", guitarMode || realGuitar ? "hidden" : "flex")}>
            {enabled.filter((p) => !song.guitarMode || p.id !== "guitar").map((p) => {
              const lanes = bag.current?.judges.get(p.id)?.lanes || [];
              return (
                <div key={p.id} className="flex items-center gap-2">
                  <span className="w-14 shrink-0 stage-label text-muted">{rhythm ? "RHYTHM" : p.label.toUpperCase()}</span>
                  <div className={cn("grid flex-1 gap-1.5", rhythm ? "grid-cols-1" : "grid-cols-4 sm:grid-cols-6 md:grid-cols-8")}>
                    {lanes.map((lane, i) => (
                      <button
                        key={lane.short + i}
                        aria-label={`${p.label} ${lane.name}, ${keyLabel(KEYS[p.id][i] || "")}${spaceToHit && KEYS[p.id][i] !== "Space" ? " or Space" : ""} key`}
                        type="button"
                        className={cn(
                          "pad",
                          rhythm && "pad-rhythm",
                          padFlash[`${p.id}:${i}`] && "flash",
                          padHeld[`${p.id}:${i}`] && "held",
                          (padApproach[`${p.id}:${i}`] || 0) > 0.82 && "soon",
                        )}
                        style={{
                          ["--pad-color" as string]: lane.color,
                          ["--approach" as string]: String(padApproach[`${p.id}:${i}`] || 0),
                        }}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          (e.currentTarget as HTMLButtonElement).setPointerCapture?.(e.pointerId);
                          if (bag.current) hit(bag.current, p, i, `touch:${p.id}:${i}:${e.pointerId}`, { event: e });
                        }}
                        onPointerUp={(e) => bag.current && release(bag.current, p, `touch:${p.id}:${i}:${e.pointerId}`, e)}
                        onPointerCancel={(e) => bag.current && release(bag.current, p, `touch:${p.id}:${i}:${e.pointerId}`, e)}
                        onLostPointerCapture={(e) => bag.current && release(bag.current, p, `touch:${p.id}:${i}:${e.pointerId}`, e)}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter" && e.key !== " ") return;
                          e.preventDefault();
                          e.stopPropagation();
                          if (!e.repeat && bag.current) hit(bag.current, p, i, `pad-key:${p.id}:${i}`, { event: e });
                        }}
                        onKeyUp={(e) => {
                          if (e.key !== "Enter" && e.key !== " ") return;
                          e.preventDefault();
                          e.stopPropagation();
                          if (bag.current) release(bag.current, p, `pad-key:${p.id}:${i}`, e);
                        }}
                        onBlur={() => { if (bag.current) release(bag.current, p, `pad-key:${p.id}:${i}`); }}
                        onClick={(e) => {
                          if (e.detail === 0 && bag.current) {
                            hit(bag.current, p, i, `pad-click:${p.id}:${i}`, { event: e });
                            release(bag.current, p, `pad-click:${p.id}:${i}`, e);
                          }
                        }}
                      >
                        <span>{lane.short}</span>
                        <kbd>{keyLabel(KEYS[p.id][i] || "")}{spaceToHit && KEYS[p.id][i] !== "Space" ? " / SPACE" : ""}</kbd>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-meta text-subtle">
            <kbd className="rounded bg-elevated px-1">ENTER</kbd> start / pause · {!liveTrack && <><kbd className="rounded bg-elevated px-1">SHIFT + R</kbd> reset set while paused or ready · </>}{realGuitar ? "Follow the string and fret numbers. MIDI scores exact pitches; Play along runs the guide without scoring." : guitarMode ? "Hold matching frets, then strum with ↓ / ↑ or Space. Keep frets held through long tails." : rhythm ? `Press ${spaceToHit ? "the shown key or Space" : "the shown keys"}, play any MIDI note, or tap the hit pad. Tap once per gem; no holds.` : "Tap the strike line, pads, or piano. Hold melodic notes through their tails."}
          </p>
        </section>
      </div>

      <StageFinder
        open={finderOpen}
        onOpenChange={changeFinderOpen}
        items={finderItems}
        songName={song.name}
        setupLabel={setupLabel}
        onReturnFocus={() => requestAnimationFrame(() => finderTriggerRef.current?.focus({ preventScroll: true }))}
      />

      {libraryOpen ? (
        <>
          <button type="button" tabIndex={-1} aria-hidden="true" className="fixed inset-0 z-40 bg-bg/55" aria-label="Dismiss song library" onClick={closeSongLibrary} />
          <div ref={libraryRef} role="dialog" aria-modal="true" aria-labelledby="song-library-title" className={cn("feel-sheet fixed inset-y-0 right-0 z-50 flex w-[min(480px,96vw)] flex-col overflow-hidden bg-bg shadow-[0_0_0_1px_rgba(239,232,220,0.1)]", (importCandidate?.entry.chart.guitarMode === "strings" || isReviewableDrumDraft(importCandidate?.entry.chart) || isReviewableKeyboardDraft(importCandidate?.entry.chart) || isReviewableBassDraft(importCandidate?.entry.chart)) && "guitar-library-sheet", importCandidate?.entry.chart.origin.startsWith("audio-") && (importCandidate.entry.chart.guitarMode === "strings" || isReviewableDrumDraft(importCandidate.entry.chart) || isReviewableKeyboardDraft(importCandidate.entry.chart) || isReviewableBassDraft(importCandidate.entry.chart)) && "audio-review-library-sheet")}>
            <SongLibraryPanel
              players={players}
              speed={speed}
              candidate={importCandidate ? {
                kind: importCandidate.kind,
                chart: importCandidate.entry.chart,
                audioFile: importCandidate.audioFile,
                buffer: importCandidate.buffer,
                guitarCandidates: importCandidate.guitarCandidates,
                guitarReviewDecisions: importCandidate.guitarReviewDecisions,
                stemName: importCandidate.stemMode === audioImportMode ? importCandidate.stemFile?.name : undefined,
                name: importCandidate.entry.chart.title,
                fileName: importCandidate.entry.fileName,
                bpm: importCandidate.entry.chart.bpm,
                duration: importCandidate.entry.chart.duration,
                counts: Object.fromEntries(importCandidate.entry.chart.parts.map((part) => [part.type, part.notes.length])) as Record<Instrument, number>,
                warnings: importCandidate.warnings,
              } : null}
              reading={readingImport}
              readingLabel={importProgress?.phase === "checking" ? importProgress.source === "stem" ? "Checking instrument stem…" : "Checking song…"
                : importProgress?.phase === "decoding" ? importProgress.source === "stem" ? "Decoding instrument stem…" : "Decoding audio…"
                : importProgress?.phase === "model" ? analysisInstrument === "guitar" ? "Loading guitar pitch model…" : analysisInstrument === "bass" ? "Loading bass pitch model…" : analysisInstrument === "vocals" ? "Loading vocal phrase model…" : "Loading keyboard transcriber…"
                : importProgress?.phase === "analyzing" ? analysisInstrument === "keys" ? "Transcribing keyboard notes…" : analysisInstrument === "guitar" ? "Building a six-string guitar draft…" : analysisInstrument === "bass" ? "Building a bass draft…" : analysisInstrument === "vocals" ? "Grouping vocal phrases…" : analysisInstrument === "drums" ? "Building a drum draft…" : "Finding rhythm hits…"
                : undefined}
              readingProgress={importProgress?.phase === "analyzing" ? importProgress.progress : undefined}
              onCancel={cancelSongImport}
              saving={savingImport}
              error={importError}
              libraryWarning={libraryWarning}
              songs={importedCharts.map((entry) => ({ id: entry.id, name: entry.chart.title, fileName: entry.fileName }))}
              onFile={(file) => void readSongFile(file)}
              audioMode={audioImportMode}
              onStemFiles={(original, stem) => { if (audioImportMode !== "rhythm") void readSongFile(original, audioImportMode, stem, audioImportMode); }}
              onFullBandStems={(original, stems) => void readFullBandStemSet(original, stems)}
              onAudioMode={(mode) => {
                if (readingImport || savingImport || (mode === audioImportMode && !importCandidate?.stemFiles)) return;
                if (importCandidate?.kind === "audio" && importCandidate.audioFile) {
                  const selectedStem = mode !== "rhythm" && mode !== "vocals" ? importCandidate.stemFiles?.[mode] : undefined;
                  if (importCandidate.stemFiles && mode !== "rhythm" && !selectedStem) {
                    setImportError("Choose an isolated stem for this instrument before analyzing it separately.");
                    return;
                  }
                  void readSongFile(importCandidate.audioFile, mode, selectedStem ?? importCandidate.stemFile, selectedStem && mode !== "rhythm" ? mode : importCandidate.stemMode);
                }
                setAudioImportMode(mode);
              }}
              onAdd={(solo) => void addImportedSong(solo)}
              onClose={closeSongLibrary}
              onSelect={(id) => { const selected = songs.find((entry) => entry.id === id); if (selected) selectSong(selected); }}
              onRemove={removeImportedSong}
              reviewKey={importTicket.current}
              reviewPending={chartReviewPending}
              onReviewPending={setChartReviewPending}
              onReviewApply={(chart: SharedChart, guitarReviewDecisions?: GuitarCandidateDecisions) => setImportCandidate((candidate) => candidate ? {
                ...candidate, guitarReviewDecisions: guitarReviewDecisions ?? candidate.guitarReviewDecisions, entry: { ...candidate.entry, chart, id: chartIdentity(chart) },
              } : null)}
            />
          </div>
        </>
      ) : null}

      {careerOpen ? (
        <>
          <button type="button" tabIndex={-1} aria-hidden="true" className="fixed inset-0 z-40 bg-bg/60 backdrop-blur-sm" aria-label="Close World Tour" disabled={transferring} onClick={() => setCareerOpen(false)} />
          <div className="fixed inset-y-0 right-0 z-50 flex w-[min(864px,96vw)] flex-col overflow-hidden bg-bg shadow-[0_0_0_1px_rgba(239,232,220,0.1)]">
            <Suspense fallback={<button type="button" className="p-4" onClick={() => setCareerOpen(false)}>Opening World Tour… Cancel</button>}>
              <CareerPanel
                onBook={bookRival}
                onQualify={venue => {
                  loadTourSet("first-rehearsal", venue);
                  setPlayers(defaultPlayers());
                  setDifficulty("standard");
                  setSpeed(1);
                }}
                data={careerData}
                saveFailed={careerSaveFailed.current}
                transfer={{
                  busy: transferring, setBusy: setTransferring, paused: status === "paused" || !!show?.current,
                  read: () => ({ career: readLatestCareer, edits: visitChartEdits.current, audio: sessionAudioFiles.current,
                    mixes: songMixesRef.current, film: lastFilm, take: bestTake }),
                  accept: restored => {
                    careerSaveFailed.current = false;
                    careerDataRef.current = restored.career;
                    setCareerData(restored.career);
                    savedCharts.current = restored.entries;
                    publishLibrary(null);
                    songMixesRef.current = restored.mixes;
                    setSongMixes(restored.mixes);
                    setHouseRiff(decodeRiff(restored.riff) ?? HOUSE_RIFF);
                    filmVersion.current++;
                    setLastFilm(restored.film);
                    setFilmWarning("");
                    setRacePick(undefined);
                    setDuel(undefined);
                    setRestoreVersion(v => v + 1);
                  },
                }}
                onRestore={incoming => {
                  const combined = mergeTour(readLatestCareer(), incoming);
                  if (new Blob([exportTour(combined)]).size > MAX_TOUR_BYTES) return false;
                  commitCareer(combined);
                  return true;
                }}
                concert={concert}
                lastFilm={lastFilm}
                filmWarning={filmWarning}
                onWatch={watchConcert}
                onConcert={openConcert}
                booking={booking}
                onBackstage={openBackstage}
                onHighlights={openHighlights}
                onBand={openBand}
                onLoadSong={loadTourSet}
                onClose={() => setCareerOpen(false)}
                onSelectVenue={(venueId) => commitCareer({ ...readLatestCareer(), selectedVenueId: venueId })}
              />
            </Suspense>
          </div>
        </>
      ) : null}

      {unlockedToast && !showingFinale ? (
        <div role="alert" className="pointer-events-none fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-2xl bg-elevated p-4 shadow-[0_0_0_1px_rgba(143,212,196,0.5)] border border-accent/40 animate-in slide-in-from-bottom-4 duration-300">
          <span className="text-3xl">{unlockedToast.icon}</span>
          <div>
            <div className="stage-label text-accent">ACHIEVEMENT UNLOCKED!</div>
            <strong className="text-sm font-bold text-fg">{unlockedToast.title}</strong>
            <p className="text-xs text-muted">{unlockedToast.description}</p>
          </div>
          <Button size="icon" variant="ghost" className="pointer-events-auto size-8 ml-2" aria-label="Close notification" onClick={() => setUnlockedToast(null)}>
            <X className="size-4" />
          </Button>
        </div>
      ) : null}

      {feelOpen ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 bg-bg/55"
            tabIndex={-1} aria-hidden="true"
            aria-label="Close the room"
            onClick={() => setFeelOpen(false)}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="room-title"
            className="feel-sheet fixed inset-y-0 right-0 z-50 flex w-[min(400px,92vw)] flex-col overflow-hidden bg-bg shadow-[0_0_0_1px_rgba(239,232,220,0.1)]"
          >
            <FeelPanel
              venueId={careerData.selectedVenueId}
              feel={feel}
              recent={bag.current?.renderer?.recentPlay}
              stability={bag.current?.renderer?.frameSummary}
              reduced={bag.current?.reduced ?? false}
              tapping={feelTap}
              live={{ bloom: hud.bloom, trauma: hud.trauma }}
              onChange={(next) => {
                setFeel(next);
                const b = bag.current;
                if (!b) return;
                b.feel = next;
                if (b.status !== "playing") {
                  b.energy = 0.28 + 0.55 * next.lights;
                  b.bloom = Math.max(b.bloom, 0.28 * next.bloom);
                }
              }}
              onPreview={previewFeel}
              onToggleTap={() => setFeelTap((v) => !v)}
              onClose={() => setFeelOpen(false)}
            />
          </div>
        </>
      ) : null}

      {toast ? (
        <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 top-20 z-50 rounded-xl bg-elevated px-4 py-3 text-[13px] text-fg shadow-[0_0_0_1px_rgba(143,212,196,0.35)] sm:inset-x-auto sm:bottom-5 sm:left-1/2 sm:top-auto sm:w-max sm:max-w-[min(640px,90vw)] sm:-translate-x-1/2">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
