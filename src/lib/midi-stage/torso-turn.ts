import type { Instrument } from "./types";

// The sternum sits in front of the shoulder line. Project it and the
// two deltoids around a vertical spine. The sloped sightline gives the
// near shoulder a little more height on screen than the receding one.
// Stop the turn above the piano, guitar horns and drum hardware.
const builds = {
  drums:  { x: 385, anchor: 365, shoulder: 268, radius: 103, depth: 31, yaw: .49 },
  keys:   { x: 352, anchor: 346, shoulder: 238, radius: 94, depth: 23, yaw: .36 },
  guitar: { x: 327, anchor: 288, shoulder: 210, radius: 148, depth: 30, yaw: .52 },
  bass:   { x: 307, anchor: 283, shoulder: 208, radius: 161, depth: 32, yaw: .52 },
};

type Point = { x: number; y: number };
type Plane = [number, number, number, number, number, number];

// A triangle from the sternum to one shoulder and down to a common
// point at the waist. A second triangle tapers the sleeve back to the
// unmoving elbow line. Both map their entire shared edge identically.
export function torsoTurn(id: Instrument, twist: number) {
  const { x, anchor, shoulder, radius, depth, yaw } = builds[id];
  const angle = twist * yaw;
  const s = Math.sin(angle), d = Math.cos(angle) - 1;
  const rise = .185;
  const height = anchor - shoulder;
  const cx = depth * s, cy = depth * d * rise;
  function side(span: number) {
    const ex = span * d, ey = -rise * span * s;
    const a = (ex - cx) / span, b = (ey - cy) / span;
    const c = -cx / height, e = -cy / height;
    const chest: Plane = [1 + a, b, c, 1 + e, -a * x - c * anchor, -b * x - e * anchor];
    const u = -ex / height, v = -ey / height;
    const sleeve: Plane = [1, 0, u, 1 + v, -u * anchor, -v * anchor];
    return { shoulder: chest, sleeve };
  }
  return { x, anchor, height, radius, left: side(-radius), right: side(radius) };
}

export type TorsoTurn = ReturnType<typeof torsoTurn>;

// Skip subpixel shifts consistently in both the arm solve and the paint.
export function activeTorso(id: Instrument, twist: number) {
  return Math.abs(twist) > .002 ? torsoTurn(id, twist) : undefined;
}

// Displacement in the player's space, before their whole-body lean.
export function jointOffset(turn: TorsoTurn, x: number, y: number): Point {
  if (y >= turn.anchor) return { x: 0, y: 0 };
  const side = x < turn.x ? turn.left : turn.right;
  const top = (turn.anchor - y) * turn.radius >= Math.abs(x - turn.x) * turn.height;
  const [a, b, c, d, e, f] = top ? side.shoulder : side.sleeve;
  return { x: (a - 1) * x + c * y + e, y: b * x + (d - 1) * y + f };
}

// Build once per atlas. Slight overlap inside the fabric covers fractional
// coverage at the edge of adjacent triangles when the band is far away.
export function makeTorsoPanels(id: Instrument) {
  const { x, anchor, shoulder, radius } = builds[id];
  const top = shoulder - 78, left = x - radius;
  const bottom = new Path2D();
  bottom.rect(0, 0, 768, 768);
  bottom.rect(left, top, radius * 2, anchor - top - 2);
  function side(direction: number) {
    const edge = x + direction * radius;
    const center = x - direction * 1.5;
    const chest = new Path2D();
    chest.moveTo(center, top);
    chest.lineTo(edge, top);
    chest.lineTo(edge, shoulder + 2);
    chest.lineTo(center, anchor + 2);
    chest.closePath();
    const arm = new Path2D();
    arm.moveTo(edge, shoulder - 2);
    arm.lineTo(edge, anchor);
    arm.lineTo(center, anchor);
    arm.closePath();
    return { chest, arm };
  }
  return {
    base: bottom, edge: left, top, left: side(-1), right: side(1),
    rest: undefined as HTMLCanvasElement | undefined, lifted: undefined as HTMLCanvasElement | undefined,
  };
}
