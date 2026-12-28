import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { AudioPartAudition, type AudioAuditionOptions } from "./audio-part-audition";
import type { SharedChart } from "@/lib/midi-stage/chart-format";
import type { AudioReviewInstrument } from "@/lib/midi-stage/audio-part-review";

type AudioSourcePreviewProps = {
  file: File;
  disabled?: boolean;
  sourceRef?: React.RefObject<HTMLAudioElement | null>;
  speed?: number;
  onPlayingChange?: (playing: boolean) => void;
  onSeek?: (time: number) => void;
  review?: { chart: SharedChart; instrument: AudioReviewInstrument; buffer?: AudioBuffer; pending: boolean } & AudioAuditionOptions;
};

export function AudioSourcePreview({ file, disabled = false, review, sourceRef, speed, onPlayingChange, onSeek }: AudioSourcePreviewProps) {
  const localRef = useRef<HTMLAudioElement>(null);
  const audioRef = sourceRef ?? localRef;
  const titleId = useId();
  const descriptionId = useId();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const url = URL.createObjectURL(file);
    setFailed(false);
    audio.src = url;

    // Keep the same media source through the stage's frequent HUD updates.
    // Replacing the file or closing the library must also stop its playback.
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
    };
  }, [file, audioRef]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio && speed !== undefined) {
      audio.defaultPlaybackRate = speed;
      audio.playbackRate = speed;
    }
  }, [audioRef, file, speed]);

  useEffect(() => {
    if (disabled) audioRef.current?.pause();
  }, [disabled, audioRef]);

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <details open={!review}>
      <summary className="cursor-pointer text-xs text-muted">Full recording player</summary>
      <h4 id={titleId} className="text-sm font-medium text-fg">
        Listen to your track
      </h4>
      <p id={descriptionId} className="text-xs leading-relaxed text-muted">
        Preview the original recording before adding it to your setlist.
      </p>
      <audio
        ref={audioRef}
        controls
        preload="none"
        style={{ colorScheme: "dark" }}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : 0}
        className={cn("block w-full min-w-0 max-w-full", disabled && "pointer-events-none opacity-60")}
        onPlay={(event) => {
          if (disabled) event.currentTarget.pause();
          else onPlayingChange?.(true);
        }}
        onPause={() => onPlayingChange?.(false)}
        onSeeked={event => onSeek?.(event.currentTarget.currentTime)}
        onEnded={event => onSeek?.(event.currentTarget.currentTime)}
        onError={() => setFailed(true)}
      />
      {failed ? (
        <p role="status" className="text-xs leading-relaxed text-tungsten">
          This browser couldn’t play the preview. You can still add the song to your setlist.
        </p>
      ) : null}
      </details>
      {review ? <AudioPartAudition key={review.instrument} chart={review.chart} instrument={review.instrument}
        buffer={review.buffer} disabled={disabled || review.pending} originalAudioRef={audioRef}
        startRequest={review.startRequest} selectedTime={review.selectedTime} selectedPitch={review.selectedPitch} suggestion={review.suggestion} onPosition={review.onPosition} /> : null}
    </div>
  );
}
