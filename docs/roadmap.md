# MIDI Stage roadmap

| Order | Work | Status |
| --- | --- | --- |
| 1 | Song arrangements and importing playable highways | On the development branch |
| 1a | Poster typography from House Lights to replay | Implemented, awaiting player feedback |
| 1b | Menu controls, icons, focus and motion | Implemented, awaiting player feedback |
| 2 | More accurate highways for imported songs | Implemented, awaiting player feedback |
| 3 | Band performance, crowd reactions and feedback on player timing | Implemented, awaiting player feedback |
| 4 | Career progression and reasons to revisit venues | Implemented, awaiting player feedback |
| 5 | Final controller, accessibility and performance checks | Next |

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
