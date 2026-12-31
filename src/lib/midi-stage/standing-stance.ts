import type { BandMotion } from "./band-motion";

// Landmarks in the painted 768-unit cells. The nearer boot points out to
// the audience, so the front edge of its sole is much shorter on screen.
export const legMarks = {
  keys: [
    { hip: 434, knee: 518, ankle: 242, cuff: 627, toe: 243, floor: 703 },
    { hip: 428, knee: 509, ankle: 430, cuff: 620, toe: 458, floor: 684 },
  ],
  guitar: [
    { hip: 438, knee: 528, ankle: 205, cuff: 670, toe: 186, floor: 711 },
    { hip: 422, knee: 522, ankle: 453, cuff: 678, toe: 504, floor: 719 },
  ],
  bass: [
    { hip: 440, knee: 533, ankle: 181, cuff: 673, toe: 149, floor: 704 },
    { hip: 422, knee: 530, ankle: 426, cuff: 687, toe: 473, floor: 719 },
  ],
} as const;

type Player = keyof typeof legMarks;
type Balance = Pick<BandMotion, "lean" | "shift" | "dip" | "sink" | "twist">;

// Work from the slower phrase and shoulder curves. Wrist attack, key
// pressure and the beat clock would pump both legs on every subdivision.
export function standingStance(id: Player, m: Balance) {
  const keys = id === "keys";
  const bass = id === "bass";
  const weight = keys ? 11 * m.lean + .21 * m.twist
    : m.shift / (bass ? 23 : 26) + 1.48 * m.lean;
  const load = Math.tanh(weight);
  const shift = keys ? 7 * load : m.shift;
  const drop = keys ? 0 : m.dip + m.sink;

  function leg(side: -1 | 1) {
    const mark = legMarks[id][side < 0 ? 0 : 1];
    const support = load * side;
    // Both heels are down during the change of support. Roll the trailing
    // boot on its toe, keeping that contact fixed as the ankle rises.
    const u = Math.max(0, -support - .12) / .88;
    const free = u * u * (3 - 2 * u);
    const angle = keys || !free ? 0 : side * (bass ? .16 : .21) * free;
    const x = mark.ankle - mark.toe, y = mark.cuff - mark.floor;
    const c = Math.cos(angle) - 1, s = Math.sin(angle);
    const ankleX = c * x - s * y, ankleY = s * x + c * y;
    // Settle on the loaded side. The opposite knee folds forward as
    // the heel comes up. Mira rocks between registers behind a fixed stand.
    const hipY = keys ? 0 : drop + 4 * support;
    const stride = keys ? 9 * load : shift * (.65 - .21 * support);
    const kneeX = stride + side * (bass ? .39 : .31) * drop + .34 * ankleX;
    const kneeY = keys ? 3 * support : .52 * hipY + .64 * ankleY - (bass ? 5 : 8) * free;
    return { hipX: shift, hipY, kneeX, kneeY, ankleX, ankleY, angle };
  }
  return { load, left: leg(-1), right: leg(1) };
}
