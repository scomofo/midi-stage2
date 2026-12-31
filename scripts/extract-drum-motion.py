"""Print the motion tables in drum-capture.ts from the local MMIP FBX. See docs/drum-motion.md."""
from hashlib import sha256
from math import atan2, degrees, hypot
from pathlib import Path
import sys

import bpy

source = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
expected = "9c87e0feeba89a38f567b770d1f9a1129d77230f9a236fab62e09ffe2a178537"
if sha256(source.read_bytes()).hexdigest() != expected:
    raise ValueError("Expected MMIP Drums_20-22-43__2024-09-03.fbx")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 60
bpy.ops.import_scene.fbx(filepath=str(source), use_anim=True, anim_offset=0, use_image_search=False)
armature, = [obj for obj in scene.objects if obj.type == "ARMATURE"]


def elevation(vector):
    return degrees(atan2(vector.z, hypot(vector.x, vector.y)))


def angles(frame, fingers):
    scene.frame_set(frame)

    def joint(name):
        return armature.matrix_world @ armature.pose.bones["Left" + name].head

    shoulder, elbow, wrist = joint("Arm"), joint("ForeArm"), joint("Hand")
    grip = (joint("Finger2Medial") + joint("Finger1Distal")) * 0.5
    forearm = wrist - elbow
    pose = (degrees((shoulder - elbow).angle(forearm)), elevation(forearm), elevation(grip - wrist))
    if not fingers:
        return pose

    def opening(number):
        finger = "Finger" + str(number)
        hinge = joint(finger + "Medial")
        return degrees((joint(finger + "Proximal") - hinge).angle(joint(finger + "Distal") - hinge))

    return (*pose, opening(3), opening(4), opening(5))


def table(name, start, end, contact=None, fingers=False):
    samples = [angles(f, fingers) for f in range(start, end + 1, 2)]
    print(f"const {name} = [")
    for i, row in enumerate(samples):
        # Anchor the accent at the low point. Remove endpoint drift between two taps.
        t = i / (len(samples) - 1)
        reference = samples[contact] if contact is not None else [
            a + t * (b - a) for a, b in zip(samples[0], samples[-1])
        ]
        fold = reference[0] - row[0]
        lift = row[1] - reference[1]
        pitch = row[2] - reference[2]
        opening = [a - b for a, b in zip(row[3:], reference[3:])]
        print("  [" + ", ".join(str(round(x, 1) or 0) for x in (fold, lift, pitch, *opening)) + "],")
    print("] as const;")


table("accent", 3578, 3604, 8)
table("taps", 4101, 4121)
table("backbeat", 1474, 1494, 5, fingers=True)
table("reach", 2572, 2592, 5, fingers=True)
table("ghost", 4615, 4625, 2, fingers=True)
table("doubleBackbeat", 1484, 1506)
table("doubleReach", 2582, 2596)
