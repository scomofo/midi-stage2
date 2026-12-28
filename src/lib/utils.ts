import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Custom text sizes must coexist with text colors (including on buttons).
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["label", "meta", "panel", "song"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
