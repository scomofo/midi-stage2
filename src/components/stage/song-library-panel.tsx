import type { GuitarCandidateDecisions, ShortChordCandidate } from "@/lib/midi-stage/guitar-short-chord-audit";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  Drum,
  Guitar,
  MicVocal,
  Piano,
  Check,
  FileMusic,
  LoaderCircle,
  Music2,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImportHighway } from "./import-highway";
import { GuitarImportReview } from "./guitar-import-review";
import { AudioStemImport } from "./audio-stem-import";
import { FullBandStemImport } from "./full-band-stem-import";
import type { FullBandStemFiles } from "@/lib/midi-stage/multi-stem-import";
import type { SharedChart } from "@/lib/midi-stage/chart-format";
import { isReviewableDrumDraft } from "@/lib/midi-stage/drum-chart-review";
import { isReviewableKeyboardDraft } from "@/lib/midi-stage/keyboard-draft";
import { isReviewableGuitarDraft } from "@/lib/midi-stage/guitar-draft";
import { isReviewableBassDraft } from "@/lib/midi-stage/bass-draft";
import type { AudioImportMode } from "@/lib/midi-stage/audio-file-types";
import { importWorkflowState } from "@/lib/midi-stage/import-workflow";
import { scoreChartQuality } from "@/lib/midi-stage/chart-quality";
import { formatTime } from "@/lib/midi-stage/engine";
import { LABELS } from "@/lib/midi-stage/songs";
import { INSTRUMENTS, type Instrument, type Player } from "@/lib/midi-stage/types";
import { cn } from "@/lib/utils";

// Opening the game or browsing songs doesn't need the transcription editors.
// Keep the dialog, file controls and preview mounted while an editor loads.
const AudioDraftStudio = lazy(async () => ({ default: (await import("./audio-draft-studio")).AudioDraftStudio }));
const RhythmReview = lazy(async () => ({ default: (await import("./rhythm-review")).RhythmReview }));
const FullBandDraftReview = lazy(async () => ({ default: (await import("./full-band-draft-review")).FullBandDraftReview }));

const audioChoices = [
  { mode: "rhythm", label: "Rhythm", Icon: AudioLines },
  { mode: "drums", label: "Drums (draft)", Icon: Drum },
  { mode: "keys", label: "Keys (draft)", Icon: Piano },
  { mode: "guitar", label: "Guitar (draft)", Icon: Guitar },
  { mode: "bass", label: "Bass (draft)", Icon: Music2 },
  { mode: "vocals", label: "Vocals (phrases)", Icon: MicVocal },
] as const;

type SongLibraryPanelProps = {
  players: Player[];
  speed: number;
  candidate: {
    kind?: "audio" | "midi" | "chart" | "musicxml";
    chart?: SharedChart;
    audioFile?: File;
    buffer?: AudioBuffer;
    guitarCandidates?: ShortChordCandidate[];
    guitarReviewDecisions?: GuitarCandidateDecisions;
    stemName?: string;
    name: string;
    fileName: string;
    bpm: number;
    duration: number;
    counts: Record<Instrument, number>;
    warnings: string[];
  } | null;
  reading: boolean;
  readingLabel?: string;
  readingProgress?: number;
  onCancel: () => void;
  saving?: boolean;
  error: string | null;
  libraryWarning: string | null;
  songs: { id: string; name: string; fileName: string }[];
  onFile: (file: File) => void;
  onAdd: (solo?: Instrument) => void;
  onClose: () => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  reviewKey?: number;
  reviewPending?: boolean;
  onReviewPending?: (pending: boolean) => void;
  onReviewApply?: (chart: SharedChart, decisions?: GuitarCandidateDecisions) => void;
  audioMode?: AudioImportMode;
  onAudioMode?: (mode: AudioImportMode) => void;
  onStemFiles?: (original: File, stem: File) => void;
  onFullBandStems?: (original: File, stems: FullBandStemFiles) => void;
};

export function SongLibraryPanel({
  players,
  speed,
  candidate,
  reading,
  readingLabel = "Reading your song…",
  readingProgress,
  onCancel,
  saving = false,
  error,
  libraryWarning,
  songs,
  onFile,
  onAdd,
  onClose,
  onSelect,
  onRemove,
  reviewKey,
  reviewPending = false,
  onReviewPending,
  onReviewApply,
  audioMode = "rhythm",
  onAudioMode,
  onStemFiles,
  onFullBandStems,
}: SongLibraryPanelProps) {
  const [dragging, setDragging] = useState(false);
  const [choice, setChoice] = useState<{ key?: number; part?: Instrument }>({});
  const [expanded, setExpanded] = useState<number>();
  const [rhythm, setRhythm] = useState<{ key?: number; original: SharedChart; start: number | null }>();
  const [fileNotice, setFileNotice] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const removeTrigger = useRef<HTMLButtonElement | null>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const savedHeading = useRef<HTMLHeadingElement>(null);
  const removedIndex = useRef<number | null>(null);
  const dragDepth = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const returnToFile = useRef(false);
  const previewRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const previewTitleRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const busy = reading || saving;
  const previewReady = candidate !== null && !reading;
  const candidateName = candidate?.name;
  const candidateFileName = candidate?.fileName;
  const notice = fileNotice || error;
  const drumDraft = isReviewableDrumDraft(candidate?.chart);
  const keysDraft = isReviewableKeyboardDraft(candidate?.chart);
  const bassDraft = isReviewableBassDraft(candidate?.chart);
  const audioDraft = drumDraft || keysDraft || bassDraft;
  const fullBandDraft = candidate?.chart?.origin === "audio-full-band-draft";
  const guitarDraft = isReviewableGuitarDraft(candidate?.chart);
  const vocalDraft = candidate?.chart?.origin === "audio-vocals-rhythm";
  const rhythmDraft = candidate?.kind === "audio" && candidate.chart?.origin === "audio-rhythm" &&
    candidate.chart.matching === "rhythm" && candidate.buffer && onReviewApply && onReviewPending
    ? { chart: candidate.chart, buffer: candidate.buffer, apply: onReviewApply, pending: onReviewPending } : null;
  const editingRhythm = Boolean(rhythmDraft && rhythm && rhythm.key === reviewKey && rhythm.start !== null);
  const estimatedDraft = audioDraft || fullBandDraft || guitarDraft || bassDraft;
  const quality = candidate?.chart ? scoreChartQuality(candidate.chart) : null;
  const reviewRequired = Boolean(candidate?.chart?.guitarMode === "strings" || audioDraft || fullBandDraft);
  const solo = choice.key === reviewKey && choice.part && candidate?.counts[choice.part] ? choice.part : undefined;
  const add = <Button type="button" className="mt-4 w-full" disabled={busy || reviewPending}
    aria-busy={saving} onClick={() => onAdd(solo)}>
    {saving ? "Saving song…" : "Add to setlist"} <ArrowRight className="size-4" aria-hidden="true" />
  </Button>;
  const workflow = importWorkflowState({
    mode: audioMode,
    reading,
    hasCandidate: Boolean(candidate),
    reviewRequired: reviewRequired || editingRhythm,
    reviewPending,
  });

  useEffect(() => {
    if (!previewReady || editingRhythm) return;
    previewTitleRef.current?.focus({ preventScroll: true });
    const viewport = scrollRef.current, preview = previewRef.current;
    if (viewport && preview) viewport.scrollTop += preview.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    // Restore focus on return from editing. Ignore unrelated HUD refreshes.
  }, [previewReady, candidateName, candidateFileName, editingRhythm]);

  useEffect(() => {
    if (!notice) return;
    errorRef.current?.focus({ preventScroll: true });
    const viewport = scrollRef.current, error = errorRef.current;
    if (viewport && error) viewport.scrollTop += error.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
  }, [notice]);

  useEffect(() => {
    if (!reading && returnToFile.current) {
      returnToFile.current = false;
      fileRef.current?.focus();
    }
  }, [reading]);

  useEffect(() => {
    if (removing) keepButton.current?.focus();
  }, [removing]);

  useEffect(() => {
    const index = removedIndex.current;
    if (busy || index === null) return;
    removedIndex.current = null;
    const songs = scrollRef.current?.querySelectorAll<HTMLButtonElement>("[data-saved-track]");
    const target = songs?.[index] ?? songs?.[index - 1] ?? savedHeading.current;
    target?.focus();
  }, [busy, removing]);

  function keepSong() {
    setRemoving(null);
    removeTrigger.current?.focus();
  }

  function chooseFile(files: FileList | null) {
    if (busy || !files?.length) return;
    if (files.length > 1) {
      setFileNotice("Choose one song file at a time.");
      return;
    }
    setFileNotice("");
    onFile(files[0]);
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <div className="stage-label text-accent">IMPORT SONGS</div>
          <h2
            id="song-library-title"
            className="stage-panel-title mt-1"
          >
            Your songs
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Drop in a song to build a playable note highway. Your files stay in this browser.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0"
          aria-label="Close song library"
          aria-keyshortcuts="Escape"
          onClick={onClose}
        >
          <X className="size-5" aria-hidden="true" />
        </Button>
      </div>

      <div ref={scrollRef} className="flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <nav aria-label="Song import progress" className="rounded-sm border border-border bg-surface px-3 py-3">
          <ol className="grid grid-cols-[1fr_1.3fr_1fr_1fr_1fr] gap-1">
            {workflow.steps.map((step, index) => {
              const current = step.id === workflow.current;
              return <li key={step.id} aria-current={current ? "step" : undefined} className={cn(
                "min-w-0 rounded-sm py-1.5 text-center text-label font-semibold",
                current ? "bg-accent/15 text-accent" : step.done ? "text-fg" : "text-muted",
              )}>
                <span className="block font-mono text-label">{index + 1}</span>
                <span className="block truncate">{step.label}</span>
              </li>;
            })}
          </ol>
        </nav>
        <div>
          {onAudioMode ? <fieldset disabled={busy} className="mb-4 space-y-2">
            <legend className="mb-2 text-base font-semibold">Choose a highway for audio files</legend>
            <div className="grid grid-cols-2 gap-2">
              {audioChoices.map(({ mode, label, Icon }) => (
                <Button type="button" key={mode} className="justify-start px-3"
                  variant={audioMode === mode ? "primary" : "secondary"}
                  aria-pressed={audioMode === mode} disabled={busy} onClick={() => onAudioMode(mode)}>
                  <Icon size={17} aria-hidden="true" /> {label}
                </Button>
              ))}
            </div>
            <p className="text-meta leading-relaxed text-muted">{audioMode === "keys"
              ? "Estimate keyboard pitches, chords and holds locally, then review each note. A clean piano/keyboard stem works best. Longer recordings can take several minutes. Changing mode rebuilds the preview."
              : audioMode === "guitar"
              ? "Estimate guitar pitches and holds locally, suggest playable strings/frets, then correct the six-string draft. A clean isolated guitar stem works best; inferred fingering is only a starting point."
              : audioMode === "bass"
              ? "Estimate bass pitches and holds locally from an isolated bass stem. Full MIDI pitches are preserved; physical bass fingering is not inferred."
              : audioMode === "vocals"
              ? "Experimental phrase lane from an isolated vocal stem. It follows sung phrase timing only—no lyric alignment or karaoke pitch scoring yet."
              : audioMode === "drums"
              ? "Estimate kick, snare and hi-hat from a recording, then review each hit. A drum-only track works best. Changing mode rebuilds the audio preview."
              : "Tap along in one lane. Listen to the detected hits and adjust them before playing. MIDI files use their own instrument parts."}</p>
          </fieldset> : null}
          {onFullBandStems ? <div className="mb-4"><FullBandStemImport disabled={busy} onImport={onFullBandStems} /></div> : null}
          {audioMode !== "rhythm" && onStemFiles ? <div className="mb-4"><AudioStemImport key={audioMode} instrument={audioMode} disabled={busy} onImport={onStemFiles} /></div> : null}
          <label
            className={cn(
              "flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-sm border border-dashed px-4 py-5 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-3 focus-within:outline-accent",
              dragging
                ? "border-accent bg-accent/10 text-accent"
                : "border-border-strong bg-surface text-fg hover:border-accent",
              busy && "cursor-wait opacity-60",
            )}
            onDragEnter={(event) => {
              event.preventDefault();
              dragDepth.current += 1;
              if (!busy) setDragging(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = busy ? "none" : "copy";
            }}
            onDragLeave={(event) => {
              event.preventDefault();
              dragDepth.current = Math.max(0, dragDepth.current - 1);
              if (!dragDepth.current) setDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              dragDepth.current = 0;
              setDragging(false);
              chooseFile(event.dataTransfer.files);
            }}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".mp3,.wav,.flac,.ogg,.m4a,.aac,.webm,.mid,.midi,.json,.musicxml,.xml,audio/*"
              aria-label="Choose song file"
              aria-describedby="song-file-help"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                chooseFile(event.target.files);
                event.target.value = "";
              }}
            />
            <Upload className="mb-1 size-6 text-accent" aria-hidden="true" />
            <span className="text-sm font-medium">
              {dragging ? "Drop your song here" : "Choose a song file"}
            </span>
            <span className="text-meta leading-relaxed text-muted">or drop audio, MIDI, guitar TAB or a Stage chart here</span>
          </label>
          <p id="song-file-help" className="mt-3 text-meta leading-relaxed text-muted">
            MP3, WAV, FLAC and other browser-supported audio. Rhythm hits are detected from your
            track. Choose Rhythm, a drum, keyboard, guitar, bass draft or vocal phrase lane; all play your original track. Up to 50 MB
            and 6 minutes.
          </p>
          <p className="mt-2 text-meta leading-relaxed text-muted">
            MIDI (.mid, .midi) and Stage charts (.midistage.json) keep notes, holds and
            tempo changes. Listen with the stage instruments. Up to 4 MB.
          </p>
          <p className="mt-2 text-meta leading-relaxed text-muted">
            MusicXML tablature (.musicxml, .xml) and version 4 Stage charts keep authored strings
            and frets. Export one six-string tablature staff with a constant tempo and expanded repeats.
          </p>
          <a className="mt-2 inline-flex min-h-11 items-center text-xs text-accent underline underline-offset-4" href="/examples/open-string-study.musicxml" download>Download an example guitar arrangement</a>
          {reading ? (
            <div className="mt-3 rounded-sm border border-accent/25 bg-surface p-3">
              <div className="flex items-center justify-between gap-3">
                <p role="status" className="flex items-center gap-2 text-sm text-accent">
                  <LoaderCircle className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  {readingLabel}
                </p>
                <Button type="button" variant="ghost" className="shrink-0" onClick={() => {
                  returnToFile.current = true;
                  setFileNotice("");
                  onCancel();
                }}>
                  Cancel import
                </Button>
              </div>
              <progress
                className="song-import-progress mt-3 block h-1.5 w-full"
                aria-label={readingProgress === undefined ? readingLabel : "Song analysis progress"}
                max={1}
                value={readingProgress}
              />
              {readingProgress !== undefined ? (
                <p className="mt-2 text-right font-mono text-meta tabular-nums text-muted" aria-hidden="true">
                  {Math.round(readingProgress * 100)}%
                </p>
              ) : null}
            </div>
          ) : null}
          {notice ? (
            <p
              ref={errorRef}
              role="alert"
              tabIndex={-1}
              className="mt-3 break-words rounded-lg border border-border bg-surface px-3 py-3 text-sm leading-relaxed text-tungsten"
            >
              {notice}
            </p>
          ) : null}
        </div>

        {candidate ? (
          <>
          {quality ? <div className="rounded-sm border border-border bg-surface px-3 py-3" data-chart-quality={quality.grade}>
            <div className="flex items-center justify-between gap-3">
              <strong className="text-sm">Draft checks</strong>
              <span className="text-xs text-muted">{quality.issues.length ? "Review suggested" : "Structure checked"}</span>
            </div>
            <p className="mt-1 text-xs text-muted">{quality.issues[0]?.message ?? "Timing and playability checks passed."} These checks do not verify detected pitches against the recording.</p>
            {quality.needsReview ? <p className="mt-1 text-xs text-muted">{quality.needsReview} detected notes are below high confidence.</p> : null}
          </div> : null}
          <section
            ref={previewRef}
            aria-labelledby="song-preview-title"
            className={cn("min-w-0 rounded-sm border border-accent/30 bg-surface p-4 text-fg", estimatedDraft && "song-preview-studio")}
          >
            <div className="mb-3 flex items-center gap-2 stage-label text-accent">
              {audioDraft ? <FileMusic className="size-4" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
              {editingRhythm ? "RHYTHM DRAFT · REVIEW HITS" : fullBandDraft ? "FULL-BAND DRAFT · REVIEW PARTS" : keysDraft ? "KEYBOARD DRAFT · REVIEW NOTES" : drumDraft ? "DRUM DRAFT · REVIEW HITS" : guitarDraft ? "GUITAR DRAFT · REVIEW FRETS" : bassDraft ? "BASS DRAFT · ESTIMATED NOTES" : "READY FOR THE SETLIST"}
            </div>
            <h3
              ref={previewTitleRef}
              id="song-preview-title"
              tabIndex={-1}
              className="break-words font-display text-3xl font-bold uppercase leading-none"
            >
              {candidate.name}
            </h3>
            <p className="mt-1 break-all text-meta leading-relaxed text-muted">
              {candidate.fileName}
            </p>
            {candidate.kind === "audio" ? (
              <p className="mt-2 text-meta leading-relaxed text-accent">
                {fullBandDraft ? "Full-band draft · aligned instrument parts with the original recording" : keysDraft ? "Keyboard draft · estimated pitches, timing and holds" : drumDraft ? "Drum draft · estimated types and timing" : guitarDraft ? "Guitar draft · estimated pitches, strings and frets" : bassDraft ? "Bass draft · estimated pitches and holds" : vocalDraft ? "Vocal phrases · timing only" : "Rhythm chart · detected hits"}
              </p>
            ) : null}
            {audioDraft && candidate.stemName ? <p className="mt-2 break-all text-meta leading-relaxed text-muted">Analysis stem: {candidate.stemName}. The original song supplies backing audio.</p> : null}
            <div className="song-preview-metadata mt-4 flex flex-wrap gap-x-5 gap-y-2 border-y border-border py-3 font-mono text-sm tabular-nums">
              <span>
                {Number(candidate.bpm.toFixed(2))}{" "}
                <span className="text-xs text-muted">
                  {candidate.chart && candidate.chart.tempoMap.length > 1 ? "OPENING BPM"
                    : estimatedDraft || rhythmDraft ? "COUNT-IN BPM" : candidate.kind === "audio" ? "EST. BPM" : "BPM"}
                </span>
              </span>
              <span>
                {formatTime(Math.ceil(candidate.duration))}{" "}
                <span className="text-xs text-muted">DURATION</span>
              </span>
            </div>
            <dl className="song-preview-parts mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {INSTRUMENTS.filter((instrument) => candidate.counts[instrument] > 0).map(
                (instrument) => (
                  <div
                    key={instrument}
                    className="flex flex-wrap items-baseline justify-between gap-x-2"
                  >
                    <dt className="text-muted">{vocalDraft ? "Vocal phrases" : candidate.chart?.matching === "rhythm" ? "Rhythm" : LABELS[instrument]}</dt>
                    <dd className="font-mono text-meta tabular-nums">
                      {candidate.counts[instrument].toLocaleString()}{" "}
                      {candidate.chart?.matching === "rhythm" || instrument === "drums" ? "hit" : "note"}
                      {candidate.counts[instrument] === 1 ? "" : "s"}
                    </dd>
                  </div>
                ),
              )}
            </dl>
            {rhythmDraft ? (
              editingRhythm && rhythm && rhythm.start !== null ? (
                <Suspense fallback={<p role="status" className="mt-3 text-sm text-muted">Loading the rhythm editor…</p>}>
                  <RhythmReview key={reviewKey} chart={rhythmDraft.chart} original={rhythm.original} buffer={rhythmDraft.buffer}
                    start={rhythm.start} disabled={busy} onFinish={(updated) => {
                      if (updated) rhythmDraft.apply(updated);
                      rhythmDraft.pending(false);
                      setRhythm({ ...rhythm, start: null });
                    }} />
                </Suspense>
              ) : (
                <div className="flex items-end gap-2">
                  {add}
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => {
                    const original = rhythm && rhythm.key === reviewKey ? rhythm.original : rhythmDraft.chart;
                    const start = previewRef.current?.querySelector("audio")?.currentTime ?? 0;
                    setRhythm({ key: reviewKey, original, start });
                    rhythmDraft.pending(true);
                  }}><SlidersHorizontal size={16} aria-hidden />Edit rhythm</Button>
                </div>
              )
            ) : !reviewRequired && add}
            {reviewRequired && <button type="button" className="mt-2 block min-h-9 text-xs text-accent underline underline-offset-4"
              aria-expanded={expanded === reviewKey} onClick={() => setExpanded(expanded === reviewKey ? undefined : reviewKey)}>
              {expanded === reviewKey ? "Hide note highway" : "Preview note highway"}
            </button>}
            {candidate.chart && !editingRhythm && (!reviewRequired || expanded === reviewKey) && (
              reviewPending ? <p className="text-xs text-muted">Apply your edits to update the highway.</p> :
                <ImportHighway key={reviewKey} chart={candidate.chart} players={players} speed={speed} disabled={busy}
                  review={reviewRequired} file={candidate.audioFile} solo={solo} onSolo={part => setChoice({ key: reviewKey, part })} />
            )}
            <Suspense fallback={<p role="status" className="text-sm text-muted">Loading the chart editor…</p>}>
              {fullBandDraft && candidate.chart && onReviewApply && onReviewPending ? (
                <FullBandDraftReview key={reviewKey} chart={candidate.chart} guitarCandidates={candidate.guitarCandidates} guitarReviewDecisions={candidate.guitarReviewDecisions} audioFile={candidate.audioFile} buffer={candidate.buffer}
                  disabled={busy} onApply={onReviewApply} onPendingChange={onReviewPending} />
              ) : null}
              {!fullBandDraft && (audioDraft || guitarDraft) && candidate.chart && onReviewApply && onReviewPending ? (
                <AudioDraftStudio key={reviewKey} chart={candidate.chart} guitarCandidates={candidate.guitarCandidates} guitarReviewDecisions={candidate.guitarReviewDecisions} disabled={busy} instrument={guitarDraft ? "guitar" : bassDraft ? "bass" : keysDraft ? "keys" : "drums"}
                  audioFile={candidate.audioFile} buffer={candidate.buffer} onApply={onReviewApply} onPendingChange={onReviewPending} />
              ) : null}
            </Suspense>
            {!fullBandDraft && !guitarDraft && candidate.chart?.guitarMode === "strings" && onReviewApply && onReviewPending ? (
              <GuitarImportReview key={reviewKey} chart={candidate.chart} disabled={busy} audioAttached={candidate.kind === "audio"}
                onApply={onReviewApply} onPendingChange={onReviewPending} />
            ) : null}
            {candidate.warnings.length > 0 ? (
              <ul
                aria-label="Import notes"
                className="mt-4 list-disc space-y-2 pl-4 text-meta leading-relaxed text-tungsten"
              >
                {candidate.warnings.map((warning, index) => (
                  <li key={`${index}-${warning}`} className="break-words">
                    {warning}
                  </li>
                ))}
              </ul>
            ) : null}
            {reviewRequired && add}
          </section>
          </>
        ) : null}

        <section
          aria-labelledby="saved-songs-title"
          className="min-w-0 border-t border-border pt-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 ref={savedHeading} id="saved-songs-title" tabIndex={-1} className="text-sm font-medium">
              Imported songs
            </h3>
            <span className="font-mono text-meta tabular-nums text-muted">{songs.length}</span>
          </div>
          {libraryWarning ? (
            <p
              role="status"
              className="mt-3 rounded-lg border border-border bg-surface px-3 py-3 text-sm leading-relaxed text-tungsten"
            >
              {libraryWarning}
            </p>
          ) : null}
          {songs.length ? (
            <ul className="mt-3 flex flex-col gap-2">
              {songs.map((song, index) => (
                <li
                  key={song.id}
                  onKeyDown={event => {
                    if (event.key === "Escape" && removing === song.id) {
                      event.preventDefault();
                      event.stopPropagation();
                      keepSong();
                    }
                  }}
                  className="min-w-0 rounded-sm border border-border bg-surface p-3 text-fg"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <button
                      type="button"
                      aria-label={`Play ${song.name}`}
                      data-saved-track
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left transition-colors hover:text-accent disabled:pointer-events-none disabled:opacity-40"
                      disabled={busy}
                      onClick={() => onSelect(song.id)}
                    >
                      <FileMusic className="size-5 shrink-0 text-accent" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <strong className="block break-words text-sm font-medium leading-relaxed">
                          {song.name}
                        </strong>
                        <span className="mt-0.5 block break-all text-meta leading-relaxed text-muted">
                          {song.fileName}
                        </span>
                      </span>
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0"
                      aria-label={`Remove ${song.name}`}
                      aria-expanded={removing === song.id}
                      aria-controls={removing === song.id ? "remove-song-actions" : undefined}
                      disabled={busy}
                      onClick={event => {
                        removeTrigger.current = event.currentTarget;
                        setRemoving(removing === song.id ? null : song.id);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                  {removing === song.id ? (
                    <div id="remove-song-actions" className="mt-3 border-t border-border pt-3">
                      <p id="remove-song-prompt" className="break-words text-meta leading-relaxed text-muted">
                        Remove {song.name} from your setlist? Your original file stays unchanged.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          className="flex-1"
                          disabled={busy}
                          aria-describedby="remove-song-prompt"
                          onClick={() => {
                            removedIndex.current = index;
                            onRemove(song.id);
                            setRemoving(null);
                          }}
                        >
                          Remove song
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="flex-1"
                          disabled={busy}
                          ref={keepButton}
                          aria-describedby="remove-song-prompt"
                          aria-keyshortcuts="Escape"
                          onClick={keepSong}
                        >
                          Keep
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 flex items-start gap-3 rounded-sm border border-border bg-surface px-4 py-5 text-fg">
              <Music2 className="mt-0.5 size-5 shrink-0 text-tungsten" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium">There’s room for your next song.</p>
                <p className="mt-1 text-meta leading-relaxed text-muted">
                  Choose a file above to preview its parts before adding it.
                </p>
              </div>
            </div>
          )}
        </section>

        <p role="status" aria-atomic="true" className="sr-only">
          {previewReady ? `${candidateName} is ready. Review the preview and add it to your setlist.` : ""}
        </p>

        <p className="mt-auto border-t border-border pt-4 text-meta leading-relaxed text-muted">
          Your files stay in this browser and are never uploaded. Keep the originals; if browser
          storage is unavailable, imports last for this visit.
        </p>
      </div>
    </div>
  );
}
