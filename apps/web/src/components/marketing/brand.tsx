/**
 * Unfold brand marks and the hero characters.
 *
 * The characters are deliberately not copies of the reference site's clay
 * mascots: they are "spotlight" blocks — a rounded step card with a cutout and
 * eyes — which is what the product itself renders.
 */

export function UnfoldMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden fill="none">
      <rect width="32" height="32" rx="9" fill="#0f0f0f" />
      <path
        d="M9 21.5V11.2c0-.7.85-1.03 1.3-.5l4.2 4.9c.3.35.83.35 1.13 0l4.2-4.9c.45-.53 1.3-.2 1.3.5v10.3"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="23.5" r="1.9" fill="#9aa0f7" />
    </svg>
  );
}

export function UnfoldWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="mk-brand">
      <UnfoldMark className="mk-brand-mark" />
      {compact ? null : <span>Unfold</span>}
    </span>
  );
}

type Variant = {
  body: [string, string];
  ring: string;
  accessory: "glasses" | "cap" | "headphones" | "bowtie" | "antenna";
};

const variants = {
  indigo: {
    body: ["#6d75f5", "#3b43cf"],
    ring: "#c7cbff",
    accessory: "glasses",
  },
  emerald: {
    body: ["#4fb886", "#2b7f58"],
    ring: "#bff0d8",
    accessory: "cap",
  },
  amber: {
    body: ["#f0b45a", "#c07a1e"],
    ring: "#ffe4b8",
    accessory: "headphones",
  },
  rose: {
    body: ["#e8749a", "#b53a63"],
    ring: "#ffd3e0",
    accessory: "bowtie",
  },
  slate: {
    body: ["#7d8bb0", "#465274"],
    ring: "#d6dcf0",
    accessory: "antenna",
  },
} satisfies Record<string, Variant>;

type VariantName = keyof typeof variants;

function Accessory({ kind }: { kind: Variant["accessory"] }) {
  switch (kind) {
    case "glasses":
      return (
        <g>
          <rect x="66" y="96" width="30" height="26" rx="10" fill="none" stroke="#0f0f0f" strokeWidth="4" />
          <rect x="104" y="96" width="30" height="26" rx="10" fill="none" stroke="#0f0f0f" strokeWidth="4" />
          <path d="M96 108h8" stroke="#0f0f0f" strokeWidth="4" strokeLinecap="round" />
          <path d="M66 104l-12-6M134 104l12-6" stroke="#0f0f0f" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case "cap":
      return (
        <g>
          <path d="M56 74c0-22 19-38 44-38s44 16 44 38z" fill="#0f0f0f" opacity="0.9" />
          <rect x="56" y="70" width="88" height="8" rx="4" fill="#0f0f0f" opacity="0.9" />
          <path d="M56 74c-12 2-18 8-16 14h20z" fill="#0f0f0f" opacity="0.9" />
          <circle cx="100" cy="50" r="5" fill="#ffe9a8" />
        </g>
      );
    case "headphones":
      return (
        <g>
          <path d="M58 108V92c0-24 19-42 42-42s42 18 42 42v16" stroke="#0f0f0f" strokeWidth="7" fill="none" strokeLinecap="round" />
          <rect x="44" y="100" width="18" height="30" rx="9" fill="#0f0f0f" />
          <rect x="138" y="100" width="18" height="30" rx="9" fill="#0f0f0f" />
        </g>
      );
    case "bowtie":
      return (
        <g transform="translate(100 176)">
          <path d="M-4 0l-26-12v24z" fill="#0f0f0f" opacity="0.9" />
          <path d="M4 0l26-12v24z" fill="#0f0f0f" opacity="0.9" />
          <circle r="6" fill="#ffe9a8" />
        </g>
      );
    case "antenna":
      return (
        <g>
          <path d="M100 24V8" stroke="#0f0f0f" strokeWidth="5" strokeLinecap="round" />
          <circle cx="100" cy="6" r="7" fill="#9aa0f7" stroke="#0f0f0f" strokeWidth="3" />
        </g>
      );
  }
}

export function SpotlightMascot({
  variant,
  className,
}: {
  variant: VariantName;
  className?: string;
}) {
  const v: Variant = variants[variant];
  const id = `m-${variant}`;

  return (
    <svg viewBox="0 0 200 230" className={className} aria-hidden>
      <defs>
        <radialGradient id={`${id}-body`} cx="34%" cy="22%" r="85%">
          <stop offset="0%" stopColor={v.body[0]} />
          <stop offset="62%" stopColor={v.body[1]} />
          <stop offset="100%" stopColor={v.body[1]} />
        </radialGradient>
        <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor={v.ring} stopOpacity="0.55" />
        </linearGradient>
        <radialGradient id={`${id}-hole`} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ececf2" />
        </radialGradient>
        <filter id={`${id}-soft`} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#0f0f0f" floodOpacity="0.16" />
        </filter>
      </defs>

      <ellipse cx="100" cy="219" rx="58" ry="8" fill="#0f0f0f" opacity="0.1" />

      <g filter={`url(#${id}-soft)`}>
        <rect x="18" y="30" width="164" height="172" rx="48" fill={`url(#${id}-body)`} />
        <rect
          x="24"
          y="36"
          width="152"
          height="160"
          rx="42"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.18"
          strokeWidth="2"
        />
        <ellipse cx="70" cy="58" rx="34" ry="16" fill="#ffffff" opacity="0.16" />

        <circle cx="100" cy="118" r="44" fill={`url(#${id}-hole)`} />
        <circle
          cx="100"
          cy="118"
          r="44"
          fill="none"
          stroke={`url(#${id}-ring)`}
          strokeWidth="3"
        />

        <ellipse cx="86" cy="114" rx="10" ry="11" fill="#fff" />
        <ellipse cx="114" cy="114" rx="10" ry="11" fill="#fff" />
        <circle cx="87.5" cy="116" r="4.8" fill="#141414" />
        <circle cx="115.5" cy="116" r="4.8" fill="#141414" />
        <circle cx="85.5" cy="113.5" r="1.6" fill="#fff" />
        <circle cx="113.5" cy="113.5" r="1.6" fill="#fff" />

        <Accessory kind={v.accessory} />
      </g>
    </svg>
  );
}
