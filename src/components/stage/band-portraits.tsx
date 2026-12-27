import { ArrowUpRight, ChevronRight, Link2 } from "lucide-react";
import type { CSSProperties } from "react";
import { BAND_ORDER, type BandBonds } from "@/lib/midi-stage/band-bonds";
import { MEMBERS, PORTRAITS, bandReaction } from "@/lib/midi-stage/bandmates";
import { PERFORMER_CELLS } from "@/lib/midi-stage/performer-assets";
import type { Instrument } from "@/lib/midi-stage/types";
import type { SessionResults } from "./session-overlay";

function accent(id: Instrument) {
  return { "--member": MEMBERS[id].color } as CSSProperties;
}

export function Portrait({ id }: { id: Instrument }) {
  const [x, y] = PERFORMER_CELLS[id];
  return <span className="band-portrait" aria-hidden="true" style={{
    backgroundImage: `url(${PORTRAITS})`, backgroundPosition: `${x ? 99 : 1}% ${y ? 99 : 1}%`,
  }} />;
}

type Cast = { band?: BandBonds; onBand: (id: Instrument) => void };

export function TourBand({ band, onBand }: Cast) {
  return (
    <section className="tour-musicians" aria-label="Meet the band">
      <div className="tour-label">Meet the band</div>
      <div className="tour-lineup">
        {BAND_ORDER.map(id => {
          const { name, role } = MEMBERS[id];
          const count = band?.songs[id]?.length ?? 0;
          const paired = band?.partner === id;
          return <button key={id} type="button" onClick={() => onBand(id)} style={accent(id)}
            aria-label={`Meet ${name} · ${role} · ${count} shared songs${paired ? " · Stage partner" : ""}`}>
            <Portrait id={id} />
            <span>
              <strong>{name} {paired && <Link2 size={15} aria-hidden />}</strong>
              <span>{paired ? "Partner" : role} · {count}/5</span>
            </span>
            <ChevronRight size={15} aria-hidden />
          </button>;
        })}
      </div>
    </section>
  );
}

export function BandReply({ band, onBand, results, busy }: Cast & { results: SessionResults; busy: boolean }) {
  const { met = [], earned = [] } = results.tour?.band ?? {};
  const { id, quote } = bandReaction({ ...results, maxCombo: results.combo }, met, earned, band);
  const finished = earned.some(member => band?.songs[member]?.length === 5);
  const title = finished ? "Signed card unlocked" : earned.length ? "New memories · " + earned.length : "Meet the band";
  return (
    <button className="band-reply" type="button" disabled={busy} style={accent(id)} onClick={() => onBand(id)}
      aria-label={`Meet ${MEMBERS[id].name} · ${title}. ${quote}`}>
      <Portrait id={id} />
      <span>
        <strong>{MEMBERS[id].name} <span>{title}</span></strong>
        <span>“{quote}”</span>
      </span>
      <ArrowUpRight size={16} aria-hidden />
    </button>
  );
}
