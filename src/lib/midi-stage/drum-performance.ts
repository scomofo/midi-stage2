import { solveDrumArm } from "./drum-skeleton";
import { crashMotion, fingerMotion, skinMotion, tapMotion } from "./drum-capture";
import { activeTorso, jointOffset, type TorsoTurn } from "./torso-turn";

// Shoulder and elbow landmarks in the 768px atlas cell. The same
// chain drives both the moving sleeve and the stick's contact solve.
export const drumPivots = [
  { sx: 307, sy: 288, ex: 255, ey: 332 },
  { sx: 445, sy: 288, ex: 489, ey: 345 },
] as const;

type Hand = 0 | 1;
type Arm = ReturnType<typeof upperArm> & { bend: number; span: number; angle: number; length: number };
type Hit = { age: number; voice: Voice; power: number; offset: number; force: number };
type Window = { last?: Hit; next?: Hit };

// Rake is the forearm's angle off the elbow-to-target ray at impact.
// The forearm lifts before the stick. Both are in the torso frame.
const kit = {
  hat:    { hand: 0, x: 144, y: 310, rake:  .46, lift:  .54, arc:  1.26, lead: .225 },
  floor:  { hand: 0, x: 249, y: 440, rake: -.66, lift: -.61, arc: -1.46, lead: .29 },
  inside: { hand: 0, x: 408, y: 434, rake: -.35, lift: -.58, arc: -1.08, lead: .32 },
  snare:  { hand: 1, x: 435, y: 433, rake:  .39, lift:  .69, arc:  1.62, lead: .25 },
  tom:    { hand: 1, x: 485, y: 373, rake:  .51, lift:  .24, arc:  1.72, lead: .26 },
  ride:   { hand: 1, x: 643, y: 315, rake: -.36, lift: -.39, arc:  -.97, lead: .32 },
  crash:  { hand: 1, x: 651, y: 315, rake: -.39, lift: -.56, arc: -1.38, lead: .32 },
} as const;
type Voice = keyof typeof kit;
export const drumLead = kit.crash.lead;

// Where to carry the shoulder and how much to open the upper arm at
// contact. The screen-left arm reaches across for the snare during ride patterns.
const reaches = {
  hat:    { x: -1, y:  0, roll: -0.16, effort: 0.93 },
  floor:  { x:  4, y:  3, roll:  0.01, effort: 0.95 },
  inside: { x:  7, y:  3, roll: -0.25, effort: 0.87 },
  snare:  { x:  0, y:  1, roll: -0.12, effort: 0.95 },
  tom:    { x:  9, y: -9, roll: -0.56, effort: 0.66 },
  ride:   { x:  3, y: -1, roll:  0.07, effort: 0.41 },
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

function mix(hand: Hand, a: Arm, b: Arm, weight: number, arm = weight, stick = weight): Arm {
  if (weight === 0 && arm === 0 && stick === 0) return a;
  if (weight === 1 && arm === 1 && stick === 1) return b;
  // The arm and stick shorten in projection on a long sweep toward the
  // audience. Tuck the elbow in before opening onto the new target.
  const sweep = ease((Math.abs(b.angle - a.angle) - 1.2) / 1.4) * 4;
  const depth = (u: number) => sweep * u * (1 - u);
  const lead = .06 * (a.bend - b.bend) * depth(weight) * (2 * weight - 1);
  return {
    // Keep the elbow on the shoulder arc between targets.
    ...upperArm(hand,
      a.shoulderX + (b.shoulderX - a.shoulderX) * weight,
      a.shoulderY + (b.shoulderY - a.shoulderY) * weight,
      a.roll + (b.roll - a.roll) * weight + lead),
    bend: a.bend + (b.bend - a.bend) * arm,
    span: (a.span + (b.span - a.span) * arm) * (1 - .18 * depth(arm)),
    angle: a.angle + (b.angle - a.angle) * stick,
    length: (a.length + (b.length - a.length) * stick) * (1 - .34 * depth(stick)),
  };
}

// Calculate the strike in the leaning player's coordinates, keeping the
// target on the stationary kit. Angle is measured in the torso frame,
// independent of the elbow. Stay on one side of the wrap for each hand.
function strike(hit: Hit, lean: number, chest: number, contact: ReturnType<typeof upperArm>) {
  const drum = kit[hit.voice];
  const { ex, ey } = drumPivots[drum.hand];
  const { x, y } = contact;
  const hat = hit.voice === "hat";
  const crash = hit.voice === "crash" || hit.voice === "ride";
  const tx = drum.x - 386 + hit.offset * 3 + (hat ? -3 : crash ? 1 : 0) * hit.force;
  const ty = drum.y - 411 - chest + (hat ? 1 + 7 * hit.force : crash ? 5 + 3 * hit.force : 0);
  const dx = 386 + tx * Math.cos(lean) + ty * Math.sin(lean) - ex - x;
  const dy = 411 + ty * Math.cos(lean) - tx * Math.sin(lean) - ey - y;
  // Project the reach towards the camera on the closer drums. Leave
  // room for the shaft beyond the hand, even at the top of the rack.
  const distance = Math.hypot(dx, dy);
  const span = Math.min(74, Math.max(38, distance * (hat ? .405 : .46)));
  // Keep the angular branch continuous through vertical on the way to
  // either cymbal. Solve the remaining shaft in the target's frame.
  const aim = hat ? Math.atan2(-dy, -dx) - Math.PI : Math.atan2(dy, dx) + (crash ? 2 * Math.PI : 0);
  const rake = drum.rake + .047 * hit.offset;
  const along = distance - span * Math.cos(rake), across = -span * Math.sin(rake);
  return { bend: aim + rake, span, angle: aim + Math.atan2(across, along), length: Math.hypot(along, across) };
}

function skin(voice: Voice) {
  return voice === "snare" || voice === "inside" || voice === "tom" || voice === "floor";
}

function stroke(hit: Hit, lean: number, feature: number, chest: number, shift: { x: number; y: number }): Arm {
  const { age, power, offset, voice } = hit;
  const drum = kit[voice];
  const reach = reaches[voice];
  const side = drum.hand ? 1 : -1;
  const height = 0.26 + 0.74 * power + 0.12 * feature;
  const weight = reach.effort * power ** 2 * (1 + 0.18 * feature);
  const duration = 0.092 + power * 0.042;
  const sx = reach.x + offset * power * 1.6;
  const sy = reach.y + weight * 2;
  const roll = reach.roll + 0.032 * offset * power;
  const contact = upperArm(drum.hand, sx + shift.x, sy + shift.y, roll);
  const pose = strike(hit, lean, chest, contact);
  if (voice === "crash") {
    // Anchor the captured left arm at contact. Project flexion onto
    // the painted shoulder arc and let the forearm lead the hand.
    const motion = crashMotion(age);
    const lift = motion.lift * power;
    const prep = ease(-age / .16);
    const after = Math.max(0, age);
    const settle = after / .072 * Math.exp(1 - after / .072);
    const shoulder = upperArm(drum.hand,
      sx - weight * (6 * prep + settle),
      sy - weight * (9 * prep - 6 * settle),
      roll - weight * (.65 * motion.lift - .55 * motion.fold));
    const bend = pose.bend - lift;
    // The capture ends at the fingers. The free end pivots around
    // the grip, then springs off the cymbal as the hand carries on.
    const bounce = after * after / ((after + .024) * .067);
    const recoil = bounce * Math.exp(1 - bounce);
    const before = Math.max(0, -age);
    const swing = 1 - Math.max(0, 1 - before * before / ((before + .011) * duration)) ** 2;
    const angle = pose.angle - height * (motion.pitch + .98 * swing + .43 * recoil);
    return { ...shoulder, span: pose.span, bend, angle, length: pose.length };
  }
  // The elbow leads on the way up and starts down first. Accelerate the
  // tip all the way into impact, then let it bounce before lifting the arm.
  const windup = (time: number) => {
    // Round the last few pixels of travel so the hit reads even at 30fps.
    const u = Math.max(0, 1 + age / time);
    return 1 - u ** 3 * (4 - 3 * u);
  };
  const captured = skin(voice) ? skinMotion(age, power, voice === "tom" || voice === "floor") : undefined;
  const bounce = (time: number) => {
    const u = age * (captured ? 1 : ease(age / .04)) / time;
    return (u * Math.exp(1 - u)) ** 1.25;
  };
  // The shoulder starts down first, while the measured elbow fold
  // carries the stroke through to the wrist. A tap stays in the hand.
  const up = age < 0;
  const lift = weight * (up ? windup(duration * 1.7) : -0.54 * bounce(0.066));
  const fold = up ? windup(duration * 1.36) : 0.38 * bounce(0.175);
  const open = weight * (captured
    ? .4 * fold + .6 * captured.fold * (up ? 1 : .4 * bounce(.175))
    : fold);
  const carry = weight * (age < 0 ? 0 : bounce(0.114));
  const shoulder = upperArm(drum.hand,
    sx + side * (3 * lift - 4 * carry),
    sy - 10 * lift,
    roll - side * (0.27 * open - 0.045 * carry));
  const arc = up ? windup(duration * 1.31) : .66 * bounce(duration * 1.12);
  const swing = up ? windup(duration * .85) : .73 * bounce(duration * .65);
  // Follow the captured hand on the way in. After impact the shaft
  // rebounds faster than the hand and is damped as the arm returns.
  const arm = (.1 + .9 * power) * (captured
    ? .35 * arc + .65 * captured.lift * (up ? 1.16 : .74 * bounce(duration * 1.12))
    : arc);
  const wrist = height * (captured
    ? up ? .17 * swing + .83 * captured.pitch : swing * (.59 + .33 * power + .48 * captured.pitch)
    : swing);
  return { ...shoulder, span: pose.span, bend: pose.bend + drum.lift * arm, angle: pose.angle + drum.arc * wrist, length: pose.length };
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
  // Mirror the measured return for the hi-hat. Blend with the short
  // stroke on fast repeats to keep the tip clear at both contacts.
  const tom = last.voice === "tom" || last.voice === "floor";
  const surface = tom ? "tom" : skin(last.voice) ? "snare" : "cymbal";
  const taps = last.voice === "crash" ? undefined : tapMotion(t, surface);
  const arc = arch ** 1.45;
  // The hat has a shorter look-ahead. Keep its outgoing bounce until
  // the next tap is in range, or the tip can dip and rise a second time.
  const blend = last.voice === "hat" ? ease((t - .35) / .29) : 1;
  const turn = taps ? arc + (taps.pitch - arc) * (surface === "cymbal" ? .4 + .48 * space : .47) * blend : arc;
  const wrist = lift * turn * (1 + (t - .5) * (1.6 * accent + .3));
  const elbow = effort * (.11 + .38 * space) * (taps ? taps.lift : arch ** 2 * (1.36 - .72 * t));
  arm.angle += drum.arc * wrist;
  arm.bend += drum.lift * elbow;
  // Pick the grip up with the bead to clear the skin on a short double.
  if (last.voice === "snare") arm.bend += .085 * arch;
  // Fold the elbow as the hand rebounds, then lead the next downstroke.
  // A cymbal reach draws back toward the ribs. On the inside drums the
  // upper arm floats out instead. Quiet taps stay mostly in the hand.
  const fold = effort ** 2 * (.065 + .112 * space) * (taps ? taps.fold * (1.7 - 1.4 * t) : arch ** 2 * (1.72 - 1.44 * t));
  const roll = arm.roll - Math.sign(drum.lift) * fold;
  return { ...arm, ...upperArm(drum.hand, arm.shoulderX, arm.shoulderY, roll) };
}

function sample(hand: Hand, window: Window, lean: number, feature: number, cross: number, ride: number, chest: number, turn?: TorsoTurn, rest = 0): Arm {
  const { last, next } = window;
  const { sx, sy } = drumPivots[hand];
  const shift = turn ? jointOffset(turn, sx, sy) : { x: 0, y: 0 };
  // Hover over the hat and snare between phrases. Short gaps flow from
  // the previous rebound straight into the next stroke without resetting.
  const ready: Arm = hand
    ? { ...upperArm(hand, -3, 1, 0.02), bend: 2.97, span: 55, angle: 2.42, length: 75 }
    : { ...upperArm(hand, 0, 0, -.14), bend: -2.37, span: 61, angle: -2.84, length: 81 };
  let pose = ready;
  // During a ride pattern the free hand stays over the snare. Avoid
  // crossing the entire kit between adjacent cymbal taps.
  if (ride) {
    const overRide = hand
      ? { ...upperArm(hand, 3, -1, 0.05), span: 70, bend: 5.64, angle: 2 * Math.PI - 0.3, length: 103 }
      : { ...upperArm(hand, 6, 2, -0.23), span: 72, bend: .06, angle: 0.423, length: 110 };
    pose = mix(hand, pose, overRide, ride);
  }
  if (rest) {
    // After the last rebound the hands settle above the lap. Foreshorten
    // the sticks toward the audience so both tips clear the rack tom.
    const resting = hand
      ? { ...upperArm(hand, -2, 4, .04), span: 46, bend: 2.92, angle: 2.26, length: 65 }
      : { ...upperArm(hand, 4, 5, -.18), span: 57, bend: .14, angle: .74, length: 77 };
    pose = mix(hand, pose, resting, rest);
  }
  if (last) {
    const release = 0.24 + last.power * 0.16;
    pose = mix(hand, stroke(last, lean, feature, chest, shift), pose, ease((last.age - 0.075) / release));
  }
  if (next) {
    const lead = Math.min(kit[next.voice].lead, last ? last.age - next.age : Infinity);
    const t = 1 + next.age / lead;
    const target = stroke(next, lean, feature, chest, shift);
    // A crash unfolds along the arm. The elbow finishes travelling
    // before the grip, then the bead comes through last. Keep the
    // sequence stable when the previous hit leaves the replay window.
    pose = next.voice === "crash"
      ? mix(hand, pose, target, ease(t * 1.63), ease(t * 1.36), ease(t * 1.30))
      : mix(hand, pose, target, ease(t * 1.43));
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
      ? { ...upperArm(hand, -5, -7, 0.03), span: 70, bend: 3.98, angle: -2.66 + 2 * Math.PI, length: 107 }
      : { ...upperArm(hand, 5, -6, -0.04), span: 52, bend: -.53, angle: -0.42, length: 107 };
    // Gather the sticks before the flourish, even mid-ride.
    pose = mix(hand, mix(hand, pose, ready, ease(cross * 3)), salute, cross);
  }
  // The whole arm follows the projected shoulder. Solve the tip above
  // with this same shift to keep each target still throughout a turn.
  pose.shoulderX += shift.x;
  pose.shoulderY += shift.y;
  pose.x += shift.x;
  pose.y += shift.y;
  // On the low tom a vertical shaft projects farther down than the
  // oblique contact pose. Shorten it in depth as the wrist lifts, so
  // the bead clears the skin even on soft strikes and fast doubles.
  if (!hand && (last?.voice === "floor" || next?.voice === "floor")) {
    const dy = Math.sin(pose.angle + lean);
    if (dy > .1) {
      const x = drumPivots[0].ex + pose.x - 386;
      const y = drumPivots[0].ey + pose.y - 411;
      const gripY = 411 + chest + x * Math.sin(lean) + y * Math.cos(lean) + pose.span * Math.sin(pose.bend + lean);
      // An approaching inside stroke joins the window after the floor
      // hit. Blend in its clearance to avoid a pop at faster tempi.
      const nearest = Math.min(last?.age ?? Infinity, -(next?.age ?? -Infinity));
      const elapsed = last && next
        ? last.age + (nearest - last.age) * ease((next.age + kit[next.voice].lead) / .05)
        : nearest;
      const t = elapsed / .11;
      const depth = Math.max(
        last?.voice === "floor" ? 1 - ease((last.age - .25) / .22) : 0,
        next?.voice === "floor" ? ease((next.age + kit.floor.lead) / .14) : 0,
      );
      const power = last?.voice === "floor" && next?.voice === "floor"
        ? last.power + (next.power - last.power) * ease(last.age / (last.age - next.age))
        : (last?.voice === "floor" ? last : next)!.power;
      const clear = (10 + 18 * power) * t * Math.exp(1 - t);
      const limit = Math.max(26, (kit.floor.y - clear - gripY) / dy);
      if (pose.length > limit) pose.length -= (pose.length - limit) * depth;
    }
  }
  return pose;
}

// The thumb and index are the fulcrum. Let the back fingers relax on
// the rebound, then catch the butt ahead of the next attack. Sample each
// impulse independently so a double can close before the first has faded.
function grip(hand: Hand, arm: Arm, window: Window, cross: number, jaw: { x: number; y: number }) {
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
  // Preserve the thumb/index pivot. The measured change at each
  // middle knuckle controls how far that finger follows the butt.
  const fingers = last && skin(last.voice) && last.age < .24
    ? fingerMotion(last.age, last.power, last.voice === "tom" || last.voice === "floor") : undefined;
  const spring = release(.006, .051) * (fingers ? .81 + fingers.middle / 28 : 1);
  const trail = release(.021, .068) * (fingers ? .95 + fingers.little / 104 : 1);
  const ring = fingers ? release(.014, .06) * (.86 + fingers.ring / 53) : (spring + trail) * .5;
  const { ex, ey } = drumPivots[hand];
  const line = arm.bend;
  // The chin and lower cheek follow the same neck pivot as the painted
  // head. Foreshorten the arm before the shaft passes in front of them.
  const jawX = ex + arm.x - jaw.x, jawY = ey + arm.y - jaw.y;
  const toChin = Math.hypot(jawX + arm.span * Math.cos(line), jawY + arm.span * Math.sin(line));
  const free = ease(Math.min(last?.age ?? 1, -(next?.age ?? -1)) / .035);
  if (hand && toChin < 59) arm.span -= Math.min(12, Math.max(0, arm.span - 32)) * ease((59 - toChin) / 24) * free;
  // Keep the back of the hand in line with the ulna. The bead can
  // travel through a large arc while the shaft rocks at the pinch.
  // Resolve a small amount of the strike and rebound across the arm.
  const across = Math.sin(arm.angle - line);
  const flex = across * (.065 + .028 * pinch) + (hand ? -1 : 1) * .024 * spring;
  const palm = line + flex;
  const dx = arm.span * Math.cos(line), dy = arm.span * Math.sin(line);
  // When the returning stick points towards the camera, project its
  // length into the foreground before it passes the cheek. Ease in
  // along the closest point of the shaft, away from contact with the kit.
  const hx = ex + arm.x + dx - 410, hy = ey + arm.y + dy - 221;
  const vx = Math.cos(arm.angle), vy = Math.sin(arm.angle);
  const u = Math.max(0, Math.min(arm.length, -hx * vx - hy * vy));
  const clearance = Math.hypot(hx + u * vx, hy + u * vy);
  const reach = Math.max(28, Math.hypot(hx, hy) - 58);
  // A longer outward reach needs room to unfold from the foreshortened
  // position. Ramp the clearance zone in with the same look-ahead.
  const margin = next?.voice === "crash" ? 84 + 46 * ease(1 + next.age / kit.crash.lead) : 84;
  if (clearance < margin && reach < arm.length) {
    arm.length -= (arm.length - reach) * ease((margin - clearance) / (margin - 50));
  }
  if (hand) {
    const x = jawX + dx, y = jawY + dy;
    const t = Math.max(0, Math.min(arm.length, -x * vx - y * vy));
    const near = Math.hypot(x + t * vx, y + t * vy);
    const forward = Math.max(25, Math.hypot(x, y) - 24);
    if (near < 43 && forward < arm.length) {
      arm.length -= (arm.length - forward) * ease((43 - near) / 20) * free;
    }
  }
  const wx = dx - 19 * Math.cos(palm), wy = dy - 19 * Math.sin(palm);
  // Use the outward reach to turn the knuckles away from camera.
  // A stick bouncing over the same drum must not flip the grip.
  const outside = ease(.65 + (hand ? 1 : -1) * .68 * Math.cos(line));
  return { ...arm, outside, pinch, spring, ring, trail, palm, dx, dy, wx, wy };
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

  pose(lean: number, feature: number, cross = 0, chest = 0, twist = 0, nod = 0, headY = 0, rest = 0) {
    const hands: [Window, Window] = [{}, {}];
    let ride = 0;
    let floor = Infinity, hat = Infinity;
    for (const hit of this.hits) {
      const { age, voice } = hit;
      if (voice === "floor" && age >= 0) floor = Math.min(floor, age);
      if (voice === "hat" && age >= 0) hat = Math.min(hat, age);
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
    // After the low tom, let the inside hand float over the snare.
    // Otherwise it retraces the whole arc to the hat and back again
    // as the ride enters the look-ahead. A new hat tap ends the hold.
    const inside = floor < hat ? Math.max(ride, 1 - ease((floor - .46) / .48)) : ride;
    const turn = activeTorso("drums", twist);
    const neck = turn ? jointOffset(turn, 385, 254) : { x: 0, y: 0 };
    const jaw = {
      x: 385 + neck.x + 39 * Math.cos(nod) - 13 * Math.sin(nod),
      y: 254 + neck.y + headY + 39 * Math.sin(nod) + 13 * Math.cos(nod),
    };
    const pose = (hand: Hand) => {
      const a = grip(hand,
        sample(hand, hands[hand], lean, feature, cross, hand ? ride : inside, chest, turn, rest), hands[hand], cross, jaw);
      const next = hands[hand].next;
      const lead = next ? kit[next.voice].lead : 0;
      return { ...a, rig: solveDrumArm(a, hand, drumPivots[hand], lean, chest, hands[hand], cross, lead) };
    };
    return [pose(0), pose(1)] as const;
  }
}
