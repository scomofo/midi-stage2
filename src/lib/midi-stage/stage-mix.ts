import { roomImpulse } from "./venue-acoustics";

// Each instrument has a dry path to its existing bus. Only synthesized
// instrument voices feed the room. In particular, there is no second copy
// of an imported recording and no monitor signal in the lighting analyser.
export class StageMix {
  private impulse?: { venue: string; buffer: AudioBuffer };
  private room?: { send: BiquadFilterNode; space: ConvolverNode; wet: GainNode };
  private cancelTail?: () => void;
  private pans = new WeakMap<AudioNode, Map<number, StereoPannerNode>>();

  open(ctx: BaseAudioContext, master: GainNode, venue: string) {
    this.close(ctx);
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

  close(ctx: BaseAudioContext, ringOut = false) {
    this.cancelTail?.();
    if (!this.room) return;
    const { send, space, wet } = this.room;
    this.room = undefined;
    const disconnect = () => {
      send.disconnect();
      space.disconnect();
      wet.disconnect();
    };
    const fade = () => {
      wet.gain.setTargetAtTime(0, ctx.currentTime, .006);
      setTimeout(disconnect, 60);
    };
    if (!ringOut || !space.buffer) return fade();

    // Voices still stop within 50 ms. Let their last reflections travel
    // through the existing room, unless a stop or restart cuts them short.
    const timer = setTimeout(() => {
      this.cancelTail = undefined;
      disconnect();
    }, Math.ceil(space.buffer.duration * 1000) + 60);
    this.cancelTail = () => {
      clearTimeout(timer);
      this.cancelTail = undefined;
      fade();
    };
  }
}
