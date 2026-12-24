import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CareerData } from "@/lib/midi-stage/career";

export function PlatinumDownload({ career }: { career: CareerData }) {
  const [state, setState] = useState<"ready" | "drawing" | "failed">("ready");
  if (!career.finaleCleared) return null;

  async function download() {
    if (state === "drawing") return;
    setState("drawing");
    try {
      const { makePlatinumPoster } = await import("./platinum-poster");
      const poster = await makePlatinumPoster(career);
      const link = document.createElement("a");
      const url = URL.createObjectURL(poster);
      link.href = url;
      link.download = "MIDI-Stage-2-Platinum-Tour.png";
      try {
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
      setState("ready");
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={download} aria-disabled={state === "drawing"}>
        <Download size={16} aria-hidden="true" />
        {state === "drawing" ? "Preparing poster…" : "Download tour poster"}
      </Button>
      {state === "failed" && <p role="status">Couldn’t make the poster. Try downloading again from World Tour.</p>}
    </>
  );
}
