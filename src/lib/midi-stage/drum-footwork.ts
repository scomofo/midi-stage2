// Travel in the pedal's own frame. The kick goes down as the beater
// approaches the head. The hat opens as the other foot comes UP.
export type DrumFootworkPose = {
  kick: number;
  heel: number;
  hat: number;
  hatHeel: number;
  seatX: number;
  seatY: number;
};

function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function arc(age: number, start: number, peak: number, end: number) {
  return ease((age - start) / (peak - start)) * ease((end - age) / (end - peak));
}

// One sample from the same short history and upcoming strokes as the
// hands. All times are performance seconds. Nothing survives a seek.
export class DrumFootwork {
  private readonly prepare: boolean;
  private kick = 0;
  private heel = 0;
  private hatHeel = 0;
  private lastOpen = Infinity;
  private lastClose = Infinity;
  private nextOpen = Infinity;
  private nextClose = Infinity;
  private chick = 0;
  private left = 0;
  private right = 0;
  private load = 0;
  private rise = 0;

  constructor(prepare: boolean) {
    this.prepare = prepare;
  }

  note(age: number, pitch: number, strength: number) {
    if (age < (this.prepare ? -.25 : 0) || age >= .8) return;
    const lead = this.prepare ? -.25 : 0;
    if (pitch === 35 || pitch === 36) {
      // The knee and heel lead the ankle. Keep the heel up between
      // doubles, but let the beater come away on its own return spring.
      // Even a quiet stroke has to reach the head.
      const lift = .24 + .76 * strength;
      this.kick = Math.max(this.kick, arc(age, -.074, 0, .111));
      this.heel = Math.max(this.heel, lift * arc(age, -.179, -.038, .235));
      this.left = Math.max(this.left, .44 * lift * arc(age, lead, .018, .35));
      this.rise = Math.max(this.rise, lift * arc(age, lead, .014, .18));
      this.load = Math.max(this.load, .8 * lift * arc(age, .016, .128, .44));
    } else if (pitch === 46) {
      if (age < 0) this.nextOpen = Math.min(this.nextOpen, -age);
      else this.lastOpen = Math.min(this.lastOpen, age);
    } else if (pitch === 42 || pitch === 44) {
      if (age >= 0) this.lastClose = Math.min(this.lastClose, age);
      else if (-age <= this.nextClose) {
        // Closing with the pedal alone needs a preparatory opening,
        // unlike an ordinary stick tap on a pair of closed plates.
        if (-age < this.nextClose) this.chick = 0;
        this.nextClose = -age;
        if (pitch === 44) this.chick = Math.max(this.chick, .4 + .5 * strength);
      }
      if (pitch === 44) {
        this.hatHeel = Math.max(this.hatHeel, (.3 + .7 * strength) * arc(age, .53 * lead, .042, .244));
        this.right = Math.max(this.right, .27 * strength * arc(age, .8 * lead, .04, .34));
      }
    } else {
      // The hips start moving across the throne before a reach and
      // absorb it after impact. Opposing strokes share the same base.
      const floor = pitch === 41 || pitch === 43;
      const rack = pitch === 45 || pitch === 47 || pitch === 48 || pitch === 50;
      const crash = pitch === 49 || pitch === 52 || pitch === 55 || pitch === 57;
      const ride = pitch === 51 || pitch === 53 || pitch === 59;
      if (!floor && !rack && !crash && !ride) return;
      const power = strength * (ride ? .35 : rack ? .72 : 1);
      const reach = power * arc(age, lead, .046, ride ? .69 : .53);
      if (floor) this.left = Math.max(this.left, reach);
      else this.right = Math.max(this.right, reach);
      this.load = Math.max(this.load, power * arc(age, 0, .155, .58));
    }
  }

  pose(): DrumFootworkPose {
    const { lastOpen, lastClose, nextOpen, nextClose } = this;
    // Shorten the stroke for a quick splash. Never re-open after a
    // close, or anticipate through a closed tap that hasn't landed yet.
    // Release an isolated open hat gently when the part goes silent.
    const opening = nextOpen < nextClose
      ? ease(1 - nextOpen / Math.min(.14, lastClose + nextOpen)) : 0;
    const open = lastOpen < lastClose
      ? ease((.8 - lastOpen) / .33) * ease(nextClose / Math.min(.086, lastOpen + nextClose)) : 0;
    const lead = Math.min(.19, lastClose + nextClose);
    const chick = this.chick * arc(-nextClose, -lead, -.4 * lead, 0);
    return {
      kick: this.kick, heel: this.heel,
      hat: Math.max(opening, open, chick), hatHeel: this.hatHeel,
      seatX: 8 * (this.right - this.left),
      seatY: 4 * this.load - 2 * this.rise,
    };
  }
}
