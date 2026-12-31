import { ChevronDown, Video } from "lucide-react";
import { MEMBERS } from "@/lib/midi-stage/bandmates";
import type { BandView } from "@/lib/midi-stage/cinematic-stage";
import { INSTRUMENTS } from "@/lib/midi-stage/types";
import "./band-camera.css";

export function BandCamera({ replay, view, crowd, onChange }: {
  replay?: boolean;
  view?: BandView;
  crowd?: boolean;
  onChange: (view?: BandView) => void;
}) {
  return (
    <label className="band-camera" data-locked={!!view && !crowd}>
      <Video size={17} aria-hidden="true" />
      <select aria-label="Band camera" value={crowd ? "crowd" : view ?? ""}
        onChange={e => onChange((e.target.value || undefined) as BandView | undefined)}>
        {crowd && <option disabled value="crowd">Stage camera</option>}
        <option value="">{replay ? "Director" : "Highway"}</option>
        {!replay && <option value="director">Director</option>}
        <option value="band">Full band</option>
        {INSTRUMENTS.map(id => <option key={id} value={id}>{MEMBERS[id].name} · {MEMBERS[id].role}</option>)}
        <option value="kit">{MEMBERS.drums.name} · Full kit</option>
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </label>
  );
}
