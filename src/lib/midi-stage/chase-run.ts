import { MEMBERS } from "./bandmates";
import type { Take } from "./performance-take";
import { bestPace, housePace, type Pace } from "./score-chase";
import type { Difficulty, Instrument, Player, Song } from "./types";

export type Chase = { kind: "best" | "band"; name: string; id?: Instrument; pace: Pace };

export function bandChase(song: Song, players: Player[], difficulty: Difficulty, speed: number): Chase | undefined {
  const pace = housePace(song, players, difficulty, speed);
  if (!pace) return;
  const lineup = players.filter(p => p.enabled);
  const id = lineup.length === 1 ? lineup[0]!.id : undefined;
  return { kind: "band", id, name: id ? MEMBERS[id].name : "House band", pace };
}

export function personalChase(key: string, score: number, take: Take | null): Chase | undefined {
  if (!Number.isSafeInteger(score) || score <= 0) return;
  const pace = take?.key === key && take.score === score ? bestPace(take) : undefined;
  return { kind: "best", name: "My best", pace: pace ?? { score, events: [] } };
}

export function chaseMargin(delta: number) {
  if (!delta) return "Tie";
  return (delta > 0 ? "Won by " : "Lost by ") + Math.abs(delta).toLocaleString();
}
