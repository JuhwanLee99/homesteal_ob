const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export function Park() {
  return (
    <svg
      className="park"
      viewBox="0 0 800 680"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#55132a" />
          <stop offset=".62" stopColor="#ac3640" />
          <stop offset="1" stopColor="#ed9158" />
        </linearGradient>
        <pattern
          id="seats"
          width="14"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 1h10v5H0zm7 6h10v5H7" fill="#9f4751" />
        </pattern>
        <pattern
          id="grass"
          width="83"
          height="83"
          patternTransform="rotate(50)"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 0h42v84H0z" fill="#ffbb89" opacity=".09" />
        </pattern>
        <g id="light">
          <path
            d="M-10 185L0 0l10 185M-7 96H7l-15 25H7l-16 28h18l-18 30"
            stroke="#301627"
            strokeWidth="5"
            fill="none"
          />
          <g transform="rotate(-9)">
            <rect
              x="-47"
              y="-28"
              width="94"
              height="54"
              rx="3"
              fill="#271421"
            />
            {range(24).map((i) => (
              <circle
                key={i}
                cx={-38 + (i % 6) * 15}
                cy={-17 + Math.floor(i / 6) * 12}
                r="4.7"
                fill="#ffe7b0"
              />
            ))}
          </g>
        </g>
        <g id="stand">
          <path d="M0 307L285 446V500H0" fill="#271322" />
          <path d="M0 338L278 451V488H0" fill="url(#seats)" />
          <path
            d="M0 306L285 446M0 374L280 458"
            stroke="#efb264"
            strokeWidth="5"
          />
          <path d="M0 285L191 377L0 335" fill="#241323" />
          <path d="M0 285L191 377" stroke="#d27554" strokeWidth="6" />
          <use href="#light" transform="translate(113 239)" />
          <use href="#light" transform="translate(227 353) scale(.54)" />
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0H800V680H0z" />
      <circle cx="400" cy="473" r="149" fill="#f9bb57" />
      {range(12).map((i) => (
        <path
          key={i}
          d={"M0 " + (360 + i * 9) + "h800"}
          stroke="#ba4942"
          strokeWidth={i * 0.52}
          opacity=".7"
        />
      ))}
      <path
        fill="#ffda8b"
        opacity=".75"
        d="M110 322l102-13 13-9 84 7 31 6zm413 32 100-24 15 9 123 15zM345 367l86-8 41 8z"
      />
      <path
        d="M0 430L98 365 156 399 248 375 330 432 435 372 486 412 567 346 675 426 721 374 800 412V509H0"
        fill="#832138"
      />
      {range(36).map((i) => (
        <rect
          x={i * 23}
          y={409 + ((i * 337) % 31)}
          width={13 + (i % 13)}
          height="72"
          key={i}
          fill="#49132c"
        />
      ))}
      <use href="#stand" />
      <use href="#stand" transform="translate(800) scale(-1 1)" />
      <path d="M0 500Q400 394 800 500V680H0" fill="#251624" />
      <path d="M0 509Q400 412 800 509V680H0" fill="#732037" />
      <path d="M0 509Q400 412 800 509V680H0" fill="url(#grass)" />
      <path
        d="M0 509Q400 412 800 509"
        fill="none"
        stroke="#f4b957"
        strokeWidth="6"
      />
      <path d="M400 624L94 526Q400 461 706 526Z" fill="#c45b43" />
      <path d="M400 604L203 544 400 508 597 544Z" fill="#742036" />
      <path
        d="M0 498L400 624 800 498M83 680L400 624 717 680"
        stroke="#ffdfa5"
        strokeWidth="3"
        fill="none"
      />
      <ellipse cx="400" cy="549" rx="34" ry="10" fill="#c45b43" />
      <ellipse cx="400" cy="624" rx="36" ry="13" fill="#dc8051" />
      <path
        d="M389 620h22v6l-11 5-11-5zM393 548h14v3h-14zM387 503l13-3 13 3-13 4zM172 551l13-4 13 4-13 4zM602 551l13-4 13 4-13 4z"
        fill="#fff2cf"
      />
    </svg>
  );
}
