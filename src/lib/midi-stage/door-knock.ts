// One dry impact. The knuckle excites several short, inharmonic vibrations
// in the wood. A shoe on the deck has a softer attack and more low end.
function impact(rate: number, shoe: boolean) {
  const dry = new Float32Array(Math.ceil(rate * .12));
  const modes = shoe
    ? [[87, .026, .75], [153, .019, .56], [251, .011, .46], [587, .006, .18]]
    : [[213, .017, .39], [347, .014, .67], [579, .009, .45], [1012, .006, .23], [1746, .003, .11]];
  for (const [frequency, decay, level] of modes) {
    const angle = 2 * Math.PI * frequency / rate;
    const damping = Math.exp(-1 / (rate * decay));
    const a = 2 * damping * Math.cos(angle);
    const b = damping * damping;
    let last = 0, value = level * Math.sin(angle);
    for (let i = 1; i < dry.length; i++) {
      dry[i] += value;
      const next = a * value - b * last;
      last = value;
      value = next;
    }
  }
  // Roughness at the contact surface. Seed locally so revisiting a room
  // doesn't change the sound, and taper both ends to avoid hard clicks.
  const smoothing = 1 - Math.exp(-2 * Math.PI * (shoe ? 1300 : 3400) / rate);
  const decay = Math.exp(-1 / (rate * (shoe ? .013 : .004)));
  let seed = 175, grain = 0, gain = .57;
  for (let i = 0; i < dry.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    grain += smoothing * (seed / 2147483648 - grain);
    const attack = i / (rate * (shoe ? .0016 : .00035));
    const release = (dry.length - 1 - i) / (rate * .009);
    dry[i] = (dry[i] + grain * gain) * Math.min(1, attack, release);
    gain *= decay;
  }
  return dry;
}

const garage = { people: 1, spread: 0, tail: .19, reflections: 2, stomp: false };
const rooms = new Map([
  ["garage", garage],
  ["neon-club", { people: 4, spread: .023, tail: .22, reflections: 5, stomp: false }],
  ["music-hall", { people: 6, spread: .028, tail: .38, reflections: 24, stomp: false }],
  ["amphitheater", { people: 13, spread: .056, tail: .31, reflections: 4, stomp: true }],
  ["world-arena", { people: 30, spread: .085, tail: .45, reflections: 31, stomp: true }],
  ["platinum", garage],
]);

/** A single contact with its room response. Playback owns timing and volume.
 * Reuse the returned buffer for subsequent taps within the same chapter. */
export function knockBuffer(context: BaseAudioContext, venueId: string, reply: boolean): AudioBuffer {
  const rate = context.sampleRate;
  const room = rooms.get(venueId) ?? garage;
  const wood = impact(rate, false);
  const buffer = context.createBuffer(2, reply ? Math.ceil(rate * room.tail) : wood.length, rate);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  const mix = (source: Float32Array, delay: number, speed: number, pan: number, gain: number) => {
    const l = gain * Math.sqrt(1 - pan), r = gain * Math.sqrt(1 + pan);
    let i = Math.round(delay * rate);
    for (let x = 0; x < source.length - 1 && i < left.length; x += speed, i++) {
      const p = Math.floor(x);
      const sample = source[p] + (source[p + 1] - source[p]) * (x - p);
      left[i] += l * sample;
      right[i] += r * sample;
    }
  };
  mix(wood, 0, reply ? .88 : 1, reply ? .19 : -.15, 1);
  if (reply) {
    const floor = room.stomp ? impact(rate, true) : wood;
    // Scatter arrivals around a single gesture, never a metered sequence.
    let seed = 519;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 1; i < room.people; i++) {
      const arrival = room.spread * (i - .5 + random()) / room.people;
      mix(floor, arrival, .81 + random() * .36, random() * 1.7 - .85, .36 + .33 * random());
    }
    for (let i = 0; i < room.reflections; i++) {
      const distance = (i + random()) / room.reflections;
      const arrival = .009 + distance * (room.tail - .103);
      mix(floor, arrival, .83, (i % 2 ? 1 : -1) * (.36 + random() * .5), .24 * Math.exp(-2.3 * distance));
    }
  }
  // One stereo normalization preserves the image and leaves headroom for
  // four coincident strikes, including an immediate answer to the player.
  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    const fade = Math.min(1, (left.length - 1 - i) / (rate * .012));
    left[i] *= fade;
    right[i] *= fade;
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const scale = .22 / peak;
  for (let i = 0; i < left.length; i++) {
    left[i] *= scale;
    right[i] *= scale;
  }
  return buffer;
}
