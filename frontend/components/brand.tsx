import { useId } from "react";
import Link from "next/link";
import { LockKeyhole, ShieldCheck, Fingerprint, ScanLine } from "lucide-react";

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="GUARDIFY home">
      <GuardifyMark className="brand-symbol" />
      <span>
        GUARD<span className="brand-ai">IFY</span>
        <small>SCAM INTELLIGENCE</small>
      </span>
    </Link>
  );
}

export function GuardifyMark({ className = "" }: { className?: string }) {
  const id = useId().replaceAll(":", "");
  return (
    <svg
      className={className}
      viewBox="0 0 48 54"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={id}
          x1="3"
          y1="5"
          x2="44"
          y2="48"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#30f7aa" />
          <stop offset="1" stopColor="#25b5ff" />
        </linearGradient>
      </defs>
      <path
        d="M24 3 44 10v15c0 12-8 20-20 26C12 45 4 37 4 25V10L24 3Z"
        stroke={`url(#${id})`}
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M24 12 12 16v10c0 7 4 12 12 17V27H13V16l11-4Z"
        fill={`url(#${id})`}
        opacity=".88"
      />
      <path
        d="M24 12v15h12V16l-12-4ZM24 27v16c7-4 12-10 12-16H24Z"
        fill={`url(#${id})`}
        opacity=".26"
      />
    </svg>
  );
}

export function ShieldVisual() {
  const id = useId().replaceAll(":", "");
  const shield =
    "M280 52C220 90 171 103 106 115V266C106 371 177 454 280 510C383 454 454 371 454 266V115C389 103 340 90 280 52Z";
  return (
    <div className="guardify-visual" aria-hidden="true">
      <div className="visual-halo" />
      <div className="visual-floor" />
      <svg className="digital-shield" viewBox="0 0 560 580" fill="none">
        <defs>
          <linearGradient
            id={`${id}-line`}
            x1="120"
            y1="90"
            x2="456"
            y2="425"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#44ffaf" />
            <stop offset=".5" stopColor="#11efc5" />
            <stop offset="1" stopColor="#20a3ff" />
          </linearGradient>
          <linearGradient
            id={`${id}-glass`}
            x1="100"
            y1="90"
            x2="454"
            y2="490"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#14dc9b" stopOpacity=".21" />
            <stop offset="1" stopColor="#1682ee" stopOpacity=".03" />
          </linearGradient>
          <pattern
            id={`${id}-grid`}
            width="18"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M18 0H0V18"
              stroke="#38f2c4"
              strokeOpacity=".2"
              strokeWidth=".7"
            />
            <circle cx="0" cy="0" r="1.1" fill="#55f9cb" opacity=".6" />
          </pattern>
          <clipPath id={`${id}-clip`}>
            <path d={shield} />
          </clipPath>
          <filter
            id={`${id}-glow`}
            x="-50%"
            y="-50%"
            width="200%"
            height="200%"
          >
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <g className="shield-back">
          <path
            d={shield}
            transform="translate(15 -7)"
            stroke="#258fff"
            strokeWidth="1.5"
            opacity=".45"
          />
          <path
            d={shield}
            transform="translate(26 -12)"
            stroke="#258fff"
            strokeWidth="1"
            opacity=".2"
          />
        </g>
        <path
          d={shield}
          fill={`url(#${id}-glass)`}
          stroke={`url(#${id}-line)`}
          strokeWidth="3"
        />
        <path
          d={shield}
          stroke={`url(#${id}-line)`}
          strokeWidth="7"
          filter={`url(#${id}-glow)`}
          opacity=".7"
        />
        <g clipPath={`url(#${id}-clip)`}>
          <rect
            x="105"
            y="50"
            width="350"
            height="465"
            fill={`url(#${id}-grid)`}
          />
          <path
            d="M280 75v405M128 137l152 57 152-57M126 262l154 65 154-65M158 371l122 59 122-59"
            stroke="#38fbd0"
            opacity=".2"
          />
          <g stroke={`url(#${id}-line)`} strokeWidth="1.5" opacity=".75">
            <path d="M150 185h45l35 35v75l50 50v110M407 170h-55l-26 26v85l-46 46M143 302h42l39 39v45M400 312h-43l-32 32v53M180 140v35l55 55M384 405h-29l-30 30v37" />
          </g>
          <g fill="#85ffe0">
            {[
              [150, 185],
              [230, 220],
              [280, 345],
              [407, 170],
              [326, 281],
              [143, 302],
              [224, 386],
              [325, 397],
              [180, 140],
              [384, 405],
            ].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3.2" />
            ))}
          </g>
          <path
            className="shield-scan"
            d="M90 200h380"
            stroke="#8effd8"
            strokeWidth="2"
            opacity=".65"
          />
        </g>
        <path
          d="M280 77c-52 31-98 45-151 56v132c0 90 60 163 151 217 91-54 151-127 151-217V133c-53-11-99-25-151-56Z"
          stroke={`url(#${id}-line)`}
          strokeWidth="1.5"
          opacity=".8"
        />
        <circle cx="280" cy="52" r="5" fill="#8affd8" />
        <circle cx="280" cy="510" r="6" fill="#65ffce" />
        <g stroke="#20e3bf" opacity=".6">
          <path d="M106 185H61v-54M454 221h48v54M190 440h-57v55" />
          <circle cx="61" cy="127" r="5" />
          <circle cx="502" cy="280" r="5" />
          <circle cx="133" cy="501" r="5" />
        </g>
        <g fill="#54d5cf" opacity=".4" fontSize="10" fontFamily="monospace">
          <text x="15" y="205">
            01001101
          </text>
          <text x="19" y="222">
            10110110
          </text>
          <text x="440" y="416">
            01101001
          </text>
          <text x="448" y="432">
            11001010
          </text>
        </g>
      </svg>
      <div className="visual-card identity-card">
        <Fingerprint size={32} />
        <div>
          <span>IDENTITY CHECK</span>
          <i />
          <i />
        </div>
      </div>
      <div className="visual-card link-card">
        <ScanLine size={24} />
        <div>
          <span>LOOK BEYOND THE LINK</span>
          <i />
        </div>
      </div>
      <div className="visual-chip visual-chip-top">
        <ShieldCheck size={18} />
        PAUSE. CHECK. VERIFY.
      </div>
      <div className="visual-chip visual-chip-bottom">
        <LockKeyhole size={18} />
        YOUR DATA. YOUR CHOICE.
      </div>
      <LockKeyhole className="floating-lock lock-one" />
      <LockKeyhole className="floating-lock lock-two" />
    </div>
  );
}
