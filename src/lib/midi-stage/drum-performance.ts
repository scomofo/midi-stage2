import { activeTorso, jointOffset, type TorsoTurn } from "./torso-turn";

// Shoulder, elbow and grip landmarks in the 768px atlas cell. The same
// chain drives both the moving sleeve and the stick's contact solve.
export const drumPivots = [
  { sx: 307, sy: 288, ex: 255, ey: 332, gx: 248, gy: 281 },
  { sx: 445, sy: 288, ex: 489, ey: 345, gx: 526, gy: 285 },
] as const;

type Hand = 0 | 1;
type Arm = ReturnType<typeof upperArm> & { bend: number; angle: number; length: number };
type Hit = { age: number; voice: Voice; power: number; offset: number; force: number };
type Window = { last?: Hit; next?: Hit };

// Elbow rotation at contact, arm lift, wrist lift and lead time vary
// with the surface. The cymbals yield under the tip on impact.
const kit = {
  hat:   { hand: 0, x: 144, y: 310, bend: -0.14, lift: 0.59, arc: 1.49, lead: 0.225 },
  floor: { hand: 0, x: 249, y: 440, bend: -1.65, lift: 0.85, arc: 1.08, lead: 0.29 },
  inside: { hand: 0, x: 408, y: 434, bend: 2.31, lift: -0.98, arc: -0.96, lead: 0.32 },
  snare: { hand: 1, x: 435, y: 433, bend: -1.91, lift: 0.78, arc: 1.63, lead: 0.25 },
  tom:   { hand: 1, x: 485, y: 373, bend: -1.94, lift: 0.30, arc: 1.24, lead: 0.26 },
  ride:  { hand: 1, x: 643, y: 315, bend:  0.4, lift: -0.32, arc: -0.91, lead: 0.32 },
  crash: { hand: 1, x: 651, y: 315, bend:  0.48, lift: -0.51, arc: -1.3, lead: 0.32 },
} as const;
type Voice = keyof typeof kit;
export const drumLead = kit.crash.lead;

// Where to carry the shoulder and how much to open the upper arm at
// contact. The left arm reaches across for the snare during ride patterns.
const reaches = {
  hat:    { x: -1, y:  0, roll:  0.02, effort: 0.53 },
  floor:  { x:  4, y:  3, roll: -0.16, effort: 0.95 },
  inside: { x:  7, y:  3, roll: -0.25, effort: 0.87 },
  snare:  { x: -4, y:  1, roll:  0.09, effort: 0.95 },
  tom:    { x: 11, y:  4, roll: -0.39, effort: 0.84 },
  ride:   { x:  3, y: -1, roll: -0.06, effort: 0.41 },
  crash:  { x:  5, y: -1, roll: -0.11, effort: 1.15 },
} satisfies Record<Voice, { x: number; y: number; roll: number; effort: number }>;

function upperArm(hand: Hand, shoulderX: number, shoulderY: number, roll: number) {
  const { sx, sy, ex, ey } = drumPivots[hand];
  const dx = ex - sx, dy = ey - sy;
  const c = Math.cos(roll), s = Math.sin(roll);
  return {
    shoulderX, shoulderY, roll,
    x: shoulderX + dx * (c - 1) - dy * s,
    y: shoulderY + dy * (c - 1) + dx * s,
  };
}

function voiceFor(pitch: number): Voice | undefined {
  if (pitch === 35 || pitch === 36 || pitch === 44) return;
  if (pitch === 42 || pitch === 46) return "hat";
  if (pitch === 41 || pitch === 43) return "floor";
  if (pitch === 45 || pitch === 47 || pitch === 48 || pitch === 50) return "tom";
  if (pitch === 51 || pitch === 53 || pitch === 59) return "ride";
  return pitch < 49 ? "snare" : "crash";
}

function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function mix(hand: Hand, a: Arm, b: Arm, weight: number): Arm {
  // On a long transfer the tip sweeps toward the audience. Its projected
  // length shortens as it clears the intervening rack tom.
  const depth = ease((Math.abs(b.angle - a.angle) - 1.2) / 1.4) * 4 * weight * (1 - weight);
  return {
    // Keep the elbow on the shoulder arc between targets.
    ...upperArm(hand,
      a.shoulderX + (b.shoulderX - a.shoulderX) * weight,
      a.shoulderY + (b.shoulderY - a.shoulderY) * weight,
      a.roll + (b.roll - a.roll) * weight),
    bend: a.bend + (b.bend - a.bend) * weight,
    angle: a.angle + (b.angle - a.angle) * weight,
    length: (a.length + (b.length - a.length) * weight) * (1 - (hand ? .71 : .49) * depth),
  };
}

// Calculate the strike in the leaning player's coordinates, keeping the
// target on the stationary kit. Angle is measured in the torso frame,
// independent of the elbow. Stay on one side of the wrap for each hand.
function strike(hit: Hit, lean: number, chest: number, contact: ReturnType<typeof upperArm>) {
  const drum = kit[hit.voice];
  const { ex, ey, gx, gy } = drumPivots[drum.hand];
  const { x, y } = contact;
  const bend = drum.bend + 0.075 * hit.offset;
  const hat = hit.voice === "hat";
  const crash = hit.voice === "crash" || hit.voice === "ride";
  const tx = drum.x - 386 + hit.offset * 3 + (hat ? -3 : crash ? 1 : 0) * hit.force;
  const ty = drum.y - 411 - chest + (hat ? 1 + 7 * hit.force : crash ? 5 + 3 * hit.force : 0);
  const dx = 386 + tx * Math.cos(lean) + ty * Math.sin(lean)
    - ex - x - (gx - ex) * Math.cos(bend) + (gy - ey) * Math.sin(bend);
  const dy = 411 + ty * Math.cos(lean) - tx * Math.sin(lean)
    - ey - y - (gx - ex) * Math.sin(bend) - (gy - ey) * Math.cos(bend);
  // Carry the bead up and over on a transfer. Both hands must stay
  // on the same angular branch from the snare out to their own cymbal,
  // otherwise the shaft takes a shortcut back across the elbow.
  const angle = hit.voice === "inside" ? Math.atan2(dy, dx)
    : drum.hand === 0 ? Math.atan2(-dy, -dx) - Math.PI
    : crash ? Math.atan2(dy, dx) + 2 * Math.PI : Math.atan2(dy, dx);
  return { bend, angle, length: Math.hypot(dx, dy) };
}

function stroke(hit: Hit, lean: number, feature: number, chest: number, shift: { x: number; y: number }): Arm {
  const { age, power, offset, voice } = hit;
  const drum = kit[voice];
  const reach = reaches[voice];
  const side = drum.hand ? 1 : -1;
  const height = 0.32 + 0.68 * power + 0.12 * feature;
  const weight = reach.effort * power ** 2 * (1 + 0.18 * feature);
  const duration = 0.092 + power * 0.042;
  // The elbow leads on the way up and starts down first. Accelerate the
  // tip all the way into impact, then let it bounce before lifting the arm.
  const windup = (time: number) => {
    // Round the last few pixels of travel so the hit reads even at 30fps.
    const u = Math.max(0, 1 + age / time);
    return 1 - u ** 3 * (4 - 3 * u);
  };
  // Let the cymbal yield under the bead for the first few milliseconds.
  // Otherwise an impact between frames can appear to miss the plate.
  const give = voice === "crash" || voice === "ride" || voice === "hat";
  const bounce = (time: number) => {
    const u = age * (give ? ease(age / .04) : 1) / time;
    return (u * Math.exp(1 - u)) ** 1.25;
  };
  // Shoulder rises before the forearm and carries on through impact as
  // the wrist is already bouncing away. Ghost notes stay in the wrist.
  const lift = weight * (age < 0 ? windup(duration * 1.7) : -0.54 * bounce(0.066));
  const open = weight * (age < 0 ? windup(duration * 1.36) : 0.38 * bounce(0.175));
  const carry = weight * (age < 0 ? 0 : bounce(0.114));
  const sx = reach.x + offset * power * 1.6;
  const sy = reach.y + weight * 2;
  const roll = reach.roll + 0.022 * offset * power;
  const contact = upperArm(drum.hand, sx + shift.x, sy + shift.y, roll);
  const shoulder = upperArm(drum.hand,
    sx + side * (3 * lift - 4 * carry),
    sy - 10 * lift,
    roll - side * (0.27 * open - 0.045 * carry));
  const arm = (0.1 + 0.9 * power) * (age < 0 ? windup(duration * 1.31) : 0.66 * bounce(duration * 1.12));
  const wrist = height * (age < 0 ? windup(duration * 0.85) : 0.73 * bounce(duration * 0.65));
  const pose = strike(hit, lean, chest, contact);
  return { ...shoulder, bend: pose.bend + drum.lift * arm, angle: pose.angle + drum.arc * wrist, length: pose.length };
}

// Use the rebound itself to prepare a second tap on the same surface.
// A softer second note catches the stick early. An accent lets it float
// higher, with the fingers turning it down just after the elbow drops.
function doubleStroke(last: Hit, next: Hit, lean: number, feature: number, chest: number, shift: { x: number; y: number }) {
  const drum = kit[last.voice];
  const gap = last.age - next.age;
  const t = last.age / gap;
  const from = stroke({ ...last, age: 0 }, lean, feature, chest, shift);
  const to = stroke({ ...next, age: 0 }, lean, feature, chest, shift);
  const arm = mix(drum.hand, from, to, ease(t));
  const space = ease((gap - .065) / .215);
  const effort = .38 * last.power + .62 * next.power;
  const accent = next.power - last.power;
  const arch = 4 * t * (1 - t);
  const lift = (.235 + .61 * effort + .12 * feature) * (.44 + .56 * space);
  const wrist = lift * arch ** 1.45 * (1 + (t - .5) * (1.6 * accent + .3));
  const elbow = effort * (.11 + .38 * space) * arch ** 2 * (1.36 - .72 * t);
  arm.angle += drum.arc * wrist;
  arm.bend += drum.lift * elbow;
  // The snare stick passes through vertical on the way up. Pick the
  // grip up with it so that the tip clears the skin on a short double.
  if (last.voice === "snare") arm.bend += .135 * arch;
  return arm;
}

function sample(hand: Hand, window: Window, lean: number, feature: number, cross: number, ride: number, chest: number, turn?: TorsoTurn): Arm {
  const { last, next } = window;
  const { sx, sy } = drumPivots[hand];
  const shift = turn ? jointOffset(turn, sx, sy) : { x: 0, y: 0 };
  // Hover over the hat and snare between phrases. Short gaps flow from
  // the previous rebound straight into the next stroke without resetting.
  const ready: Arm = hand
    ? { ...upperArm(hand, -3, 1, 0.07), bend: -1.78, angle: 2.19, length: 107 }
    : { ...upperArm(hand, 0, 0, 0), bend: 0.24, angle: -3.11, length: 107 };
  let pose = ready;
  // During a ride pattern the free hand stays over the snare. Avoid
  // crossing the entire kit between adjacent cymbal taps.
  if (ride) {
    const overRide = hand
      ? { ...upperArm(hand, 3, -1, -0.06), bend: 0.29, angle: 2 * Math.PI - 0.3, length: 103 }
      : { ...upperArm(hand, 6, 2, -0.18), bend: 1.69, angle: 0.423, length: 110 };
    pose = mix(hand, pose, overRide, ride);
  }
  if (last) {
    const release = 0.24 + last.power * 0.16;
    pose = mix(hand, stroke(last, lean, feature, chest, shift), pose, ease((last.age - 0.075) / release));
  }
  if (next) {
    const lead = Math.min(kit[next.voice].lead, last ? last.age - next.age : Infinity);
    const travel = ease((1 + next.age / lead) * 1.43);
    pose = mix(hand, pose, stroke(next, lean, feature, chest, shift), travel);
    if (last && last.voice === next.voice) {
      // Fade in as the next note enters the look-ahead. A longer rest
      // needs the usual full release and separate windup instead.
      const link = ease((.46 - (last.age - next.age)) / .16) * ease((next.age + kit[next.voice].lead) / .064);
      if (link) pose = mix(hand, pose, doubleStroke(last, next, lean, feature, chest, shift), link);
    }
  }
  if (cross) {
    // The band book and stage share the same crossed-stick salute.
    const salute = hand
      ? { ...upperArm(hand, -5, -7, 0.03), bend: -1.28, angle: -2.66 + 2 * Math.PI, length: 107 }
      : { ...upperArm(hand, 5, -6, -0.04), bend: 1.18, angle: -0.42, length: 107 };
    // Gather the sticks before the flourish, even mid-ride.
    pose = mix(hand, mix(hand, pose, ready, ease(cross * 3)), salute, cross);
  }
  // The whole arm follows the projected shoulder. Solve the tip above
  // with this same shift to keep each target still throughout a turn.
  pose.shoulderX += shift.x;
  pose.shoulderY += shift.y;
  pose.x += shift.x;
  pose.y += shift.y;
  return pose;
}

// The thumb and index are the fulcrum. Let the back fingers relax on
// the rebound, then catch the butt ahead of the next attack. Sample each
// impulse independently so a double can close before the first has faded.
function grip(hand: Hand, arm: Arm, window: Window, cross: number) {
  const { last, next } = window;
  const closing = next ? ease(1 + next.age / .081) : 0;
  const pinch = Math.max(
    last ? (.52 + .48 * last.power) * (1 - ease(last.age / .065)) : 0,
    next ? (.52 + .48 * next.power) * closing : 0,
    cross,
  );
  const release = (delay: number, peak: number) => {
    if (!last) return 0;
    const t = last.age - delay;
    return (.28 + .72 * last.power) * ease(t / peak) * (1 - ease((t - peak) / .15))
      * (1 - closing) * (1 - cross);
  };
  const spring = release(.006, .051);
  const trail = release(.021, .068);
  const { ex, ey, gx, gy } = drumPivots[hand];
  const line = Math.atan2(gy - ey, gx - ex) + arm.bend;
  // Keep the back of the hand in line with the ulna. The bead can
  // travel through a large arc while the shaft rocks at the pinch.
  // Resolve a small amount of the strike and rebound across the arm.
  const across = Math.sin(arm.angle - line);
  const flex = across * (.092 + .034 * pinch) + (hand ? -1 : 1) * .04 * spring;
  const palm = line + flex;
  const dx = (gx - ex) * Math.cos(arm.bend) - (gy - ey) * Math.sin(arm.bend);
  const dy = (gy - ey) * Math.cos(arm.bend) + (gx - ex) * Math.sin(arm.bend);
  // When the returning stick points towards the camera, project its
  // length into the foreground before it passes the cheek. Ease in
  // along the closest point of the shaft, away from contact with the kit.
  const hx = ex + arm.x + dx - 410, hy = ey + arm.y + dy - 221;
  const vx = Math.cos(arm.angle), vy = Math.sin(arm.angle);
  const u = Math.max(0, Math.min(arm.length, -hx * vx - hy * vy));
  const clearance = Math.hypot(hx + u * vx, hy + u * vy);
  const reach = Math.max(25, Math.hypot(hx, hy) - 58);
  if (clearance < 84 && reach < arm.length) {
    arm.length -= (arm.length - reach) * ease((84 - clearance) / 34);
  }
  const wx = dx - 19 * Math.cos(palm), wy = dy - 19 * Math.sin(palm);
  // Use the outward reach to turn the knuckles away from camera.
  // A stick bouncing over the same drum must not flip the grip.
  const outside = ease(.65 + (hand ? 1 : -1) * .68 * dx / Math.hypot(dx, dy));
  return { ...arm, outside, pinch, spring, trail, palm, dx, dy, wx, wy };
}

function insideSnare(hits: Hit[], age: number) {
  // A ride or crash paired with a backbeat leaves the inside hand free.
  // Between ride taps it can catch a ghost note, unless a hat or low
  // tom needs that hand. Never look ahead to reassign a stroke in flight.
  let ride = Infinity, other = Infinity;
  for (const hit of hits) {
    const elapsed = hit.age - age;
    if (elapsed < 0 || elapsed > .36) continue;
    if (elapsed === 0 && kit[hit.voice].hand === 1 && hit.voice !== "snare") return true;
    if (hit.voice === "ride") ride = Math.min(ride, elapsed);
    else if (hit.voice !== "snare") other = Math.min(other, elapsed);
  }
  return ride < other;
}

// The renderer can sample any song time directly, including a paused
// frame or a replay seek. Retain the preceding ride for hand selection.
export class DrumPerformance {
  private readonly hits: Hit[] = [];

  note(age: number, pitch: number, count: number, force: number, strength: number) {
    const voice = voiceFor(pitch);
    if (!voice || age < -drumLead || age > 0.94) return;
    // Stable variation per note prevents identical velocities from
    // producing a rigid loop and keeps both views of the stage in sync.
    const offset = Math.sin(count * 2.38 + pitch * 0.79);
    const power = Math.min(1, Math.max(0, strength * (0.88 + offset * 0.2)));
    this.hits.push({ age, voice, power, offset, force });
  }

  pose(lean: number, feature: number, cross = 0, chest = 0, twist = 0) {
    const hands: [Window, Window] = [{}, {}];
    let ride = 0;
    for (const hit of this.hits) {
      const { age, voice } = hit;
      const share = voice === "snare" && insideSnare(this.hits, age);
      if (voice === "ride" || (voice === "crash" && this.hits.some(h => h.age === age && h.voice === "snare"))) {
        // Once the fill begins, come to rest over the snare without a
        // detour back out to the previous cymbal between the toms.
        let held = age < 0 ? ease(1 + age / drumLead) : 1 - ease((age - .46) / .48);
        for (const h of this.hits) {
          if (h.age > 0 && h.age < age && (h.voice === "tom" || h.voice === "floor" || h.voice === "hat")) {
            held = Math.min(held, 1 - ease(h.age / .26));
          }
        }
        ride = Math.max(ride, held);
      }
      const drum = kit[share ? "inside" : voice];
      if (age < -drum.lead || age > 0.5) continue;
      const hand = hands[drum.hand];
      const side = age < 0 ? "next" : "last";
      const current = hand[side];
      if (current && (Math.abs(current.age) < Math.abs(age) ||
        (current.age === age && current.voice !== "ride" && current.voice !== "hat"))) continue;
      hand[side] = share ? { ...hit, voice: "inside" } : hit;
    }
    const turn = activeTorso("drums", twist);
    const pose = (hand: Hand) => grip(hand,
      sample(hand, hands[hand], lean, feature, cross, ride, chest, turn), hands[hand], cross);
    return [pose(0), pose(1)] as const;
  }
}
