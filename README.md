# MIDI / STAGE 2

Play an original riff and hear the band play it back. MIDI Stage is a local
rhythm game built with React 19, TanStack Start, Canvas2D and Web Audio.
It grew out of [the original MIDI Stage](https://github.com/scomofo/midi-stage).

[Development roadmap](docs/roadmap.md) · Open **The room → Frame timing**
after a busy passage to see how smoothly your desktop ran the set. Finish
a scored set and press **C** during replay for **Crowd view**.

## Play House Lights

![The guitarist answers an eight-step riff in House Lights](screenshots/house-lights.webp)

Open **/** on a desktop. Press **Start take** at any point during the opening.
You can also go straight to **Import songs** or **Open Studio**. Choose
**Replay opening** to see the title sequence again.

Listen for two bars, try
**A** (E) and **S** (G), then invent a rhythm when the red light comes on.
You can also use the pads or connect a MIDI keyboard and play E or G in
any octave. With MIDI connected, the pads and grid show E and G. The small
labels on the pads still show the computer keys. In this 29-second opener
there are no grades. The guitar repeats
your last nonempty writing bar and the whole band joins in. Silence gets a
clearly identified house riff.

**New take** records another idea. **Replay my riff** jumps to the break and
answer. **Play first gig** takes that eight-step pattern into **House Lights
Live**, a 24-bar scored show with a guitar reply and a final sustained G.
It starts in Focus view on Chill at 75% tempo with the guide and click on.
The riff strip replaces Overdrive for this song. The latest live riff and setup
stay in this browser when storage is available. Each variation has its own
personal best and they share one set of tour stars.

Choose **Import songs** on the opening screen to build a note highway from a
file on your computer. The same button sits above the Studio setlist.

**Open Studio** or **/studio** goes straight to the full setlist, practice,
imports, instrument routing and saved setup. The **House Lights** link at the
top of Studio returns to the opener when a set is stopped. Connect MIDI once
to keep playing as you move between House Lights and Studio. After a reload
or in a new tab, click **Connect MIDI** again.

![Open Stage at sunset in Sunburst Amphitheater](screenshots/world-tour-sunburst.jpg)

See the [desktop playtest guide](docs/first-show.md) for the two reply modes and checks.

## Tune the game for your desktop

In Studio, open **The room → Graphics quality**. The setting stays on this
device when you change between Calm, House and Arena.

| Choice | When to use it |
| --- | --- |
| Auto | Start here. The game lowers stage detail after repeated slow frames and restores it gradually. |
| Full | Keep maximum detail for the band, lights and audience. |
| Performance | Use a smaller background image and update the live stage less often to leave time for playing. |

Play for a few seconds and open **The room**. **Recent play** shows the
game loop’s frame rate during the last complete second of play and the
stage detail at the end of that interval. Try the same passage again on
Performance. The lanes, hit targets and timing windows stay the same.
For a stationary background use Calm or your system’s reduced motion.

Keyboard, pointer and MIDI input use the browser’s event time when available.
Use **Calibrate timing** for a consistent device offset. A high frame rate
alone cannot tell you how quickly the speakers respond.

### Check uneven play

1. Play the same passage for at least 20 frames. Pause and open **The room
   → Frame timing**. The first number shows the time between game frames
   that 95% of the samples stayed within. **Longest gap** reveals isolated
   stalls. Both cover this take, excluding pauses and gaps over one second.
2. Switch from Full to Performance and **restart the set** for a fresh
   reading. Performance can drop to a 640 × 400 background limit when the
   desktop struggles. The note lanes stay at display resolution.
3. For late taps, use **Soundcheck → Calibrate timing**. Select a device,
   listen to the four count-in clicks and tap on each of the next eight.
   **Browser event delay** measures time from a timestamped keyboard or MIDI
   event until Studio reads it. **Gamepad poll interval** shows the time
   between button checks around each press. **Measured** counts usable
   samples. Neither reading includes the full physical path to your speakers.
   Use the suggested timing offset only after a consistent test.

## Play with a controller

Connect one standard gamepad, focus the window and press a face button to
wake it. Click **Start take** once for sound in House Lights. Play the low
note with the bottom face button and the high note with the right one.

In Studio, open **Soundcheck**. Check the live diagram and pick letters or
symbols to match your controller. **Auto** plays Keys if enabled, then the
first available part. You can assign one active part or choose **Off**.
For timing, choose **Calibrate timing → Gamepad**, listen to four clicks,
then tap the bottom face button on each of the next eight. This profile
is shared by gamepads and kept separate from the keyboard and MIDI inputs.

| Action | Letter buttons | Symbol buttons |
| --- | --- | --- |
| First Rehearsal, left and right lanes | A, B | ×, ○ |
| Standard lanes in order | A B X Y LB RB LT RT | × ○ □ △ L1 R1 L2 R2 |
| Extra lanes 9–12 | ← ↑ ↓ → | ← ↑ ↓ → |
| Arcade guitar frets 1–5 | LB LT RB RT A | L1 L2 R1 R2 × |
| Strum while holding the frets | ↑ or ↓ | ↑ or ↓ |
| Start, pause, resume or play again | Menu | Options |
| Activate Overdrive at 30% | View | Share |
| Take a solo during play at 30% | R3 | R3 |
| Previous or next song before a set | L3 or R3 | L3 or R3 |

Use keyboard or mouse for setup and menus. The first connected standard
controller stays assigned until it disconnects. If it was in use, the set
pauses. Reconnect, release any held buttons, then resume. Use keyboard or
MIDI for chords requiring opposite D-pad directions. Six-string scoring
still requires MIDI pitches. Pick **Backline Drive · Arcade** to use frets.

Choose **The room → High-contrast highway** for an opaque lane surface,
outlined targets and a bright strike line. Lighting presets keep this choice.
Combine it with **Calm** for less motion. Use Tab and Shift+Tab in drawers.
Escape closes the current dialog and returns focus to the previous control.

## World Tour

Start in **The Rehearsal Garage**. Earn at least three stars on a full song
in each new room. Stars use the lower of attack accuracy and the percentage
of required holds completed. If a chart has no holds, only attack accuracy
counts. Three stars require 75% on both measures. A missed sustained note
counts toward the required holds. Dropping every hold earns no tour credit.

Only your best star rating per song counts toward the career total. Clear
the preceding room and reach 3, 7, 12 or 18 total stars to unlock **Neon
Circuit Club**, **Metropolis Music Hall**, **Sunburst Amphitheater** and
**World Arena Stadium**, respectively. Accept the invitation in your results
or choose an unlocked venue in **World Tour**. Practice and autoplay leave
career records alone. Older saves retain previously unlocked rooms.

### Return shows and B-sides

Once you clear a room, choose **Load return show** on your results screen
or open **World Tour → Return shows**. Choose a record sleeve to see the
booking. Use the arrow keys to browse, then load the song. You can play
on any difficulty, solo or with the band.

Earn at least three stars and meet the goal in the same performance of the
listed song at its home venue. A tied best counts. You can also earn an
encore during that set. Return shows are optional for platinum.

| Room | Play | Goal | B-side | Arrangement |
| --- | --- | --- | --- | --- |
| Garage | First Rehearsal | 6 Perfect hits | Basement Tapes | Shuffle with walking bass, 104 BPM |
| Club | Neon Circuit | 16-note streak on one part | Night Shift | Four-on-the-floor, 124 BPM |
| Music hall | After Hours | 92% attack accuracy | Velvet Echo | Bossa with guitar replies, 92 BPM |
| Amphitheater | Overdrive Horizon | Activate Overdrive | Open Skies | Half-time piano feature, 110 BPM |
| Stadium | Voltage Run | 5 stars | Victory Lap | Major-key march, 152 BPM |

For Overdrive, press **Shift + Enter** at 30% charge. Five stars take at
least 97% attack accuracy and 97% of any holds. Your unlocked tracks join
the setlist at every venue and can go on a custom concert bill.

### Carry a career between builds

Choose **World Tour → Save & restore → Save full backup**. Keep the
`.midistage` file private. It contains your imported recordings and
stems along with their mixes, playable charts, custom concert orders,
House Lights riffs, tour progress, personal bests, available performance
timelines and the latest playable concert. MIDI and MusicXML imports
travel as their generated highways. Keep the original source files.

On the other computer or in another browser, choose **Open full backup**.
Check the song names, counts and the number of new imports. Choose
**Restore backup** or **Cancel restore**. The combined library must fit
12 charts and 3 MB of chart data. Audio is stored separately. If the
browser runs out of room, free space and retry from the preview.

- The better score wins for each song, lineup, difficulty and tempo.
  Older scores without timelines still give you a target.
- Local mixes, recordings, first riffs and the local concert take priority.
  To replace conflicting custom orders, check the box for the listed venues.
  The stadium still reserves your first riff for its encore.
- Hardware, calibration, listening preferences and device settings stay local.
  Finish or end a paused set before restoring a full backup.

For a small career-only JSON file, choose **Save tour file**. In the other browser
or build, choose **Open tour file**, review the totals and choose **Combine
progress**. Both collections carry over. The game keeps each song's best
stars, the higher career score, existing first-clear passes and the first
five memories per band member, starting with local ones. Restoring the
same file twice gives no extra credit.

Older offline builds save in the browser. Keep a backup of the old HTML
and open the new build at the same path in the same profile to access
that save where the browser supports it. Once the songs appear, make
a full backup before moving to a new location.

### Head to Head

Open **World Tour → Head to Head**. Choose Mira, then **Load First
Rehearsal** if you have a fresh career. Play Keys, land four Perfect hits
and earn three stars in the garage. Hold A and S in turn until each tail
reaches the line. Choose **Challenge Mira** on the results screen.

Each invitation requires one shared song with that musician and a clear
at their venue. Either can come first. Your old memories count, including
ones earned on imported songs. Select an invitation in Head to Head to
play that member’s part on Standard at 100% tempo. Changing the setup or
choosing **Leave duel** returns to normal scoring.

| Rival and venue | Song and part | Beat in duel | Beat in signature | Additional signature goal |
| --- | --- | ---: | ---: | --- |
| Mira · Garage | First Rehearsal · Keys | 2,260 | 3,100 | Red Light · 12 Perfect hits |
| Dex · Neon Circuit Club | Neon Circuit · Drums | 75,565 | 98,800 | House Kit · 32-note streak |
| Sol · Music Hall | After Hours · Bass | 13,080 | 18,400 | Long Distance · 44 completed holds |
| Jules · Amphitheater | Overdrive Horizon · Guitar | 32,730 | 39,410 | Last Pick · Land a solo |

The bar above the highway tracks a simulated performance judged on the
same chart. The coloured portion belongs to your rival. Beat their final
score and earn at least three stars in the same set. Ties go to the rival.
Overdrive and solo bonuses count, and a return show can earn a B-side
during the duel. Your score goes into your career once.

A win opens the signature rematch. Complete its extra goal while beating
the stronger take to earn a printable 2400 × 3600 poster. Win all four
for the band poster. Download them again from **Head to Head**. A tour
file carries your highest winning score for each round. The game draws
the posters on your device.

### Take a solo

Play **First Rehearsal** on Keys at Standard difficulty. Hold each note
through its tail. After nine Perfect hits, press **Q** or click **Take
solo**. On a controller, press the right stick **R3**. Keep playing the
ordinary notes. Hit the gold notes and aim for Perfect on every star.
Complete each marked hold. Every tone in a chord must qualify.

| Difficulty | Marked targets | What to play | Bonus |
| --- | ---: | --- | ---: |
| Chill | 4 | Good or better | +600 |
| Standard | 5 | Good or better, then Perfect on the last target | +1,000 |
| Expert | 6 | Great or better, with Perfect on 2, 4 and 6 | +1,600 |

Each call costs 30 percentage points of charge. A missed target, a
broken marked hold, an extra hit on your part or a missed timing goal
ends the solo. You keep normal note points. For a multiplier boost
instead, choose **Boost** or press **Shift + Enter**. Only Boost counts
toward Overdrive goals.

Choose a stage partner in **World Tour → Meet the band**. Win a solo
and meet your partner's goal to restore up to 10 percentage points of
charge. Mira asks for four Perfect targets. Dex wants a streak of at
least 12 at the finish. Sol listens for two completed holds. Jules
wants you to make the call below 45% charge.

Choose **Watch performance → Solo** to revisit a call. When you land
one, the results screen offers the next difficulty for the same song.
The [performance guide](docs/performance-hud.md#solo-calls) covers shared
meters, imported charts and replay.

### Watch tour highlights

Earn three stars at World Arena Stadium to finish the tour. Choose
**Watch tour highlights** on the results screen or open **World Tour →
Tour map → Tour highlights**. Each illustrated stop shows the song,
stars and score from your first clear when a pass is available. The
finale shows your career totals. Earn Last Light, then play it for three
stars at World Arena to see the platinum ending.

Press **Pause** to hold a frame. Select a stop or use **←** and **→** to
step through the tour. **Finale** jumps to your totals. **Replay** starts
from the garage. **Esc** returns to the previous screen. Calm and reduced
motion open on the final frame. You can still visit any stop.

### Hear the band

Try a light touch on a MIDI keyboard, then dig in. The electric piano rings
more brightly, the guitar breaks up and the bass has a sharper pluck. On
drums, play an open hi-hat and close it with the pedal. Headphones make it
easier to pick out the keys on the left and the guitar on the right.

The garage walls reflect each hit almost immediately. Listen for the longer
echoes from the stadium seats when you reach World Arena. Saved performances
use the room where you played. Imported recordings, stems, timing clicks
and scoring cues stay clear of the room effect.

### Your Music, Your Tour

Choose **Import songs** in Studio. Add the chart to your setlist and
select **Race the band** before **Start set**. For a single part you face
that musician. With several parts the house band plays the whole lineup.
The simulation uses the same notes, tempo and scoring windows each time.
It can miss, it plays holds and it leaves Boost and solos to you.

After scoring, choose **Chase my best** and start another set. Watch the
lead change as your previous performance earns points. Each song version,
lineup, tempo and difficulty has its own best. Older scores without a
complete timeline give you a fixed finish target. Click a selected race
again to switch it off. Practice and demos never run a race.

Beat the target by at least one point to win. Your playing earns the
usual score and tour progress. These races award no extra stars or
Head to Head posters.

### Play a live concert

Select an unlocked stage in **World Tour** and choose **Live concert** to
see the running order. Pick your lineup, difficulty and tempo in Studio
before starting. The concert uses those settings and your stage partner.
Each venue has three songs, with a fourth at World Arena Stadium. Bonus
songs you earn during a concert can join the next show.

Between songs the running order marks the next slot and the lights
follow its tempo. The final bow shows the full setlist and score.

Choose **Edit setlist** to pick an opener, middle song and closer from
**Your imports** or **Tour songs**. Each imported chart needs notes for
every enabled part. For a one-lane rhythm song, select just its part in
Studio. If you enable a string-and-fret guitar part, connect guitar MIDI.
Use the arrows to move
a song, or select a song already on the ticket to swap positions.
**Apply setlist** saves that order for this venue on this device.
**Venue default** followed by **Apply setlist** restores the running order
that adapts as you unlock songs. The stadium keeps its fourth slot for
House Lights Live.

For imports, choose **Race the band**, **My best or the band** (the band
plays when you have no score yet) or **No race**. Breaks and the final
setlist show each race result. If you remove an import or change to an
incompatible lineup, the venue offers its usual songs. Restore the chart
or lineup to get your saved order back before applying a different one.

Each song starts with four beats. Play through the set without returning
to the song picker. The crowd reacts to your hits, misses and broken holds.
During each seven-second break, tap **A**, click **Rally the crowd** or play
a MIDI note up to four times. Each tap lifts the next song’s starting energy
by four percentage points, up to 100%. It never adds points or stars.
Choose **Next song** to skip the wait. **Esc** pauses the music or the break.
Leaving the window pauses the show too.

The stadium closes with **House Lights Live**. The keys and guitar trade
the eight steps from your first completed player take in House Lights.
Older saves use the earliest available non-default live riff. If you have
no saved take, the setlist labels the house riff. Playing a later variation
in Studio leaves your stadium version intact.

Your total and per-song results appear at the final bow. Each finished
song saves its own career progress, even if you end the concert early.
An unfinished song and the running order do not resume after reloading.

### Replay the entire concert

Choose **Watch concert** at the final bow or **Watch replay** under
**Last concert** in World Tour. One timeline covers the whole night.
Select a song to jump to it or scrub across the breaks to see the band
and hear your crowd taps again. The replay skips the count-ins and time
spent paused. **Esc** returns to the screen you opened it from.

Lighting opens with the beat and closes over the last three beats.
The five stages have different fixtures, from the garage pendants to
the stadium halo. Calm, reduced motion and your camera settings still apply.

Watch Mira reach across the keys, Dex catch a cymbal on the rebound,
and Jules and Sol change grips as they play. The hands follow the register
of each phrase or the authored guitar frets when available. Fingerings
are illustrative. Pick up the beat after a miss and the others nod back.
Streak milestones and Overdrive bring the band together on the same accent.

This browser keeps the latest complete concert separately from single-song
personal bests. Every song uses that night's performance, including missed
notes. Ending a new show early leaves the previous concert intact.
Keep each imported chart and its attached recording in the same browser.
The replay loads the original mix for each song as it comes up. It may
pause briefly at a cut while it opens a recording.
If storage is unavailable, watch the replay before leaving the page.

### Go backstage

Open **World Tour → Begin tour** to load First Rehearsal. After you clear
a room for the first time, select **Go backstage** on the results ticket.
The five venues tell the story of a green cassette. A platinum performance
unlocks the sixth chapter. Revisit any earned scene in **World Tour →
Backstage** with the left and right arrow keys. Press **Esc** to return.

Knock four times on the pad, press **A** four times or use any connected
MIDI input. Leave room for the reply. The crowd answers in your rhythm,
from a neighbour at the garage door to thousands of feet in the stadium.
These taps stay out of your scores and recordings.

**Save pass** downloads a printable PNG of the show that first cleared a
venue. Replaying a stage leaves that first pass intact. Older saves can
revisit their chapters, but have no passes for shows played before this feature.

**Continue tour** loads the next suggested show. If a room is clear but you
still need stars, the band suggests a song with room to improve. After
platinum, the tour takes you back for any encores you missed.

### Meet the band

For a close look at Dex, watch the house play **Copper Wire** on Expert.
Listen for the fill into Double Time. His hands share the snare and ride,
the elbows lead the lift, and the sticks rebound to different heights.
The kit stays put while the shoulders give on heavy hits. Quiet cymbals
carry very little weight in the torso. Your own part responds only to
confirmed hits. The backing players can prepare for the next note.
Pause or seek in a replay to examine the same moment again. Calm and
reduced motion keep the musicians still.

Open **World Tour → Meet the band** and choose a portrait. The arrow keys
switch musicians. Select **Watch move** to see a close-up or **View pose**
in Calm or reduced motion. Press **Esc** to return.

| Musician | Signature move | Cue in a scored show |
| --- | --- | --- |
| Mira · Keys | Double flourish | Land 4 Perfect hits across the band |
| Dex · Drums | Crossed sticks | Reach an 8-note streak on one part |
| Sol · Bass | Double dip | Reach a 12-note streak on one part |
| Jules · Guitar | Windmill | Activate Overdrive with Shift + Enter at 30% charge |

Each move plays once per show with Tour scenery and motion on. Jules needs
a song with Overdrive. Any instrument can earn all four musicians’ trust.
Finish the full song with at least one star and the musicians whose goals
you met each keep a memory. Completing four holds also earns Sol’s memory.
Practice and autoplay leave the collection alone.

Choose a musician’s reply on the results screen to read their note.
Each musician remembers the first five different songs you shared, in order.
Select a numbered slot to read it again. At five, **Save signed card**
prints their portrait, signature and your five-song setlist as a PNG.

After the first memory, **Pair with** that musician to have them echo
the others’ moves half a beat later. Switching partners takes effect on
your next full set. Recorded performances keep the original pairing.
Partnerships have no effect on scoring. Older saves start with empty
memory slots and keep their existing tour progress.

### Collect the five encores

Open **World Tour** and choose **Load First Rehearsal** for a two-key start.
Earn at least three stars and meet the venue goal in the same full set.
Take the new song to the next room with **Go to**, or return to any
unlocked stage later. You can clear the tour without these bonus goals.

| Stage | Goal | Song you keep | Tempo |
| --- | --- | --- | --- |
| The Rehearsal Garage | Reach an eight-note streak on one part | First Sparks | 96 BPM |
| Neon Circuit Club | Land 12 Perfect hits across the band | Neon Relay | 120 BPM |
| Metropolis Music Hall | Reach 90% attack accuracy | Velvet Hour | 80 BPM |
| Sunburst Amphitheater | Activate Overdrive at 30% charge with Shift + Enter | Daybreak | 108 BPM |
| World Arena Stadium | Hit every note and finish every hold | Last Light | 132 BPM |

Earn three stars on **Last Light** in **World Arena Stadium** for a platinum
record. Download your tour poster from the results or the stadium in
**World Tour**. Your browser draws it locally with your stars, career score
and encore collection. The finale brings back the two-note opening from **First Sparks**.
On Chill, the keyboard parts grow from two lanes to four over the five songs.
Every encore has drums, keys, guitar and bass at all three difficulties.
The setlist, stage finder and section practice all include your earned tracks.

**Focus stage** gives the band and highways the full width of the window.
Play **Open Stage** to see the camera move from keys to guitar and drums.
For an easier start, choose **First Rehearsal** with Keys. Alternate A and S.
Hold each until its tail passes. The diamond shows your last hit and the
short marks show the previous five. Land four consecutive attacks within
20 ms of their targets to get the audience clapping. After the set, choose
**Watch performance → Crowd response** to see the moment again.
Switch off **The room → Concert camera** to keep a wide view of the band.
Choose **The room → Calm** for a still stage, or switch off **Tour scenery**
to play in the original club. See [World Tour graphics](docs/concert-graphics.md)
for the visual cues and desktop test guide.

### Watch the band

In Studio, choose **Copper Wire → Expert → Watch the house**. With Tour
scenery on, the **Band camera** menu replaces Overdrive during autoplay.
Choose **Full band** to see Dex cue Jules into Double Time at 1:11.
Watch Jules turn toward Sol at 1:20. Switch to **Dex · Drums** at 1:27
to catch Dex looking across the kit toward Mira as he plays the next
entrance. **Highway** brings the note lanes back.
The camera resets at the start of a new take. Scored play
always keeps the highway.

For a closer look, stay with Dex from 1:09 to 1:15. Watch him move
across the toms, lift into the crash and leave one hand out on the
ride while the other plays the quiet snare at 1:14. Switch to Mira
for the wide chords, then to Full band. Jules rocks back after playing
two strings together. Sol bends his knees as the bass line drops.

Choose an individual camera to follow the hands. Dex lets the last two fingers
open on a rebound and catches the stick before a fast second tap. Mira
holds one key while her wrist rolls to another. Jules picks across the
strings and Sol alternates two fingers. The stage simplifies fingering.
Use the highway for the notes to play.

Choose **Dex · Full kit** in **Band camera** to see both pedals in
autoplay or a saved performance. In **Copper Wire** on Expert, watch
his left hand (screen right) reach for the crash near 1:11. The heel
on that side lifts before the boot presses the kick pedal. On the
other side, the hi-hat opens as the foot lifts. Switch to **Dex · Drums**
to see how his fingers close over the wood on the return to the snare.
**Full band** shows Jules and Sol shifting from one boot to the other.

To see a musician respond to the audience, play a scored part with
Tour scenery on. Land four consecutive, well-timed attacks to earn
the crowd's claps. After the take, choose **Watch performance** and
select your musician. During the middle two claps they look up,
acknowledge the crowd and turn back to their instrument. During replay,
the band can prepare for your recorded hits. Skip a crash in a second
take and Dex will leave it out of the fill.

To compare the lighting, choose **Full** graphics and watch Dex at 1:11
in two unlocked venues. The light travels along the cymbal as it rocks.
Switch to Jules to see it cross the guitar as he leans. **The room → Lights**
dims the reflections. **Performance** keeps the venue colour along the
edges of the band and skips the moving highlights.

## How it works

- Pick a song from the setlist and a lineup of 1–4 players on drums, keys,
  guitar and bass. Ten starting songs have keys parts, plus five earnable encores.
  **Backline Drive** adds two dedicated guitar arrangements.
- After **House Lights Live** or the beginner rehearsal on solo Chill keys,
  **Paper Planes** keeps E and G on A and S. **Copper Wire** adds stop-time
  syncopation and **Satellite Heart** introduces a climbing broken-chord hook.
  **Voltage Run** has a new score and **Overdrive Horizon** now develops the
  keys line through the sections.
- Press when the note reaches the strike line and hold through the tail.
  If two octaves share a keyboard lane, its hold ends by the next attack.
  MIDI can still sustain distinct pitches independently. Enable optional
  judgment tones in **The room → Timing sounds**.
- Judgment and the song clock run off the **audio clock** (output-latency
  compensated), so scoring stays fair even when you touch volume, tempo, or
  pause mid-song.

## Getting started

Requires **Node 22+**.

```sh
npm ci
npm run dev   # serves the app on http://0.0.0.0:8082
```

## Scripts

| Script              | What it does                                                          |
|---------------------|-----------------------------------------------------------------------|
| `npm run dev`       | Dev server on `0.0.0.0:8082`                                          |
| `npm run build`     | Production build (plus DB migration)                                  |
| `npm run typecheck` | `tsc --noEmit`                                                        |
| `npm run lint`      | `eslint .`                                                            |
| `npm test`          | Script tests (`node --test`) plus platform unit tests                 |
| `npm run test:first-show` | Real-time take, replay, personalized gig, MIDI connection across screens and Studio reload on desktop |
| `npm run test:live-set` | Custom bills, transitions, rallies, scoring, first-riff encore, full concert seeking and replay after reload |
| `npm run test:career` | Empty save, five venue passes, stage partners, signed cards, encores, backstage taps, platinum and reload on desktop |
| `npm run test:portable-tour` | Transfer scores, a MIDI highway, a recording and a setlist between desktop profiles. Check cancellation, corruption, quota rollback, retry and merge. |
| `npm run test:session` | Playwright session regression — needs Chromium and `npm run dev` running |
| `npm run test:practice` | Section boundaries, repeated takes, count-ins and imported audio seeking |
| `npm run test:practice-loop` | Custom endpoints, imported tempo changes, scoring isolation and continuing after reload |
| `npm run test:targeted-practice` | Results recommendations, passage selection and preserved practice setup |
| `npm run test:setup` | Soundcheck, MIDI routing and saved-setup browser regression |
| `npm run test:gamepad` | Standard gamepad, input timing, contrast, scored holds and reconnection |
| `npm run test:drawer-focus` | Desktop keyboard navigation, nested dialogs and focus recovery |
| `npm run test:calibration` | Desktop timing check, MIDI profiles, corrected scoring and holds |
| `npm run test:imports` | Chart/MIDI import, playback, saved songs and mobile regression |
| `npm run test:audio` | Real WAV/MP3/FLAC import, backing playback, storage and rhythm-input regression |
| `npm run test:audio-drums` | Desktop drum drafts, correction/export, original backing, MIDI lanes and reload |
| `npm run test:full-band-import` | Desktop four-stem import, shared timing, mixed lineup, MIDI routing, original backing and reload |
| `npm run test:transcription-benchmark` | Real desktop audio imports vs pinned independent references; [method and limits](docs/transcription-benchmark.md) |
| `npm run test:guitar` | Authored strings/frets, exact-pitch MIDI, arcade strums, holds and touch |
| `npm run test:guitar-import` | Desktop MusicXML/string-fret imports, correction/export, reload and exact-pitch playback |
| `npm run test:tour` | World Tour selection, replay scores, motion settings and strike alignment |
| `npm run test:concert` | Four-player gestures, stereo applause, video walls, camera controls and fixed targets |
| `npm run test:live-set` | Custom setlists, set breaks, stadium encore and concert replay |
| `npm run test:score-chase` | Import a MIDI, race the band, challenge the saved performance and check setup changes |
| `npm run test:replay` | Scored performance, highlight, seeking, score isolation and best take after reload |
| `npm run test:graphics` | Concert rendering, lane targets, reduced motion and saved/live strum arrows |

## Player experience

Playback controls stay above the highway. **Focus stage** expands the playfield;
**Try beginner rehearsal** starts solo keys at 75% tempo with Chill timing, guide
and click enabled. Results show the judgement breakdown, sustained notes, a
personal best and a practice tip, with replay and next-song actions.

### Concert replay

After scoring points in a full set, choose **Watch performance** to see the
band without the note lanes. The gold mark on the timeline leads into your
strongest passage. **Jump to highlight** goes straight there. Pause to inspect
a moment, drag the timeline to scrub, or use the arrow keys to skip five
seconds. Press **Esc** to go back to the results. **Play again** starts a
fresh scored set.

Use **Band camera** to follow a musician or hold the whole band in frame.
Choose **Director** to return to the usual replay shots. You can change
views while paused and compare the same moment from each angle.

**Crowd view** or **C** switches between your chosen camera and a wide view
from the pit, even while paused. It is available with Tour scenery and
the crowd turned on. **Finale** starts playback two beats before the last
four beats of the current song. It follows tempo changes on imported MIDI
and works on each song of a saved concert. Neither control changes scores.

When you match or beat your personal best, **Watch best take** becomes
available for the same song, arrangement, difficulty, tempo and lineup.
The browser keeps the best take on this device in IndexedDB. It stores notes,
timing, judgments, venue and mix settings. The band plays these events with
the song's accompaniment or your local backing track. Replays contain no
microphone audio, video or copies of imported recordings. Removing an imported
song also removes its stored takes. Scores from before this feature have no
replay. If storage is unavailable, use the results screen before leaving.

Practice and autoplay do not create replays. Watching cannot earn stars,
change your score or advance a practice goal. **The room → Concert camera**,
Calm and system reduced motion still apply. Each take supports up to 50,000
played notes and 50,000 judgments. Longer performances still score normally.

Results can also suggest a passage with a high share of missed notes or broken
holds. **Practice this passage** opens it with your current setup. Section
practice repeats a passage with a fresh count-in and keeps practice scores
separate from full-song personal bests.

For a shorter phrase, open **Custom loop** beside **Explore song** in Studio.
Drag A to the first beat and B to where the next phrase begins. The bars
show note density for your lineup. Drag the shaded range to move both
markers or use the arrows beside each time to move one beat. The two
arrows at the right shift by a whole loop. Times follow the original
song, including changes in tempo.

Choose **Use loop**, then **Start set**. Turn off **Repeat section** to
finish after this take. Studio bookmarks your loop when a scored rehearsal
starts. Choose **Full song** to leave practice.

In section practice, **Build up tempo** is an optional goal from 50%–125% in
five-point steps. Two consecutive strong scored takes raise the tempo; difficult
takes hold it. Guitar play-along advances only when you confirm readiness.
Take history, the best clean tempo and the next step stay on this device.
See [progressive practice](docs/progressive-practice.md) for the rules and limits.

**Soundcheck** enables audio before a set so you can try mapped keys, pads, or MIDI
without scoring. Choose a device and channel for each part; automatic routing
sends channel 10 to drums and other channels to the first available melodic part.
Each MIDI note plays one part. Explicit channel assignments take priority over
all-channel assignments, followed by automatic routing; ties follow lineup order.

In Studio, open **Soundcheck → Calibrate timing** before a set. Choose the
computer keyboard or a connected MIDI input and start the test. Listen for four
clicks, then press **Space** or play a single note on each of the next eight.
Review the suggested correction and choose **Apply timing**. You can also enter
a value from −150 to +150 ms or reset just that input. Positive values compensate
for late taps. Each correction stays in this browser and affects Studio scoring,
including holds. Playback and the House Lights opener keep their original timing.

Your song, lineup, difficulty, tempo, guide, click, volume, focus view and MIDI
assignments are remembered on this browser. Returning to Studio always opens a fresh ready
set. Enable sound in Soundcheck or start a set to hear Studio. A missing
assigned device stays marked disconnected until you reconnect or choose another input.

Leaving the window, hiding the tab, disconnecting a MIDI input, or opening a
settings panel pauses the set. Resume is deliberate. The game bundles its fonts
locally, and the keyboard/piano controls support focus and touch cancellation.
See `docs/player-polish.md` for the acceptance boundary.

A next-strum cue stays readable above the highway. **Strum arrows** offers an optional, saved ↓ down / ↑ up practice
pattern on guitar and rhythm charts. These are beat-grid suggestions, not
directions detected from imported recordings or an additional scoring rule.
On real-string arrangements, **Picking guide** shows the current and following
suggested strokes in the cockpit while the highway keeps its fret numbers.

The full acceptance loop from `docs/session-stability.md`:

```sh
npm ci && npm test && npm run typecheck && npm run build
npx playwright install chromium
npm run dev        # in one terminal
npm run test:session
```

## Controls

- **Enter** starts/pauses when the stage has focus; **Escape** pauses or closes a panel.
- **Shift+R** resets while paused/ready; unmodified R remains a playable keys lane.
- **Space** also hits the single lane in solo rhythm charts. Focused buttons keep
  their normal Space/Enter actions. **Reset set** returns to ready; **Restart set**
  in the pause panel starts a fresh take.

- **Keyboard** — one lane per key, per instrument:
  - Drums: `Space D F G H J`
  - Keys: `A S W E R T Y U I O P [`
  - Guitar: `Z X C V B N M , . / ; '`
  - Bass: `1 2 3 4 5 6 7 8 9 0 − =`
- **Pointer / touch** — tap the on-stage lane pads, or play the piano guide and
  the stage canvas directly.
- **MIDI** — hit *Connect MIDI* (no sysex). Note-on hits the lane, note-off
  releases the hold; devices plugged in after connecting are picked up
  automatically.

## Real strings and frets

**Backline Drive** is a 16-bar original guitar riff in standard tuning. Its six
lanes represent strings **6 low E → 1 high E**; the number on each note is an
actual fret, with **0 = open**. The next-shape guide shows which strings to play.
Chill starts with single notes, Standard adds two-string power chords, and
Expert adds three-string voicings and offbeat attacks. A spatial fretboard shows
the next fingering and previews the following shape, with open/skip markers and
explicitly cropped fret ranges. It sits beside the highway during desktop play.
Passage practice and slower tempo retain the same physical fingerings.
During play, a musical beat readout and approach track help you prepare each
shape for the strike line. Pausing freezes the cue; final sustains stay separate.

Connect a MIDI-capable guitar or pickup to score exact pitches and note-off
sustains. The cockpit shows received notes, octave/pitch/repeat feedback and
individual chord tones already matched. Octave substitutions are not accepted. MIDI pitch scoring does not
verify the physical string or fingering; the authored positions are guidance.
A normal guitar cable/audio interface does not produce MIDI, and live audio
pitch detection is not implemented. Choose **Play along** to follow the
synthesized band and guide without scoring. **Connect guitar MIDI** brings
Soundcheck into view; connecting does not start a take. See
[Guitar cockpit](docs/guitar-cockpit.md) for presentation and acceptance details.

**Backline Drive · Arcade** provides optional keyboard/touch play: hold
`Z X C V B`, then strum with `↓`, `↑` or `Space`. Match every button in a chord
and keep holding through the tail. Touch supports several fingers; keyboard or
assistive activation of the on-screen fret buttons toggles them. These five
buttons are not physical guitar strings or frets. MIDI remains available on
the real-string arrangement and the existing songs.

## Imported songs

From the opening screen or Studio, choose **Import songs**. Drop in one file.
For MIDI, choose **Play as** when the song has several parts. Press **Listen**
to hear the band and watch your part, or drag the slider to check a passage.
The keys under the strike line are the ones to press. **Add to setlist**
loads your selection. Press **Start set** when you're ready to play.
MIDI and recording previews use the tempo you set in Studio. If a rhythm
chart has no recording attached, **Listen** plays a tap for each target.

For a recording, start with **Rhythm**. The highway follows the original
audio player, including when you seek. Choose an instrument draft for more
detail. Use **Preview note highway** to check the applied edits. On drums,
simultaneous hits on one pad count once and the backing keeps both sounds.

The importer reports checking, decoding and rhythm-analysis progress. Close the
library to cancel; long analysis yields so the controls remain responsive.

- **MP3, WAV, FLAC and other browser-supported audio** generate a single HIT
  lane from detected attacks. Press the shown key or Space, tap the pad or play
  any MIDI note. Choose **Edit rhythm** to hear the recording with the hits,
  move a hit by 10 ms, add a missing hit or delete an extra one. You can change
  the estimated count-in BPM without moving a single hit. Choose **Apply
  corrections** to update the preview. Choose **Drums (draft)**
  to estimate separate kick, snare and hi-hat targets instead. Review hit times
  and drum types, add/remove hits, correct count-in tempo without moving notes,
  and download the chart. Drum-only stems work best; this is an editable estimate,
  not source separation or a complete drum transcription. Audio is limited to
  50 MB and six minutes. Recordings and stems keep their original pitch at
  50%, 75%, 100% and 125% tempo. See [practice playback](docs/pitch-preserving-practice.md).
  To use SparkSuite Stem Lab files, choose **Drums (draft) → Use a separated drum
  stem**, select the original song and its `drums.wav`, then **Build from drum
  stem**. Detection uses the stem; saved playback uses the original song. Leading
  silence stays intact, and a shorter stem ends without shortening the song.
  **Keys (draft)** estimates keyboard pitches, chords and holds with a local
  Basic Pitch model. Select a clean recording or an original-song + piano-stem
  pair, then review pitch, timing and length. Transcription runs in a cancellable
  worker; audio stays local. See [keyboard drafts and limits](docs/keyboard-audio-drafts.md).
- **MIDI (.mid/.midi)** keeps tempo changes, chords, holds and named section
  markers from format 0 and 1 files. Use **Next tempo** and **Previous tempo**
  under the highway to hear a change. Choose a part, then **Add to setlist**.
  The stage plays General MIDI drums, guitar, bass and keys with its own sounds.
  Use beat-based timing and 20–400 BPM. Files up to 4 MB are supported.
  SMPTE timing and format 2 are unsupported.
- **Stage charts (.midistage.json):** validates versions 1/3 pitch charts and
  explicit version 2 rhythm charts, plus version 4 six-string arrangements with
  tuning and authored string/fret positions. Referenced audio in JSON is not attached
  automatically. Limit: 4 MB. See `docs/chart-format.md`.

- **Guitar tablature (.musicxml/.xml):** imports an uncompressed, constant-tempo
  MusicXML export with one authored six-string TAB staff. Expand repeats before
  exporting. Review and correct note times, lengths, strings and frets, then
  download a reusable Stage chart. Compressed `.mxl`, direct Guitar Pro and PDF
  tabs are not supported. [Details and limits](docs/guitar-import.md).

Up to 12 imports are remembered in this browser: chart metadata in local storage,
original audio in IndexedDB. Files are processed locally and are never uploaded.
See [audio drum drafts and the stem handoff](docs/audio-drum-drafts.md) for the
current drum limits, or [keyboard audio drafts](docs/keyboard-audio-drafts.md)
for the piano/keyboard workflow. See [full-band stem imports](docs/full-band-stem-import.md)
for combined drum, keyboard, guitar and bass parts, independent review tabs,
corrected-part audition with the original recording, count-in review and MIDI setup.
If storage is unavailable, the current visit remains playable and a warning
explains what was not saved. Reimporting the same file does not duplicate it.
Remove imports from **Your songs**; the original files are unchanged. Parts with
no notes are disabled so every selected highway has something to play.

## The room

The stage feel is customizable — concert camera, shake, juice, bloom, punch, lights, crowd,
trails, gobos, and moving-head cues — with Calm / House / Arena presets. Your
settings persist in `localStorage` and are validated against the preset on
every load.

## Session-stability contract

The rules `docs/session-stability.md` guarantees:

- Live **volume changes** preserve score, combo, held notes, position, and
  playback state.
- Guide and click settings can be changed while **paused** and take effect on
  resume.
- Changing **song, lineup, difficulty, or tempo** starts a fresh ready session;
  a paused session must not keep a misleading Resume button after its chart
  changes.

The Playwright session regression enforces this with a controlled song clock:
a scored hold through four volume changes, pause, listening-option changes,
resume, release, song completion and saved score — plus a check that a tempo
change while paused creates a fresh session.

Audio import shows decoding and rhythm-analysis progress. **Cancel import** stops
the pending import while keeping the library open and returns focus to file
selection. Cancelling discards late results and preserves the selected song.
