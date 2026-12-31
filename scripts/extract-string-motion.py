"""Print the five tables in string-capture.ts from MMIP Guitar_12_07_24_15_21_47/Rokoko.fbx."""
from hashlib import sha256
from math import acos, atan2, degrees, hypot
from pathlib import Path
import sys

import bpy
import numpy as np

source = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
expected = "4da2cb212960db0aa96ec440b2d4ba8860f8c9f78624e052f4b23dd5dccad1a2"
if sha256(source.read_bytes()).hexdigest() != expected:
    raise ValueError("Expected MMIP Guitar_12_07_24_15_21_47/Rokoko.fbx")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 60
bpy.ops.import_scene.fbx(filepath=str(source), use_anim=True, anim_offset=0, use_image_search=False)
armature, = [obj for obj in scene.objects if obj.type == "ARMATURE"]


def elevation(vector):
    return degrees(atan2(vector[2], hypot(*vector[:2])))


def table(name, start, end, side, axes):
    def joint(bone):
        point = armature.matrix_world @ armature.pose.bones[side + bone].head
        return np.array(point[:])

    def angle(axis):
        if axis == "arm":
            return elevation(joint("Hand") - joint("ForeArm"))
        if axis == "hand":
            grip = (joint("Finger2Medial") + joint("Finger1Distal")) * 0.5
            return elevation(grip - joint("Hand"))
        finger = "Finger" + str(axis)
        hinge = joint(finger + "Medial")
        a = hinge - joint(finger + "Proximal")
        b = joint(finger + "Distal") - hinge
        cosine = np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))
        return degrees(acos(np.clip(cosine, -1, 1)))

    print(f"const {name} = [")
    for frame in range(start, end + 1, 2):
        scene.frame_set(frame)
        print("  [" + ", ".join(f"{angle(axis):.2f}" for axis in axes) + "],")
    print("] as const;")


table("strum", 2985, 3013, "Right", ("arm", "hand"))
table("pick", 1454, 1472, "Right", ("arm", "hand"))
table("pluck", 1455, 1471, "Right", (2, 3))
table("index", 780, 800, "Left", (2, "hand"))
table("ring", 1732, 1756, "Left", (4, 3))
