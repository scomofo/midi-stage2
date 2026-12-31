# Band motion sources

Read the [director’s notes](concert-direction.md) for staging, shot timing and review points. These captures supply joint movement. The game chooses the instrument contacts, solves the pose and retimes each gesture to the chart or the recorded performance. The drummer’s stick angle is inferred. Sol’s plucking motion is a guitar adaptation. There is no separate bass recording in this pass.

## Credit and reuse

Motion adapted from [Multi-Modal Instrument Performances (MMIP)](https://mmip.cs.ucy.ac.cy/), University of Cyprus and CYENS – Centre of Excellence. T. Kyriakou, A. Aristidou and P. Charalambous (2025), [Multi-Modal Instrument Performances (MMIP) — A Musical Database](https://doi.org/10.1111/cgf.70025), Computer Graphics Forum, e70025.

The adapted motion and resulting animation are available under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Retain this attribution, link the license, identify changes and share adaptations under the same terms. This game uses the captures for a noncommercial project. Consult [MMIP licensing](https://mmip.cs.ucy.ac.cy/License.html) before any commercial release. Each musician’s profile includes **Motion credits**.

## Source selections

The zero-based frame numbers below refer to 60 Hz FBX motion with no frame offset. Sample every second frame. The game interpolates individual channels with a shape-preserving cubic curve to keep a joint inside its measured range across a reversal.

| Player | Source motion | Frames | Adaptation |
| --- | --- | --- | --- |
| Dex | [Drums 53](drum-motion.md) | Seven intervals listed in the drum notes | Scale elbow travel, mirror returns, open the fingers on release and solve the bead against each surface. |
| Jules | [Guitar 03](https://mmip.cs.ucy.ac.cy/Server/data/Guitar_12_07_24_15_21_47/Rokoko.fbx) | 2985–3013 and 1454–1472 | Blend broad strums and compact picking from right forearm and hand elevation. |
| Sol | Guitar 03 | 1455–1471 | Adapt right index and middle finger flexion to alternate across four bass strings. |
| Jules and Sol | Guitar 03 | 780–800 and 1732–1756 | Adapt left hand elevation and finger flexion to the chosen fret positions. |
| Mira | [Piano 22](https://mmip.cs.ucy.ac.cy/Server/data/Piano_21_08_24_15_15_55/Rokoko.fbx) | Left 5499–5523, right 5394–5418 | Smooth adjacent frames with weights 1, 2, 1 and subtract the contact pose. Retarget finger height, wrist lift, palm angle and shoulder height to the keyboard. |

## Reproduce the tables

Use Blender 4.3.2 with a fresh scene. Keep the two identically named FBX files in separate folders. Each extractor verifies its input digest before import. Run from the project root, supplying the local file paths. The drum notes contain the third command.

```sh
blender --factory-startup --disable-autoexec -b -t 3 --python-exit-code 1 \
  -P scripts/extract-string-motion.py -- /path/to/Guitar_12_07_24_15_21_47/Rokoko.fbx
blender --factory-startup --disable-autoexec -b -t 3 --python-exit-code 1 \
  -P scripts/extract-keyboard-motion.py -- /path/to/Piano_21_08_24_15_15_55/Rokoko.fbx
```

Compare the printed rows with [string-capture.ts](../src/lib/midi-stage/string-capture.ts) and [keyboard-capture.ts](../src/lib/midi-stage/keyboard-capture.ts). Only the numeric movement tables ship in the game. No MMIP audio, video, MIDI or raw FBX is needed at runtime.

Check finger contacts, return strokes, gaze and camera timing together after changing the curves. Repeat the passage at full speed before using slow motion. Automated tests check geometry and timing. Musician review is still needed to judge the feel.
