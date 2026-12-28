import { useEffect, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTotalStars, type CareerData } from "@/lib/midi-stage/career";
import { exportTour, MAX_TOUR_BYTES, readTour } from "@/lib/midi-stage/tour-save";

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

export function TourSave({ data, onRestore, saveFailed }: {
  data: CareerData;
  onRestore: (incoming: CareerData) => boolean;
  saveFailed: boolean;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const totals = useRef<HTMLHeadingElement>(null);
  const reading = useRef(false);
  const [incoming, setIncoming] = useState<CareerData | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!reading.current || busy) return;
    reading.current = false;
    (totals.current ?? opener.current)?.focus();
  }, [busy, incoming, message]);

  function closePreview() {
    setIncoming(null);
    opener.current?.focus();
  }

  function download() {
    const blob = new Blob([exportTour(data)], { type: "application/json" });
    if (blob.size > MAX_TOUR_BYTES) {
      setMessage("This career exceeds the 4 MB transfer limit.");
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "MIDI_Stage_Tour.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 15000);
    setMessage("Keep the downloaded tour file to bring your progress to another browser or game build.");
  }

  async function preview(file: File) {
    reading.current = true;
    setBusy(true);
    setMessage("");
    setIncoming(null);
    try {
      const tour = file.size <= MAX_TOUR_BYTES && readTour(await file.text());
      if (tour) setIncoming(tour);
      else setMessage("Choose a MIDI Stage tour save up to 4 MB. Your career is unchanged.");
    } catch {
      setMessage("Couldn’t read this file. Your career is unchanged.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="tour-save" aria-labelledby="save-heading">
      <span className="tour-label">World Tour · {count(getTotalStars(data), "star")}</span>
      <h3 id="save-heading">Take your tour with you</h3>
      <p>Save your stars, venue passes, band memories, Head to Head wins, achievements, encores and B-sides to a file. Imported songs, settings, local bests and replays stay on this device.</p>
      <div>
        <Button type="button" onClick={download}><Download aria-hidden size={16} /> Save tour file</Button>
        <Button type="button" ref={opener} variant="secondary" disabled={busy} onClick={() => picker.current?.click()}>
          <Upload aria-hidden size={16} /> {busy ? "Reading…" : "Open tour file"}
        </Button>
        <input hidden type="file" accept=".json,application/json" ref={picker} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void preview(file);
        }} />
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
      <p role="status">{message} {saveFailed && "Browser storage is unavailable. Save a tour file before leaving."}</p>
    </section>
  );
}
