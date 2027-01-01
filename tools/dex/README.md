# Dex’s grip mesh

The live player reads `hand-mesh.ts` directly. These offline tools regenerate its data if the hand changes.

Use a Linux shell, Python 3 with NumPy and SciPy, and g++ with C++17 and OpenMP. Run from the generator directory.

```sh
bash compile.sh
OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=1 python bake.py
cp hand-mesh.ts ../../src/lib/midi-stage/hand-mesh.ts
node --experimental-strip-types --test ../../src/lib/midi-stage/hand-mesh.test.ts
```

The test uses Node 24. The copy step replaces the generated mesh in the game source tree.

## Design

The hand uses the same palm and finger dimensions as the crash rehearsal. In wrist coordinates, +Y follows the forearm, +Z points toward the thumb, and +X points out of the palm. Positions are in millimetres. The pivot lies at (26, 104, 27). The neutral shaft direction is (0, cos 46°, sin 46°). The first 40 mm of the wrist extend under the rendered forearm.

The generator evaluates the rehearsal’s hand surface in a grid aligned with the shaft to retain the channels between the finger pads. One surface holds all five digits. It includes a nail mask and an ambient light estimate that accounts for the narrow gap around the wood.

The game can use both hands from one mesh by reflecting across the stage and reversing the face winding when necessary. Articulation comes from the derivative of the individual finger rotations near 46°. Scale each travel vector by the stick angle in degrees minus 46. The approximation is tuned for angles between 40° and 53°. Local normals and contact lighting use the neutral grip. Large changes to the hinge range require a new bake.

The integrity tests check the closed wrist, connected mesh, shared edges, normals, stable wrist vertices, visible finger movement and face orientation at both limits and three intermediate positions.
