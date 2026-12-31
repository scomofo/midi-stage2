import type { Instrument } from "./types";

export const BAND_ATLAS_URL = "/art/band/club-band.png";
const FRONT_VIEWS_URL = "/art/band/front-views.webp";
export const PERFORMER_CELLS: Record<Instrument, readonly [number, number]> = {
  keys: [0, 0],
  drums: [1, 0],
  guitar: [0, 1],
  bass: [1, 1],
};

export type PerformerAtlas = {
  image: HTMLImageElement | null;
  ready: Promise<void>;
};

// Start once outside the frame loop. A slow or failed image never holds up a set.
// Keep image null until decode completes, so drawImage cannot see partial data.
export function createPerformerAtlas(
  makeImage: () => HTMLImageElement = () => new Image(),
  timeoutMs = 15000,
): PerformerAtlas {
  return loadAtlas(BAND_ATLAS_URL, makeImage, timeoutMs);
}

function loadAtlas(url: string, makeImage: () => HTMLImageElement, timeoutMs: number): PerformerAtlas {
  const atlas: PerformerAtlas = { image: null, ready: Promise.resolve() };
  atlas.ready = new Promise<void>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let image: HTMLImageElement;
    const finish = (usable: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (image) {
        image.onload = null;
        image.onerror = null;
        if (usable) atlas.image = image;
      }
      resolve();
    };
    try {
      image = makeImage();
      image.crossOrigin = "anonymous";
      image.onload = () => {
        void (async () => {
          try {
            await image.decode();
            finish(
              image.naturalWidth >= 512 &&
                image.naturalWidth === image.naturalHeight &&
                image.naturalWidth % 2 === 0 &&
                // The portrait landmarks use the original sheet's pixel coordinates.
                (url !== FRONT_VIEWS_URL || image.naturalWidth === 1254),
            );
          } catch {
            finish(false);
          }
        })();
      };
      image.onerror = () => finish(false);
      timer = setTimeout(() => finish(false), timeoutMs);
      image.src = url;
    } catch {
      finish(false);
    }
  });
  return atlas;
}

let sharedAtlas: PerformerAtlas | undefined;
let portraits: PerformerAtlas | undefined;

// Reading a pose must never start a network request or wait on a decode.
export function frontViews(): HTMLImageElement | null {
  return portraits?.image ?? null;
}

// No browser globals at module evaluation: the renderer module is also SSR imported.
export function getPerformerAtlas(): PerformerAtlas {
  if (sharedAtlas) return sharedAtlas;
  const body = createPerformerAtlas();
  portraits = loadAtlas(FRONT_VIEWS_URL, () => new Image(), 4000);
  // The stage can use the body immediately. A still preview awaiting
  // readiness also gets the portraits, or the original painted fallback.
  body.ready = Promise.all([body.ready, portraits.ready]).then(() => undefined);
  sharedAtlas = body;
  return body;
}
