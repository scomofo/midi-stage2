import { useEffect, useRef } from "react";
import { Award, Check, Drum, Flame, Guitar, Lock, MapPin, Music2, Star, Trophy, X, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VENUES, ACHIEVEMENTS, getTourProgress, type CareerData } from "@/lib/midi-stage/career";
import { ShowPoster } from "./show-poster";
import "./career-panel.css";

type CareerPanelProps = {
  data: CareerData;
  onClose: () => void;
  onSelectVenue: (venueId: string) => void;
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

export function CareerPanel({ data, onClose, onSelectVenue }: CareerPanelProps) {
  const { totalStars, unlocked, current, next, needed, complete, cleared } = getTourProgress(data);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trigger = document.activeElement;
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      ref={panel}
      className="tour-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-heading"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
        if (event.key !== "Tab") return;
        const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled");
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }}
    >
      <header className="flex items-center justify-between gap-3">
        <div>
          <div className="tour-label text-accent"><Trophy size={15} /> World Tour Career</div>
          <h2 id="tour-heading" className="font-display mt-1 text-2xl font-bold tracking-tight">Hall of Fame &amp; Venues</h2>
        </div>
        <Button size="icon" variant="ghost" aria-label="Close World Tour" onClick={onClose}>
          <X size={20} />
        </Button>
      </header>
      <div className="tour-stats">
        <div>
          <span className="tour-label">Career total stars</span>
          <strong className="text-accent"><Star size={18} fill="currentColor" /> {totalStars}</strong>
        </div>
        <div>
          <span className="tour-label">Total career score</span>
          <strong>{data.totalScore.toLocaleString()}</strong>
        </div>
      </div>
      <div className="tour-list">
        <div className="tour-objective">
          <span className="tour-label">{complete ? "Tour complete" : `Gig ${unlocked.length} of ${VENUES.length}`}</span>
          <strong>{complete ? "You headlined every venue." : cleared
            ? `Earn ${needed} more career ${needed === 1 ? "star" : "stars"}.`
            : `Earn 3 stars at ${current.name}.`}</strong>
          <p>Stars use the lower of attack accuracy and hold completion. Reach 75% on both to clear a gig. Songs without holds use attacks alone. Only your best stars per song count.</p>
          {next && <p>Next up · {next.name} · {needed ? `${totalStars}/${next.starsRequired} stars` : "Star goal met"}</p>}
        </div>
        <section>
          <h3 className="tour-label"><MapPin size={15} /> Tour venues · {unlocked.length}/{VENUES.length} unlocked</h3>
          {VENUES.map((venue, index) => {
            const locked = !unlocked.includes(venue);
            const active = data.selectedVenueId === venue.id;
            const played = data.clearedVenueIds.includes(venue.id);
            return (
              <button
                key={venue.id}
                type="button"
                className="tour-venue"
                disabled={locked}
                aria-pressed={active}
                onClick={() => onSelectVenue(venue.id)}
              >
                <ShowPoster venueId={venue.id} />
                <span>
                  <strong>{venue.name}</strong>
                  <small>{venue.location} · {venue.capacity}</small>
                  <span className="tour-label">
                    {locked ? <><Lock size={12} /> {totalStars >= venue.starsRequired ? "Stars ready" : `${totalStars}/${venue.starsRequired} stars`}
                      {!data.clearedVenueIds.includes(VENUES[index - 1]!.id) && " · Clear previous gig"}</>
                      : <>{played && <Check size={13} />} {active ? "Active stage" : "Unlocked"} · {played ? "Gig cleared" : "Play this gig"}</>}
                  </span>
                </span>
              </button>
            );
          })}
        </section>
        <section>
          <h3 className="tour-label"><Award size={15} /> Achievements · {data.unlockedAchievements.length}/{ACHIEVEMENTS.length}</h3>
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
        </section>
      </div>
    </div>
  );
}
