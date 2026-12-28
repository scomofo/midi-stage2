# Player polish acceptance

The beginner rehearsal opens First Rehearsal with solo keys, Chill timing,
75% tempo and the guide part enabled. Normal play retains the selected song
and lineup. Results show the completed take and a clear way to play again.

The ready clock stays at zero; the completed clock stays at the song duration.
Pause presents an explicit resume action. Leaving the window or hiding the
tab pauses playback and clears held input so a missing key-up cannot leave a
note sounding. Resume remains a deliberate player action. Enter and Space
retain native activation on focused buttons; Shift+R resets the set without
claiming the keyboard part's unmodified R key. Early count-in practice is unscored;
the normal first-note timing window still permits an early hit. Resuming during
the count-in plays its remaining clicks without restarting the take.

Completed results move focus to the result heading and into view. Subsequent
HUD updates leave focus alone, so Tab continues to the next action. If a personal
best cannot be saved because browser storage is blocked or full, results clearly
say **Score not saved**, preserve existing records, and keep replay available.

## Poster typography and controls

Keep the hierarchy consistent between the import preview, the stage and replay.
Load the faces locally so the same lettering works in an offline session.

| Role | Face and treatment |
| --- | --- |
| Cover art and souvenir prints | Syne 800 for the lettering on the record sleeve and collector artwork |
| Song titles, headings and hit judgments | Barlow Condensed 700, with italic emphasis for the current song and performance calls |
| Actions, instructions and labels | IBM Plex Sans 400–700, with 12 px labels and 13 px compact controls on desktop |
| Score, time, counts and shortcuts | IBM Plex Mono 500–600, with fixed-width figures for changing values |

On a wide solo highway, read the laptop key in the brighter lower row.
For example, **Z** is the key to press and **C** above it is the pitch.
Authored guitar parts retain string and tuning information. Narrow band
lanes can stagger accidentals to keep neighbouring pitches apart.

Check that **Instrument** fits in the import progress strip, that the
selected song appears in the setlist after import, and that **Connect MIDI**
keeps its dark foreground. Navigate with Tab and the arrow keys. Check
that the selected venue, enabled instruments and primary action are easy
to find with reduced motion enabled. On results, confirm the score and
**Play again** are visible before scrolling down to the detailed breakdown.

## Results coaching

Results capture the completed take's difficulty, tempo and enabled instruments,
including autoplay. A **Recent hit timing** panel gives each played part its own
counts and practice cue. It uses up to that part's last 200 successful hits;
misses, extra presses and broken holds remain in the separate score breakdown.
Autoplay never shows personal timing coaching.

Timing is measured in real milliseconds, so changing playback speed does not
change the meaning of early or late. The coaching target is within 20 ms of the
strike line, independent of difficulty and scoring windows. This tighter practice
target does not alter grades or scores. At least eight hits are required for a
takeaway; a category needs 60% of the sample to be called mostly early, near the
centre or mostly late. Otherwise the cue says **Mixed timing**, so equal early
and late hits cannot cancel out into misleading praise. These are practice
heuristics, not a latency measurement or a full-session assessment.

Results retain keyboard focus and replay actions. Replay starts a fresh timing
sample; changing the chart setup clears the old results. Session browser checks
exercise completed takes, independent band parts, sparse samples, autoplay and
desktop/mobile layouts. Unit checks cover the coaching boundaries and actual
Judge offsets at each supported playback speed.

## Section practice

### From results to practice

Completed full-song results can suggest **A passage to work on**. The suggestion
compares the share of missed notes or broken holds in each passage, using the
finished targets from the enabled lineup. At least eight resolved notes are
required in a passage; this is a practice heuristic, not a statistical confidence
claim. Ties prefer more affected notes, then the earlier passage. Holds belong to
the passage where they begin, and each target counts once.

The card shows the passage's original time range and its missed-note, broken-hold
and total-note counts. **Practice this passage** opens that passage ready to play,
with the same tempo, difficulty, lineup, listening options and repeat setting.
Start begins a fresh count-in and isolated practice score. The recommendation
does not change full-song records or automatically start audio.

Autoplay, practice takes, single-passage songs, all-miss takes with no successful
hits, passages with fewer than eight resolved notes, and clean passages do not
produce a recommendation. Extra presses and early/late hit timing remain separate
feedback; they do not affect this suggestion. Replaying or changing the setup
clears the old recommendation, and the next completed full song computes a new one.

`npm run test:targeted-practice` exercises the actual results-to-practice action,
setup preservation, a fresh practice take, record isolation, recommendation
suppression, replay and desktop/mobile interaction. The pure recommendation tests
cover rates, ties, section boundaries, holds and sparse data.

### Choosing and repeating a passage

Choose **Practice section** above the stage, then use the existing tempo control
to slow the passage down. Authored section markers take priority. Songs with only
one generic marker, including audio imports, get passages of 32 beats (eight bars
in the stage's four-beat meter), plus a final partial passage. These labels do not
claim to detect verses or choruses in a recording.

Each take starts with a four-beat count-in. **Repeat section** keeps playing fresh
takes with a new count-in and score; turn it off to finish the current take and
review its results. The practice panel shows the take number and previous take's
score and accuracy. Pause/resume keeps the current take. Reset starts again at
take one; **Full song** stops practice and restores the full chart. Changing the
section, lineup, difficulty or tempo resets the take. Practice selections are not
restored automatically on a later visit. A saved rehearsal can be reopened explicitly
with **Continue rehearsal**.

Only notes beginning inside the selected passage are targets. Earlier sustains
do not turn into extra notes, and sustains crossing the end stop at the boundary.
The full song's lane/key mapping stays in place. Original backing recordings use
the matching source offset and stop at the passage end, including on loops and
resume. Strum suggestions keep the original beat phase.

Practice scores never read or replace full-song personal bests. Autoplay plays the
passage once, remains unsaved, and does not show personal timing coaching. Empty
passages explain that the lineup has no notes instead of starting a silent loop.

`npm run test:practice` checks section boundaries, loops/count-ins, score and input
cleanup, pause/resume, cancelled starts, imported backing audio, isolated records,
and desktop/mobile controls. `practice.test.ts` covers the pure section/slice rules.

## Continue rehearsal

Starting a human passage rehearsal remembers one latest song, exact passage,
lineup, difficulty, tempo, guide/strum-guide/click options and repeat setting in
this browser. Selecting a passage alone, autoplay, failed/cancelled starts and
full-song play do not replace it. Repeating a take does not write every loop;
resuming a human rehearsal refreshes its listening options.

On a later visit, **Your last rehearsal** appears above playback controls.
**Continue rehearsal**, or **Continue last rehearsal** in Stage Finder, restores
the passage and its setup to ready with a fresh take. Playback starts only when
the player presses Start. Global volume, focus view and MIDI routes stay current.
Returning to **Full song** retains the bookmark. **Forget saved rehearsal** removes
only the bookmark and returns focus to the finder launcher.

Saved data is versioned and validated against the current song and exact passage
boundaries. Removed songs, changed passages and unavailable imported parts discard
the bookmark rather than substituting a different rehearsal. Storage failures keep
the current visit playable and explain when the bookmark could not be saved or
removed. No score, held input, audio permission or in-progress playback is restored.

`npm run test:rehearsal-bookmark` checks save/restore, explicit starts, keyboard and
mobile actions, cancelled/failed starts, autoplay isolation and storage recovery.
Unit checks cover malformed saves, exact passage matching and storage failures.

## Soundcheck and saved setup

Open **Soundcheck** before a set and choose **Enable sound**. Mapped keyboard,
pad, piano and MIDI input can then audition the enabled instruments without
advancing time or changing scores. The panel displays the played part and input
source, the last MIDI note/device/channel and a warning when master volume is zero.

**Calibrate timing** schedules four count-in clicks and eight measured beats
at 100 BPM on the output clock. Pick the computer keyboard and use Space, or
pick a connected MIDI input and play single notes. Only the selected input
counts. Escape cancels the test. Changing inputs or leaving the window stops it.

The suggested correction is the median signed difference from the click.
At least six beats must be within 45 ms of the median and the median absolute
deviation must be at most 30 ms. A result outside ±150 ms requires a retest.
Only **Apply timing** or **Reset timing** changes the selected profile. Other
devices retain their own settings. Each profile follows the browser's input
ID, so a newly identified device starts at zero. If browser storage fails,
changes last for this visit. The exercise estimates your playing and listening
setup together. Repeat it after changing headphones, speakers or MIDI hardware.

Studio adjusts the scoring time for attacks and releases at the current tempo.
On-screen pointer input, playback, guide audio, autoplay and the House Lights
opener keep their original timing. Test the full flow with
`npm run test:calibration` against the development server.

MIDI device/channel assignments are separate from the chart's musical source.
Each incoming note selects one enabled part: explicit device/channel, explicit
device/all channels, then automatic. Ties use lineup order. Automatic selects
drums for channel 10 and a melodic part for other channels, falling back to the
first automatic part if that preferred type is unavailable. Keyboard and touch
remain available regardless of MIDI assignments. Changing assignments releases
held MIDI notes through their original owner; reconnects refresh the input list.

Song, lineup, difficulty, tempo, guide, click, volume, focus view and MIDI routes
are restored after hydration. Invalid saved values safely fall back to defaults;
playback, audio permission and MIDI access are never restored automatically.
Missing assigned devices remain explicit rather than silently changing routes.

## Playable imports

### Song import timing

**Import songs** opens a preview without starting audio or changing the selected
song. Validated chart JSON, MIDI files with tempo changes and decoded recordings
can be added to the setlist. Failed imports leave the current selection intact.
Audio previews include **Listen to your track**, a local player for the original
recording. It never starts automatically or advances the game. Closing, replacing
or adding the preview stops audition playback and releases its temporary URL.
Only populated parts can be enabled; a suitable part is selected automatically.
Identical imports reuse their entry, and removing the selected import returns
to a fresh built-in set. Removing another entry preserves a paused take.
Import previews and errors move into view after processing. Saved-song actions
are disabled while reading or saving; closing the library remains available.

For a MIDI test, put a tempo change halfway through a held chord. Use the
tempo arrows below the highway, switch parts and listen. The chord releases
together on all tracks. Check the BPM display in Focus, resume after the
change and seek backwards in replay. A practice section starting at 76 BPM
counts in at 57 BPM when the selected speed is 75%. Reopening the saved song
must preserve the changes, section names and note lengths.

For a recording, open **Edit rhythm**. Listen to **Hits + recording**,
then isolate each with **Hits only** and **Recording only**. The three-second
window plays at original speed. Click a marker to shift it by 10 ms or
delete it. Click a gap and choose **Add hit**. Leave at least 80 ms between
hits. **Undo** backs out one step and **Restore detected** returns to the
initial analysis. **Count-in BPM** changes the click without moving targets.
Apply the corrections, add the song, reload and listen again.

Audio imports analyze actual energy attacks into one any-note HIT lane and play
the original recording against the same audio clock as scoring. Count-in,
pause/resume, seek, volume and playback speed apply to the backing source.
Recordings now retain pitch at every offered tempo; see
[pitch-preserving practice](pitch-preserving-practice.md). Preview notes explain approximate detection and tempo;
this does not claim note-for-note transcription or subjective musical fairness.
Solo rhythm charts also accept Space, with a wide touch pad and tap-specific
instructions. Holding Space cannot repeat-score notes or scroll the page;
focused buttons retain normal keyboard activation. The transport's **Reset set**
returns to ready without playback, while **Restart set** in the pause panel
starts a fresh take.

Chart metadata is saved locally; original files use IndexedDB. Missing audio
produces a reimport instruction instead of a silent set. Storage failures retain
a playable current-visit copy. Import cancellation releases unaccepted previews,
and loading media metadata checks the six-minute limit before full PCM decoding.
The importer reports checking, decoding and analysis progress. Analysis runs in
cooperative chunks so the library can close promptly. Cancellation releases
metadata resources and skips later work; a browser decode already in flight may
finish internally, but its cancelled result is not analyzed or added.

## Automated coverage

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`.
With Chromium installed and `npm run dev` running, `npm run test:session`
checks the actual React session, scoring, input handlers, Web Audio scheduler
and local storage. It controls song time and delays audio initialization to
exercise duplicate starts and cancellation without exposing production test
hooks. It also checks count-in input, focused-button keyboard activation,
held-note stability through volume and manual pause/resume, completion and
saved scores, chart-setting resets, beginner setup, focus-loss cleanup,
autoplay completing without changing personal bests, room settings pausing
playback, and opening the mobile setlist from focus mode.
`npm run test:setup` checks audio unlock and unscored warmup, simulated device
and channel routing, releases during reassignment, saved setup after reload and
invalid storage recovery. Its virtual MIDI devices exercise browser integration;
they do not establish physical instrument latency.

`npm run test:imports` exercises real file-picker JSON/MIDI import, playable
notes/holds, duplicate handling, persistence, invalid files, populated lineups,
removal and mobile layout. `npm run test:audio` uses original generated WAV,
MP3 and FLAC fixtures to check decoder support, detected hits, backing-buffer
playback, any-pitch MIDI input, count-in, pause/resume, speed, storage restoration
and missing-audio recovery. These fixtures contain known attacks; listening
acceptance on a varied music collection remains a separate check.

These source-module regressions run against the development server; production
render acceptance remains the separate browser smoke check.

## Physical acceptance still required

Browser execution does not establish MIDI-device latency or audible speaker
timing. On the intended computer and MIDI instrument, play First Rehearsal:

1. Connect MIDI and play a note and a sustained note. Confirm one visible hit
   per press and a clean release.
2. Play against the guide at 75% and 100% tempo. Listen for alignment and
   confirm the judgment feels consistent with the sound.
3. Hold a note, leave the game window, then return. Confirm it is paused,
   silent and resumes only when requested.
4. Unplug and reconnect the instrument. Confirm connection feedback and
   successful playing after reconnecting.

Use the production build for this pass. Commercial recordings and subjective
chart fairness require their own acceptance; this change does not claim to
validate them.

## Authored guitar arrangements

The [Guitar cockpit](guitar-cockpit.md) adds a spatial next-fingering preview,
following-shape guidance and an explicit **Play along** action. A missing or
disabled MIDI route offers **Connect guitar MIDI** before a scored start.

Backline Drive is a 38.4-second, 100 BPM original riff with four practice sections.
The primary arrangement authors each guitar note's string and fret in standard
E–A–D–G–B–E tuning. String 1 is high E; string 6 is low E. Six fixed highway lanes
run low to high, preserving string identity through passage slicing and difficulty
changes. Numbered gems and the next-shape guide show actual frets, including open
strings. No fingering is inferred from MIDI pitch. Authored built-in charts,
version 4 Stage charts and supported MusicXML tablature exports use this mode.
See [Authored guitar imports](guitar-import.md) for desktop review and corrections.

Real-guitar input scores exact MIDI pitches. Wrong octaves count as extra notes;
keyboard keys and generic touch pads cannot score this arrangement. MIDI note-off
releases the owning sustain. Each chord tone is judged independently so a physical
strum can arrive as several successive note-ons. Pitch-only MIDI cannot prove which
string or fingering was used. Per-string channel validation, audio-interface pitch
detection, bends, slides and hammer-ons are not implemented. The selected
device's timing correction applies to all its strings.
Play along provides an unscored take with the synthesized guide. Scored play
shows received MIDI pitches and partial chord progress in the guitar cockpit;
rejected pitches never infer a physical string for their feedback.

The Arcade variant shares the authored music but uses five separate button lanes.
Fret selection is silent; a strum must match the entire nearest unresolved shape.
Missing or extra buttons produce one extra strum with no partial chord score.
Direction is not judged, and key-repeat cannot generate new strums. Each successful
gem retains the existing scoring/combo rules. Sustain ownership belongs to the
fret, not the strum key; releasing the last input holding that fret ends its hold.

Pointer inputs are held until release or cancellation. Native keyboard activation
of a fret button toggles it; multiple owners of the same fret cannot prematurely
release one another. Manual pause preserves held frets and judges; releases while
paused use the frozen song position. Focus loss clears inputs and pauses. Reset,
chart changes and fresh starts clear ownership. Demo cannot score human input.
Both authored modes lock the lineup to guitar while drums and bass provide backing.

`npm run test:guitar` exercises browser input, exact-pitch MIDI routing, arcade
chords, holds, repeats, pause/cleanup, rehearsal restoration, autoplay, mobile
multi-touch and the real-string guide. Unit tests validate authored pitches and
playable shapes, chart lane identity and scoring boundaries. Virtual MIDI validates
routing only; physical guitar tracking and audible latency still need hardware QA.
