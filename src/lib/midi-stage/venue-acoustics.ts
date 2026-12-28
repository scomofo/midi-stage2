type Room = {
  // Reflected paths only. Times are extra travel time after the direct hit.
  paths: [ms: number, gain: number, pan: number][];
  scatterMs: number;
  diffusion: number;
  decay: number;
  brightness: number;
  wet: number;
};

const garage: Room = {
  // Close concrete walls and a low ceiling.
  paths: [[4.1, .55, 0], [6.8, .61, -.68], [9.2, .52, .71], [13.6, .31, .25], [18, .25, -.52]],
  scatterMs: 11, diffusion: .74, decay: .34, brightness: 7200, wet: .145,
};

const rooms = new Map<string, Room>([
  ["garage", garage],
  ["neon-club", {
    // Packed floor, short reflections from the back wall.
    paths: [[8.4, .4, 0], [14.2, .53, .72], [20.1, .57, -.83], [27.5, .38, .19], [39.3, .32, -.35]],
    scatterMs: 19, diffusion: 1.28, decay: .61, brightness: 3500, wet: .17,
  }],
  ["music-hall", {
    // Side walls and balcony feed a sustained diffuse field.
    paths: [[16.3, .38, 0], [24.6, .59, -.74], [30.8, .54, .8], [43.9, .29, -.4], [56.7, .36, .36]],
    scatterMs: 32, diffusion: 2.5, decay: 1.42, brightness: 5300, wet: .215,
  }],
  ["amphitheater", {
    // An open roof leaves the shell and distant terraces audible in isolation.
    paths: [[19.1, .48, 0], [28.6, .56, .81], [42.2, .55, -.84], [82, .32, .42], [127.3, .26, -.31]],
    scatterMs: 52, diffusion: .52, decay: .47, brightness: 4600, wet: .134,
  }],
  ["world-arena", {
    // Widely separated returns from the tiers, followed by the stadium wash.
    paths: [[31.5, .42, 0], [48.1, .52, -.82], [62.8, .58, .84], [93.2, .34, -.38],
      [135.8, .28, .45], [202.3, .22, -.62]],
    scatterMs: 65, diffusion: 1.83, decay: 1.82, brightness: 4100, wet: .24,
  }],
]);

/** Wet stereo response for a parallel send, with ConvolverNode.normalize off.
 * Build once per venue and context sample rate, never per voice. */
export function roomImpulse(venue: string, sampleRate: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const room = rooms.get(venue) ?? garage;
  const scatter = Math.round(sampleRate * room.scatterMs / 1000);
  const tail = Math.ceil(sampleRate * room.decay);
  const pole = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz / sampleRate);
  const tone = pole(room.brightness);
  const bass = pole(160);
  const decay = Math.exp(-Math.log(1000) / tail);

  function channel(side: -1 | 1) {
    const data = new Float32Array(scatter + tail);
    for (const [ms, gain, pan] of room.paths) {
      // The near ear gets a slightly louder arrival up to 0.6 ms earlier.
      const index = Math.round((ms - .3 * pan * side) * sampleRate / 1000);
      data[index] += gain * Math.sqrt(1 + side * pan);
    }

    // Independent, repeatable scattering for the two ears. Set the noise
    // energy relative to the taps regardless of sample count or tail length.
    let seed = 12629 + scatter + 3257 * side;
    let level = room.diffusion * Math.sqrt(6 * Math.log(1000) / tail);
    let bright = .48, soft = 0, lows = 0, sub = 0, energy = 0;
    for (let i = 0; i < data.length; i++) {
      let x = data[i];
      if (i >= scatter) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        x += level * (seed / 2147483648) * Math.min(1, (i - scatter) / scatter);
        level *= decay;
        bright *= decay;
      }
      // Treble dies away faster with each reflection. Roll off the bottom
      // two octaves of the return to keep kick and bass attacks distinct.
      soft += tone * (x - soft);
      x = soft + bright * (x - soft);
      lows += bass * (x - lows);
      x -= lows;
      sub += bass * (x - sub);
      x = (x - sub) * Math.min(1, (data.length - 1 - i) / (.012 * sampleRate));
      data[i] = x;
      energy += x * x;
    }
    // The impulse's L2 norm is the wet/dry RMS ratio for white input.
    const gain = room.wet / Math.sqrt(energy);
    for (let i = 0; i < data.length; i++) data[i] *= gain;
    return data;
  }
  return [channel(-1), channel(1)];
}
