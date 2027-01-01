# Dex’s captured strokes

The game uses seven short left-arm movements from the
[Multi-Modal Instrument Performances database (MMIP)](https://mmip.cs.ucy.ac.cy/)
of the University of Cyprus and CYENS – Centre of Excellence. We extracted
joint angles, mirrored the return for the hi-hat, scaled the range and
retimed the movements to Dex’s kit. The adapted motion in
[drum-capture.ts](../src/lib/midi-stage/drum-capture.ts) and the resulting
animation are available under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
Keep the attribution, license and a description of changes with adaptations.
See the [MMIP license](https://mmip.cs.ucy.ac.cy/License.html) for commercial
licensing enquiries. In the game, open Dex’s profile and expand Motion credits.

T. Kyriakou, A. Aristidou and P. Charalambous (2025).
[Multi-Modal Instrument Performances (MMIP) — A Musical Database](https://doi.org/10.1111/cgf.70025).
Computer Graphics Forum, e70025.

## Reproduce the curves

Use only the [drum motion FBX](https://mmip.cs.ucy.ac.cy/Server/data/Drums_03_09_24_20_22_43/Drums_20-22-43__2024-09-03.fbx).
The extractor checks the file digest before import. From the project root,
use Blender 4.3.2 with a fresh scene and script auto-execution disabled.

```sh
blender --factory-startup --disable-autoexec -b -t 3 --python-exit-code 1 \
  -P scripts/extract-drum-motion.py -- /path/to/Drums_20-22-43__2024-09-03.fbx
```

The output contains seven TypeScript tables. It can be compared directly
with the checked-in values. Blender and the FBX are only needed to regenerate
the tables. The game loads no capture files, cameras, recorded audio or
MIDI from MMIP.

| Source frames at 60 Hz | Observation | Use in the game |
| --- | --- | --- |
| 3578–3604 | Outward reach with a low point at 3594 | Left-hand crash on screen right |
| 4101–4121 | Recovery between low points | Repeated ride taps and mirrored hi-hat taps |
| 1474–1494 | Centre stroke at 1484 | Snare backbeat and finger opening |
| 2572–2592 | Longer reach at 2582 | Tom stroke and finger opening |
| 4615–4625 | Quiet tap at 4619 | Soft strokes and smaller releases |
| 1484–1506 | Return between central strikes | Snare doubles |
| 2582–2596 | Return after reaching out | Tom doubles |

The frames are zero-based with no FBX offset. Frame 0 is a calibration pose.
We picked movements by watching joint trajectories. The surface assignments
and contact times are animation choices. MMIP does not directly track the sticks.

Each row samples every second frame. Elbow flexion is the change in the
angle between the shoulder and wrist rays from the elbow. The other
channels measure elevation from elbow to wrist and from wrist to the
midpoint of the thumb and index finger joints. Single strokes subtract the contact pose.
The snare, tom and ghost curves also measure three finger joints. Returns
subtract a linear baseline so each strike can reach its own target.

## Playback and review

The game samples the curves from chart time. The elbow, grip and bead
travel toward the crash at different rates. The wrist carries through
contact while the shaft pivots around the grip. The existing target
calculation compensates for chest motion and torso rotation. Doubles
stretch to fit the space between taps. Snare and tom strokes blend toward
the softer tap at low velocities. The solver accounts for the moving chin
and the floor tom when setting the projected stick length. Live input
has no invented lead-in. See the [band motion notes](band-motion.md) and
[director’s notes](concert-direction.md) for the complete sequence.

Compare Copper Wire on Expert with `3f4daff` in Watch the house, first
with Dex · Drums and then Dex · Full kit. Start at 1:09 and watch the
crash at 1:11.11. Check the long end of the stick by the index finger,
the elbow opening through the reach and the elbow still dropping as the
bead lifts. Check the repeated ride taps that follow. Repeat with motion
reduced. The static view should stay still.

```sh
node --experimental-strip-types --import ./scripts/ts-resolve.mjs --test \
  src/lib/midi-stage/drum-performance.test.ts src/lib/midi-stage/hand-contact.test.ts
```

## Live matched grip

Dex's rehearsal supplied the hand geometry and the crash path. Each
live stroke first selects the instrument contact and timing from the
current performance. The [arm solver](../src/lib/midi-stage/drum-skeleton.ts)
rotates the forearm, wrist and stick together to place the bead on that
target. Both hands share the same model with opposite handedness.
The 300 mm upper arm, 244 mm forearm and 404 mm stick are design
dimensions. The grip leaves 110 mm of stick behind the pivot. Depth
is inferred for the illustrated kit. No video frames are played back.

The easing into and out of the accent depends on nearby notes, velocity,
and when the drummer actually plays. A live hit cannot supply advance
notice of a stroke. In the backing part and recorded take the approach
can start early. Idle hands follow the torso between phrases.

The [hand surface](../src/lib/midi-stage/hand-mesh.ts) contains the neutral
grip and small movements derived from the finger joints. The runtime
deforms the fingers over a 40–53 degree hinge range. The two arms share
a light model. Finger, palm, forearm and wood surfaces compete for depth
within each arm. The illustrated kit and shirt are separate layers.
[Regeneration notes](../tools/dex/README.md) cover the offline mesh tools.

The captures credited above still supply body timing and stroke accents.
The new projection, grip and finger animation are adaptations for this
kit. The adapted animation remains under CC BY-NC-SA 4.0.
