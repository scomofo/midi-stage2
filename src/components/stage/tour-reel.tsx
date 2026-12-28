import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Film, Pause, Play, RotateCcw, Star, X } from "lucide-react";
import type { CareerData } from "@/lib/midi-stage/career";
import type { Song } from "@/lib/midi-stage/types";
import { tourHighlights } from "@/lib/midi-stage/show-finish";
import { BackstageArt } from "./backstage-art";
import { Confetti, Pressing } from "./finale-art";
import "./tour-reel.css";

type Props = {
  career: CareerData;
  songs: readonly Pick<Song, "id" | "name">[];
  calm: boolean;
  onClose: () => void;
};

const stopMs = 2200;

export default function TourReel({ career, songs, calm, onClose }: Props) {
  // Freeze the earned passes for the duration of the screening.
  const [film] = useState(() => tourHighlights(career, songs)!);
  const last = film.stops.length;
  const [media] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
  const [quiet, setQuiet] = useState(calm || media.matches);
  const [index, setIndex] = useState(quiet ? last : 0);
  const [paused, setPaused] = useState(quiet);
  const remaining = useRef(stopMs);
  const dialog = useRef<HTMLDialogElement>(null);
  const stop = film.stops[index];
  const end = index === last;

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  useEffect(() => {
    const reduce = () => {
      setQuiet(calm || media.matches);
      if (calm || media.matches) setPaused(true);
    };
    media.addEventListener("change", reduce);
    return () => media.removeEventListener("change", reduce);
  }, [media, calm]);

  // A seek or cut starts a fresh shot. Pausing retains the unused time.
  useEffect(() => { remaining.current = stopMs; }, [index]);
  useEffect(() => {
    if (paused || end) return;
    const start = performance.now();
    const timer = window.setTimeout(() => setIndex(index + 1), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - start));
    };
  }, [paused, index, end]);

  function goTo(next: number) {
    if (next < 0 || next > last) return;
    setIndex(next);
    setPaused(true);
  }

  function toggle() {
    if (end) {
      setIndex(0);
      setPaused(false);
    } else setPaused(p => !p);
  }

  return (
    <dialog className="tour-reel" aria-label="Tour highlights" ref={dialog}
      data-stop={stop?.venue.id ?? "finale"} data-platinum={film.platinum} data-calm={quiet || undefined}
      data-paused={paused && !end}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onKeyDown={e => {
        if (e.metaKey || e.ctrlKey || e.altKey) {
          if (e.code === "KeyK") e.preventDefault();
          return;
        }
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        goTo(index + (e.key === "ArrowLeft" ? -1 : 1));
      }}>
      <header>
        <Film size={19} aria-hidden />
        <h2>Tour highlights</h2>
        <span>World Tour &nbsp; / &nbsp; {end ? "Finale" : "0" + (index + 1) + " of 0" + last}</span>
        <button type="button" aria-label="Close highlights" onClick={onClose}><X aria-hidden /></button>
      </header>
      <div className="reel-shot" key={index}>
        <BackstageArt chapter={end && !film.platinum ? last - 1 : index} />
        {end && <><Confetti /><Pressing /></>}
        {stop ? <div className="reel-copy">
          <div className="reel-label">0{index + 1} &nbsp; / &nbsp; {stop.venue.location}</div>
          <h3>{stop.venue.name}</h3>
          {stop.pass ? <>
            <p className="reel-song" title={stop.title}>{stop.title ?? "Imported song"}</p>
            <p className="reel-earned">
              <span role="img" aria-label={stop.pass.stars + " stars"}>
                {Array.from({ length: stop.pass.stars }, (_, i) => <Star key={i} aria-hidden size={19} fill="currentColor" />)}
              </span>
              {stop.pass.score.toLocaleString()} pts
            </p>
          </> : <p className="reel-song">Venue cleared</p>}
        </div> : <div className="reel-copy" role="status">
          <div className="reel-label">{film.platinum ? "Last Light  /  World Arena" : "World Tour  /  All venues"}</div>
          <h3>{film.platinum ? "You went platinum." : "You did it."}</h3>
          <p className="reel-song">{last} venues · {film.stars} career stars · {film.encores} {film.encores === 1 ? "encore" : "encores"}</p>
          <p className="reel-earned">{film.score.toLocaleString()} career points</p>
        </div>}
      </div>
      <footer>
        <button type="button" onClick={toggle}>
          {end ? <><RotateCcw size={17} aria-hidden /> Replay</> : paused
            ? <><Play size={17} aria-hidden /> Play</> : <><Pause size={17} aria-hidden /> Pause</>}
        </button>
        <nav aria-label="Tour stops">
          {film.stops.map(({ venue }, i) => <button type="button" key={venue.id}
            aria-label={venue.name} title={venue.name} aria-pressed={index === i} onClick={() => goTo(i)}>
            0{i + 1}
          </button>)}
          <button type="button" aria-pressed={end} onClick={() => goTo(last)}>Finale</button>
        </nav>
      </footer>
    </dialog>
  );
}
