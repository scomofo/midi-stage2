# MIDI Stage roadmap

| Order | Work | Status |
| --- | --- | --- |
| 1 | Song arrangements and importing playable highways | On the development branch |
| 1a | Poster typography from House Lights to replay | Implemented, awaiting player feedback |
| 1b | Menu controls, icons, focus and motion | Implemented, awaiting player feedback |
| 2 | More accurate highways for imported songs | Implemented, awaiting player feedback |
| 3 | Band performance, crowd reactions and feedback on player timing | Implemented, awaiting player feedback |
| 4 | Career progression and reasons to revisit venues | Implemented, awaiting player feedback |
| 5 | Final controller, accessibility and performance checks | Desktop changes implemented, physical controller playtest pending |
| 6 | Concert art, musician animation and lighting | Implemented across five venues, desktop playtest pending |
| 7 | Audience movement, crowd camera and concert finales | Implemented in live sets and replays, desktop playtest pending |
| 8 | Adaptive graphics and input timing | Implemented and tested in desktop Chromium, hardware timing checks pending |
| 9 | Frame stability, controller polling and device timing | Implemented for desktop, physical playtest pending |
| 10 | Opening titles, concert transitions, results and tour highlights | Implemented for desktop, player feedback pending |
| 11 | Solo phrases, difficulty progression and stage partner assists | Implemented for desktop, physical playtest pending |
| 12 | Head to Head duels, signature rematches and poster collection | Implemented for desktop, player balance feedback pending |
| 13 | Your Music, Your Tour. Imported concert setlists, band races and personal bests | Implemented for desktop, player balance feedback pending |
| 14 | Take Your Tour With You. Offline backups for imported songs and performances | Implemented for desktop, cross-device playtest pending |
| 14a | Band animation. Independent drum strokes and phrasing for all four players | Implemented for desktop, musician feedback pending |
| 15 | Soundcheck. Shoulder movement, facial expression, cues between musicians and selectable cameras | Implemented for desktop, musician feedback pending |
| 16 | In Concert. Head turns, torso rotation and a look toward the audience | Implemented for desktop, musician feedback pending |
| 17 | In the Pocket. Individual phrasing, connected drum strokes and hand choice during ride patterns | Implemented for desktop, musician feedback pending |
| 18 | Close Up. Front portraits and individual responses to the audience | Implemented for desktop, musician feedback pending |
| 19 | Under the Lights. Venue lighting on faces, hair, clothing and instruments | Implemented for desktop, physical device checks pending |
| 20 | Hands On. Grip, finger contact and preparation for recorded hits | Implemented for desktop, musician feedback pending |
| 21 | Grounded. Matched drum grips, pedals, seated balance, stance and a full kit camera | Revised in phases 23–25, musician review pending |
| 22 | Custom A–B loops for the Studio setlist and imported songs | Implemented for desktop, player feedback pending |
| 23 | Dex’s grip and elbow motion | Implemented, revised in phases 24–25 |
| 24 | Captured crash and cymbal returns | Implemented, extended in phase 25 |
| 25 | Captured snare, toms, ghost notes, doubles and grip release | Implemented, musician review pending |
| 26 | Picking, strumming, fretting and adapted bass plucks | Implemented, musician review pending |
| 27 | Independent keyboard hands and posture | Implemented, musician review pending |
| 28 | Glances, shared phrasing and recovery reactions | Implemented, player review pending |
| 29 | Director camera, lighting and concert film references | Implemented, visual review pending |
| 30 | First Light. Hold the opening wide as each musician enters | Implemented for desktop, visual review pending |
| 31 | Last Light. Stay with the players through the release and audience response | Implemented for desktop, player review pending |

## 1a and 1b. Desktop playtest

[Player polish](player-polish.md#poster-typography-and-controls) records the
chosen faces, weights and control states. Use the same song, lineup and
playback position when comparing against the original build at `5a0c5a7`.

- Ask a player to import a long song title, pick a part and start a set.
  Check that they can spot the song, enabled instruments and next action.
- Ask which key to press on a fast passage before explaining the layout.
  Try both a computer keyboard and a MIDI keyboard. Check C♯, D♭, 1/I/l,
  0/O, Space, frets 10–24 and six-digit scores.
- Compare solo and four-player layouts at 1280 × 720, 1440 × 900 and
  1920 × 1080, at 100% and 125% zoom. Keep the highway, score and playback
  controls visible in Focus. Look for clipped prompts on dark and bright stages.
- Try count-in, a hold, Overdrive, pause, results and replay. Test keyboard
  focus, reduced motion, a cold offline launch and a saved setup. Keep chart
  timing, input bindings and scoring unchanged.

## 2. Imported song timing

MIDI tempo changes now carry through the highway, metronome, practice and
replay. Named MIDI markers become practice sections. The preview shows the
tempo curve and offers controls to jump between changes.

Recordings use the actual detected hit times. In **Edit rhythm**, audition a
three-second window against the original, add or remove hits, adjust timing
and set a separate count-in BPM. See [player checks](player-polish.md#song-import-timing).

The next playtest should include a live drummer, a quiet intro and a dense
mix. Track which attacks players correct and whether the count-in helps them
find the first beat. The audio importer still estimates a single count-in
tempo. The MIDI importer follows an explicit tempo map.

## 3. Live performance

The band cues entrances and responds to the player who earned the audience's
four claps. A live gauge shows timing beside the grade. Replays remember
the moment and offer a shortcut back to it. See [concert graphics](concert-graphics.md#reading-the-highway).

Playtest **First Rehearsal** and an imported track with the crowd on, then
try **Calm**. Look for players correcting early or late hits on their own.
Check whether they can follow the next note during a streak or a crowd
response. Watch the saved take and compare the four claps after a seek.

## 4. Career progression

Each tour pass opens a return show. Beat that room's challenge to keep
a new arrangement of a familiar song. The five [B-sides](../README.md#return-shows-and-b-sides)
work in Studio, practice, custom concerts and replays. Portable tour saves
let players keep the collection when switching browsers or offline builds.

For the next player session, clear the garage and see whether the player
can find both the next venue and the return show. Try the two-key part of
**Basement Tapes** on Chill. Ask the player to add the new song to a live
bill, then restore the career in a second browser. Check that the first
pass, earned songs and band memories survive the transfer.

## 5. Desktop controls and readability

One [standard gamepad](../README.md#play-with-a-controller) can play the
opening riff and an assigned Studio part. Soundcheck shows incoming buttons
and stores a separate timing offset. High contrast works with each lighting
preset. Keyboard navigation covers Soundcheck, World Tour, The room and
Your songs. The [piano guide](performance-hud.md#long-songs-and-idle-previews)
now looks up the nearby notes and sounding holds on long imports.

The browser tests simulate controller input. Complete these checks on hardware
before signing off the desktop release.

- Try one wired and one Bluetooth controller. Check the labels, both analog
  triggers and the timing offset at 75% and 100% tempo. Unplug during a hold,
  reconnect and resume. Check for stuck notes and unintended attacks.
- Play First Rehearsal and Backline Drive · Arcade. Ask a player to identify
  the next lane and distinguish a missed hold from a completed one using Calm
  and Arena, with high contrast on and off.
- With only a keyboard, enable sound, restore a tour and cancel removal of an
  imported song. Verify the return focus with a desktop screen reader.
- Measure frame times on a lower-spec desktop during a dense four-part import.
  Include a seek, a long sustain, a band entrance and an Overdrive burst.

## 6. Concert art and animation

Use [the concert guide](concert-graphics.md) to compare a wide shot, a
solo and a busy four-player chart in House and Arena.

- Watch Open Stage in replay. Check the keys player's wrist releases, the
  drummer's floor tom and the planted feet of both string players. Seek
  across a cut, pause, then return to the same phrase.
- Compare the wood floor of the garage with the arena under show lights.
  Check the edge light on faces, contact shadows and the front monitors.
- Ask a player to follow a sustain through a lighting change on their
  own imported song. Repeat with the camera off and in Calm. Confirm that
  the strike targets stay fixed and the player can still read each lane.

## 7. Audience and concert finales

Play a scored full song in House or Arena. At the results screen, choose
**Watch performance** and switch to **Crowd view**. Press **C** while paused
to check that the timestamp stays fixed. Select **Finale** to see the
closing sequence, then seek back to an earned clap and watch it again.

- Try a short imported song and a MIDI chart with a tempo change near the end.
  In a full concert, check the ending of a middle track and the final encore.
- Ask a player to follow a four-part chart through the last bar. Check the
  lanes during the stadium light formation, with Calm on and off.
- Check the crowd on desktop hardware with headphones. Watch for late palms,
  gestures crossing the band’s faces or visible pauses while changing views.

## 8. Performance and responsiveness

Start with [Graphics quality](../README.md#tune-the-game-for-your-desktop)
on Auto. Play the same four-part section and replay its finale on Full and
Performance. Use the same screen size, controller and volume throughout.

- Check **Recent play** after a busy passage. Confirm that the note lanes
  remain sharp and that pointer, keyboard and MIDI hit the same targets.
- Measure the time from a physical key strike to speaker output on a laptop
  and a high-refresh desktop. Compare the built-in speakers, wired headphones
  and Bluetooth separately. Calibrate each setup before comparing scores.
- Check frame times during a long import, including a tempo change, a pause,
  a seek and an arena finale. Look for isolated long frames as well as averages.

## 9. Frame stability and hardware responsiveness

Follow [Check uneven play](../README.md#check-uneven-play). For each pass
record the browser, screen resolution, quality setting, input and audio
output. Keep the song, venue, difficulty and lineup constant.

- Compare frame timing in an arena set with all four instruments, then
  compare the same take in the replay. A replay has no playable lanes.
  The in-game frame timing readout covers live play only.
- Plug in a controller after starting the song. Confirm each press is read
  before the next judgment and that disconnecting releases holds. Check
  that a held button at reconnect never creates a new attack.
- On physical hardware, compare eight taps each on keyboard, MIDI and
  gamepad. Check the number measured before interpreting median and peak.
  Independent measurements are still needed for key-to-speaker delay.
- Try a long imported chart with many chords. Confirm the first downbeat,
  chord names, pause, tempo changes and replay line up with the recording.

## 10. Curtain Call

Follow [Watch tour highlights](../README.md#watch-tour-highlights) after
a first stadium clear and again after earning platinum.

- Start a take or import a song during the opening. Confirm the first
  input reaches the intended control. Replay the title with reduced motion.
- Finish one set below three stars and replay it to earn a pass. Check the
  advice, score, new stars and availability of the next action on each.
- During a full concert, check that the cue follows the chosen setlist,
  including the fourth slot at the stadium. Pause during the handoff.
- Revisit the highlights through World Tour after a reload. Confirm the
  original stadium score survives a better later performance. Check a
  legacy career without passes, a removed import and a long song title.

## 11. Solo play

Follow [Take a solo](../README.md#take-a-solo). Compare the same passage
using Boost and Take solo at the same charge. Ask players which choice
they made and how they recognized the notes that needed a Perfect.

- Try a keyboard sustain, a drum fill, a strummed chord, a MIDI import
  with tempo changes and a one-lane imported recording.
- Check the last hold on Standard, the three accents on Expert and the
  partner assist. Repeat with two performers and different meter levels.
- Miss an accent and check the advice. Then land the solo, try the next
  difficulty and revisit the moment in the saved replay.

## 12. Head to Head

Use the [rival score table](../README.md#head-to-head) for a desktop
playtest. Check whether players can find the invitation after clearing
the garage, understand a lead change and explain why a signature was lost.

- Try each part on Standard. Pause during a close race, then resume.
- Compare a tie, a winning score below three stars and a missed signature
  goal. Try Jules with Boost alone and again with a successful solo.
- Replay both tiers, reload, then combine two tour saves. Check both
  winning scores, the first-clear passes, the B-sides and all five posters.
- Compare the keyboard and a physical controller on the drum chords.
  Check the lead bar at 1024 and 1440 desktop widths.

## 13. Your Music, Your Tour

Follow [Your Music, Your Tour](../README.md#your-music-your-tour).

- Import a MIDI file with a tempo change. Race one part, then play two
  parts together. Check the lead before and after a hold and a solo.
- Chase the new best on the same setup. Reload and try again. Change
  tempo and confirm the old target stays with its original setup.
- Mix a recording, an imported chart and a catalog song in one concert.
  Check the choice of opponent, the breaks, the final margins and a
  replay jump between songs. Try the stadium with its reserved encore.
- Disable a required input or remove a chart. Confirm the venue still
  offers a playable concert and the saved order returns on restoration.

## 14. Take Your Tour With You

Follow [Carry a career between builds](../README.md#carry-a-career-between-builds).

- Save a personalized first riff, a custom concert, two imported songs,
  one mix with a muted stem and a best with a held note. Make a full backup.
- In a fresh browser, cancel from the preview and confirm nothing changed.
  Reopen it, restore, reload and play the original audio and the muted mix.
- Beat the original score. Change the race choice and restore again.
  Check the stronger score and local order, then try opting into the
  incoming order. Check an older career JSON file separately.

## 14a. Watch the drummer

- Compare the same passage of Copper Wire on Expert in the live stage,
  compact view and replay. Watch where the sticks land, how the hands
  travel into a fill and how quickly they settle during a rest.
- Compare a quiet hi-hat pattern to the first crash. Check simultaneous
  ride and snare hits at normal speed and in slow practice. Check for
  arm gaps, stray stick tips and identical resets between strokes.
- Play drums yourself. A missed note should stay silent in the animation.
  Check the shoulders, key releases, bass stance and guitar weight shifts
  in a full-band passage. Pause, seek, then repeat with Calm enabled.
- Ask a drummer whether the kit work feels playable. Ask a first-time
  player whether any body motion pulls attention off the strike line.

## 15. Soundcheck

- In Studio, compare Copper Wire on Expert with the previous build
  at `c658f32`. Choose Watch the house, then Focus stage. With the band
  camera on Dex, look for quiet wrists between accents and a free elbow
  on the reach to the ride. Watch the sleeve and collar at full lift.
- Use Full band on the approach to Double Time at 1:11. Check whether
  the viewer can tell who gave the cue without prompting them. Watch
  Jules and Sol at 1:20. Try a sparse imported MIDI song and a recording
  with a single rhythm lane. The latter should have no arranged exchanges.
- After a scored song, pause Watch performance. Switch from Director to
  a musician, enter Crowd view, return and scrub. Check the note, stick
  position and playback time. Repeat with Calm and with reduced motion.
- Ask a drummer to compare the two takes at normal speed. Record which
  hits feel stiff and where a stick seems to miss the drum. Check the
  results on an ordinary laptop before deciding how much motion to add.

## 16. In Concert

- Compare Copper Wire on Expert with Soundcheck at `c46777f`. Use
  Watch the house and Full band at normal speed. At 1:11, see whether
  a viewer can tell who Dex is cueing. Follow Jules and Sol at 1:20
  and Mira and Dex at 1:29. Ask which exchange felt most natural.
- Watch Dex close up. His gaze should lead his shoulders and his sticks
  should reach the same surfaces throughout the turn. Check Mira's
  fingertips on sustained chords and watch the collar and curls as
  Jules turns back. Scrub the same moment in a scored replay.
- Earn the four claps in a scored take. Check that the featured player
  looks up on the middle two claps and returns by the fourth. Repeat
  with reduced motion to check that the poses stay still.

## 17. In the Pocket

- Compare with In Concert at `79e45f6`. In Studio, open Copper Wire on
  Expert, choose Watch the house and select Dex. At 1:10, follow his
  weight across the toms. Check the crash at 1:11 and the ghost note at
  1:14.306. The ride hand should stay out over the cymbal while the free
  hand plays the snare. Watch the sticks settle after the fill at 1:29.
- Choose Mira for the chord at 1:15.556, then Full band for Jules and Sol
  at 1:20. Look for a change in their weight as the notes change. Compare
  a sustained keyboard chord, a double stop and a descending bass line.
- Repeat with an imported MIDI chart. Check each part on its own and at
  half speed. Play drums and leave a fill out. Scrub the saved take and
  check that the missed notes stay silent and the sticks stay clear.
- Ask a drummer to watch both takes without labels at playing speed.
  Record any implausible sticking, distracting movement or apparent
  missed contact, along with the time and camera. Keep those observations
  separate from the automated contact checks.

## 18. Close Up

- Compare with In the Pocket at `6a37503`. Play Copper Wire on Expert
  drums with Tour scenery on. Earn the claps going into Double Time.
  In Watch performance, select Dex and scrub the turn at 1:11. Check
  the curls, eye contact and chin against the collar. The exact response
  time depends on the scored notes. Repeat with each instrument.
- In Watch the house, follow the handoff between Mira and Dex at
  1:29. Check both directions for a second outline, gaps under the jaw
  or an abrupt change of lighting. Pause and return to the same frame.
- Repeat with reduced motion, then block the front sheet and reload.
  The still poses and original projection should each remain usable.
  Ask a viewer to identify the same musician from the front and side.

## 19. Under the Lights

- Compare with Close Up at `c48bd3c`. Choose Full graphics, Tour scenery
  and **Watch the house** on Copper Wire, Expert. In **Band camera**,
  watch Dex around 1:11. Follow the highlight as the right cymbal tips.
  Check his curls as he looks over at Jules.
- Repeat the same passage in two venues. In Neon Circuit Club, the pink
  and blue lamps should stay on their own sides when a player turns.
  Look for warm light along the inside shoulders at Sunburst Amphitheater.
  On the large video walls, the featured player should match the stage.
- Pause, rewind and return to the same strike. Try Park and Chase, turn
  Lights down to zero, then check Calm and reduced motion. The note lanes
  and targets should stay in place throughout.
- On a physical laptop, compare the frame timing of a four-player passage
  and a close replay with Full, Auto and Performance. Record the display
  resolution and controller alongside any visible stutter or missed note.

## 20. Hands On

- Compare with Under the Lights at `fd15e2b`. In Studio choose Copper Wire,
  Expert and Watch the house. Turn on Tour scenery and select Dex in Band
  camera. Watch his ring and little fingers just after the crash at 1:11.
  Look for a continuous line from the elbow through the wrist as he crosses
  to the ride. Check both the full stage and the video wall.
- Switch to Mira and watch a chord release one key at a time. Follow Jules's
  pick on a change of direction and Sol's alternating index and middle
  fingers. Try an imported guitar part with fretted and open strings.
- Play a drum take with the crash, then one without it. In Watch performance,
  seek across the fill from both directions. Only the first take should
  wind up for the crash. Check that the score and crowd still wait for
  contact. Repeat at a slower practice speed and in Calm.
- Ask a drummer to identify the surface and striking hand from the animation
  before showing the chart. Note any early contacts, slips or stiff releases.

## 21. Grounded

- Compare against Hands On at `46bce97`. In Studio select Copper Wire,
  Expert, Tour scenery and Watch the house. Choose Dex · Drums and
  watch the left hand on screen right from 1:09 to 1:15. Check the
  thumb side, the butt disappearing behind the palm, and the paths
  past the elbow and chin as the hand returns from the ride.
- For the wrist revision compare the same passage against Grounded
  at `5b7df18`. Follow the line from elbow through wrist to knuckles
  at the crash, on the next ride tap and on the return to the snare.
  The stick should rebound farther than the hand. Check the other
  hand on the hi-hat for the same motion.
- Compare the grip against the wrist revision at `f6e68ea`. Watch
  the crash at 1:11 at normal speed, then slow down the rebound.
  Check that the thumb stays opposite the curled index, the smaller
  fingers tuck under the stick and the shaft stays behind the wrist.
- Select Dex · Full kit. Check that the kick heel leads the pedal and
  returns later. In Satellite Heart on Expert, watch the plates open
  around 0:31. Try an imported drum part with a foot closure (44)
  during a two-handed fill. Neither stick should leave the fill.
- Switch between the kit, portrait and audience while paused in a
  scored replay. Seek across a played and a missed kick. Compare
  the footwork on repeated visits, keeping the score and time fixed.
- In Full band, follow Jules and Sol through a change of support.
  Check the loaded boot for sliding. Mira's feet and the keyboard
  stand should remain planted as her knees move between registers.
- Invite a drummer to flag implausible grips and identify the kick
  and open hat by sight. Record human feedback separately from the
  automated checks for contact, mirrored hands and camera framing.

## 22. Custom practice loops

- In Studio, try **Custom loop** on a familiar song. Set A and B around
  a difficult phrase, including one across a section boundary. Check that
  the bar heights follow the selected instruments and an empty range
  cannot start. Drag the shaded area and check the same number of beats
  moves with it.
- Import a MIDI song with a tempo change. Pick a beat before the change
  and one after. Check the count-in, tempo and last hold. A note exactly
  on B belongs to the next loop. Check the backing track on a recording
  with a lead-in.
- Check keyboard arrows, a single beat, Cancel, the two range arrows
  and the last beat of the song. Start a take, then turn off Repeat
  section. Check that personal bests and tour scores stay unchanged.
- Reload Studio and continue the rehearsal. Check the same range and
  lineup return before pressing Start. Compare with a different range
  on the same song to check that tempo goals stay separate.

## 23. Dex’s grip and elbow motion

The old reach put Dex’s hand past the rack tom in the front view. That
made the stick point back toward his wrist. The new stroke starts from
the distance between the elbow and the drum. The projected forearm
shortens as Dex reaches toward the audience. On repeated accents the
elbow bends and starts to open before the stick finishes rising.

- Compare against `146862a` in Copper Wire on Expert. Choose Watch the
  house and Dex · Drums. Watch 1:09–1:13 at full speed first. Follow
  Dex’s left hand on screen right from the snare to the tom, then up
  to the crash. Does the long end leave the grip beside his index finger?
- Replay the fill slowly. Watch the other hand leave the floor tom and
  settle over the snare. Check the elbow on the next few ride taps and
  compare it with the quieter hi-hat strokes at the start of the song.
- Check the same movements from Dex · Full kit. The contact and joint
  tests catch a backward shaft or a rigid elbow. Keep the visual review
  open until a player has judged how the strokes feel in motion.

## 24. Dex’s first motion capture pass

Two [captured movements](drum-motion.md) drive the left-hand crash and the
return between ride and hi-hat taps. The game keeps the kit positions and
the timing of the player’s own chart. Credits are in Dex’s band profile.

- Compare Copper Wire on Expert against `3f4daff` from 1:09 to 1:13. Watch
  the elbow lead, the hand turn and the bead rebound at full speed. Use
  slow motion to check the grip after the first viewing.
- Check the close pass by Dex’s chin during the outro at 1:45.5 and softer
  cymbal pairs about a third of a second apart. Keep the player review open.

## 25–29. In performance

The [director’s notes](concert-direction.md) record how *The Last Waltz* and
*Stop Making Sense* inform future shows. Use the Copper Wire review points
when changing the venue, band scale, poses or lighting. The [motion notes](band-motion.md)
record the source frames, adaptations and noncommercial license.

- **25.** Watch Dex’s snare and tom transitions, the grip opening after contact,
  and the elbow clearing the face as the head turns.
- **26.** Check broad strokes against compact picking. Watch Sol alternate
  fingers across all four strings. The source for both musicians is guitar.
- **27.** Check that Mira can hold one hand down while the other travels,
  with an independent wrist release and enough reach for black keys.
- **28.** Watch Jules and Sol settle into the downbeat at different
  times. In a scored take, miss a note and recover away from a section change.
  Look for a glance from one active neighbour, then a reply.
- **29.** Choose Director in Watch the house or use replay. Check that the
  camera holds a two-shot across the cue, the light passes to the recipient
  and the highway returns when selected. Repeat with reduced motion.

## 30. First Light

In **Watch the house**, select **Director** for Voltage Run and After Hours.
Use the [entrance review](concert-direction.md) to check
the order of the lights and the timing of the first cut. Try a track with a
pickup, an import with a delayed first section label and an arrangement with
overlapping piano notes. Compare Director with Full band on the same passage.

## 31. Last Light

Finish a scored song, then watch the same ending in **Watch the house**.
Use the [closing shot review](concert-direction.md#31-last-light) to compare
the ensemble with Dex’s camera. Check an immediate retry, a practice loop
and a take with no hits. In Focus stage the result button should stay visible
without the controls moving the picture during the hold.
