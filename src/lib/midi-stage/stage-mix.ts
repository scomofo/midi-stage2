import { roomImpulse } from "./venue-acoustics";

// Each instrument has a dry path to its existing bus. Only synthesized
// instrument voices feed the room. In particular, there is no second copy
// of an imported recording and no monitor signal in the lighting analyser.
export class StageMix {
  private impulse?: { venue: string; buffer: AudioBuffer };
  private room?: { send: BiquadFilterNode; space: ConvolverNode; wet: GainNode };
  private pans = new WeakMap<AudioNode, Map<number, StereoPannerNode>>();

  open(ctx: BaseAudioContext, master: GainNode, venue: string) {
    if (!ctx.createConvolver) return;
    if (this.impulse?.venue !== venue) {
      const [left, right] = roomImpulse(venue, ctx.sampleRate);
      const buffer = ctx.createBuffer(2, left.length, ctx.sampleRate);
      buffer.copyToChannel(left, 0);
      buffer.copyToChannel(right, 1);
      this.impulse = { venue, buffer };
    }
    // A fresh convolver for every transport start. Reusing the impulse is
    // safe, reusing the delay history would bring old notes through a seek.
    const space = ctx.createConvolver();
    space.normalize = false;
    space.buffer = this.impulse.buffer;
    const send = ctx.createBiquadFilter();
    send.type = "highpass";
    send.frequency.value = 145;
    send.Q.value = .28;
    const wet = ctx.createGain();
    send.connect(space);
    space.connect(wet);
    wet.connect(master);
    this.room = { send, space, wet };
  }

  route(ctx: BaseAudioContext, voice: GainNode, destination: AudioNode, pan: number) {
    if (ctx.createStereoPanner) {
      let positions = this.pans.get(destination);
      if (!positions) this.pans.set(destination, positions = new Map());
      let node = positions.get(pan);
      if (!node) {
        node = ctx.createStereoPanner();
        node.pan.value = pan;
        node.connect(destination);
        positions.set(pan, node);
      }
      voice.connect(node);
    } else voice.connect(destination);
    if (this.room) voice.connect(this.room.send);
  }

  close(ctx: BaseAudioContext) {
    if (!this.room) return;
    const { send, space, wet } = this.room;
    this.room = undefined;
    wet.gain.setTargetAtTime(0, ctx.currentTime, .006);
    setTimeout(() => {
      send.disconnect();
      space.disconnect();
      wet.disconnect();
    }, 60);
  }
}
