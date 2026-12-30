import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Save, Swords } from "lucide-react";
import { RivalBoard, type BookRival } from "./rival-show";
import { bindDrawerFocus } from "./drawer-focus";
import { ReturnShows } from "./return-shows";
import { TourSave, type TourTransfer } from "./tour-save";
import { RETURN_SHOWS } from "@/lib/midi-stage/return-shows";
import { ArrowRight, Award, Check, Disc3, Drum, Film, Flame, Guitar, Lock, MapPin, Music2, Play, Star, Trophy, X, Zap } from "lucide-react";
import type { ConcertFilmData } from "@/lib/midi-stage/concert-film";
import { formatTime } from "@/lib/midi-stage/engine";
import { Button } from "@/components/ui/button";
import { ACHIEVEMENTS, ENCORES, VENUES, getTourProgress, suggestedSet, type CareerData } from "@/lib/midi-stage/career";
import { ShowPoster } from "./show-poster";
import { PlatinumDownload } from "./platinum-download";
import { BackstageArt } from "./backstage-art";
import { TourBand } from "./band-portraits";
import { LiveSetBill } from "./live-set-card";
import type { LiveBill } from "@/lib/midi-stage/live-set";
import type { Instrument } from "@/lib/midi-stage/types";
import type { TourSet } from "@/lib/midi-stage/tour-route";

type CareerPanelProps = {
  onBook: BookRival;
  onQualify: (venue: string) => void;
  data: CareerData;
  booking: TourSet | null;
  concert: LiveBill | null;
  lastFilm: ConcertFilmData | null;
  filmWarning?: string;
  onWatch: () => void;
  onConcert: (bill: LiveBill) => void;
  onBackstage: (chapter: number) => void;
  onHighlights: () => void;
  onBand: (id: Instrument) => void;
  onClose: () => void;
  onSelectVenue: (venueId: string) => void;
  onRestore: (incoming: CareerData) => boolean;
  saveFailed: boolean;
  transfer: TourTransfer;
  onLoadSong: (songId: string, venueId: string) => void;
};

const awards: Record<string, typeof Award> = {
  first_gig: Music2,
  overdrive_master: Zap,
  flawless_virtuoso: Star,
  century_streak: Flame,
  tour_legend: Trophy,
  guitar_hero: Guitar,
  world_arena_rockstar: Drum,
};

function EncoreTicket({ data, onLoadSong }: Pick<CareerPanelProps, "data" | "onLoadSong">) {
  const index = VENUES.findIndex(({ id }) => id === data.selectedVenueId);
  const venue = VENUES[index]!;
  const record = ENCORES[index]!;
  const earned = data.encoreSongIds.includes(record.songId);
  const finale = earned && venue.id === "world-arena";
  const platinum = finale && data.finaleCleared;
  const set = earned ? record : suggestedSet(data, venue.id);
  return (
    <section className="tour-ticket" aria-labelledby="tour-stage" aria-live="polite">
      <div className="tour-ticket-art">
        <ShowPoster venueId={venue.id} />
        <span className="tour-label"><MapPin aria-hidden size={14} /> Active stage · 0{index + 1} / 0{VENUES.length}</span>
        <h3 id="tour-stage">{venue.name}</h3>
        <p>{venue.location} · {venue.capacity}</p>
      </div>
      <div className="tour-ticket-body">
        <div className="tour-record" data-earned={earned} data-platinum={platinum}>
          <div className="tour-vinyl" aria-hidden="true" style={{ "--label": venue.primaryColor } as CSSProperties}>
            {platinum ? <Trophy /> : earned ? <Check /> : <Lock />}
          </div>
          <div>
            <span className="tour-label">{platinum ? "Platinum record" : finale ? "Tour finale" : earned ? "Encore collected" : "Unlock this encore"}</span>
            <h4>{record.title}</h4>
            <p>{platinum ? "You closed the tour with a platinum performance."
              : finale ? "Earn 3 stars here on Last Light for a platinum record."
              : earned ? "In your song library. Play it on any stage."
              : <>{record.goal} Earn 3 stars in the same show.</>}</p>
          </div>
        </div>
        <Button type="button" onClick={() => onLoadSong(set.songId, venue.id)}>
          Load {set.title} <ArrowRight aria-hidden="true" size={16} />
        </Button>
        {platinum ? <PlatinumDownload career={data} />
          : <small>{earned ? "Choose your part and difficulty before the show." : "Try this song or pick your own, then press Start set."}</small>}
      </div>
    </section>
  );
}

function LatestConcert({ film, onWatch }: { film: ConcertFilmData; onWatch: () => void }) {
  const length = film.chapters.reduce((sum, c) => sum + c.song.duration / c.take.speed, 0) +
    film.breaks.reduce((sum, b) => sum + b.duration, 0);
  return (
    <button className="tour-film" type="button" onClick={onWatch} aria-label="Watch last concert">
      <Film size={21} aria-hidden />
      <span><span className="tour-label">Last concert · {formatTime(length)}</span>
        <strong>{film.bill.venueName}</strong></span>
      <span>{film.chapters.length} songs · {film.results.reduce((sum, r) => sum + r.score, 0).toLocaleString()} pts</span>
      <span>Watch replay <Play size={15} fill="currentColor" aria-hidden /></span>
    </button>
  );
}

export function CareerPanel({ data, booking, concert, lastFilm, filmWarning, onWatch, onConcert, onBackstage, onHighlights, onBand, onClose, onSelectVenue, onLoadSong, onRestore, saveFailed, transfer, onBook, onQualify }: CareerPanelProps) {
  const [view, setView] = useState<"tour" | "return" | "save" | "rivals">("tour");
  const collected = data.bSideSongIds?.length ?? 0;
  const { totalStars, unlocked, current, next, needed, complete, cleared } = getTourProgress(data);
  const chapters = data.clearedVenueIds.length + Number(data.finaleCleared);
  const destination = booking && VENUES.find(v => v.id === booking.venueId);
  const panel = useRef<HTMLDivElement>(null);

  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!panel.current) return;
    const trigger = document.querySelector<HTMLElement>('[aria-label="World Tour Career"]');
    return bindDrawerFocus(panel.current, trigger, () => close.current?.click());
  }, []);

  return (
    <div
      ref={panel}
      className="tour-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-heading"
    >
      <header className="tour-heading">
        <div>
          <div className="tour-label text-accent"><Trophy size={15} /> World Tour Career</div>
          <h2 id="tour-heading" className="stage-panel-title">Hall of Fame &amp; Venues</h2>
        </div>
        <dl className="tour-stats">
          <div>
            <dt className="tour-label">Stars</dt>
            <dd className="text-tungsten"><Star size={16} fill="currentColor" /> {totalStars}</dd>
          </div>
          <div>
            <dt className="tour-label">Encores</dt>
            <dd className="text-accent"><Disc3 size={18} /> {data.encoreSongIds.length}/{ENCORES.length}</dd>
          </div>
          <div>
            <dt className="tour-label">Career score</dt>
            <dd>{data.totalScore.toLocaleString()}</dd>
          </div>
        </dl>
        <Button ref={close} size="icon" variant="ghost" aria-label="Close World Tour" aria-keyshortcuts="Escape" disabled={transfer.busy} onClick={onClose}>
          <X size={20} />
        </Button>
      </header>
      <div className="tour-views" role="group" aria-label="World Tour views" inert={transfer.busy}>
        <button type="button" aria-pressed={view === "tour"} onClick={() => setView("tour")}>
          <MapPin size={16} aria-hidden /> Tour map
        </button>
        <button type="button" aria-pressed={view === "return"} onClick={() => setView("return")}>
          <Disc3 size={17} aria-hidden /> Return shows <span data-open={data.clearedVenueIds.length > collected}>{collected}/{RETURN_SHOWS.length} B-sides</span>
        </button>
        <button type="button" aria-pressed={view === "rivals"} onClick={() => setView("rivals")}>
          <Swords size={17} aria-hidden /> Head to Head
        </button>
        <button type="button" aria-pressed={view === "save"} onClick={() => setView("save")}>
          <Save size={16} aria-hidden /> Save &amp; restore
        </button>
      </div>
      {view === "rivals" ? <div className="tour-list" key="rivals">
        <RivalBoard data={data} onBook={onBook} onBand={onBand} onQualify={onQualify} />
      </div> : view === "return" ? <div className="tour-list" key="return">
        <ReturnShows data={data} onLoadSong={onLoadSong} booking={booking} />
      </div> : view === "save" ? <div className="tour-list" key="save">
        <TourSave data={data} onRestore={onRestore} saveFailed={saveFailed} transfer={transfer} />
      </div> : <div className="tour-list" key="tour">
        {booking && destination && <section className="tour-booking" aria-label="Tour itinerary">
          {chapters ? <button className="tour-backstage" aria-label="Backstage" type="button" onClick={() => onBackstage(chapters - 1)}>
            <BackstageArt chapter={chapters - 1} />
            <span>Backstage <b>{chapters}/6</b></span>
          </button> : null}
          <div>
            <span className="tour-label">{booking.kind === "complete" ? "Victory lap" : "Next show"} · {destination.name}</span>
            <h3>{booking.title}</h3>
            <small>{chapters ? booking.reason : "Clear the garage to unlock your first Backstage chapter and illustrated pass."}</small>
          </div>
          <Button type="button" onClick={() => onLoadSong(booking.songId, destination.id)}>
            {booking.kind === "complete" ? "Play finale" : !chapters ? "Begin tour" : "Continue tour"} <ArrowRight size={16} aria-hidden />
          </Button>
        </section>}
        {complete && <button type="button" className="tour-film" onClick={onHighlights} aria-label="Watch tour highlights">
          <Film size={21} aria-hidden />
          <span><span className="tour-label">World Tour · {data.finaleCleared ? "Platinum" : "Tour complete"}</span>
            <strong>Tour highlights</strong></span>
          <span>{VENUES.length} venues · {totalStars} career stars</span>
          <span>Watch highlights <Play size={15} fill="currentColor" aria-hidden /></span>
        </button>}
        {concert && <LiveSetBill bill={concert} onOpen={() => onConcert(concert)} />}
        {lastFilm && <LatestConcert film={lastFilm} onWatch={onWatch} />}
        {filmWarning && <p className="mb-4 text-sm text-tungsten" role="status">{filmWarning}</p>}
        <TourBand band={data.band} onBand={onBand} />
        <div className="tour-route">
          <section aria-labelledby="tour-progress">
            <div className="tour-objective">
              <h3 id="tour-progress" className="tour-label">{complete ? "Tour complete" : `Gig ${unlocked.length} of ${VENUES.length}`}</h3>
              <strong>{complete ? "You headlined every venue." : cleared
                ? `Earn ${needed} more career ${needed === 1 ? "star" : "stars"}.`
                : `Earn 3 stars at ${current.name}.`}</strong>
              {next ? <p>Next · {next.name} · {needed ? `${totalStars}/${next.starsRequired} stars` : "Star goal met"}</p>
                : <p>{data.finaleCleared ? "Platinum record earned · Last Light" : "Finale · Earn Last Light and play it at the stadium."}</p>}
            </div>
            {VENUES.map((venue, index) => {
              const locked = !unlocked.includes(venue);
              const active = data.selectedVenueId === venue.id;
              const played = data.clearedVenueIds.includes(venue.id);
              const record = ENCORES[index]!;
              const earned = data.encoreSongIds.includes(record.songId);
              return (
                <button
                  key={venue.id}
                  type="button"
                  className="tour-venue"
                  disabled={locked}
                  aria-pressed={active}
                  onClick={() => onSelectVenue(venue.id)}
                >
                  <span className="tour-stop">
                    <ShowPoster venueId={venue.id} />
                    <span aria-hidden="true">{active ? <MapPin size={14} /> : String(index + 1).padStart(2, "0")}</span>
                  </span>
                  <span>
                    <strong>{venue.name}</strong>
                    <small>
                      {locked ? <><Lock size={12} /> {totalStars >= venue.starsRequired ? "Stars ready" : `${totalStars}/${venue.starsRequired} stars`}
                        {!data.clearedVenueIds.includes(VENUES[index - 1]!.id) && " · Clear previous gig"}</>
                        : earned ? <><Disc3 size={14} /> {record.title} · Collected</>
                        : played ? <><Check size={14} /> Cleared · Encore still locked</>
                        : <><Music2 size={14} /> Unlock {record.title}</>}
                    </small>
                  </span>
                </button>
              );
            })}
          </section>
          <EncoreTicket data={data} onLoadSong={onLoadSong} />
        </div>
        <p className="tour-rules">For 3 stars, reach 75% attack accuracy and finish 75% of any holds. Only your best stars per song count toward the tour.</p>
        <section>
          <h3 className="tour-label"><Award size={15} /> Achievements · {data.unlockedAchievements.length}/{ACHIEVEMENTS.length}</h3>
          <div className="tour-awards">
            {ACHIEVEMENTS.map((ach) => {
              const unlocked = data.unlockedAchievements.includes(ach.id);
              const Icon = awards[ach.id] ?? Award;
              return (
                <div className="tour-award" data-earned={unlocked} key={ach.id}>
                  <Icon aria-hidden="true" size={18} />
                  <div><strong>{ach.title}</strong><small>{ach.description}</small></div>
                  {unlocked ? <Check aria-label="Earned" size={15} /> : <Lock aria-label="Locked" size={14} />}
                </div>
              );
            })}
          </div>
        </section>
      </div>}
    </div>
  );
}
