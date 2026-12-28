# MIDI Stage roadmap

| Order | Work | Status |
| --- | --- | --- |
| 1 | Song arrangements and importing playable highways | On the development branch |
| 1a | Poster typography from House Lights to replay | Implemented, awaiting player feedback |
| 1b | Menu controls, icons, focus and motion | Implemented, awaiting player feedback |
| 2 | More accurate highways for imported songs | Next |
| 3 | Band performance, crowd reactions and feedback on player timing | Planned |
| 4 | Career progression and reasons to revisit venues | Planned |
| 5 | Final controller, accessibility and performance checks | Planned |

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

Start with a MIDI file that changes tempo. Check that the preview, backing
track, highway, section practice and replay agree through each change.
Then review audio-generated highways against recordings with less regular
beats. Let players hear and correct a draft before they add it to the setlist.
