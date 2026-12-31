"""Rebuild keyboard-capture.ts data from local MMIP Piano_21_08_24_15_15_55/Rokoko.fbx."""
from hashlib import sha256
from math import atan2, degrees, hypot
from pathlib import Path
import sys

import bpy

source = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
digest = "36735f246812e4196abb49b582c5dafa44427e71ddbee7a28eff743e344fde16"
if sha256(source.read_bytes()).hexdigest() != digest:
    raise ValueError("Expected MMIP Piano_21_08_24_15_15_55/Rokoko.fbx")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 60
bpy.ops.import_scene.fbx(filepath=str(source), use_anim=True, anim_offset=0, use_image_search=False)
armature, = [obj for obj in scene.objects if obj.type == "ARMATURE"]


def joint(name):
    return armature.matrix_world @ armature.pose.bones[name].head


def sample(hand, frame):
    scene.frame_set(frame)
    hips = joint("Hips")
    tip = joint(hand + "Finger2Distal")
    wrist = joint(hand + "Hand")
    palm = joint(hand + "Finger3Proximal") - wrist
    shoulder = joint(hand + "Arm")
    pitch = degrees(atan2(palm.z, hypot(palm.x, palm.y)))
    return (1000 * (tip.z - hips.z), 1000 * (wrist.z - hips.z), pitch, 1000 * (shoulder.z - hips.z))


def table(hand, contact):
    frames = {i: sample(hand, contact + i) for i in range(-7, 20)}

    def smooth(i):
        return [(a + 2 * b + c) / 4 for a, b, c in zip(frames[i - 1], frames[i], frames[i + 1])]

    reference = smooth(0)
    print(f"const {hand.lower()} = [")
    for i in range(-6, 19, 2):
        row = [round(x - y, 1) or 0 for x, y in zip(smooth(i), reference)]
        print("  [" + ", ".join(map(str, row)) + "],")
    print("] as const;")


table("Left", 5505)
table("Right", 5400)
