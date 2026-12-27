import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, CassetteTape, Download, Lock, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VENUES, type CareerData, type TourPass, type Venue } from "@/lib/midi-stage/career";
import type { TourSet } from "@/lib/midi-stage/tour-route";
import type { Song } from "@/lib/midi-stage/types";
import { BackstageArt } from "./backstage-art";
import { PlatinumDownload } from "./platinum-download";
import { KnockPad, type KnockInput } from "./knock-pad";
import "./backstage.css";

const chapters = [
  {
    title: "Four knocks", voice: "Keys", stop: "Garage",
    words: "I left the tape running. Hear those four knocks after the last chord? That’s the kid next door asking us to play it again.",
  },
  {
    title: "The long way home", voice: "Drums", stop: "Club",
    words: "The van eats every tape except the green one. I played those four knocks through the club PA tonight. Somebody in the queue knocked back.",
  },
  {
    title: "Row sixteen", voice: "Guitar", stop: "Hall",
    words: "Remember that kid from next door? Row sixteen, aisle seat. I saw him teaching the whole balcony when to knock.",
  },
  {
    title: "Across the hill", voice: "Bass", stop: "Festival",
    words: "The wind took out my monitor. Then I heard four beats come rolling down the hill, all the way from the tents. Brought me straight back in.",
  },
  {
    title: "Before we went on", voice: "The band", stop: "Stadium",
    words: "We had the tape ready in the tunnel. Before anyone pressed play, eighty thousand people gave us the count. We went on a bar early.",
  },
  {
    title: "Side B", voice: "Keys", stop: "Platinum",
    words: "The record’s up in the garage. I turned the tape over and handed the kid my spare key. His band rehearses here on Tuesdays.",
  },
];

type Props = {
  input: KnockInput;
  volume: number;
  connected: boolean;
  career: CareerData;
  initial: number;
  songs: readonly Pick<Song, "id" | "name">[];
  booking: TourSet | null;
  onLoadSong: (songId: string, venueId: string) => void;
  onClose: () => void;
};

function Pass({ venue, pass, title }: { venue: Venue; pass: TourPass; title: string }) {
  const [state, setState] = useState<"ready" | "drawing" | "failed">("ready");
  async function download() {
    if (state === "drawing") return;
    setState("drawing");
    try {
      const { makeTourPass } = await import("./tour-pass-print");
      const blob = await makeTourPass(venue, pass, title);
      const link = document.createElement("a");
      link.download = "MIDI-Stage-" + venue.id + "-pass.png";
      const url = URL.createObjectURL(blob);
      link.href = url;
      try {
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
      setState("ready");
    } catch {
      setState("failed");
    }
  }
  return (
    <div className="backstage-stub">
      <div>
        <span>First clear</span>
        <strong title={title}>{title}</strong>
        <p><Star size={15} fill="currentColor" aria-hidden /> {pass.stars}/5 · {pass.score.toLocaleString()} points · {pass.maxCombo}-note streak</p>
      </div>
      <button type="button" onClick={download} aria-disabled={state === "drawing"}>
        <Download size={17} aria-hidden />{state === "drawing" ? "Preparing…" : "Save pass"}
      </button>
      {state === "failed" && <small role="alert">Couldn’t save the pass. Try again.</small>}
    </div>
  );
}

export default function Backstage({ career, songs, initial, booking, input, volume, connected, onLoadSong, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [chapter, setChapter] = useState(initial);
  const scene = chapters[chapter]!;
  const venue = VENUES[chapter];
  const pass = venue && career.tourPasses?.[venue.id];
  const title = pass && songs.find(s => s.id === pass.songId)?.name;
  const count = career.clearedVenueIds.length + Number(career.finaleCleared);
  const next = booking && VENUES.find(v => v.id === booking.venueId);
  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  return (
    <dialog ref={dialog} className="backstage" aria-label="Backstage" data-chapter={venue?.id ?? "platinum"}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onKeyDown={e => {
        if ((e.metaKey || e.ctrlKey) && e.code === "KeyK") e.preventDefault();
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const index = Math.min(count - 1, Math.max(0, chapter + (e.key === "ArrowLeft" ? -1 : 1)));
        setChapter(index);
        dialog.current?.querySelectorAll<HTMLButtonElement>("nav button")[index]?.focus();
      }}>
      <header>
        <CassetteTape aria-hidden size={24} />
        <h2>Backstage</h2>
        <span>The green tape &nbsp; / &nbsp; {count} of 6</span>
        <Button type="button" size="icon" variant="ghost" aria-label="Close backstage" onClick={onClose}><X /></Button>
      </header>
      <div className="backstage-spread" key={chapter}>
        <div className="backstage-cover">
          <BackstageArt chapter={chapter} />
          <KnockPad room={venue?.id ?? "platinum"} input={input} volume={volume} connected={connected} />
        </div>
        <article aria-live="polite">
          <div className="backstage-place">0{chapter + 1} &nbsp; / &nbsp; {venue?.name ?? "Platinum record"}</div>
          <h3>{scene.title}</h3>
          <blockquote>“{scene.words}”</blockquote>
          <p className="backstage-voice">{scene.voice}</p>
          {!venue ? <div className="backstage-stub"><PlatinumDownload career={career} /></div>
            : pass ? <Pass venue={venue} pass={pass} title={title ?? "Imported song"} />
            : <div className="backstage-stub">You cleared this venue before tour passes were available.</div>}
        </article>
      </div>
      <nav aria-label="Backstage chapters">
        {chapters.map((item, i) => {
          const locked = i >= count;
          const name = VENUES[i]?.name ?? "Platinum";
          const hint = i === 5 ? "Go platinum to open this chapter." : "Clear " + name + " to open this chapter.";
          return (
            <button type="button" key={item.stop} aria-label={`Chapter ${i + 1} · ${name}`}
              title={locked ? hint : item.title} aria-pressed={i === chapter} disabled={locked} onClick={() => setChapter(i)}>
              {locked ? <Lock size={13} aria-hidden /> : <span>0{i + 1}</span>}{item.stop}
            </button>
          );
        })}
      </nav>
      {booking && next && <footer>
        <div>
          <span>{booking.kind === "complete" ? "Victory lap" : "Next show"} &nbsp; / &nbsp; {next.name}</span>
          <strong>{booking.title}</strong>
          <p>{booking.reason}</p>
        </div>
        <Button type="button" onClick={() => onLoadSong(booking.songId, booking.venueId)}>
          {booking.kind === "complete" ? "Load Last Light" : "Continue tour"} <ArrowRight aria-hidden size={17} />
        </Button>
      </footer>}
    </dialog>
  );
}
