import "./backstage-art.css";

// The tour sleeve has two columns of three landscape frames. The last
// frame belongs to the platinum finale, after all five venues.
export function BackstageArt({ chapter }: { chapter: number }) {
  return (
    <span className="backstage-art" aria-hidden="true">
      <img src="/art/band/backstage.webp" alt="" draggable={false} width={1254} height={1254}
        style={{ left: chapter % 2 ? "-100%" : 0, top: -Math.floor(chapter / 2) * 100 + "%",
          transformOrigin: `${chapter % 2 ? 75 : 25}% ${(Math.floor(chapter / 2) + 0.5) * 100 / 3}%` }} />
    </span>
  );
}
