import type { BandBonds, BandStats } from "./band-bonds";
import type { Instrument } from "./types";

export const PORTRAITS = "/art/band/portraits.webp";

export const MEMBERS = {
  keys: {
    name: "Mira", role: "Keys", color: "#74edcf", move: "Double flourish",
    goal: "Land 4 Perfect hits.",
    intro: "I leave the tape running between songs. That’s where you catch the good stuff.",
    notes: [
      "Four perfect hits. Right there, between the hiss and Dex dropping a stick. I put a pencil mark on the tape.",
      "I played this back on the bus. You can hear me laugh when you land the fourth one. I’m leaving it in.",
      "I used to erase my parts after everyone went home. I let you hear the first take on this one.",
      "You know that click just before we come in? That’s me pressing Record. You’ve started waiting for it.",
      "Side A was all my ideas. Side B is the five songs we got right together. Here. Keep the original.",
    ],
  },
  drums: {
    name: "Dex", role: "Drums", color: "#ffc64b", move: "Crossed sticks",
    goal: "Reach an 8-note streak on one part.",
    intro: "I can count us in with two spoons and a mug. Ask the diner in town. Actually, don’t.",
    notes: [
      "Eight straight! Last time I tried counting that high I missed the crash. You count. I’ll hit things.",
      "I tapped our count on the steering wheel. The van’s got a pretty good snare if you miss the horn.",
      "Tiny confession. I get the shakes before a show. I look over at you for the first eight and they go away.",
      "We lost a stick halfway through this one. You kept time while I fished it out of the kick drum.",
      "I cut the ends off my first pair of sticks. One for your key ring, one for mine. We’re a matched set now.",
    ],
  },
  bass: {
    name: "Sol", role: "Bass", color: "#bca0ff", move: "Double dip",
    goal: "Finish 4 holds or reach a 12-note streak.",
    intro: "Stand by my amp for a minute. You can feel the room settle when we get it right.",
    notes: [
      "You left space for the low end. Heard my own bass come back off the far wall. Nice.",
      "I turned my monitor down a little tonight. Easier to hear where you’re going.",
      "My brother asked who I’m nodding to in the footage. Told him to watch your hands.",
      "For a second I lost the downbeat. You were still there when I found it.",
      "My old man built that speaker cabinet. I wrote our five titles inside the back panel, right under his name.",
    ],
  },
  guitar: {
    name: "Jules", role: "Guitar", color: "#ff7657", move: "Windmill",
    goal: "Fire Overdrive with Shift + Enter at 30% charge.",
    intro: "See that strip of tape on the floor? That’s as close as I can get to the lights without losing an eyebrow.",
    notes: [
      "You hit Overdrive and I nearly took out a light. Worth it. Give me that signal again.",
      "I asked the crew for a longer cable. I want to make it all the way over to your side next time.",
      "I’ve spent years trying to play the loudest part. Turns out I like waiting for your cue just as much.",
      "I broke a string and you gave me the signal anyway. That might be the best solo I’ve played on five.",
      "I had two picks made with our initials on them. Catch. You get to call the big finish from now on.",
    ],
  },
} as const;

export type BandReview = Pick<BandStats, "perfect" | "maxCombo" | "holds"> & { holdBreaks: number; holdTargets: number };

// Give a newly completed set of five priority, then a new shared song.
// On a repeat, let the chosen partner speak when their goal was met.
export function bandReaction(stats: BandReview, met: Instrument[], earned: Instrument[], band?: BandBonds) {
  const { perfect, maxCombo, holds } = stats;
  const partner = band?.partner;
  const count = (id: Instrument) => band?.songs[id]?.length ?? 0;
  const chosen = earned.find(id => count(id) === 5) ??
    (partner && earned.includes(partner) ? partner : earned.find(id => count(id) === 1)) ??
    earned[0] ?? (partner && met.includes(partner) ? partner : met[0]);

  if (!chosen) {
    if (stats.holdBreaks && stats.holdTargets) return { id: "bass" as const,
      quote: holds ? "I heard the start. Stay with me until the tail crosses the line." : "Let one note ring all the way out. I’ll hold it with you." };
    if (maxCombo >= 4) return { id: "drums" as const,
      quote: "We got " + maxCombo + " in a row. Let’s count the next one in together." };
    return { id: "keys" as const, quote: perfect
      ? "I marked the tape where you hit that Perfect. Let’s find that spot again."
      : "Let’s try that slower. I’ll watch your hands." };
  }

  const quote = {
    keys: count("keys") >= 3
      ? perfect + " Perfect hits. I knew it was you before I saw the tape label."
      : perfect + " Perfect hits. I’m keeping that take.",
    drums: count("drums") >= 3
      ? "I stopped counting at eight. You took us to " + maxCombo + "!"
      : maxCombo + " in a row! You’re doing the count-in tomorrow.",
    guitar: count("guitar") >= 3
      ? "That Overdrive cue? I’d know it from the back row."
      : "You fired Overdrive. I think my pick’s in the balcony.",
    bass: holds >= 4 ? holds + " holds, right to the end. Felt that through the floor."
      : maxCombo + " straight. I could play under that all night.",
  }[chosen];
  return { id: chosen, quote };
}
