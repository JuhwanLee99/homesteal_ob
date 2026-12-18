import { useState } from "react";
import { PolicyLinks } from "./Policies";
import { rehearsal, preview, demo, practiceUsers, signIn } from "./api";
import { Park } from "./Park";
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
          {preview && (
            <em className="mb-3">
              {rehearsal
                ? "총회 연습실 · 관리자 전용"
                : "테스트 사이트 · 모의 운영"}
            </em>
          )}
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
