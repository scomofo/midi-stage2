import { memo, useId, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Disc3, Lock, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTourProgress, suggestedSet, VENUES, type CareerData } from "@/lib/midi-stage/career";
import { RETURN_SHOWS } from "@/lib/midi-stage/return-shows";
import { B_SIDE_SUBTITLES } from "@/lib/midi-stage/b-sides";
import type { TourSet } from "@/lib/midi-stage/tour-route";
import "./return-shows.css";

// One print per pressing. The art and its lettering share the same square at
// every size, from a setlist thumbnail to the full sleeve in the record case.
function CoverPrint({ venueId, title }: { venueId: string; title: string }) {
  const [first, last] = title.toUpperCase().split(" ");
  const ink = "var(--ink)", paper = "var(--paper)", spot = "var(--spot)", foil = "var(--foil)";
  switch (venueId) {
    case "garage":
      return (
        <>
          <path d="M0 43 240 8v128L0 175Z" fill={spot} />
          <g transform="rotate(-9 120 113)" fill={ink}>
            <text x="13" y="64" fontSize="57" textLength="214" lengthAdjust="spacingAndGlyphs">{first}</text>
            <text x="14" y="104" fontSize="54" textLength="107" lengthAdjust="spacingAndGlyphs">{last}</text>
            <path fill="none" stroke={ink} strokeWidth="5" d="M125 92c52 0 64 9 86-1 34-15 14-38-5-23-29 23 53 76-38 67" />
            <rect x="27" y="109" width="184" height="110" rx="8" />
            <rect x="34" y="116" width="170" height="75" rx="5" fill={paper} />
            <path d="M34 133h170v38H34z" fill={spot} />
            <path d="M34 135h170v9H34zm0 13h170v5H34z" fill={foil} />
            <rect x="54" y="131" width="130" height="44" rx="22" />
            {[76,162].map(cx => <g key={cx}>
              <circle cx={cx} cy="153" r="13" fill={paper} />
              <circle cx={cx} cy="153" r="10" fill="none" stroke={ink} strokeDasharray="5 5.47" strokeWidth="6" />
              <circle cx={cx} cy="153" r="6" />
            </g>)}
            <rect x="99" y="144" width="40" height="18" fill={spot} />
            <path d="M62 218l6-20h102l6 20" fill="none" stroke={paper} strokeWidth="2" />
            <path d="M48 182h142" stroke={ink} strokeWidth="3" strokeDasharray="1 4" />
          </g>
        </>
      );
    case "neon-club":
      return (
        <>
          <circle cx="147" cy="107" r="89" fill={foil} />
          <path d="M55 54h184v7H55zm0 21h184v11H55zm0 25h184v14H55z" fill={spot} />
          <path d="M0 72h20V30h13v46h9V58h9v46h17V83h20v37h21V97h11V72h4V37h3v35h6v30h12V87h13v27h22V64h20v38h9V73h11V47h20v193H0Z" fill={ink} />
          {[25, 47, 75, 114, 125, 189, 214, 226].map((x, i) => (
            <path key={x} d={`M${x} 126v-${[73, 48, 35, 24, 46, 52, 32, 64][i]}`} stroke={i % 2 ? spot : paper} strokeWidth="4" strokeDasharray="2 4" />
          ))}
          <g stroke={spot} strokeWidth="1.5">
            {Array.from({ length: 13 }, (_, i) => <path key={i} d={`M130 136  ${i * 74 - 300} 246`} />)}
            <path d="M0 136h240M0 141h240M0 151h240M0 169h240M0 200h240M0 237h240" />
          </g>
          <g transform="skewY(-8) translate(0 12)" fontStyle="italic" stroke={ink} strokeWidth="7" paintOrder="stroke">
            <text x="15" y="175" fontSize="75" textLength="165" lengthAdjust="spacingAndGlyphs" fill={paper}>{first}</text>
            <text x="60" y="223" fontSize="75" textLength="165" lengthAdjust="spacingAndGlyphs" fill={foil}>{last}</text>
          </g>
        </>
      );
    case "music-hall":
      return (
        <>
          <g transform="rotate(-24 120 122)" fill="none">
            {Array.from({ length: 11 }, (_, i) => (
              <ellipse key={i} cx={23 + 19 * i} cy="117" rx="55" ry={50 + 5 * i}
                stroke={i < 4 ? foil : i < 8 ? spot : paper} strokeWidth="6" />
            ))}
          </g>
          <circle cx="105" cy="125" r="75" fill={ink} />
          <circle cx="105" cy="125" r="63" fill={spot} />
          <circle cx="105" cy="125" r="54" fill={foil} />
          <circle cx="105" cy="125" r="39" fill={ink} />
          <circle cx="105" cy="125" r="24" fill={paper} />
          <circle cx="105" cy="125" r="5" fill={ink} />
          <g fontFamily="var(--font-sleeve)" fontWeight="800" fontSize="38" fill={paper} stroke={ink} strokeWidth="6" paintOrder="stroke">
            <text x="12" y="54" textLength="216" lengthAdjust="spacingAndGlyphs">{first}</text>
            <text x="72" y="224" textLength="156" lengthAdjust="spacingAndGlyphs">{last}</text>
          </g>
        </>
      );
    case "amphitheater":
      return (
        <>
          <g transform="translate(114 150)">
            {Array.from({ length: 17 }, (_, i) => <path key={i} d="M0 0-11-230H11Z" transform={`rotate(${i * 12 - 96})`} fill={foil} opacity=".5" />)}
          </g>
          <circle cx="114" cy="146" r="84" fill={foil} />
          <circle cx="114" cy="146" r="73" fill={spot} />
          <circle cx="114" cy="146" r="57" fill={paper} />
          <path d="M0 79 49 112l7-3 72 48 29-9 42-35 11 9 30-19v137H0Z" fill={spot} />
          <path d="m0 119 36 16 23-6 30 25 18-8 19 7 18-15 17 2 17-23 13 3 49-63v183H0Z" fill={ink} />
          <path d="m0 134 44 14 17-3 31 19 31-5 27-8 16 2 18-18 9-3 47-52v39l-31 25-22 6-17 18-37 4-13 11-97-8-23 6z" fill={paper} opacity=".2" />
          <text x="12" y="222" textLength="216" lengthAdjust="spacingAndGlyphs" fontStyle="italic" fontSize="55" fill={paper}>{title.toUpperCase()}</text>
        </>
      );
    case "world-arena":
      return (
        <>
          <g transform="rotate(-25 120 120)">
            <path d="M-60 145h360v108H-60Z" fill={spot} />
            {Array.from({ length: 4 }, (_, i) => <path key={i} d={`M${-60 + (i % 2) * 18} ${160 + i * 18}h360`}
              stroke={ink} strokeWidth="18" strokeDasharray="18 18" />)}
            <path d="M-70 95h145l-10 8H-70Zm0 13H57l-18 13H-70Zm0 18H32l-22 15H-70Z" fill={foil} />
          </g>
          <g transform="rotate(-10 125 92)" fontStyle="italic" fontSize="81" stroke={ink} strokeWidth="8" paintOrder="stroke">
            <text x="15" y="87" textLength="208" lengthAdjust="spacingAndGlyphs" fill={paper}>{first}</text>
            <text x="101" y="144" textLength="115" lengthAdjust="spacingAndGlyphs" fill={spot}>{last}</text>
          </g>
        </>
      );
  }
}

export const RecordSleeve = memo(function RecordSleeve({ venueId }: { venueId: string }) {
  const screen = useId();
  const index = RETURN_SHOWS.findIndex((show) => show.venueId === venueId);
  if (index < 0) return null;
  return (
    <svg className="record-sleeve" data-room={venueId} viewBox="0 0 240 240" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={screen} patternUnits="userSpaceOnUse" width="4" height="4">
          <circle cx="1" cy="1" r=".85" fill="var(--color-bg)" />
          <circle cx="3" cy="3" r=".6" fill="var(--color-fg)" />
        </pattern>
      </defs>
      <rect width="240" height="240" fill="var(--stock)" />
      <CoverPrint venueId={venueId} title={RETURN_SHOWS[index].rewardTitle} />
      <rect width="240" height="240" fill={`url(#${screen})`} opacity=".23" />
      <path d="M0 0h83l-10 16H0z" fill="var(--ink)" />
      <text x="8" y="11.5" fontSize="10" fill="var(--paper)" fontFamily="var(--font-mono)" letterSpacing="1.5">MS / B0{index + 1}</text>
      <rect x="2" y="2" width="236" height="236" stroke="var(--color-fg)" strokeWidth="1" opacity=".35" fill="none" />
    </svg>
  );
});

type ShelfProps = {
  data: CareerData;
  booking?: TourSet | null;
  onLoadSong: (songId: string, venueId: string) => void;
};

export function ReturnShows({ data, booking, onLoadSong }: ShelfProps) {
  const collected = data.bSideSongIds ?? [];
  const [selected, setSelected] = useState(() => {
    const ready = RETURN_SHOWS.findIndex(show => data.clearedVenueIds.includes(show.venueId) && !collected.includes(show.rewardId));
    if (ready >= 0) return ready;
    return Math.max(0, RETURN_SHOWS.findIndex(show => show.venueId === data.selectedVenueId));
  });
  const show = RETURN_SHOWS[selected];
  const venue = VENUES.find(v => v.id === show.venueId)!;
  const earned = collected.includes(show.rewardId);
  const cleared = data.clearedVenueIds.includes(venue.id);
  const { unlocked, totalStars } = getTourProgress(data);
  const open = unlocked.includes(venue);
  const set = earned ? { songId: show.rewardId, title: show.rewardTitle, venueId: venue.id }
    : cleared ? show : open ? { ...suggestedSet(data, venue.id), venueId: venue.id } : booking;
  const goal = venue.id === "world-arena" ? <>Earn 5 stars on <strong>{show.title}</strong>.</>
    : <>Earn 3 stars on <strong>{show.title}</strong> and {show.goal[0].toLowerCase() + show.goal.slice(1)}</>;
  return (
    <section className="return-shows" aria-label="Return shows">
      <div className="return-feature" style={{ "--label": venue.primaryColor } as CSSProperties}>
        <div className="return-pressing" key={venue.id} aria-hidden="true">
          <span className="return-disc" />
          <RecordSleeve venueId={venue.id} />
        </div>
        <div className="return-detail">
          <div aria-live="polite" aria-atomic="true">
            <span className="tour-label">
              {earned ? <Disc3 size={16} aria-hidden /> : cleared ? <Ticket size={16} aria-hidden /> : <Lock size={15} aria-hidden />}
              {venue.name}
            </span>
            <h3>{show.rewardTitle}</h3>
            <p>{B_SIDE_SUBTITLES[show.rewardId]}</p>
            <p>{earned ? <>Collected on <strong>{show.title}</strong>. Play this B-side at any venue.</>
              : cleared ? goal
              : open ? <>Earn 3 stars here to open the <strong>{show.title}</strong> return show.</>
              : <>Clear the earlier venues{totalStars < venue.starsRequired && <> and reach <strong>{venue.starsRequired} career stars</strong></>}. Then earn 3 stars here for a return show.</>}</p>
          </div>
          {set && <Button type="button" onClick={() => onLoadSong(set.songId, set.venueId)}>
            {open ? `Load ${set.title}` : "Continue tour"} <ArrowRight size={16} aria-hidden />
          </Button>}
        </div>
      </div>
      <div className="return-count">
        <h4 className="tour-label">{collected.length === RETURN_SHOWS.length ? "Collection complete" : "B-sides collected"}
          <span>{collected.length} / {RETURN_SHOWS.length}</span>
        </h4>
        <span>Choose a sleeve</span>
      </div>
      <div className="return-shelf" role="group" aria-label="B-side collection">
        {RETURN_SHOWS.map((item, index) => {
          const owned = collected.includes(item.rewardId);
          const available = data.clearedVenueIds.includes(item.venueId);
          const status = owned ? "Collected" : available ? "Return show" : "Locked";
          const StatusIcon = owned ? Check : available ? Ticket : Lock;
          return (
            <button type="button" key={item.venueId} aria-pressed={selected === index}
              data-state={owned ? "owned" : available ? "ready" : "locked"}
              aria-label={`${item.rewardTitle} · ${status}`} onClick={() => setSelected(index)}
              onKeyDown={event => {
                const length = RETURN_SHOWS.length;
                const next = event.key === "ArrowRight" ? (index + 1) % length
                  : event.key === "ArrowLeft" ? (index + length - 1) % length
                  : event.key === "Home" ? 0 : event.key === "End" ? length - 1 : null;
                if (next === null) return;
                event.preventDefault();
                event.stopPropagation();
                setSelected(next);
                event.currentTarget.parentElement?.querySelectorAll("button")[next].focus();
              }}>
              <RecordSleeve venueId={item.venueId} />
              <span><StatusIcon size={14} aria-hidden />{status}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
