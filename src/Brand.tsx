import { useState } from "react";
import { PolicyLinks } from "./Policies";
import { preview, demo, practiceUsers, signIn } from "./api";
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
export function Login() {
  const [stay, keep] = useState(true),
    [id, select] = useState("captain"),
    [msg, say] = useState(""),
    [busy, set] = useState(false);
  return (
    <main className="gate">
      <section className="poster" aria-label="HOMESTEAL BASEBALL CLUB">
        <Park />
        <div className="wordmark">
          <span>CHUNG-ANG UNIVERSITY</span>
          <strong>HOMESTEAL</strong>
          <b>BASEBALL CLUB</b>
        </div>
      </section>
      <section className="signin">
        <div>
          <img width="70" height="70" src="/homesteal.png" alt="홈스틸" />
          <h1>홈스틸 OB</h1>
          {preview && <em className="mb-3">테스트 사이트 · 모의 운영</em>}
          <p>
            중앙대학교 공과대학 야구동아리
            <br />
            홈스틸 동문을 위한 공간입니다.
          </p>
          {demo && (
            <label className="mt-6">
              로컬 체험 계정
              <select value={id} onChange={(e) => select(e.target.value)}>
                {Object.entries(practiceUsers).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            className="google"
            disabled={busy}
            onClick={async () => {
              set(true);
              say("");
              try {
                await signIn(stay, id);
              } catch (err) {
                say(
                  err instanceof Error && err.message.includes("설정")
                    ? err.message
                    : "로그인을 마치지 못했습니다. 팝업을 허용한 뒤 다시 시도해 주세요.",
                );
              } finally {
                set(false);
              }
            }}
          >
            {!demo && (
              <svg
                aria-hidden="true"
                width="21"
                height="21"
                viewBox="0 0 24 24"
              >
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.82-.07-1.61-.2-2.37H12v4.49h6.45a5.55 5.55 0 0 1-2.4 3.64v3h3.9c2.29-2.1 3.55-5.21 3.55-8.76Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.94-2.92l-3.9-3.02c-1.07.72-2.44 1.15-4.04 1.15-3.12 0-5.77-2.11-6.72-4.96H1.25v3.12A12 12 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.25a7.1 7.1 0 0 1 0-4.5V6.63H1.25a12 12 0 0 0 0 10.74z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.79c1.76 0 3.34.6 4.58 1.79l3.43-3.43A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.25 6.63l4.03 3.12C6.23 6.9 8.88 4.79 12 4.79z"
                />
              </svg>
            )}
            {busy ? "로그인 중…" : demo ? "연습 환경 입장" : "Google로 로그인"}
          </button>
          {!demo && (
            <label className="check">
              <input
                type="checkbox"
                checked={stay}
                onChange={(e) => keep(e.target.checked)}
              />
              이 기기에서 로그인 유지
            </label>
          )}
          {msg && <p role="alert">{msg}</p>}
          <PolicyLinks />
        </div>
      </section>
    </main>
  );
}
