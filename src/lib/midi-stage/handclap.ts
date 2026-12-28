/** One group of hands closing. Each pair contributes a short, band-limited
 * noise burst. Vary the contact spacing and pan of the nearer spectators
 * while keeping the first contact on the scheduled audio sample. */
export function handclapBuffer(ctx: BaseAudioContext, variant: number) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, Math.ceil(rate * .19), rate);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  let seed = 193 + variant * 120;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let person = 0; person < 18; person++) {
    const distance = person / 18;
    const start = Math.round(distance * (.026 + random() * .065) * rate);
    const pan = (random() - .5) * 1.7;
    const l = Math.sqrt(1 - pan), r = Math.sqrt(1 + pan);
    const upper = 1 - Math.exp(-2 * Math.PI * (2800 + random() * 3100) / rate);
    const lower = 1 - Math.exp(-2 * Math.PI * (390 + random() * 650) / rate);
    const decay = Math.exp(-1 / (rate * (.008 + .01 * distance)));
    let high = 0, low = 0, power = .42 / (1 + distance * 4);
    for (let i = start; i < left.length; i++) {
      high += upper * (random() * 2 - 1 - high);
      low += lower * (high - low);
      const sample = (high - low) * power * Math.min(1, (i - start) / (rate * .0006), (left.length - i - 1) / (rate * .01));
      left[i] += l * sample;
      right[i] += r * sample;
      power *= decay;
    }
  }
  return buffer;
}
