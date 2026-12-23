# House Lights playtest

The opening take stays unscored so a new player can try an idea without losing
a streak. The first gig is a separate performance. The riff has eight slots
and each slot holds a rest, E or G. When two taps land in the same slot the
last one wins. The last nonempty writing bar supplies the hook.

| Bars at 100 BPM | What happens |
| --- | --- |
| 1–2 | Hear the house phrase twice. |
| 3–4 | Warm up with A and S, the pads or MIDI E and G. |
| 5–6 | Write a rhythm. The red cue and step grid mark the recording window. |
| 7 | A drum break separates writing from the answer. |
| 8–9 | The guitar answers. |
| 10–11 | The full band doubles the hook. |
| 12 | The band lands the final chord. Choose another take, replay or a gig. |

## Desktop pilot

These are proposed targets. No human results have been collected.

Use a fresh browser profile for each person. Record the build revision, input
and listening device. Try six newcomers, three rhythm-game players and three
keyboard musicians. Say “Play until you feel done.” Wait until they stop,
then ask “What did the band do?” and have them tap back what they heard.

| Observation | Target |
| --- | --- |
| Plays a first note without help within 20 seconds of arrival | 10 of 12 |
| Recognizes their own rhythm in the answer | 8 of 12 |
| Starts another live take and plays a note within 60 seconds of the ending | 6 of 12 |

Use the regular opening at `/` for this pilot. Count a second take only
after new input. Exclude example playback, replay, practice and autoplay.
Check an empty bar, one note, a full bar and a syncopated phrase. Listen
for a second attack or a stuck note after losing focus, pausing or unplugging
a real MIDI keyboard. Repeat with laptop speakers and wired headphones.

## Comparing replies

For a separate comparison, assign fresh visitors at random to
`/?reply=personal` or `/?reply=fixed`. Both use the same neutral prompts,
break, replay control and backing. In the fixed version the guitar always
uses the house phrase. With no writing input both versions identify the
house fallback. Compare voluntary second takes per assigned visitor.
Record observations separately. The game has no analytics endpoint.

## Regression checks

Run `npm test` and `npm run typecheck`. With Chromium installed and the dev
server running, use the commands below.

- `npm run test:first-show` plays through the real audio clock, verifies the
  written notes, replays the reply, opens Studio and reloads the live riff.
  Simulated MIDI inputs check that the same keyboard works in both screens,
  that reload starts disconnected and that a denied request can be retried.
  This also runs against a built server given its origin as the first argument.
- `npm run test:career` starts with an empty save and uses a controlled song
  clock. The same 16 attacks earn zero stars on short taps and five on full
  holds. The club invitation, venue and unlocked song must persist through
  reload. The test plays each encore on Chill, triggers Overdrive at the
  amphitheater and earns platinum on Last Light. A second reload checks
  the complete collection and a return to the garage.
- `npm run test:tour` restores an older save, toggles scenery and replays
  the same score in all five venues.
- `npm run test:graphics -- http://127.0.0.1:8082 --desktop-only` checks
  rendering, audio analysis, strum cues and reduced motion.

The keyboard sweep uses one simulated key per lane. It exercises every keys
chart at all 16 practice speeds and all three difficulties. The encore
sweep covers 960 combinations across five songs and four instruments,
including a 40 ms lift between attacks on the same key. The MIDI octave
test keeps two different physical notes sounding at once. Neither test
measures input latency on a musician's hardware.
