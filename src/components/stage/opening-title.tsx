import { useEffect } from "react";
import "./opening-title.css";

// x, y, scale, then the raised arm's angle and silhouette if present.
const fans = [
  [4, 483, 1.25],
  [78, 458, 1.36, -3, "#hl-horns"],
  [145, 494, 1.5],
  [196, 476, 1.25, -1, "#hl-fist"],
  [288, 464, 1.5, -4, "#hl-horns"],
  [381, 470, 1.25],
  [445, 466, 1.5],
  [501, 454, 1.4, -8, "#hl-fist"],
  [565, 481, 1],
] as const;

function Spotlights() {
  return (
    <g>
      <g className="hl-beams">
        <path fill="url(#hl-beam)" d="M-6 0H7L614 369H257ZM-8 0H6L115 407H-80Z" opacity=".66" />
        <path fill="url(#hl-beam)" d="M-5 0H6L377 440H122Z" />
      </g>
      <path fill="#ffe477" d="M-75 2L-14-4L-9-19H10L15-4L79 2L14 6L0 57L-13 6Z" />
      <circle r="11" fill="#fffbe0" />
    </g>
  );
}

function Audience() {
  return (
    <g>
      {[0, 1].map((row) => (
        <g key={row} fill={row ? "#50213a" : "#a33c36"} transform={row ? "translate(-42 27)" : ""}>
          {Array.from({ length: 22 }, (_, i) => (
            <use
              href="#hl-fan"
              key={i}
              transform={`translate(${i * 31} ${402 + Math.round(Math.sin(7.2 * i) * 13)}) scale(.66)`}
            />
          ))}
        </g>
      ))}
      <g fill="#101322">
        {fans.map(([x, y, scale, lean, arm], i) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
            <use href="#hl-fan" />
            {arm && (
              <g
                transform={`translate(${i % 2 ? -25 : 25} 28) rotate(${lean}) scale(${i % 2 ? -1 : 1} 1)`}
              >
                <use className="hl-cheer" style={{ animationDelay: `-${i * 0.327}s` }} href={arm} />
              </g>
            )}
          </g>
        ))}
        <path d="M0 493Q53 475 150 512Q251 486 337 498Q360 471 615 465V550H0Z" />
      </g>
    </g>
  );
}

// The artwork never captures input. A first note, click, or shortcut still
// reaches its usual control, even while the lettering is arriving.
export function OpeningTitle({ auto, dismiss }: { auto: boolean; dismiss: () => void }) {
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (auto && motion.matches) {
      dismiss();
      return;
    }
    const skip = (event: KeyboardEvent | MouseEvent) => {
      if (event.target instanceof Element && event.target.closest(".hl-reel")) {
        if (!(event instanceof KeyboardEvent) || event.key === "Enter" || event.key === " ") return;
      }
      dismiss();
    };
    // Also handle assistive technology that dispatches a click without pointerdown.
    window.addEventListener("keydown", skip, true);
    window.addEventListener("pointerdown", skip, true);
    window.addEventListener("click", skip, true);
    motion.addEventListener("change", dismiss);
    const timer = window.setTimeout(dismiss, 2900);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("pointerdown", skip, true);
      window.removeEventListener("click", skip, true);
      motion.removeEventListener("change", dismiss);
    };
  }, [auto, dismiss]);

  return (
    <div className="hl-title" aria-hidden="true">
      <svg viewBox="0 0 1200 550" preserveAspectRatio="none">
        <defs>
          <linearGradient id="hl-horizon" x2="0" y2="1">
            <stop stopColor="#12152d" />
            <stop offset=".42" stopColor="#352968" />
            <stop offset=".55" stopColor="#ff5833" />
            <stop offset=".76" stopColor="#ffcc49" />
          </linearGradient>
          <linearGradient id="hl-beam" x2="0" y2="1">
            <stop stopColor="#fff4ab" stopOpacity=".87" />
            <stop offset="1" stopColor="#ff8144" stopOpacity="0" />
          </linearGradient>
          <pattern
            id="hl-grit"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-26)"
          >
            <circle cx="3" cy="3" r="1.6" fill="#161126" />
          </pattern>
          <path
            id="hl-fan"
            d="M-47 110L-40 42Q-38 24-15 21L-9 16V9Q-15 5-16-3Q-24-14-19-14L-20-24Q-20-31-11-33Q-8-40-1-37Q9-42 15-32Q23-30 18-13Q24-12 17-2Q13 10 10 9L11 16Q39 21 41 42L50 110Z"
          />
          <path
            id="hl-fist"
            d="M-13 9L-11-38L-6-90L-13-103L-10-116L-6-118L-3-117L-1-121L3-120L5-119L8-118L11-116L13-112L17-108L10-98L5-90L11-44L11 12Z"
          />
          <path
            id="hl-horns"
            d="M-10 15L-11-40L-6-87L-12-104L-16-120Q-16-126-12-122L-6-108L-2-111L4-109L8-125Q11-129 12-123L10-100L5-89L12-42L14 15Z"
          />
          <g
            id="hl-lettering"
            fontFamily="var(--font-display)"
            fontWeight="700"
            fontStyle="italic"
            fontSize="189"
            letterSpacing="-5"
          >
            <text x="153" y="246" textLength="286" lengthAdjust="spacingAndGlyphs">
              MIDI
            </text>
            <text x="456" y="246" textLength="63" lengthAdjust="spacingAndGlyphs" fill="var(--pop)">
              /
            </text>
            <text x="526" y="246" textLength="392" lengthAdjust="spacingAndGlyphs">
              STAGE
            </text>
            <text
              x="939"
              y="253"
              fontSize="246"
              textLength="125"
              lengthAdjust="spacingAndGlyphs"
              fill="var(--mint)"
            >
              2
            </text>
          </g>
        </defs>
        <path fill="url(#hl-horizon)" d="M0 0H1200V550H0Z" />
        <path fill="var(--pop)" d="M0 0H302L632 375L906 0H1200V93L600 346L0 195Z" opacity=".46" />
        <g transform="translate(595 235)">
          <circle r="303" fill="#131529" stroke="#ff9d49" strokeWidth="4" />
          {Array.from({ length: 20 }, (_, i) => (
            <circle
              key={i}
              r={144 + i * 8}
              fill="none"
              stroke="#625479"
              strokeWidth={i % 5 ? 1 : 3}
            />
          ))}
          <path
            fill="#f9acd7"
            opacity=".12"
            d="M0 0L-176 -241A299 299 0 0 0 -260 -148ZM0 0L176 241A299 299 0 0 0 260 148Z"
          />
          <circle r="141" fill="var(--pop)" stroke="var(--gold)" strokeWidth="5" />
          <circle r="12" fill="#151426" />
          <circle r="123" fill="none" stroke="#151426" strokeWidth="2" />
        </g>
        <path fill="url(#hl-grit)" d="M0 0H1200V550H0Z" opacity=".32" />
        <g transform="translate(96 28)">
          <Spotlights />
        </g>
        <g transform="translate(1104 28) scale(-1 1)">
          <Spotlights />
        </g>
        <g fill="var(--paper)">
          <path d="M257 18L264 46L291 52L264 56L257 89L252 56L224 52L252 46Z" />
          <path d="M73 218L79 255L109 262L79 266L73 301L67 266L37 262L67 255Z" />
          <path d="M1127 156L1133 192L1163 197L1133 202L1127 238L1121 202L1091 197L1121 192Z" />
        </g>
        <Audience />
        <path fill="#101322" d="M1200 253L563 322L463 550H1200Z" />
        <path fill="var(--mint)" d="M1200 262L572 325L501 550H1200Z" />
        <path fill="var(--paper)" d="M1200 268L577 329L513 550H1200Z" />
        <g transform="translate(63 1) scale(.9) rotate(-5 600 186)">
          <g className="hl-logotype">
            <path
              fill="var(--gold)"
              d="M93 155H944L1021 243L354 300L166 347L213 291L58 321L143 218Z"
            />
            <path fill="var(--pop)" d="M140 124L991 99L1084 236L953 286H238L106 315L176 221Z" />
            <path
              fill="#101322"
              d="M148 101H910L946 60H1118L1067 158L1059 268H459L115 295L149 251L76 261L133 195L101 195L166 158Z"
            />
            <use href="#hl-lettering" fill="#3e3761" transform="translate(-5 7)" />
            <use href="#hl-lettering" fill="var(--paper)" />
          </g>
        </g>
      </svg>
    </div>
  );
}
