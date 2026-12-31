import { formatTime } from "@/lib/midi-stage/engine";

// A single beat can start and finish inside the same displayed second.
export function formatLoopTime(seconds: number) {
  const millis = Math.round(seconds * 1000);
  return `${formatTime(millis / 1000)}.${String(millis % 1000).padStart(3, "0")}`;
}

export function practiceRange(section: { id?: string; start: number; end: number }) {
  const time = section.id?.startsWith("loop:") ? formatLoopTime : formatTime;
  return `${time(section.start)}–${time(section.end)}`;
}
