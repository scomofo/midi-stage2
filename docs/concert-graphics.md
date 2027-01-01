# World Tour graphics and strum guide

Open **World Tour** and select an unlocked venue. The stage changes immediately
in setup. A paused performance keeps its original venue and rewards through
the last note. Your new selection applies to the next set.
The Rehearsal Garage is open from the start. Earn three stars in each room. Career totals unlock Neon Circuit Club
at 3, Metropolis Music Hall at 7, Sunburst Amphitheater at 12 and World Arena
Stadium at 18. The game saves your selection in this browser.

**The room → Tour scenery** is on by default. Turn it off to return to the original
club backdrop and highway. Your venue selection stays saved. Switching between
Calm, House and Arena preserves the scenery setting.

**The room → Concert camera** follows the band between phrases. Play **Open
Stage** in **Focus stage** to see keys, guitar and drums take turns before
the full band comes into view. In Sunburst Amphitheater and World Arena
Stadium, the featured musician also appears on a live video wall when the
lights are on and the stage is at least 960 by 410 pixels. Turn the camera
off for a wide shot without close-ups. Shake and punch have separate controls.

In **Watch the house**, use **Band camera → Director** for automatic
portraits and two-shots. Replays start with Director. See the
[director’s notes](concert-direction.md) for the film references, lighting
choices and the Copper Wire review sequence.

## After the last note

A spotlight stays on the microphone when a scored set ends below three
stars. Three or more stars bring out a record. The first stadium clear
and first platinum show unlock distinct endings. **Watch tour highlights**
visits the five venues in order with the band's Backstage illustrations.
The highlights use the saved first-clear passes. Older saves with missing
passes show only the venues for those stops.

In Calm or with reduced motion, concert handoffs, the final bow and the
results artwork stay still. The highlights open on your career totals.
Select a numbered stop to see its first-clear pass or press **Replay**
to advance through the stills automatically.

## Graphics quality and timing

The stage and note lanes share logical coordinates. In Full the artist and
crowd layers paint directly to the display. In Auto the game samples the
browser’s animation callbacks during active playback. It ignores single
stalls, stopped previews, manual seeks and gaps longer than 250 ms. Sustained
slow frames move through two levels of lower stage detail. Recovery takes
about four seconds of smooth frames per level.

Balanced limits stage textures to 1152 × 720 and Performance to 800 × 500.
If Performance repeatedly sees gaps above 34 ms, the stage limit falls
to 640 × 400 at the same aspect ratio. About four seconds of smooth play
restore the larger surface. This also applies when Auto reaches Performance.
Full keeps the display resolution. In Performance a recent live background may
be reused for up to 32 ms. The renderer still draws the notes, indicators
and judgments at display resolution on every frame. Pause, venue changes,
rewinds, boosts and newly loaded band artwork bypass that reuse. Replay keeps
its own measurements. Calm and reduced motion reuse the parked full-size art.

Each player slot reuses its stationary track surface until geometry, lane
count, strings, contrast or boost changes. The moving beat lines, sustains,
inputs, hits and labels still use the live song position. One venue's pit
portraits, stands and matching rim light can be reused when opening a film.
Performance uses one moving cone per fixture and fewer secondary light
projections. The band poses and the player's chosen pattern remain live.

Trusted keyboard, MIDI and pointer events use the same output clock as
the chart. The game discards stale attacks queued before start or resume
or over 250 ms ago. Releases still clear held inputs. Controller polling
and events without a compatible timestamp use dispatch time. Calibration
applies once. A miss already recorded by the judge stays final.

## How the stage works

The desktop design keeps the notes, targets and feedback readable while the
room responds to the song. React owns the [performance HUD](performance-hud.md)
and controls. Canvas2D draws the stage in two passes.

1. `StageRenderer` gives the back wall a slower push than the band. The
   monitors, cables and pedals at the front move a little faster. All three
   layers share the same floor mark. The front rows stay in place during a pan.
   `tour-art.ts` paints the static scenery once per venue, viewport and device
   pixel ratio, capped at 2×. The renderer keeps one backdrop at a time.
2. The renderer restores the transform before drawing the highways and judgments.
   Camera shake and punch stay behind the notes. The same projection drives
   strike targets and pointer hit testing. Changing venues leaves the timing
   windows and scoring rules intact.

The same stage appears in a replay. The lighting follows song time so a seek
returns to the same cue. Each renderer keeps the current room’s edge lighting
on a copy of the band artwork. The Lights slider dims the beams, edge colour
and reflections. Calm and reduced motion keep the room still. Switching off
Concert camera parks all three layers while the band keeps playing.

### Under the Lights

The stage and replay share ten truss positions. Each beam has an origin,
a target on the floor and a width. The band samples these beams at the
height of each musician’s face and instrument before the camera moves.
The same lighting reaches the video wall. Park fixes the aim. The controls
for intensity, applause and solos still affect brightness.

For each view of a head, the renderer uses the outline and brightness of
the illustration to make two small masks. It reuses them while the lamps
move. Light catches the exposed edges and raised curls. The two colours
stay on their own sides of the stage when the musician turns around.
The shoulders follow the torso. The cymbals reflect the light as they
tip, the finish on the guitar and bass catches it as the player leans,
and Mira’s hands cast shadows on the keyboard.

Full and Balanced draw these effects. Performance keeps the cached edge
lighting and skips the extra reflections. Calm and reduced motion retain
their still poses. The highway and hit testing are independent of this pass.

During a phrase the guitar and bass players shift their weight through the
hips and knees with both feet planted. Watch the fretting hand move up the
neck in a close-up. The keyboard player releases each wrist separately and
the drummer can reach the floor tom with the free stick.

Venue previews come from `public/art/venues/`. The setlist and tickets add a
local pattern based on note counts per bar, grouping adjacent bars on long
charts. This uses chart data and works without access to the recording.
The live stage draws independently of the preview files.

`tour-celebration.ts` adds a distinct light pattern in each room during
streaks, Overdrive and encore transitions. The last four beats of a full
encore trigger a closing cue. Last Light adds two staggered firework bursts
above the band. The effects follow the song clock and freeze during pause.
Calm, reduced motion, disabled Tour scenery and zero light intensity suppress
these cues. The unlock melody and final cadence use the crowd volume control.

### From the audience

Choose **Crowd view** in a song replay or full concert to keep the entire
band in the shot. Press **C** again to restore the previous camera. **Finale**
plays from six beats before the song ends, or from the start of a shorter song.

Twelve portraits share one cached sheet with the hand poses. Each spectator
keeps the same seat, rhythm and delay through a seek. A successful strike
in a full set earns a closing response, including on one-section imports.
The stage and spectators use the same final four beats from the song’s
tempo map. Practice and autoplay skip the earned response.

| Venue | What to watch for |
| --- | --- |
| Rehearsal Garage | Friends jump and raise scarves under the warm bulbs. |
| Neon Circuit Club | The two banks answer with batons and equaliser lights. |
| Metropolis Music Hall | The hall claps in time as the brass fan opens. |
| Sunburst Amphitheater | A wave moves outwards under the pennants and gold trails. |
| World Arena Stadium | Phone lights sweep inwards as the drum emblem forms overhead. |

Calm and reduced motion hold the audience still. Lower Crowd to hide
the audience and its replay camera. Lights controls the closing fixtures,
while the hit effects setting controls the falling foil.

## From record sleeve to stage

House Lights starts with a record sleeve. During a take the illustrations
follow the keys player, the drum break and the guitar answer, then show
the quartet for the chorus. The portraits use a local WebP derived from
the existing cast. Studio keeps its separate articulated performers.
In House Lights Live the keys and guitar take turns in the spotlight.
The drum riser, feet and floor shadows stay above the note highway.
A practice section starts with the same lighting cue as the full song.

## What moves

- **Count-in and sections.** Four lamps lead into the downbeat. Beam width
  follows chart section names, with a sweep along the stage edge at transitions.
  A recording with a single unrecognized section gets a repeating light cycle.
  The renderer cannot identify verses or choruses from audio.
- **Music.** Chart beats and bar accents drive pulses. A pre-master analyser
  adds bass and overall level from the backing bus. Master volume can be muted
  without losing this response. The microphone, monitor, guide tones and
  metronome stay out of the analysis.
- **Band.** The original local atlas at `public/art/band/club-band.png` supplies
  four illustrations from the Canva source sheet. `tour-band.ts` moves heads,
  shoulders, arms and wrists while the players keep their feet planted.
  A keyboard chord can move both hands. A crash and kick can land together.
  Guitar strokes follow the picking guide. Played parts react to the actual
  hit time and accompaniment follows chart onsets. Use the highway for
  precise finger positions. On strong entrances the drummer gives a cue,
  the guitarist and bassist dip together and the keyboard player nods.
  An earned spotlight follows the musician who brought the crowd in.
  Procedural performers appear while the atlas loads and
  remain available on a decode, network or dimension error or a 15-second timeout.
- **Drums.** A tap mostly moves the wrist. A hard hit travels through
  the shoulder, rotating the upper arm and carrying the sleeve with it.
  The elbow position used to paint the arm also sets the start of the
  forearm when solving for stick contact. Each side settles independently.
  Two quick strokes on one surface share a rebound. The faster the
  double, the lower the wrist travels. During a ride pattern, the free
  hand takes a quiet snare unless it is needed for a hat or floor tom.
  The thumb and index finger hold the pivot while the back fingers open
  in sequence. A short double closes them early. The wrist bends behind
  that pivot so a different grip never moves the stick tip off its target.
  Draw both ends of the stick behind the hand and wrist. Mirror the
  fingers around the shaft, with the thumb on the inside of each grip.
  On the return from a cymbal, the bead sweeps up and out toward the
  audience to stay clear of the elbow and face.
- **Drum pedals.** The heel and toe share a hinged board. The ankle
  leads the kick, the beater returns before the heel settles and the
  trouser cuff follows the boot. The beater itself is behind the drum
  head. An open hat (46) releases the plates. A closed strike (42)
  uses a hand and a pedal closure (44) leaves both hands free. A tight
  pair of plates rocks together. The full kit camera includes the pedal
  mounts and uses the same timing and lights as the portrait.
- **Balance.** A tom run carries Dex across the seat. Jules and Sol
  bend the supporting knee and lift the opposite heel around the toe.
  Mira shifts behind a fixed piano, with both boots on the floor.
- **Keys and strings.** Each of Mira's fingertips has a separate target.
  The key stays under the finger as her wrist rolls. Distant octaves fold
  into two five-finger spans. Jules uses the authored string and fret when
  available. An open string needs no fretting finger. Sol alternates index
  and middle fingers and curls each back after a pluck. Plain MIDI supplies
  pitch, so register guides the animation. The highway remains the guide
  for precise playing.
- **Recorded attacks.** A live player moves on confirmed hits. In a saved
  take the renderer can look ahead up to 320 ms in playback time, reading
  at most 48 upcoming judgments. Only successful attacks prepare a stroke.
  The same chord grouping and stroke counts drive preparation and contact.
  Sound, crowd, score and replay position still use the original cursor.
  Older recordings need no conversion.
- **Phrasing.** Dex carries his weight from the rack toms to the floor
  tom. Mira looks along the keyboard before a wide chord. Jules rocks
  back as a double stop rings out. Sol sits into a descending bass line
  a little later. Simultaneous pitches share one gesture. Nearby accents
  overlap without adding a second full swing. Backing parts can prepare
  up to 300 ms ahead for these gestures. The player's gestures use the
  recorded attacks, so an unplayed note cannot initiate one.
  Each frame samples the same short history in playback seconds on
  stage, while paused and after a seek.
- **Faces and cues.** At section changes and four-bar turns, the band
  checks for an active part and another part about to enter. One player
  glances over before the other answers. The eyes lead, then the head
  turns and the shoulders follow. The shoulders settle last. The turns
  follow song time and never trigger notes. A rhythm-only chart and a
  single active instrument have no partner cues.
- **Head and torso rotation.** The four front portraits in
  `public/art/band/front-views.webp` were generated from the stage cast.
  The sheet is 1254 pixels square, in the same order as the body atlas.
  The two views share the cheek, temple and jaw measurements. The renderer
  calculates one outline per angle and caches left and right turns separately
  to keep hair parts, brows and highlights on the same side. If the extra
  sheet cannot decode, the original head projection still works. Each torso
  pivots from the waist. The arms follow the shoulders while the kit and
  keys stay put.
- **Acknowledging the audience.** During the middle two claps of an earned
  ovation, the featured musician meets the audience's gaze. Each player
  has a different tilt and nod. The smile follows the nod. Replay uses the
  saved clap times. A duet takes priority over the crowd.
- **Camera.** With Tour scenery on, Watch the house offers Highway,
  Full band and one camera per musician. Replay offers Director in place
  of Highway. Selecting a performer holds the shot through transitions.
  Calm and reduced motion let the viewer choose a still close-up.
- **Audience and Overdrive.** Clean playing brings up hands, clapping and
  phone lights. Mistakes cool the crowd and rests let the reaction fade.
  Streaks and Overdrive send waves through the wings. Demo play earns no
  applause. The crowd control sets the volume. The game loads a generated
  stereo effect from `public/audio/tour-audience.mp3` without delaying the
  count-in. Phrases use its quieter claps and Overdrive uses the full roar.
  A synthesized cheer covers slow loads and browsers that cannot decode it.
- **Crowd response.** Four consecutive attacks by one player within 20 ms
  of their targets earn four claps. A chord counts once. A missed or extra
  note, broken hold, off-centre attack or gap over three seconds resets
  the run. All players share a cooldown of at least eight seconds. The
  response needs space for four contacts before the song ends. Fans follow
  the beat markers, skipping very fast subdivisions. On a one-lane audio
  import they follow the corrected hits. The player leads the first clap
  and the others lean in on the second. The replay opens to a wide shot.
  Each mint diamond marks a first clap. Choose **Crowd response** to
  hear the lead-in and jump between responses. Older takes still play.
- **Last Light.** When judging closes, the game commits the result and starts
  saving the replay as usual. Full songs with a hit and **Watch the house** get
  a 2.25-second closing shot. Autoplay has a visual crowd response only.
  The song clock stops. The stage samples releases on a separate clock and
  the audio engine lets the existing room impulse decay. Starting again
  clears that tail. Choose **View results** or press Space, Enter or Escape
  on the stage to skip. Practice, the introductory gig, live bills, zero-hit
  scored takes, Calm, reduced motion and disabled tour or camera skip the hold.
  See [Last Light](concert-direction.md#31-last-light) for the shot timing.
- **Quiet modes.** Calm and system reduced motion park the band, lights and
  audience, suppress sparks and camera movement, and preserve note travel,
  judgment cues and the boost label. Beat and section cues use song time so
  pausing and seeking preserve musical alignment.

## Reading the highway

In a wide solo view, the venue sits left of the highway and grades appear on
the right. Current and upcoming chords appear below the targets when harmony
is available. With several players, each highway carries its own player label,
streak and multiplier. **The room → Grade callouts** shows the latest grade
beside a streak. The diamond shows the latest successful attack. Small
vertical marks show up to five earlier hits. Left is early and right is late.
The centre band matches the results screen at ±20 ms. The displayed time
includes input calibration at every speed. Scoring windows are unchanged.

Round drum heads, wide bass targets and faceted keys distinguish parts by shape.
Drum symbols include a kick bar, a snare dot and cymbal slashes.
A missed note marks its target with a cross and an extra input with a ring.
A completed hold earns a check and a broken hold leaves a split line. Dense
passages use smaller note faces and narrower sustain trails. The renderer
counts nearby onsets in time order and keeps earlier active holds visible.

### Strum arrows and picking

Enable **Strum arrows** beside the listening controls for a guitar player or a
rhythm chart. The setting persists locally and can change mid-song. The next
suggestion skips judged and held notes, keeping an unplayed stroke through its
late-hit window. On real-string charts, **Picking guide** places directions in
the [guitar cockpit](guitar-cockpit.md) so the highway can show the actual fret
numbers, including open **0**.

The suggested eighth-note pattern uses **↓** on full beats and **↑** on half
beats, relative to the chart's beat grid and first-beat offset. Simultaneous
notes share one suggestion. Skipping a note leaves the following directions
unchanged. Physical strum direction is unscored. Imports cannot recover a
player's original stroke pattern, particularly for swung or faster subdivisions.

## Desktop verification

Start the development server with `npm run dev`. In another terminal, run
the following commands against its URL.

```sh
npm run test:tour -- http://127.0.0.1:8082
npm run test:concert -- http://127.0.0.1:8082
npm run test:graphics -- http://127.0.0.1:8082 --desktop-only
```

- `test:tour` seeds an unlocked career in a fresh Chromium context. It checks
  live selection, saved scenery and venue settings across reload, five distinct
  cached rooms, boost lighting, Arena motion and quiet frames. It replays the
  same keys passage in each venue and mode, comparing pointer targets, grades
  and scores. A separate guitar chord checks that the picking guide preserves
  every fret numeral.
- `test:concert` plays four parts through the keyboard controls with a fixed
  song clock. It checks gestures, applause, video walls, pause, demo,
  reduced motion, saved camera settings and lane hit testing.
- `test:graphics` covers dense chords, multiplayer, hold feedback, strum cues,
  motion settings, caching and real Web Audio routing. It uses immediate and
  delayed 90 Hz sources to check backing response, isolation and muting.
  `npm test` adds deterministic checks for signal readiness and cue timing.

Set `SESSION_SCREENSHOT_DIR` to a subdirectory of `/workspace/screenshots` to
save captures. These scripts use Chromium software rasterization for stable
pixel comparisons. Frame timings include readback and cannot establish 60 Hz
performance on a physical laptop. Real controller latency, speaker output and
player readability still need hands-on evaluation.
