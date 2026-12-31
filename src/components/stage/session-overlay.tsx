import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { Activity, ArrowLeft, ArrowRight, Cable, Check, Crosshair, Disc3, Eye, Film, Keyboard, Lock, Pause, Play, RotateCcw, Star, Trophy } from "lucide-react";
import type { Take } from "@/lib/midi-stage/performance-take";
import { Button } from "@/components/ui/button";
import { Gamepad2 } from "lucide-react";
import type { Difficulty, Instrument, Song } from "@/lib/midi-stage/types";
import { TIMING_CENTER_MS, type TimingSummary } from "@/lib/midi-stage/timing-summary";
import type { PracticeRecommendation } from "@/lib/midi-stage/practice-recommendation";
import { ENCORES, FINALE_ID, VENUES, getTourProgress, type CareerData, type TourResult } from "@/lib/midi-stage/career";
import { practiceRange } from "./practice-time";
import { practiceSections } from "@/lib/midi-stage/practice";
import { formatTime, noteName } from "@/lib/midi-stage/engine";
import { LIVE_ID } from "@/lib/midi-stage/house-encore";
import { ShowPoster } from "./show-poster";
import { showFinish, type Finish } from "@/lib/midi-stage/show-finish";
import { FinaleArt } from "./finale-art";
import { SoloReport } from "./solo-report";
import { RivalInvitation, RivalReady, RivalReport, type BookRival } from "./rival-show";
import { ChasePicker, ChaseReport, type ChaseOptions } from "./chase";
import type { ChaseResult } from "@/lib/midi-stage/live-set";
import type { Rival } from "@/lib/midi-stage/rivals";
import type { SoloReport as SoloSummary } from "@/lib/midi-stage/solo";
import { activeReturnShow, RETURN_SHOWS, type ReturnShow } from "@/lib/midi-stage/return-shows";
import { B_SIDE_SUBTITLES } from "@/lib/midi-stage/b-sides";
import { RecordSleeve } from "./return-shows";
import { PlatinumDownload } from "./platinum-download";
import { BackstageArt } from "./backstage-art";
import { BandReply } from "./band-portraits";
import type { TourSet } from "@/lib/midi-stage/tour-route";

export type PracticeContext = { id?: string; name: string; start: number; end: number; pass: number };

export type SessionResults = {
  chase?: ChaseResult;
  solo?: SoloSummary;
  take?: Take | null;
  takeSaved?: boolean;
  score: number;
  accuracy: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  extra: number;
  combo: number;
  tour?: TourResult;
  holdBreaks: number;
  holds: number;
  holdTargets: number;
  previousBest: number;
  newBest: boolean;
  bestSaved: boolean;
  demo: boolean;
  difficulty: Difficulty;
  speed: number;
  parts: { id: Instrument; label: string; timing: TimingSummary }[];
  practice?: PracticeContext;
  recommendation?: PracticeRecommendation | null;
};

function resultTitle(results: SessionResults, finish: Finish | undefined, career: CareerData) {
  const rival = results.tour?.rival;
  if (rival) return rival.won ? rival.signature ? "Signature win." : "You won the duel."
    : rival.score > rival.target ? "Score beaten. Try again." : rival.score === rival.target ? "Dead even." : "Rematch?";
  if (results.demo) return "Now make it yours.";
  if (results.practice) return "One passage stronger.";
  if (finish === "platinum") return "You went platinum.";
  if (finish === "tour") return "World tour complete.";
  if (results.tour?.returnShow?.earned) {
    return career.bSideSongIds?.length === RETURN_SHOWS.length ? "All five B-sides are yours." : "You unlocked a B-side.";
  }
  if (finish === "retry") return results.holdBreaks > 0 ? "Let the notes ring." : "One more take.";
  if (results.tour?.cleared) return "You owned the room.";
  if (results.newBest) return results.bestSaved ? "Your best set yet." : "Your set is complete.";
  return results.tour && results.tour.stars >= 4 ? "You found the pocket." : "One set further.";
}

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  chill: "Chill",
  standard: "Standard",
  expert: "Expert",
};

const TIMING_COPY: Record<TimingSummary["tendency"], { title: string; tip: string }> = {
  early: { title: "Mostly early", tip: "Let the gem reach the strike line before you press." },
  centered: { title: "Near the centre", tip: "Keep that pulse going on your next take." },
  late: { title: "Mostly late", tip: "Look a little farther up the highway so you can prepare the next press." },
  mixed: { title: "Mixed timing", tip: "Try the click and a slower tempo to find a steadier pulse." },
  insufficient: { title: "Not enough hits yet", tip: "Land a few more hits before reviewing your timing." },
};

const TIMING_BANDS = [
  { key: "early", label: "Early" },
  { key: "centered", label: "Near centre" },
  { key: "late", label: "Late" },
] as const;

function TimingDistribution({ label, timing }: { label: string; timing: TimingSummary }) {
  if (timing.count === 0) return null;
  return (
    <div className="session-timing-distribution" role="group" aria-label={`${label} timing distribution`}>
      {TIMING_BANDS.map((band) => (
        <label className={`session-timing-band session-timing-band--${band.key}`} key={band.key}>
          <span>{band.label}</span>
          <meter
            min={0}
            max={timing.count}
            value={timing[band.key]}
            aria-label={`${label} ${band.label.toLowerCase()} hits`}
            aria-valuetext={`${timing[band.key]} of ${timing.count} recent successful hits`}
          >
            {timing[band.key]} of {timing.count}
          </meter>
        </label>
      ))}
    </div>
  );
}

function RecentTiming({ parts, guitarMode = false, realGuitar = false }: Pick<SessionResults, "parts"> & { guitarMode?: boolean; realGuitar?: boolean }) {
  return (
    <section className="session-timing" aria-label="Recent hit timing">
      <h3><Activity size={18} aria-hidden="true" />Recent hit timing</h3>
      <p className="session-timing-description">
        Up to the last 200 successful hits per part. Near centre means within {TIMING_CENTER_MS} ms of the strike line.
      </p>
      <ul>
        {parts.map(({ id, label, timing }) => (
          <li className="session-timing-part" data-part={id} key={id}>
            <div className="session-timing-heading">
              <h4>{label}</h4>
              <strong>{TIMING_COPY[timing.tendency].title}</strong>
            </div>
            <TimingDistribution label={label} timing={timing} />
            <p className="session-timing-counts">
              {timing.count === 0
                ? "No successful hits to review."
                : `${timing.count} recent ${timing.count === 1 ? "hit" : "hits"} · ${timing.early} early · ${timing.centered} near centre · ${timing.late} late`}
            </p>
            <p className="session-timing-tip">{realGuitar && timing.tendency === "early"
              ? "Let the note reach the strike line before you pick or strum."
              : realGuitar && timing.tendency === "late"
                ? "Read the next string and fret early, then pick as the note reaches the line."
                : guitarMode && timing.tendency === "early"
              ? "Let the gem reach the strike line before you strum."
              : guitarMode && timing.tendency === "late"
                ? "Look farther up the highway and prepare the frets before your next strum."
                : TIMING_COPY[timing.tendency].tip}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

type SessionOverlayProps = {
  chase?: ChaseOptions;
  rival?: Rival;
  onBook: BookRival;
  onLeaveRival: () => void;
  mode: "ready" | "paused" | "results";
  songName: string;
  song?: Song;
  career: CareerData;
  booking: TourSet | null;
  onBackstage: (chapter: number) => void;
  onHighlights: () => void;
  onDifficulty: (difficulty: Difficulty) => void;
  calm: boolean;
  onBand: (id: Instrument) => void;
  activeVenueId: string;
  encoreUnavailable?: string;
  careerSaveFailed: boolean;
  onVisitVenue: (venueId: string) => void;
  onLoadSong: (songId: string, venueId: string) => void;
  nextSongName: string;
  busy: boolean;
  demo: boolean;
  rhythm?: boolean;
  guitarMode?: boolean;
  realGuitar?: boolean;
  /** A scored guitar part can also be one member of a mixed-instrument lineup. */
  scoredGuitar?: boolean;
  guitarTuning?: readonly number[];
  keysMidi?: "ready" | "unassigned";
  guitarMidiReady?: boolean;
  guitarConnecting?: boolean;
  onConnectGuitar?: () => void;
  practice?: PracticeContext;
  results?: SessionResults | null;
  bestTake?: Take | null;
  onWatch?: (take: Take) => void;
  controls: { label: string; keys: string[] }[];
  gamepad?: { layout: readonly string[]; part: string; labels: string[] };
  onStart: () => void;
  onDemo: () => void;
  onRestart: () => void;
  onNext: () => void;
  onQuickStart: () => void;
  onBack: () => void;
  onPractice?: () => void;
  /** Defer the pause handoff while a drawer or dialog owns keyboard focus. */
  allowPauseFocus?: boolean;
};

function TourProgress({
  career, careerSaveFailed, onVisitVenue, onLoadSong, booking, busy, tour, holdTargets,
}: Pick<SessionOverlayProps, "career" | "careerSaveFailed" | "onVisitVenue" | "onLoadSong" | "booking" | "busy"> & { tour: TourResult; holdTargets: number }) {
  const { totalStars, current, next, needed, cleared, complete } = getTourProgress(career);
  const visit = !cleared && current.id !== career.selectedVenueId;
  const reward = tour.encore?.earned && ENCORES.find((item) => item.venueId === tour.venueId);
  const goal = cleared && next
    ? `Earn ${needed} more ${needed === 1 ? "star" : "stars"} for ${next.name}.`
    : `Earn 3 stars at ${current.name}.`;
  const headline = tour.unlocked ? `${tour.unlocked.name} unlocked`
    : complete ? "Tour complete · Stadium Rockstar"
    : tour.cleared ? `${current.name} cleared`
    : goal;
  return (
    <section className="session-tour" aria-label="World Tour progress">
      <div className="session-tour-total">
        <span>World Tour</span>
        <span>{tour.gained > 0 && `+${tour.gained} · `}{totalStars} career {totalStars === 1 ? "star" : "stars"}</span>
      </div>
      <strong>{headline}</strong>
      {!tour.credited && <p>No tour credit for this set.</p>}
      {booking?.kind === "stars"
        ? <p>{tour.cleared && goal} Try {booking.title} to add stars to your total.</p>
        : visit && reward
        ? <p>Take your new song, {reward.title}, to {current.name}.</p>
        : tour.unlocked
        ? <p>Take the stage there for your next three-star show.</p>
        : !complete && (cleared
        ? <p>{tour.cleared && goal} Try another song or improve your best stars.</p>
        : <p>For 3 stars, reach 75% attack accuracy{holdTargets > 0 && " and finish 75% of holds"}.</p>)}
      {visit && <Button type="button" variant={reward ? "primary" : "secondary"}
        onClick={() => reward ? onLoadSong(reward.songId, current.id) : onVisitVenue(current.id)} disabled={busy}>
        Go to {current.name}<ArrowRight size={16} aria-hidden="true" />
      </Button>}
      {careerSaveFailed && <p role="status">Tour progress is available for this visit only.</p>}
    </section>
  );
}

function returnGoal(show: ReturnShow) {
  if (show.venueId === "world-arena") return "Earn 5 stars with 97% attacks and holds.";
  if (show.venueId === "amphitheater") return "Activate Overdrive at 30% charge with Shift + Enter and earn 3 stars.";
  return `${show.goal} Earn 3 stars in the same set.`;
}

function ReturnReport({ tour, career, onLoadSong, busy }: Pick<SessionOverlayProps,
  "career" | "onLoadSong" | "busy"> & { tour: TourResult }) {
  const show = RETURN_SHOWS.find(r => r.venueId === tour.venueId);
  const attempt = tour.returnShow;
  if (!show || (!attempt && !tour.cleared)) return null;
  const count = career.bSideSongIds?.length ?? 0;
  const earned = attempt?.earned;
  return (
    <section className="session-return" aria-label="Return show" data-earned={Boolean(earned)}>
      <div className="tour-record" data-earned={Boolean(earned)}>
        <div className="session-sleeve"><RecordSleeve venueId={show.venueId} /></div>
        <div>
          <span className="tour-label">{earned ? count === RETURN_SHOWS.length ? "Collection complete" : "B-side unlocked"
            : tour.cleared ? "Return show open" : "Return show"} · {count}/{RETURN_SHOWS.length}</span>
          <h4>{show.rewardTitle}</h4>
          <p>{earned ? `${attempt.detail} · Now in your setlist.`
            : attempt?.met ? `${attempt.detail}. Earn 3 stars in the same set to unlock this B-side.`
            : <>{attempt ? `${attempt.detail}. ` : `Come back for ${show.title}. `}{returnGoal(show)}</>}</p>
        </div>
      </div>
      {(earned || tour.cleared) && <Button type="button" variant={earned ? "primary" : "secondary"} disabled={busy}
        onClick={() => onLoadSong(earned ? show.rewardId : show.songId, show.venueId)}>
        {earned ? `Load ${show.rewardTitle}` : "Load return show"} <ArrowRight size={16} aria-hidden />
      </Button>}
    </section>
  );
}

function EncoreReport({ tour, career, onLoadSong, busy, song, encoreUnavailable }: Pick<SessionOverlayProps,
  "career" | "onLoadSong" | "busy" | "song" | "encoreUnavailable"> & { tour: TourResult }) {
  const index = ENCORES.findIndex((item) => item.venueId === tour.venueId);
  const track = ENCORES[index];
  if (!track) return null;
  const finale = track.songId === FINALE_ID && song?.id === FINALE_ID && !career.finaleCleared;
  if (!tour.encore && !tour.platinum && !finale) return null;
  const { current, cleared } = getTourProgress(career);
  const earned = tour.encore?.earned;
  const canLoad = earned && (cleared || current.id === career.selectedVenueId);
  return (
    <section className="session-encore" aria-label="Encore result" data-platinum={tour.platinum}>
      <div className="tour-record" data-earned={Boolean(earned || tour.platinum)} data-platinum={tour.platinum}>
        <div className="tour-vinyl" aria-hidden="true" style={{ "--label": VENUES[index]!.primaryColor } as CSSProperties}>
          {tour.platinum ? <Trophy /> : earned ? <Check /> : <Lock />}
        </div>
        <div>
          <span className="tour-label">{tour.platinum ? "Platinum record" : finale ? "Finale" : earned ? "Encore unlocked" : "Encore challenge"}</span>
          <h4>{track.title}</h4>
          <p>{tour.platinum ? `All five stages cleared · ${career.encoreSongIds.length}/5 encores collected`
            : finale ? "Earn 3 stars on this song at the stadium for platinum."
            : earned && track.songId === FINALE_ID ? "Play this finale here for 3 stars to earn a platinum record."
            : earned ? `${tour.encore?.detail} · Added to your setlist`
            : encoreUnavailable ? `${encoreUnavailable} Try First Rehearsal here.`
            : tour.encore?.met ? "Goal met. Earn 3 stars in the same set to unlock the song."
            : <>{tour.encore?.detail}. {track.goal} Earn 3 stars in the same set.</>}</p>
        </div>
      </div>
      {tour.platinum && <PlatinumDownload career={career} />}
      {canLoad && <Button type="button" onClick={() => onLoadSong(track.songId, track.venueId)} disabled={busy}>
        Load {track.title}<ArrowRight size={16} aria-hidden="true" />
      </Button>}
    </section>
  );
}

function practiceTip(results: SessionResults, rhythm: boolean, guitarMode: boolean, realGuitar: boolean) {
  if (realGuitar) {
    if (results.demo) return "Try the riff on your guitar. The lanes show strings; each number is a fret. Connect guitar MIDI when you want pitch scoring.";
    if (results.holdBreaks > 0) return "Let the sustained notes ring. MIDI note-off ends a hold, so check your device’s sustain tracking if tails cut short.";
    const hits = results.perfect + results.great + results.good;
    if (hits === 0 || results.miss > hits) return "Check your guitar MIDI connection, then slow the tempo. Prepare each string and fret before the note arrives.";
    if (results.extra > Math.max(3, hits / 4)) return "Mute the strings you are not playing and pick once per note. MIDI scores pitch; the string and fret labels guide your fingering.";
    if (results.miss > 0) return "Read the next fret number early and keep your picking hand on the pulse.";
    if (results.great + results.good > 0) return "Aim your pick or strum at the centre of the strike line. Try the click for a steady pulse.";
  }
  if (guitarMode) {
    if (results.demo) return "Your turn: hold every fret shown, then strum once as the gem reaches the strike line.";
    if (results.holdBreaks > 0) return "Keep the matching frets held until the full tail passes the strike line. A tail does not need another strum.";
    const hits = results.perfect + results.great + results.good;
    if (hits === 0 || results.miss > hits) return "Slow the tempo. Set all the lit frets before you strum; fret presses alone do not score.";
    if (results.extra > Math.max(3, hits / 4)) return "Strum once per gem. Set the frets first and leave space between strums.";
    if (results.miss > 0) return "Read the next fret shape early. Hold every lit fret, with no extras, before you strum.";
    if (results.great + results.good > 0) return "Keep the frets ready and aim your strum at the centre of the strike line. Try the click for a steady pulse.";
  }
  if (results.demo)
    return rhythm
      ? "Your turn: tap once as each gem reaches the strike line. Any MIDI note works."
      : "Your turn: follow one lane and press its key when a gem reaches the strike line.";
  if (!rhythm && results.holdBreaks > 0)
    return "Follow the whole tail. Keep each long note held until its tail passes the strike line.";
  const hits = results.perfect + results.great + results.good;
  if (hits === 0)
    return "Start with a slower tempo and aim to land one gem at a time.";
  if (results.miss > hits)
    return "Give yourself more time: lower the tempo below the stage and focus on one lane first.";
  if (results.extra > Math.max(3, hits / 4))
    return "Leave space between notes. Press once per gem; extra presses interrupt your streak.";
  if (results.miss > 0)
    return "Keep your eyes just above the strike line. Spot the next gem before the current one arrives.";
  if (results.great + results.good > 0)
    return "Aim for the centre of the strike line. Try the metronome to settle into a steady pulse.";
  if (results.parts.some((part) => part.timing.tendency !== "centered"))
    return "Every note earned Perfect. Keep this setup and use the timing notes above for your next take.";
  if (results.practice)
    return "Every note landed perfectly. Repeat to make it feel natural, or return to the full song.";
  return "Every note landed perfectly. Try the next song, or raise the difficulty for a fresh challenge.";
}

function PracticeSummary({ practice }: { practice: PracticeContext }) {
  return (
    <p className="session-practice-context">
      {practice.name} · {practiceRange(practice)} · Take {practice.pass}
    </p>
  );
}

function RecommendedPractice({
  recommendation,
  busy,
  onPractice,
}: {
  recommendation: PracticeRecommendation;
  busy: boolean;
  onPractice: () => void;
}) {
  const { section, notes, misses, brokenHolds } = recommendation;
  return (
    <section className="session-recommendation" aria-labelledby="session-recommendation-heading">
      <h3 id="session-recommendation-heading"><Crosshair size={18} aria-hidden="true" />A passage to work on</h3>
      <p className="session-recommendation-passage">
        <strong>{section.name}</strong>
        <span>{formatTime(section.start)}–{formatTime(section.end)}</span>
      </p>
      <p className="session-recommendation-counts">
        {misses} missed {misses === 1 ? "note" : "notes"} · {brokenHolds} broken {brokenHolds === 1 ? "hold" : "holds"} · {notes} {notes === 1 ? "note" : "notes"}
      </p>
      <p className="session-recommendation-description">
        Highest share of missed notes or broken holds among passages with enough notes.
      </p>
      <Button type="button" variant="secondary" onClick={onPractice} disabled={busy}>
        Practice this passage
        <ArrowRight size={16} aria-hidden="true" />
      </Button>
      <p className="session-recommendation-description">Opens practice with your current setup.</p>
    </section>
  );
}

function KeyGuide({ controls, rhythm, guitarMode, realGuitar, gamepad }: Pick<SessionOverlayProps, "controls" | "rhythm" | "guitarMode" | "realGuitar" | "gamepad">) {
  if (realGuitar) return null;
  if (gamepad && gamepad.labels.length) return (
    <div className="session-controls" aria-label="Gamepad controls">
      <div className="session-controls-heading"><Gamepad2 size={18} className="text-accent" aria-hidden /> Gamepad · {gamepad.part}</div>
      <div className="session-control-row">
        <span>{guitarMode ? "Hold frets" : "Left to right"}</span>
        <div className="session-keys">{gamepad.labels.map(label => <kbd key={label}>{label}</kbd>)}</div>
      </div>
      <p className="session-footnote">{guitarMode && "Strum with ↑ or ↓. "}{gamepad.layout[9]} starts or pauses. {gamepad.layout[8]} activates Overdrive.</p>
      <details className="mt-2">
        <summary className="text-sm text-muted">Keyboard controls</summary>
        <KeyGuide controls={controls} rhythm={rhythm} guitarMode={guitarMode} realGuitar={realGuitar} />
      </details>
    </div>
  );
  if (guitarMode) return (
    <div className="session-controls" aria-label="Your guitar controls">
      <div className="session-controls-heading"><Keyboard size={14} aria-hidden="true" /> Frets, then strum</div>
      <div className="session-control-row">
        <span>Hold frets</span>
        <div className="session-keys">{["Z", "X", "C", "V", "B"].map((key) => <kbd key={key}>{key}</kbd>)}</div>
      </div>
      <div className="session-control-row">
        <span>Strum</span>
        <div className="session-keys"><kbd>↓</kbd><kbd>↑</kbd><kbd>Space</kbd></div>
      </div>
      <p className="session-footnote">On touch, hold the fret buttons and tap a strum below.</p>
    </div>
  );
  if (!controls.length) return null;
  return (
    <div className="session-controls" aria-label="Your keyboard controls">
      <div className="session-controls-heading">
        <Keyboard size={14} aria-hidden="true" /> {rhythm ? "Your rhythm controls" : "Your keys, left to right"}
      </div>
      {controls.map((control, index) => (
        <div className="session-control-row" key={`${control.label}-${index}`}>
          <span>{control.label}</span>
          <div className="session-keys">
            {control.keys.map((key, keyIndex) => {
              // Keep shortcuts such as “A / SPACE” together ahead of the lane label.
              const divider = key.indexOf(" · ");
              return (
                <kbd key={`${key}-${keyIndex}`}>
                  {divider < 0 ? key : <>{key.slice(0, divider)}<span>{key.slice(divider)}</span></>}
                </kbd>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function SessionOverlay({
  chase,
  rival,
  onBook,
  onLeaveRival,
  song,
  career,
  booking,
  onBackstage,
  onHighlights,
  onDifficulty,
  calm,
  onBand,
  activeVenueId,
  encoreUnavailable,
  careerSaveFailed,
  onVisitVenue,
  onLoadSong,
  mode,
  songName,
  nextSongName,
  busy,
  demo,
  rhythm = false,
  guitarMode = false,
  realGuitar = false,
  scoredGuitar = false,
  guitarTuning = [40, 45, 50, 55, 59, 64],
  keysMidi,
  guitarMidiReady = false,
  guitarConnecting = false,
  onConnectGuitar,
  practice,
  results,
  bestTake,
  onWatch,
  controls,
  gamepad,
  onStart,
  onDemo,
  onRestart,
  onNext,
  onQuickStart,
  onBack,
  onPractice,
  allowPauseFocus = true,
}: SessionOverlayProps) {
  const venueId = results?.tour?.venueId ?? activeVenueId;
  const venue = VENUES.find((place) => place.id === venueId) ?? VENUES[0]!;
  const goal = getTourProgress(career);
  const challenge = ENCORES.find((track) => track.venueId === venue.id && !career.encoreSongIds.includes(track.songId));
  const returning = song && !practice ? activeReturnShow(career, venue.id, song.id) : undefined;
  const pressing = returning ?? (!practice && RETURN_SHOWS.find(r => r.rewardId === song?.id));
  const finale = venue.id === "world-arena" && song?.id === FINALE_ID && !practice;
  const sections = useMemo(() => song ? practiceSections(song) : [], [song]);
  const isResults = mode === "results" && results;
  const chaseReport = isResults && chase && !results.demo &&
    <ChaseReport result={results.chase} score={results.score} options={chase} busy={busy} />;
  const finish = isResults && !results.demo && !results.practice ? showFinish(results.tour) : undefined;
  const chapter = isResults && results.tour?.platinum ? VENUES.length
    : isResults && results.tour?.cleared ? VENUES.indexOf(venue) : null;
  const openingGig = song?.id === LIVE_ID && !practice && controls.length === 1 && controls[0]?.keys.length === 2;
  const gigInstructions = gamepad ? `Play ${gamepad.labels.join(" and ")} at the strike line. Hold long notes and listen for the guitar to answer.`
    : keysMidi === "ready"
    ? "Play E or G in any octave at the strike line. Hold long notes through the tail. Listen for the guitar to answer."
    : keysMidi === "unassigned"
      ? "Press A or S at the strike line and hold long notes. To play MIDI, choose a Keys input in Soundcheck."
      : "Press A or S at the strike line. Hold long notes through the tail. Listen for the guitar to play your riff back.";
  // Never round a near miss up to the next star threshold.
  const attackPercent = results && Math.floor(results.accuracy * 10) / 10;
  const passage = isResults ? results.practice ?? results.recommendation?.section : practice;
  const isPaused = mode === "paused";
  const needsGuitarMidi = (realGuitar || scoredGuitar) && !guitarMidiReady;
  const resultsVisible = Boolean(isResults);
  const runContext = results
    ? `${DIFFICULTY_LABELS[results.difficulty]} · ${Math.round(results.speed * 100)}% tempo · ${results.parts.map((part) => part.label).join(" + ")}`
    : "";
  const sessionHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousMode = useRef(mode);
  const pauseFocusHandled = useRef(false);

  useEffect(() => {
    const leavingResults = previousMode.current === "results" && mode === "ready";
    previousMode.current = mode;
    if (!resultsVisible && !leavingResults) return;
    const heading = sessionHeadingRef.current;
    heading?.focus({ preventScroll: true });
    heading?.closest(".session-panel")?.scrollIntoView({ block: "start", behavior: "auto" });
    // Announce completed sets and the ready screen after leaving results.
    // HUD refreshes must not move focus away from the player's next action.
  }, [resultsVisible, mode]);

  useEffect(() => {
    if (mode !== "paused") {
      pauseFocusHandled.current = false;
      return;
    }
    if (!allowPauseFocus || pauseFocusHandled.current) return;
    const heading = sessionHeadingRef.current;
    if (!heading) return;
    pauseFocusHandled.current = true;
    heading.focus({ preventScroll: true });
    heading.closest(".session-panel")?.scrollIntoView({ block: "start", behavior: "auto" });
    // Handle a pause once, including after a drawer closes. HUD refreshes and
    // later drawer visits must leave the player's chosen control focused.
  }, [mode, allowPauseFocus]);

  return (
    <div className="session-overlay" data-session-overlay={mode}>
      <section
        className={`session-panel session-panel--${mode}`}
        data-finish={finish}
        data-calm={calm || undefined}
        aria-labelledby="session-heading"
        aria-busy={busy}
      >
        <div className="session-ticket">
          {chapter === null ? <ShowPoster venueId={venue.id} song={song} /> : (
            <button type="button" className="session-backstage" disabled={busy} onClick={() => onBackstage(chapter)}>
              <BackstageArt chapter={chapter} />
              <span>Go backstage <ArrowRight size={16} aria-hidden /></span>
            </button>
          )}
          <div className="session-ticket-info">
            <span className="session-ticket-label stage-label">{venue.name}</span>
            <p className="session-song">{songName}</p>
            {sections.length > 1 ? (
              <div className="session-ticket-ribbon" aria-hidden="true">
                {sections.map((section) => (
                  <i key={section.id} data-marked={passage && section.end > passage.start && section.start < passage.end} style={{ flexGrow: section.end - section.start }} />
                ))}
              </div>
            ) : null}
            {isResults && passage ? <span className="session-ticket-passage">
              {results.practice ? "Practice" : "Try again"} · {passage.name} · {practiceRange(passage)}
            </span> : null}
          </div>
          {isResults ? (
            <dl className="session-headline-stats">
              <div><dt>Attack accuracy</dt><dd>{attackPercent}<small>%</small></dd></div>
              {results.holdTargets > 0
                ? <div><dt>Holds completed</dt><dd>{results.holds}<small> / {results.holdTargets}</small></dd></div>
                : <div><dt>Best streak</dt><dd>{results.combo}<small> notes</small></dd></div>}
            </dl>
          ) : null}
        </div>
        {isResults ? (
          <>
            <div className={finish ? "finish-banner" : "contents"}>
              {finish && <FinaleArt finish={finish} venueId={venue.id} />}
              <div className="session-eyebrow stage-label">
                {results.practice ? "PRACTICE COMPLETE" : "SET COMPLETE"}{results.demo ? " · AUTOPLAY" : ""}
              </div>
              <h2 ref={sessionHeadingRef} id="session-heading" className="stage-panel-title" tabIndex={-1} aria-describedby="session-result-summary">
                {resultTitle(results, finish, career)}
              </h2>
              {(finish === "tour" || finish === "platinum") && goal.complete &&
                <button type="button" className="finish-watch" disabled={busy} onClick={onHighlights}>
                  <Film size={17} aria-hidden /> Watch tour highlights
                </button>}
            </div>
            <p id="session-result-summary" className="sr-only">
              {songName}. {results.demo ? "Autoplay score" : results.practice ? "Practice score" : "Your score"} {results.score.toLocaleString()}.
              {" "}Attack accuracy {attackPercent} percent.
              {results.solo && ` ${results.solo.wins} of ${results.solo.attempts} solos landed. ${results.solo.points} bonus points included.`}
              {results.holdTargets > 0 && ` ${results.holds} of ${results.holdTargets} holds completed.`}
              {results.tour?.unlocked && ` ${results.tour.unlocked.name} unlocked.`}
              {chapter !== null && " New Backstage chapter unlocked."}
              {results.tour?.encore?.earned && ` Encore unlocked. ${ENCORES.find((track) => track.venueId === venue.id)?.title} is in your setlist.`}
              {results.tour?.returnShow?.earned && ` ${RETURN_SHOWS.find(r => r.venueId === venue.id)?.rewardTitle} is in your setlist.`}
              {" "}{runContext}.
              {results.practice ? ` ${results.practice.name}, take ${results.practice.pass}. Practice score not saved.` : ""}
              {!results.practice && results.newBest && !results.bestSaved ? " Could not save your personal best on this device. Your score is still shown here." : ""}
            </p>
            <p className="session-run-context">{runContext}</p>
            {results.practice ? <PracticeSummary practice={results.practice} /> : null}

            <div className="session-results-grid">
              <div className="session-results-summary">
                <div className="session-score-block">
                  <span className="session-score-label stage-label">
                    {results.demo ? "Autoplay score" : results.practice ? "Practice score" : "Your score"}
                  </span>
                  <strong className="session-score">{results.score.toLocaleString()}</strong>
                  {results.tour && <div
                    className="session-stars"
                    role="img"
                    aria-label={`${results.tour.stars} out of 5 stars`}
                  >
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star
                        key={index}
                        size={18}
                        className={index < results.tour!.stars ? "is-earned" : ""}
                        aria-hidden="true"
                      />
                    ))}
                  </div>}
                  {results.demo ? (
                    <span className="session-save-note">{realGuitar ? "PLAY ALONG · UNSCORED" : "AUTOPLAY · NOT SAVED"}</span>
                  ) : results.practice ? (
                    <span className="session-save-note">PRACTICE · NOT SAVED</span>
                  ) : results.newBest && !results.bestSaved ? (
                    <>
                      <span className="session-save-note">Score not saved</span>
                      <span className="session-save-note">
                        Could not save your personal best on this device. Your score is still shown here.
                      </span>
                    </>
                  ) : results.newBest ? (
                    <span className="session-personal-best">
                      <Trophy size={14} aria-hidden="true" /> New personal best
                      {results.previousBest > 0
                        ? ` · +${(results.score - results.previousBest).toLocaleString()}`
                        : ""}
                    </span>
                  ) : results.previousBest > 0 ? (
                    <span className="session-save-note">
                      Personal best {results.previousBest.toLocaleString()}
                    </span>
                  ) : null}
                </div>

                <div className="session-actions">
                  <Button type="button" onClick={realGuitar && results.demo ? onDemo : needsGuitarMidi ? onConnectGuitar : onRestart} disabled={busy || guitarConnecting} data-session-primary>
                    {needsGuitarMidi && !(realGuitar && results.demo)
                      ? <Cable size={16} aria-hidden="true" />
                      : <RotateCcw size={16} aria-hidden="true" />}
                    {busy ? "Preparing…" : realGuitar && results.demo ? "Play along again" : needsGuitarMidi ? "Connect guitar MIDI" : "Play again"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={onNext}
                    disabled={busy}
                    title={nextSongName ? `Play ${nextSongName}` : undefined}
                  >
                    Next song
                    <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                </div>
                {nextSongName ? <p className="session-next-song">Up next: {nextSongName}</p> : null}
                {results.tour && <TourProgress
                  tour={results.tour}
                  booking={booking}
                  holdTargets={results.holdTargets}
                  career={career}
                  careerSaveFailed={careerSaveFailed}
                  onVisitVenue={onVisitVenue}
                  onLoadSong={onLoadSong}
                  busy={busy}
                />}
                <dl className="session-judgements" aria-label="Note breakdown">
                  <div>
                    <dt>Perfect</dt>
                    <dd>{results.perfect}</dd>
                  </div>
                  <div>
                    <dt>Great</dt>
                    <dd>{results.great}</dd>
                  </div>
                  <div>
                    <dt>Good</dt>
                    <dd>{results.good}</dd>
                  </div>
                  <div>
                    <dt>Missed</dt>
                    <dd>{results.miss}</dd>
                  </div>
                </dl>
                <p className="session-detail-stats">
                  {results.extra} extra {realGuitar ? results.extra === 1 ? "note" : "notes" : guitarMode ? results.extra === 1 ? "strum" : "strums" : results.extra === 1 ? "press" : "presses"}
                  {!rhythm && results.holdTargets > 0
                    ? ` · ${results.holdBreaks} broken holds · Best streak ${results.combo}`
                    : ""}
                </p>
              </div>
              <div className="session-results-review">
                {!results.recommendation && chaseReport}
                {results.tour?.rival && <RivalReport result={results.tour.rival} onBook={onBook} busy={busy} />}
                {results.tour?.invitations?.map(id => <RivalInvitation key={id} id={id} onBook={onBook} busy={busy} />)}
                {results.solo && <SoloReport report={results.solo} onDifficulty={onDifficulty} busy={busy} />}
                {results.tour && <ReturnReport tour={results.tour} career={career} busy={busy} onLoadSong={onLoadSong} />}
                {!results.demo && !results.practice && results.recommendation && onPractice ? (
                  <RecommendedPractice recommendation={results.recommendation} busy={busy} onPractice={onPractice} />
                ) : null}
                {/* Keep the recommended passage ahead of the rematch in keyboard order. */}
                {results.recommendation && chaseReport}
                {results.take && onWatch && <div className="session-film">
                  <Button variant="secondary" type="button" disabled={busy} onClick={() => onWatch(results.take!)}>
                    <Film size={17} aria-hidden="true" />Watch performance
                  </Button>
                  {bestTake && bestTake !== results.take &&
                    <Button variant="ghost" size="sm" type="button" disabled={busy} onClick={() => onWatch(bestTake)}>Watch best take</Button>}
                  {results.take.ovations?.length ? <span className="session-footnote">
                    The crowd joined in at {formatTime(results.take.ovations[0]!.beats[0]! / results.speed)}.
                  </span> : null}
                  <span role="status">{results.takeSaved ? "Best take saved on this device."
                    : results.takeSaved === false || !results.bestSaved ? "Replay available here until you leave these results."
                    : bestTake === results.take ? "Saving your best take…" : "Watch this take before leaving the results."}</span>
                </div>}
                {results.take === null && !results.demo && !results.practice && results.score > 0 &&
                  <p className="session-footnote">This take exceeded the replay limit. Your score still counts.</p>}
                {results.tour && <EncoreReport tour={results.tour} career={career} song={song} busy={busy}
                  encoreUnavailable={encoreUnavailable} onLoadSong={onLoadSong} />}
                {results.tour && <BandReply results={results} band={career.band} onBand={onBand} busy={busy} />}
                {!results.demo ? <RecentTiming parts={results.parts} guitarMode={guitarMode} realGuitar={realGuitar} /> : null}
                <div className="session-practice-tip">
                  <span className="stage-label">{results.demo ? "STEP INTO THE SPOTLIGHT" : results.practice ? "FOR YOUR NEXT TAKE" : "FOR YOUR NEXT SET"}</span>
                  <p>{practiceTip(results, rhythm, guitarMode, realGuitar)}</p>
                </div>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={onBack}
              disabled={busy}
              className="session-back"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              {results.practice ? "Back to full song" : "Back to house"}
            </Button>
          </>
        ) : isPaused ? (
          <>
            <div className="session-eyebrow stage-label" id="session-pause-status">
              <Pause size={14} aria-hidden="true" /> {practice ? "PRACTICE PAUSED" : "SET PAUSED"}{demo ? " · AUTOPLAY" : ""}
            </div>
            <h2 ref={sessionHeadingRef} id="session-heading" className="stage-panel-title" tabIndex={-1} aria-describedby="session-pause-status session-pause-description">Take a breath.</h2>
            {practice ? <PracticeSummary practice={practice} /> : null}
            <p className="session-description" id="session-pause-description">
              {career.selectedVenueId !== venue.id && `This set stays at ${venue.name}. Your new venue starts with the next set. `}
              {realGuitar
                ? "Your place is saved. Read the next string and fret before you resume. MIDI note-off ends a sustained hold."
                : guitarMode
                ? "Your place is saved. Resume when you’re ready, with the matching frets held before your next strum."
                : "Your place is saved. Pick up the groove when you’re ready."}
            </p>
            <KeyGuide controls={controls} gamepad={gamepad} rhythm={rhythm} guitarMode={guitarMode} realGuitar={realGuitar} />
            {scoredGuitar && !realGuitar ? <p className="session-footnote">Guitar uses the shown strings and frets and needs guitar MIDI for scoring. Assign each instrument's MIDI input in Soundcheck, or turn guitar off to play the other parts with keys.</p> : null}
            <div className="session-actions">
              <Button type="button" onClick={needsGuitarMidi && !demo ? onConnectGuitar : onStart} disabled={busy || guitarConnecting} data-session-primary>
                {needsGuitarMidi && !demo ? <Cable size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                {busy ? "Preparing…" : needsGuitarMidi && !demo ? "Connect guitar MIDI" : "Resume set"}
                {(!needsGuitarMidi || demo) && <kbd aria-hidden="true">ENTER</kbd>}
              </Button>
              <Button type="button" variant="secondary" onClick={needsGuitarMidi ? onConnectGuitar : onRestart} disabled={busy || guitarConnecting}>
                {needsGuitarMidi ? <Cable size={16} aria-hidden="true" /> : <RotateCcw size={16} aria-hidden="true" />}
                {needsGuitarMidi ? "Set up pitch scoring" : "Restart set"}
              </Button>
            </div>
            <p className="session-footnote">
              {practice
                ? "Resume keeps this take. Restart begins the section again with a count-in and a fresh score. Practice scores aren’t saved."
                : "Resume keeps your score. Restart begins a fresh set."}
            </p>
          </>
        ) : (
          <>
            {rival ? <RivalReady rival={rival} heading={sessionHeadingRef} /> : pressing ? <div className="session-pressing" data-return-show={returning ? "challenge" : "collected"}>
              <div className="session-sleeve"><RecordSleeve venueId={pressing.venueId} /></div>
              <div>
                <div className="tour-label">{returning ? "Return show · Play for a B-side" : "World Tour · B-side"}</div>
                <h2 ref={sessionHeadingRef} id="session-heading" className="stage-panel-title" tabIndex={-1}>
                  {returning ? `Unlock ${returning.rewardTitle}` : "Spin the B-side."}
                </h2>
                <p>{returning ? returnGoal(returning) : B_SIDE_SUBTITLES[pressing.rewardId]}</p>
              </div>
            </div> : <>
              <div className="session-eyebrow stage-label">{practice ? "SECTION PRACTICE" : openingGig ? "HOUSE LIGHTS · SIDE B" : finale ? "WORLD TOUR · FINALE" : career.encoreSongIds.includes(song?.id ?? "") ? "WORLD TOUR · ENCORE" : "YOUR NEXT SESSION"}</div>
              <h2 ref={sessionHeadingRef} id="session-heading" className="stage-panel-title" tabIndex={-1}>{openingGig ? "Play the hook." : finale ? "One last song." : "Take the stage."}</h2>
              {practice ? <PracticeSummary practice={practice} /> : null}
              <p className="session-description">
                {realGuitar
                  ? "Six lanes, six strings. Play the fret number as it crosses the strike line; 0 means an open string. Let long notes ring."
                  : guitarMode
                  ? "Hold every fret in the gem, then strum as it crosses the strike line. Frets choose the shape; only a strum scores. Keep holding through long tails."
                  : rhythm && gamepad
                  ? `Tap ${gamepad.labels[0]} once as each gem crosses the strike line. No holds needed.`
                  : rhythm
                  ? "Tap once per gem as it crosses the strike line. Use your mapped key, tap the HIT pad, or play any MIDI note. No holds needed."
                  : openingGig
                  ? gigInstructions
                  : gamepad
                  ? "Press the button shown under each lane as the gem crosses the strike line. Hold long notes to the end."
                  : "Hit each gem as it crosses the strike line. Hold long notes to the end. You can use keys, MIDI, or tap the lanes."}
              </p>
            </>}
            <KeyGuide controls={controls} gamepad={gamepad} rhythm={rhythm} guitarMode={guitarMode} realGuitar={realGuitar} />
            {scoredGuitar && !realGuitar ? <p className="session-footnote">Guitar needs a separate MIDI assignment in Soundcheck for pitch scoring. Turn guitar off to play the other parts with keys, or watch the whole band without scoring.</p> : null}
            {chase && !openingGig && <ChasePicker options={chase} busy={busy} />}
            <div className="session-actions">
              <Button type="button" onClick={needsGuitarMidi ? onConnectGuitar : onStart} disabled={busy || guitarConnecting} data-session-primary>
                {needsGuitarMidi ? <Cable size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                {busy ? "Preparing…" : guitarConnecting ? "Connecting…" : needsGuitarMidi ? "Connect guitar MIDI" : "Start set"}
                {!needsGuitarMidi ? <kbd>ENTER</kbd> : null}
              </Button>
              {rival ? <Button type="button" variant="secondary" onClick={onLeaveRival} disabled={busy}>Leave duel</Button>
                : <Button type="button" variant="secondary" onClick={onDemo} disabled={busy}>
                <Eye size={16} aria-hidden="true" />
                {realGuitar ? "Play along" : "Watch the house"}
              </Button>}
            </div>
            {!practice && bestTake && onWatch && <Button type="button" variant="ghost" disabled={busy}
              onClick={() => onWatch(bestTake)} aria-label="Watch best take">
              <Film size={16} aria-hidden="true" />Watch best take
              <span className="font-mono text-xs text-accent">{bestTake.score.toLocaleString()}</span>
            </Button>}
            {!practice && !returning && (challenge || finale) && <div className="session-encore-goal">
              <Disc3 aria-hidden="true" size={20} />
              <div>
                <strong>{finale ? career.finaleCleared ? "Platinum record earned" : "Play for platinum" : `Unlock ${challenge?.title}`}</strong>
                <p>{finale ? career.finaleCleared ? "Return for another stadium encore." : "Earn 3 stars on Last Light at the stadium."
                  : encoreUnavailable ?? `${challenge?.goal} Earn 3 stars in the same set.`}</p>
                {challenge && encoreUnavailable && <Button type="button" variant="secondary" size="sm"
                  onClick={() => onLoadSong("first-rehearsal", venueId)} disabled={busy}>Load First Rehearsal</Button>}
              </div>
            </div>}
            <div className="session-first-time">
              <span>{guitarMode || realGuitar ? "Warm up on keys instead?" : "First time on stage?"}</span>
              <Button type="button" variant="ghost" onClick={onQuickStart} disabled={busy}>
                Try beginner rehearsal
                <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </div>
            <p className="session-footnote">
              {realGuitar
                ? `${guitarTuning.every((pitch, i) => pitch === [40, 45, 50, 55, 59, 64][i]) ? "Standard tuning · E A D G B E." : `Tuning · ${guitarTuning.map(noteName).join(" ")}.`} Play along runs the guide without scoring. A guitar MIDI device enables pitch scoring; a regular guitar cable does not send MIDI. String choice is not verified.`
                : practice
                ? "Start with a count-in. Repeat section gives you a fresh score on every take. Practice scores aren’t saved."
                : guitarMode
                  ? "Arcade guitar · keyboard / touch. Choose another song to play MIDI."
                  : returning ? challenge ? `Also available · ${challenge.title}. ${challenge.goal}` : "Collect all five B-sides in World Tour → Return shows."
                  : goal.complete ? "World Tour complete. Play any unlocked venue."
                  : goal.cleared ? `World Tour · Earn ${goal.needed} more ${goal.needed === 1 ? "star" : "stars"} from song bests.`
                  : goal.current.id !== venue.id ? `World Tour · Play your next gig at ${goal.current.name}.`
                  : "World Tour · Earn 3 stars here with 75% attack accuracy and 75% of any holds."}
              {practice && guitarMode ? " Arcade guitar uses keyboard or touch. Choose another song to play MIDI." : null}
              {practice && realGuitar ? " Each repeat starts a fresh take. Practice scores aren’t saved." : null}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
