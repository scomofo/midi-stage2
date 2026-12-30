import { useEffect, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTotalStars, VENUES, type CareerData } from "@/lib/midi-stage/career";
import { exportTour, MAX_TOUR_BYTES, readTour } from "@/lib/midi-stage/tour-save";
import type { Backup, PortableSession, RestoredTour } from "@/lib/midi-stage/portable-tour";

export type TourTransfer = {
  read: () => PortableSession;
  accept: (restored: RestoredTour) => void;
  paused: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
};
type Review = { backup: Backup; added: number; conflicts: { id: string; existing: string }[]; bytes: number };
const count = (n: number, unit: string) => n + " " + unit + (n === 1 ? "" : "s");
const size = (n: number) => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function Tape() {
  return <svg className="tour-tape" aria-hidden="true" viewBox="0 0 252 164">
    <rect x="2" y="6" width="248" height="156" rx="10" fill="#080912" stroke="#565967" strokeWidth="2" />
    <rect x="2" y="2" width="248" height="155" rx="10" fill="#272936" stroke="#747784" strokeWidth="2" />
    <rect x="14" y="14" width="224" height="102" rx="5" fill="#efdfbd" />
    <path fill="#eb7946" d="M14 47H238V58H14z"/><path fill="#cf4231" d="M14 58H238V70H14z"/>
    <path fill="#7b292e" d="M14 70H238V81H14z"/><path fill="#202532" d="M14 81H238V93H14z"/>
    <rect x="39" y="51" width="174" height="40" rx="20" fill="#10111c" stroke="#fff2cf" strokeWidth="2" />
    <rect x="91" y="59" width="70" height="24" rx="3" fill="#a99c84" />
    <path d="M92 59H114Q118 71 114 83H92ZM160 59H151Q147 71 151 83H160Z" fill="#3b2825" />
    {[61, 191].map(x => <g key={x}>
      <circle cx={x} cy="71" r="14" fill="#121422" stroke="#dad8cd" strokeWidth="4" />
      <circle cx={x} cy="71" r="10" fill="none" stroke="#dad8cd" strokeWidth="5" strokeDasharray="3 7.47" />
    </g>)}
    <path d="M43 156L51 126H201L209 156Z" fill="#171924" stroke="#454756" strokeWidth="2" />
    {[64,91,161,188].map(x => <circle key={x} cx={x} cy="144" r="6" fill="#050811" stroke="#515469" />)}
    <g fill="#181926" fontFamily="var(--font-display)" fontWeight="800">
      <text x="24" y="38" fontSize="21" fontStyle="italic">MIDI / STAGE</text>
      <text x="225" y="38" textAnchor="end" fontSize="18">A</text>
      <text x="25" y="109" fontSize="12" letterSpacing="2.6">TOUR MASTER</text>
      <text x="226" y="109" textAnchor="end" fontSize="12">STEREO</text>
    </g>
  </svg>;
}

export function TourSave({ data, onRestore, saveFailed, transfer }: {
  data: CareerData;
  onRestore: (incoming: CareerData) => boolean;
  saveFailed: boolean;
  transfer: TourTransfer;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const full = useRef<HTMLButtonElement>(null);
  const totals = useRef<HTMLHeadingElement>(null);
  const focus = useRef<HTMLElement | null>(null);
  const [incoming, setIncoming] = useState<CareerData | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [replace, setReplace] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { busy, setBusy } = transfer;

  useEffect(() => {
    if (busy || !focus.current) return;
    (totals.current ?? focus.current).focus();
    focus.current = null;
  }, [busy, incoming, review, message, error]);

  function closePreview() {
    (review ? full : opener).current?.focus();
    setReview(null);
    setIncoming(null);
    setError("");
    setMessage("");
  }

  function saveTour() {
    const blob = new Blob([exportTour(data)], { type: "application/json" });
    setError("");
    if (blob.size > MAX_TOUR_BYTES) {
      setMessage("This career exceeds the 4 MB transfer limit.");
      return;
    }
    download(blob, "MIDI_Stage_Tour.json");
    setMessage("Keep the downloaded tour file to bring your progress to another browser or game build.");
  }

  async function run(task: "save" | "open" | "restore", file?: File) {
    setBusy(true);
    setError("");
    setMessage(task === "save" ? "Collecting songs…" : task === "open" ? "Checking file…" : "Restoring backup…");
    if (task !== "restore") {
      setReview(null);
      setIncoming(null);
      setReplace(false);
    }
    try {
      if (file && (!file.name.toLowerCase().endsWith(".midistage") && (await file.slice(0, 8).text()) !== "MSTAGE01")) {
        focus.current = opener.current;
        const tour = file.size <= MAX_TOUR_BYTES && readTour(await file.text());
        if (tour) setIncoming(tour);
        setMessage(tour ? "" : "Choose a MIDI Stage tour save up to 4 MB. Your career is unchanged.");
        return;
      }
      const api = await import("@/lib/midi-stage/portable-tour");
      const progress = (done: number, total: number) => setMessage(
        (file ? "Checking backup… " : "Packing backup… ") + Math.floor(100 * done / total) + "%");
      if (file) {
        const backup = await api.openBackup(file, progress);
        setReview({ backup, bytes: file.size, ...api.inspectBackup(backup, transfer.read()) });
        setMessage("");
      } else if (task === "save") {
        const blob = await api.saveBackup(transfer.read(), progress);
        download(blob, "MIDI_Stage_Backup.midistage");
        setMessage("Full backup ready · " + size(blob.size) + ". Keep the downloaded file somewhere private.");
      } else if (review) {
        const result = await api.restoreBackup(review.backup, transfer.read(), replace ? review.conflicts : []);
        transfer.accept(result);
        setReview(null);
        setMessage("Backup restored. Your songs and scores are ready to play.");
      }
    } catch (err) {
      setMessage("");
      setError(err instanceof Error && !(err instanceof DOMException) ? err.message : "Check the file and browser storage, then try again.");
    } finally {
      setBusy(false);
    }
  }

  function choose(button: HTMLButtonElement) {
    focus.current = button;
    picker.current?.click();
  }
  const b = review?.backup;
  return <>
    <section className="tour-backup" aria-labelledby="save-heading">
      <header>
        <span className="tour-label">World Tour · {count(getTotalStars(data), "star")}</span>
        <h3 id="save-heading">Take your tour with you</h3>
        <p>Pack your career, imported songs and highways, custom setlists, personal bests and available replays into one file.</p>
        <Tape />
      </header>
      <div className="backup-actions">
        <Button type="button" disabled={busy} onClick={e => { focus.current = e.currentTarget; void run("save"); }}>
          <Download aria-hidden size={16} /> Save full backup
        </Button>
        <Button type="button" disabled={busy} ref={full} variant="secondary" onClick={e => choose(e.currentTarget)}>
          <Upload aria-hidden size={16} /> Open full backup
        </Button>
        <input hidden type="file" aria-label="Choose full backup" accept=".midistage,.json,application/json" ref={picker} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void run("open", file);
        }} />
      </div>
      {review && b ? <section className="backup-review" aria-label="Backup preview">
        <span className="tour-label">Backup preview · {new Date(b.createdAt).toLocaleDateString()} · {size(review.bytes)}</span>
        <h4 tabIndex={-1} ref={totals}>{count(getTotalStars(b.career), "star")} · {count(b.entries.length, "song")} ({review.added} new) · {count(Object.keys(b.setlists).length, "setlist")}</h4>
        {!!b.entries.length && <p className="backup-titles">{b.entries.map(e => e.chart.title).join(" • ")}</p>}
        <p>{count(b.audio.size, "recording")} · {count([...b.audio.values()].reduce((n, a) => n + Object.keys(a.stems).length, 0), "stem")} · {count(b.bests.length, "personal best")} · {count(b.bests.filter(r => r.take).length, "replay")}{b.film && " · Last concert"}</p>
        <p>Keep higher scores and stars, local recordings, mixes and your latest concert. Matching songs appear once.</p>
        {!!review.conflicts.length && <label><input type="checkbox" checked={replace} disabled={busy} onChange={e => setReplace(e.target.checked)} />
          Replace my local setlists for {VENUES.filter(v => review.conflicts.some(c => c.id === v.id)).map(v => v.name).join(", ")}
        </label>}
        {transfer.paused && <p>Finish or end the current set before restoring.</p>}
        <div className="backup-actions">
          <Button type="button" disabled={busy || transfer.paused} onClick={() => { focus.current = full.current; void run("restore"); }}>Restore backup</Button>
          <Button type="button" disabled={busy} variant="ghost" onClick={closePreview}>Cancel restore</Button>
        </div>
      </section> : <p className="backup-privacy">Includes your recordings and stems. Device settings stay here.</p>}
      {error && <p role="alert">{error}</p>}
      <p role="status">{message}{saveFailed && " Browser storage is unavailable. Save a tour file before leaving."}</p>
    </section>
    <section className="tour-save" aria-label="Tour progress only">
      <span className="tour-label">Tour progress only · JSON</span>
      <p>Use a smaller file for stars, passes, unlocks and band memories. Works with older tour saves.</p>
      <div>
        <Button type="button" variant="secondary" disabled={busy} onClick={saveTour}><Download aria-hidden size={16} /> Save tour file</Button>
        <Button type="button" ref={opener} variant="secondary" disabled={busy} onClick={e => choose(e.currentTarget)}>
          <Upload aria-hidden size={16} /> Open tour file
        </Button>
      </div>
      {incoming && <section aria-label="Tour file preview">
        <span className="tour-label">From file</span>
        <h4 ref={totals} tabIndex={-1} aria-describedby="tour-combine-help">{count(getTotalStars(incoming), "star")} · {count(incoming.clearedVenueIds.length, "venue")} cleared · {count(incoming.bSideSongIds?.length ?? 0, "B-side")}</h4>
        {incoming.rivals && <p>Head to Head · {count(Object.keys(incoming.rivals).length, "duel")} won · {count(Object.values(incoming.rivals).filter(r => r.signature).length, "signature poster")}</p>}
        <p id="tour-combine-help">Combine both collections. Keep your best stars per song, winning rival scores, local first-clear passes and the higher career score.</p>
        <div>
          <Button type="button" onClick={() => {
            const applied = onRestore(incoming);
            closePreview();
            setMessage(applied ? "Tour progress combined. Open the tour map or Return shows to play."
              : "The combined tour would exceed 4 MB. Your career is unchanged.");
          }}>Combine progress</Button>
          <Button type="button" variant="ghost" onClick={closePreview}>Cancel</Button>
        </div>
      </section>}
    </section>
  </>;
}
