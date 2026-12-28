# Performance HUD

Choose **Focus stage** to give the highway more room on desktop. During play,
two rows keep the controls above the stage.

- The first row shows the song, instrument or player count, difficulty and
  effective tempo alongside score, streak, multiplier, accuracy and **Pause**.
  Personal best appears at 1280 px and wider. Practice marks this slot
  **Not saved**.
- The second row pairs the section timeline with Overdrive. Elapsed and
  remaining time reflect playback speed. The progress bar follows the selected
  passage during practice and the whole song otherwise. An optional guitar or
  strum cue gets its own space below the timeline.

With several players, the score is the sum of the parts. **Top streak** and
**Top multiplier** show the largest current values. Each player's highway
shows their own streak and multiplier.

## Using Overdrive

Perfect and Great hits build charge. At 30%, select **Boost** or press
**Shift + Enter** during human play. The meter shows the highest charge among
players. Activation doubles each eligible part's current multiplier. The
display shows the resulting value, so a part at 1× goes to 2×.

The **Boost active** label remains visible even when [stage lights](concert-graphics.md)
are disabled. Overdrive cannot start during count-in, autoplay, pause or an
existing boost. The shortcut ignores repeated presses and respects focused
forms and dialogs. **Enter** keeps its transport and focused-control behavior.
On a gamepad, use **View** or **Share** for Overdrive.

## Solo calls

**Q**, **R3** or **Take solo** spends 30 percentage points on the
highest-charged part. Lineup order breaks ties. The portrait and part
name identify who is calling and who is playing. Other players keep
their charge. Their hits and mistakes cannot break your solo.

The next [four, five or six attacks](../README.md#take-a-solo) are
marked in gold. A chord is one attack. Each of its notes has to meet the
target grade, including octave doubles that have their own playable lane.
The game leaves at least 450 ms of lead time at the selected tempo.
If the part has too few targets left, the button stays disabled and you
keep your charge. Imported charts use their actual attack times.

The two choices cannot run together. Pause freezes the phrase and
restarting clears it. A two-second response follows each attempt.
The game adds the bonus once, after the last required hold. Normal note
judgment determines accuracy, stars and streak. The solo bonus is part
of your personal best, career points and concert total. A stage partner
can restore charge up to the 100% meter limit.

Solos are available in scored performances, including concerts. Practice
and autoplay skip them. House Lights Live keeps its riff guide. In the
replay, each gold diamond marks a call. **Solo** jumps to the next one
and wraps to the first, including in a multi-song concert.

## Long songs and idle previews

The piano guide indexes the latest note release in blocks of 32 notes.
This lets it skip past sections while still finding a sustained note after
a seek. Upcoming pitches and current harmony use the sorted score times.
The index belongs to the note array, so a practice slice gets its own.

In a synthetic 60,000-note chart with 20,000 chords and a full-song sustain,
one guide update at 2,400 seconds read 204 timestamps after indexing. The
original full scans read 199,202. These counts measure lookup work only.
The first lookup builds the index. Run the piano window tests in
`src/lib/midi-stage/engine.test.ts` to check the results and read budget.

During play the stage draws on every animation frame. Idle previews wait
at least 32 ms between draws, or 80 ms while paused or with reduced motion.
Behind the library or finder the interval is 150 ms. Active input feedback
and room adjustments bypass this delay. Gamepad polling sleeps when no
standard controller is available.

## Pause and results

Pause holds both charge and any active boost. **Resume** continues the take.
Restarting clears charge and begins a new take. Completing a set ends the
active indicator.

The results ticket pairs score and accuracy with a passage ribbon. When the
game recommends a passage, the ribbon marks its location. Choose **Practice
this passage** to load it with the current setup. Recent hit timing samples up
to the last 200 successful hits per part. Practice and autoplay stay separate
from scored personal bests.

## Desktop verification

With the development server running, use
`npm run test:performance-hud -- http://127.0.0.1:8082`. The regression drives
the React session and Judge with a controlled song clock. It checks activation,
the multiplier, pause and resume, focus ownership, reset, completion and
autoplay. At 1024, 1280 and 1440 px it checks that scores fit one row and
the activation target stays at least 44 × 44 px.

Set `SESSION_SCREENSHOT_DIR` to a subdirectory of `/workspace/screenshots` to
retain the layout and pause captures. The [World Tour regression](concert-graphics.md#desktop-verification)
covers venue changes, camera movement and the corresponding visual effects.
