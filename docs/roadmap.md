# MIDI Stage roadmap

| Order | Work | Status |
| --- | --- | --- |
| 1 | Song arrangements and importing playable highways | On the development branch |
| 1a | Fonts and typography, from House Lights through the results screen | **Next, before another gameplay feature** |
| 2 | Next gameplay feature | Choose after the type review |

## 1a. Fonts and typography

A player glancing up from a keyboard should be able to find the next key,
the score and the current section. A player choosing a song should see its
title first. The lettering on the record sleeve can be much louder than either.

### Review the current build

The baseline is `5a0c5a7`. Compare identical songs, lineups and playback
positions when judging changes.

| Screen | What to look at | First change to try |
| --- | --- | --- |
| House Lights | The sleeve, wordmark and instruction compete at similar weights. | Keep the sleeve lettering. Give the wordmark and headings a narrower concert-poster face. |
| Studio and setlist | Labels fall to 9–10 px and use widely spaced capitals. | Give song titles the strongest weight. Use larger labels with tighter spacing. Keep durations aligned. |
| Import and draft editor | A player has to distinguish the part, target count, pitch and keyboard shortcut in a narrow drawer. | Set essential metadata and controls at 13–14 px. Emphasize the input row beneath the strike line. |
| Live and Focus | The pitch is brighter and larger than the laptop key. The Overdrive threshold can wrap onto its own line. | Distinguish the key from the pitch by weight, size and position. Keep the threshold with its instruction. |
| Pause, results, career and replay | Large totals, personal bests and prompts compete for space. | Lead with the result and the next action. Use stable-width figures for changing values. |

### Try one direction in play

Compare the current treatment with **Barlow Condensed Bold** for large
headings, **IBM Plex Sans** for controls and instructions, and **IBM Plex
Mono** for time, counts and scores. Reserve **Syne** for the House Lights
cover. Treat this combination as a candidate until the side-by-side review.

1. Compare a long song title, a fast guitar passage and a full results page.
   Try a MIDI keyboard and a computer keyboard. Ask which key to press and
   what the next action is before explaining the controls.
2. Define named roles for titles, controls, labels, numbers, pitches and
   shortcuts. Aim for 12 px labels and 14–16 px instructions on desktop.
   Use actual loaded weights. The current canvas requests 800 for Plex Sans
   and 700 for Plex Mono, above the loaded maxima of 700 and 600.
3. Apply the chosen roles in CSS, the SVG import preview and the live canvas.
   Check the tour layout overrides separately. Bundle fonts and licenses
   locally. Recheck canvas measurements once the fonts are ready.

### Before closing 1a

- [ ] Compare 1280 × 720, 1440 × 900 and 1920 × 1080 at 100% and 125% zoom.
      Keep the play area, score and transport visible in Focus.
- [ ] Run solo and four-player layouts. Check C♯, D♭, 1/I/l, 0/O, Space,
      frets 10–24, long imported filenames and six-digit scores. Preserve
      the existing compact shortcuts and authored string positions.
- [ ] Play through count-in, a hold, Overdrive, pause, results and replay.
      Look for clipped prompts, jumping digits or labels covering targets.
      Verify text contrast on both dark and bright stages.
- [ ] Test a cold offline launch. Check keyboard focus, reduced motion and
      saved setup. Run the import, HUD, concert and session regressions.
- [ ] Record the selected faces and examples in the player polish guide.
      Keep chart timing, input bindings and scoring unchanged.
