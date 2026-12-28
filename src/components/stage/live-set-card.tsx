import { useRef, useState, type CSSProperties } from "react";
import { ArrowDown, ArrowRight, ArrowUp, AudioLines, Film, ListMusic, LockKeyhole, Pause, Play, RotateCcw, SkipForward, Star, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MEMBERS } from "@/lib/midi-stage/bandmates";
import { formatTime } from "@/lib/midi-stage/engine";
import { LIVE_ID } from "@/lib/midi-stage/house-encore";
import { HOUSE_RIFF } from "@/lib/midi-stage/house-lights";
import { placeTrack, saveBill, stageBanter, type LiveBill, type LiveResult, type LiveTrack } from "@/lib/midi-stage/live-set";
import { Portrait } from "./band-portraits";
import { chaseMargin } from "@/lib/midi-stage/chase-run";
import { LiveMarquee } from "./live-marquee";
import { ShowPoster } from "./show-poster";
import "./live-set-card.css";

type Props = {
  bill: LiveBill;
  standard?: LiveBill;
  choices?: readonly LiveTrack[];
  onEdit?: (bill: LiveBill) => void;
  onWatch?: () => void;
  results: readonly LiveResult[];
  remaining: number;
  paused: boolean;
  countIn: number;
  speed: number;
  difficulty: string;
  error?: string;
  lineup?: string;
  rallies?: number;
  onRally?: () => void;
  onSkip: () => void;
  onPause: () => void;
  onLeave: () => void;
  onAgain: () => void;
};

const percent = (value: number) => Math.round(value * 100) + "%";
const position = (i: number) => String(i).padStart(2, "0");

export function LiveSetBill({ bill, onOpen }: { bill: LiveBill; onOpen: () => void }) {
  return (
    <button type="button" className="live-set-invite" aria-label="Live concert" onClick={onOpen}>
      <ShowPoster venueId={bill.venueId} />
      <span><strong>Live concert</strong><span>{bill.venueName}</span></span>
      <span>{bill.tracks.length} songs{bill.venueId === "world-arena" && " · Stadium encore"}</span>
      <span>See setlist <ArrowRight size={18} aria-hidden /></span>
    </button>
  );
}

function EncoreRiff({ riff }: Pick<LiveBill, "riff">) {
  const steps = Array.from(riff ?? HOUSE_RIFF.join(""), note => note === "1" ? "E" : note === "2" ? "G" : "");
  return (
    <div className="live-set-riff">
      <span>{riff ? "Your first riff" : "House riff"}</span>
      <span role="img" aria-label={steps.map(step => step || "rest").join(", ")}>
        {steps.map((step, i) => <b key={i} data-note={step}>{step || "–"}</b>)}
      </span>
    </div>
  );
}

function Setlist({ bill, results, speed }: Pick<Props, "bill" | "results" | "speed">) {
  const played = results.length > 0;
  const stars = results.reduce((sum, track) => sum + track.stars, 0);
  return (
    <div className="live-set-list">
      {played && <div className="live-set-tally">
        <h3>Final setlist</h3>
        <span><Star size={18} fill="currentColor" aria-hidden />{stars}/{bill.tracks.length * 5} stars</span>
      </div>}
      <div className="live-set-label">
        <span>{played ? "Song" : "Tonight’s setlist"}</span>
        <span>{played ? "Stars" : "BPM"}</span>
        <span>{played ? "Score" : "Time"}</span>
      </div>
      <ol>
        {bill.tracks.map((song, i) => {
          const result = results[i];
          const encore = song.id === LIVE_ID;
          return (
            <li key={song.id}>
              <div>
                <span>{position(i + 1)}</span>
                <strong title={song.name}>{encore && <small>Encore</small>}{song.imported && <small>{song.imported}</small>}{song.name}</strong>
                {result ? <>
                  <span aria-label={result.stars + " out of 5 stars"}><Star size={16} fill="currentColor" aria-hidden />{result.stars}</span>
                  <span>{result.score.toLocaleString()}</span>
                </> : <>
                  <span>{Math.round(song.bpm * speed)}</span>
                  <span>{formatTime(song.duration / speed)}</span>
                </>}
              </div>
              {encore && <EncoreRiff riff={bill.riff} />}
              {result?.chase && <div className="live-race-result">{result.chase.name} · {result.chase.target.toLocaleString()} · {chaseMargin(result.score - result.chase.target)}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const slots = ["Opener", "Middle", "Closer"];

function SetlistEditor({ bill, choices, speed, change }: {
  bill: LiveBill; choices: readonly LiveTrack[]; speed: number; change: (bill: LiveBill) => void;
}) {
  const selects = useRef<(HTMLSelectElement | null)[]>([]);
  const imports = choices.filter(t => t.imported);
  const catalog = choices.filter(t => !t.imported).map(t => <option key={t.id} value={t.id}>{t.name}</option>);
  const count = choices.filter(t => !t.blocked).length;
  function move(i: number, to: number) {
    change(placeTrack(bill, to, bill.tracks[i]));
    requestAnimationFrame(() => selects.current[to]?.focus());
  }
  return (
    <div className="live-set-edit">
      <div className="live-set-label">Edit setlist <span>{count} songs available</span></div>
      {slots.map((slot, i) => {
        const song = bill.tracks[i];
        return (
          <div className="live-set-slot" key={slot}>
            <label>
              <span>{position(i + 1)} / {slot}</span>
              <select aria-label={slot} aria-describedby="setlist-hint" autoFocus={i === 0} value={song.id}
                ref={el => { selects.current[i] = el; }}
                onChange={event => {
                  const pick = choices.find(t => t.id === event.currentTarget.value);
                  if (pick) change(placeTrack(bill, i, pick));
                }}>
                {imports.length ? <>
                  <optgroup label="Your imports">
                    {imports.map(t => <option key={t.id} value={t.id} disabled={!!t.blocked}>{t.name} · {t.blocked ?? t.imported}</option>)}
                  </optgroup>
                  <optgroup label="Tour songs">{catalog}</optgroup>
                </> : catalog}
              </select>
            </label>
            <span>{Math.round(song.bpm * speed)} BPM<br />{formatTime(song.duration / speed)}</span>
            <button type="button" aria-label={`Move ${song.name} up`} disabled={!i} onClick={() => move(i, i - 1)}>
              <ArrowUp size={18} aria-hidden />
            </button>
            <button type="button" aria-label={`Move ${song.name} down`} disabled={i === slots.length - 1} onClick={() => move(i, i + 1)}>
              <ArrowDown size={18} aria-hidden />
            </button>
          </div>
        );
      })}
      {bill.tracks[3] && <div className="live-set-locked">
        <LockKeyhole size={15} aria-hidden /> Encore · {bill.tracks[3].name}
      </div>}
      {bill.tracks.some(t => t.imported) && <label className="live-race-setting">
        Imported songs
        <select value={bill.chase ?? "band"} onChange={event => change({ ...bill, chase: event.target.value as LiveBill["chase"] })}>
          <option value="band">Race the band</option>
          <option value="best">My best or the band</option>
          <option value="off">No race</option>
        </select>
      </label>}
      <p id="setlist-hint">{count < choices.length ? "For greyed-out songs, match your parts in Studio or connect guitar MIDI." :
        imports.length ? "Pick a song already on the list to swap places. Each venue keeps its own setlist." :
        "Import a song in Studio to add it here. Pick a song already on the list to swap places."}</p>
      <span className="sr-only" aria-live="polite">{bill.tracks.map(t => t.name).join(", ")}</span>
    </div>
  );
}

function SongRecap({ bill, results, rallies = 0, onRally, paused, error }:
  Pick<Props, "bill" | "results" | "rallies" | "onRally" | "paused" | "error">) {
  const last = results[results.length - 1];
  const disabled = paused || !!error || rallies >= 4;
  return (
    <div className="live-set-recap">
      <div className="live-set-label">Just played · {position(results.length)} / {position(bill.tracks.length)}</div>
      <h3>{bill.tracks[results.length - 1].name}</h3>
      <dl>
        <div><dt>Score</dt><dd>{last.score.toLocaleString()}</dd></div>
        <div><dt>Stars</dt><dd>{last.stars}/5</dd></div>
        <div><dt>Accuracy</dt><dd>{percent(last.accuracy)}</dd></div>
        <div><dt>Streak</dt><dd>{last.combo}</dd></div>
      </dl>
      {last.chase && <div className="live-race-result">{last.chase.name} · {last.chase.target.toLocaleString()} · {chaseMargin(last.score - last.chase.target)}</div>}
      <div className="live-set-energy">
        <strong>Crowd energy</strong>
        <span aria-hidden><i style={{ width: percent(last.energy) }} /></span>
        <b>{percent(last.energy)}</b>
      </div>
      {onRally && (
        <button type="button" className="live-set-rally" aria-label="Rally the crowd" aria-keyshortcuts="A"
          aria-disabled={disabled} onClick={() => { if (!disabled) onRally(); }}>
          <AudioLines size={24} aria-hidden />
          <span>
            <strong>{rallies >= 4 ? "Crowd rallied" : "Rally the crowd"}</strong>
            <span>{rallies >= 4 ? "The room answers." : "Tap here, A or MIDI"}</span>
          </span>
          <span aria-label={rallies + " of 4 taps"}>
            {[1, 2, 3, 4].map(n => <i key={n} data-lit={n <= rallies} />)}
          </span>
        </button>
      )}
    </div>
  );
}

export function LiveSetCard({ bill, results, remaining, paused, countIn, speed, difficulty, lineup, error, standard, choices, onEdit, onWatch,
  onSkip, onPause, onLeave, onAgain, rallies, onRally }: Props) {
  const [draft, setDraft] = useState<LiveBill | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const edit = useRef<HTMLButtonElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const editable = !results.length && !error && standard && choices && onEdit;
  function finishEdit(apply: boolean) {
    if (apply && draft && standard && onEdit) {
      const applied = { ...draft, notice: undefined };
      setUnsaved(!saveBill(applied, standard));
      onEdit(applied);
    }
    setDraft(null);
    requestAnimationFrame(() => (apply ? start : edit).current?.focus());
  }
  const next = bill.tracks[results.length];
  const complete = !next;
  const between = !complete && results.length > 0;
  const encore = next?.id === LIVE_ID;
  const duration = (draft ?? bill).tracks.reduce((sum, track) => sum + track.duration, 0) / speed;
  const total = results.reduce((sum, result) => sum + result.score, 0);
  const best = Math.max(...results.map(result => result.combo), 0);
  const banter = results.length ? stageBanter(bill, results) : [];
  const count = countIn ? countIn + "-beat count-in" : "No count-in";
  const phase = complete ? "complete" : between ? "break" : "ready";
  return (
    <article className="live-set-card" data-phase={phase} data-track={Math.min(results.length + 1, bill.tracks.length)}
      data-paused={paused || !!error}
      onKeyDown={event => {
        if (draft && event.key === "Escape") {
          event.preventDefault();
          finishEdit(false);
        }
      }}>
      <header>
        <span className="live-set-label"><Ticket size={20} aria-hidden /> Live concert</span>
        <h2>{bill.venueName}</h2>
        {bill.partner && <span className="live-set-partner"><Portrait id={bill.partner} /> Stage partner · {MEMBERS[bill.partner].name}</span>}
      </header>
      <div className="live-set-stub">
        <figure>
          {results.length ? <LiveMarquee bill={bill} slots={slots} played={results.length} rallies={rallies ?? 0} speed={speed} />
            : <ShowPoster venueId={bill.venueId} />}
          <figcaption aria-live="polite">
            <span className="live-set-label">
              {complete ? "Concert complete · Total score" : between ? encore ? "Stadium encore" : "Up next" : draft ? "Music duration" : "World Tour"}
            </span>
            <strong>{complete ? total.toLocaleString() : between ? next.name : draft ? formatTime(duration) : bill.tracks.length + " songs"}</strong>
            {complete ? <span>Best streak {best} · Final crowd {percent(results[results.length - 1].energy)}</span>
              : between ? encore ? <EncoreRiff riff={bill.riff} /> : <span>{Math.round(next.bpm * speed)} BPM · {count}</span>
              : <span>{draft ? bill.tracks.length + " songs" : formatTime(duration) + " of music"}{lineup && " · " + lineup}</span>}
          </figcaption>
        </figure>
        <div className="live-set-paper">
          {draft && choices ? <SetlistEditor bill={draft} choices={choices} speed={speed} change={setDraft} />
            : between ? <SongRecap {...{ bill, results, rallies, onRally, paused, error }} />
            : <Setlist bill={bill} results={results} speed={speed} />}
          {!results.length && !draft && (unsaved
            ? <p role="status">Couldn’t save the setlist on this device. You can still play this order tonight.</p>
            : bill.notice ? <p role="status">{bill.notice}</p>
            : <p>{bill.tracks.some(t => t.imported) && bill.chase !== "off" &&
              (bill.chase === "best" ? "Race your best on each import, or the band on a first run. " : "Race the band on each import. ")}
              Crowd energy carries over. Each song starts automatically after a short break.</p>)}
        </div>
      </div>
      {banter.length > 0 && <div className="live-set-talk" aria-live="polite">
        {banter.map(({ id, line }) => (
          <div key={id} style={{ "--member": MEMBERS[id].color } as CSSProperties}>
            <Portrait id={id} />
            <p><strong>{MEMBERS[id].name}</strong> {line}</p>
          </div>
        ))}
      </div>}
      {error && <p className="live-set-error" role="alert">{error}</p>}
      {draft && standard ? <footer>
        <Button type="button" variant="ghost" onClick={() => finishEdit(false)}>Cancel</Button>
        <Button type="button" variant="secondary" onClick={() => setDraft(standard)}><RotateCcw size={16} aria-hidden />Venue default</Button>
        <Button type="button" data-live-primary onClick={() => finishEdit(true)}>Apply setlist</Button>
      </footer> : <footer>
        <Button type="button" variant="ghost" onClick={onLeave}>{between ? "End concert" : "Back to tour"}</Button>
        {between && !error ? <>
          <span role="timer" data-imminent={!paused && remaining <= 3}>
            {paused ? "Paused" : "Next in " + Math.max(0, Math.ceil(remaining)) + "s"}
          </span>
          <Button type="button" variant="secondary" onClick={onPause}>
            {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
            {paused ? "Resume" : "Pause"}
          </Button>
        </> : !complete && !error ? <span className="live-set-settings">{difficulty} · {percent(speed)} tempo · {count}</span> : null}
        {editable && <Button type="button" ref={edit} variant="secondary" onClick={() => setDraft(bill)}>
          <ListMusic size={18} aria-hidden /> Edit setlist
        </Button>}
        {complete && onWatch && <Button type="button" variant="secondary" onClick={onWatch}>
          <Film size={17} aria-hidden /> Watch concert
        </Button>}
        <Button type="button" ref={start} data-live-primary onClick={complete ? onAgain : onSkip}>
          {error ? "Retry" : complete ? "Play again" : between ? "Next song" : "Start concert"}
          {complete || error ? <RotateCcw size={16} aria-hidden /> : between ? <SkipForward size={16} aria-hidden /> : <Play size={16} fill="currentColor" aria-hidden />}
        </Button>
      </footer>}
    </article>
  );
}
