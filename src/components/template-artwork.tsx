import type { ArtPalette } from "@/lib/template-art";

function MotifArtwork({ palette, seed }: { palette: ArtPalette; seed: string }) {
  switch (palette.motif) {
    case "window":
      return (
        <>
          <polygon
            points="120,0 300,0 240,400 20,400"
            fill={palette.glow}
            fillOpacity="0.22"
          />
          <rect
            x="176"
            y="28"
            width="92"
            height="148"
            rx="46"
            fill="none"
            stroke={palette.glow}
            strokeOpacity="0.45"
            strokeWidth="2"
          />
          <line x1="222" y1="28" x2="222" y2="176" stroke={palette.glow} strokeOpacity="0.32" strokeWidth="1.5" />
          <line x1="176" y1="104" x2="268" y2="104" stroke={palette.glow} strokeOpacity="0.32" strokeWidth="1.5" />
          <circle cx="145" cy="170" r="46" fill={palette.ink} fillOpacity="0.16" />
          <path
            d="M72 340 C86 264, 114 234, 148 234 C182 234, 212 264, 224 340 Z"
            fill={palette.ink}
            fillOpacity="0.18"
          />
        </>
      );
    case "city":
      return (
        <>
          <circle cx="64" cy="84" r="34" fill={palette.glow} fillOpacity="0.32" />
          <circle cx="242" cy="112" r="24" fill={palette.accent} fillOpacity="0.38" />
          <circle cx="212" cy="64" r="14" fill={palette.glow} fillOpacity="0.44" />
          <circle cx="88" cy="148" r="16" fill={palette.accent} fillOpacity="0.26" />
          <circle cx="256" cy="190" r="30" fill={palette.glow} fillOpacity="0.18" />
          <circle cx="152" cy="168" r="44" fill={palette.ink} fillOpacity="0.15" />
          <path
            d="M80 350 C94 270, 120 236, 152 236 C184 236, 212 270, 226 350 Z"
            fill={palette.ink}
            fillOpacity="0.2"
          />
        </>
      );
    case "floral":
      return (
        <>
          <circle cx="230" cy="82" r="56" fill={palette.glow} fillOpacity="0.28" />
          <path
            d="M210 190 C220 132, 260 98, 286 70"
            fill="none"
            stroke={palette.glow}
            strokeOpacity="0.52"
            strokeWidth="2"
          />
          <ellipse cx="238" cy="126" rx="22" ry="11" transform="rotate(-32 238 126)" fill={palette.glow} fillOpacity="0.35" />
          <ellipse cx="204" cy="156" rx="18" ry="9" transform="rotate(24 204 156)" fill={palette.glow} fillOpacity="0.3" />
          <circle cx="254" cy="86" r="18" fill={palette.accent} fillOpacity="0.3" />
          <circle cx="136" cy="168" r="44" fill={palette.ink} fillOpacity="0.17" />
          <path
            d="M66 346 C80 266, 108 234, 140 234 C172 234, 200 266, 214 346 Z"
            fill={palette.ink}
            fillOpacity="0.19"
          />
        </>
      );
    case "water":
      return (
        <>
          <circle cx="222" cy="88" r="38" fill={palette.glow} fillOpacity="0.52" />
          <path d="M0 248 Q75 236 150 248 T300 248 L300 400 L0 400 Z" fill={palette.ink} fillOpacity="0.12" />
          <path d="M24 274 H120 M160 292 H268 M56 318 H172" stroke={palette.glow} strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
          <circle cx="138" cy="162" r="42" fill={palette.ink} fillOpacity="0.18" />
          <path
            d="M72 332 C84 260, 108 228, 140 228 C172 228, 198 260, 208 332 Z"
            fill={palette.ink}
            fillOpacity="0.22"
          />
        </>
      );
    case "festive":
      return (
        <>
          <circle cx="72" cy="72" r="42" fill={palette.glow} fillOpacity="0.22" />
          <circle cx="238" cy="96" r="32" fill={palette.accent} fillOpacity="0.26" />
          <path d="M222 52 L226 66 L240 70 L226 74 L222 88 L218 74 L204 70 L218 66 Z" fill={palette.glow} fillOpacity="0.72" />
          <path d="M78 134 L80 142 L88 144 L80 146 L78 154 L76 146 L68 144 L76 142 Z" fill={palette.glow} fillOpacity="0.6" />
          <circle cx="150" cy="168" r="45" fill={palette.ink} fillOpacity="0.16" />
          <path
            d="M76 350 C90 268, 118 234, 150 234 C182 234, 210 268, 224 350 Z"
            fill={palette.ink}
            fillOpacity="0.22"
          />
        </>
      );
    case "couple":
      return (
        <>
          <circle cx="114" cy="164" r="38" fill={palette.ink} fillOpacity="0.18" />
          <circle cx="190" cy="176" r="36" fill={palette.glow} fillOpacity="0.22" />
          <path
            d="M52 346 C64 274, 88 238, 118 238 C148 238, 170 274, 180 346 Z"
            fill={palette.ink}
            fillOpacity="0.2"
          />
          <path
            d="M128 346 C140 280, 162 246, 192 246 C222 246, 244 280, 254 346 Z"
            fill={palette.glow}
            fillOpacity="0.22"
          />
          <rect
            x="32"
            y="32"
            width="236"
            height="336"
            rx="18"
            fill="none"
            stroke={palette.glow}
            strokeOpacity="0.24"
            strokeWidth="1.5"
          />
        </>
      );
    case "family":
      return (
        <>
          <circle cx="88" cy="180" r="30" fill={palette.ink} fillOpacity="0.18" />
          <circle cx="152" cy="164" r="34" fill={palette.glow} fillOpacity="0.24" />
          <circle cx="216" cy="184" r="29" fill={palette.ink} fillOpacity="0.18" />
          <path d="M40 346 C50 282, 68 250, 90 250 C112 250, 130 282, 138 346 Z" fill={palette.ink} fillOpacity="0.18" />
          <path d="M98 346 C108 272, 128 238, 152 238 C176 238, 196 272, 206 346 Z" fill={palette.glow} fillOpacity="0.24" />
          <path d="M168 346 C176 284, 194 252, 216 252 C238 252, 254 284, 264 346 Z" fill={palette.ink} fillOpacity="0.18" />
        </>
      );
    case "walk":
      return (
        <>
          <circle cx="232" cy="76" r="46" fill={palette.glow} fillOpacity="0.34" />
          <path d="M0 310 Q150 264 300 326 L300 400 L0 400 Z" fill={palette.ink} fillOpacity="0.14" />
          <circle cx="144" cy="154" r="38" fill={palette.ink} fillOpacity="0.18" />
          <path
            d="M84 340 C94 264, 114 226, 144 226 C174 226, 196 264, 206 340 Z"
            fill={palette.ink}
            fillOpacity="0.2"
          />
          <circle cx="62" cy="96" r="26" fill={palette.glow} fillOpacity="0.18" />
        </>
      );
    default:
      return <circle data-seed={seed} cx="150" cy="170" r="44" fill={palette.ink} fillOpacity="0.16" />;
  }
}

export function ArtCanvas({
  palette,
  id,
  label,
  compact = false,
  className,
}: {
  palette: ArtPalette;
  id: string;
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "_");

  return (
    <svg
      className={className}
      viewBox="0 0 300 400"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={label ?? palette.mood}
    >
      <defs>
        <linearGradient id={`bg-${safeId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.bgFrom} />
          <stop offset="52%" stopColor={palette.bgVia} />
          <stop offset="100%" stopColor={palette.bgTo} />
        </linearGradient>
        <radialGradient id={`glow-${safeId}`} cx="74%" cy="18%" r="68%">
          <stop offset="0%" stopColor={palette.glow} stopOpacity="0.48" />
          <stop offset="100%" stopColor={palette.glow} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`fade-${safeId}`} x1="0" y1="0.45" x2="0" y2="1">
          <stop offset="0%" stopColor="#140f0c" stopOpacity="0" />
          <stop offset="100%" stopColor="#140f0c" stopOpacity="0.58" />
        </linearGradient>
      </defs>

      <rect width="300" height="400" fill={`url(#bg-${safeId})`} />
      <rect width="300" height="400" fill={`url(#glow-${safeId})`} />

      <MotifArtwork palette={palette} seed={safeId} />

      <rect width="300" height="400" fill={`url(#fade-${safeId})`} />

      {!compact ? (
        <g opacity="0.55" stroke={palette.ink} strokeWidth="1.2" fill="none">
          <path d="M22 36 V22 H36" />
          <path d="M264 22 H278 V36" />
          <path d="M22 364 V378 H36" />
          <path d="M264 378 H278 V364" />
        </g>
      ) : null}
    </svg>
  );
}
