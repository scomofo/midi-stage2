type LaneLayout = {
  width: number;
  wideSolo: boolean;
  players: number;
  drums: boolean;
  strings: boolean;
  compact: boolean;
};

/** Reserve room for the whole label, including the sharp or string number.
 * Use one size across a highway so the baseline stays steady as notes move. */
export function laneLettering({ width, wideSolo, players, drums, strings, compact }: LaneLayout) {
  const crowded = players > 2;
  // Approximate em widths for CRSH, "6 F♯" and F♯ in Plex Sans Bold.
  const em = drums ? 2.75 : compact && strings ? 2.4 : 1.6;
  const stagger = crowded && !drums && width - 2 < 9 * em;
  const available = Math.max(1, width * (stagger ? 2 : 1) - 2);
  let pitch = 12;
  if (wideSolo) pitch = strings ? 18 : 15;
  else if (crowded) pitch = Math.max(9, Math.min(12, Math.floor((width - 2) / em)));
  return { pitch, key: wideSolo ? 19 : 12, tuning: wideSolo ? 15 : 11, stagger, available };
}
