import { useEffect, useRef, useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarDays,
  Home as HomeIcon,
  UsersRound,
  Vote,
  Presentation,
  BookOpen,
  MessageSquareText,
  Wallet,
  UserCircle,
  Menu,
  X,
  ChevronRight,
  ArrowUpRight,
  Megaphone,
  Radio,
  LogOut,
} from "lucide-react";
import { Login } from "./Brand";
import { Park } from "./Park";
import { Board, Members, Join, Rules, Account } from "./Community";
import { Voting } from "./Voting";
import { Meetings } from "./Meeting";
import { Fees } from "./Finance";
import { PolicyPage, PolicyLinks } from "./Policies";
import { Suspended } from "./Withdrawal";
import {
  type View,
  Ctx,
  useApp,
  dateLabel,
  today,
  Empty,
  MemberBadges,
} from "./ui";
import {
  rehearsal,
  preview,
  watch,
  request,
  subscribe,
  signOut,
  demo,
} from "./api";
import type { Input } from "../functions/src/model";
import "@fontsource-variable/noto-sans-kr";
import "@fontsource/oswald/latin-700.css";
import "./style.css";
import "./meeting.css";
const nav = [
  ["home", "홈", HomeIcon],
  ["notice", "공지사항", Megaphone],
  ["schedule", "일정", CalendarDays],
  ["meet", "회의실", Presentation],
  ["vote", "투표", Vote],
  ["rules", "회칙", BookOpen],
  ["people", "회원 명단", UsersRound],
  ["board", "게시판", MessageSquareText],
  ["fees", "회비·결산", Wallet],
  ["account", "내 정보", UserCircle],
] as const;
const fullOnly = ["people", "board", "fees"];
function Home() {
  const { data: d } = useApp(),
    m = d.me!;
  const day = today(),
    live = d.meetings.find((g) => g.open),
    events = d.articles
      .filter(
        (x) => x.kind === "일정" && !x.cancelled && x.date.slice(0, 10) >= day,
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  const bullets = d.articles
    .filter((x) => x.kind === "공지")
    .sort((a, b) => Number(b.important) - Number(a.important));
  return (
    <>
      <div className="between">
        <div>
          <small>CLUBHOUSE</small>
          <h1>{m.name}님, 반갑습니다.</h1>
        </div>
        <MemberBadges />
      </div>
      {!m.full && (
        <p className="card">
          정회원 승인 전에도 회칙과 일정을 확인할 수 있습니다.{" "}
          {m.rejected || "관리자 승인 대기 중입니다."}
        </p>
      )}
      <section className="feature">
        <Park />
        <div>
          <small>{live ? "●  LIVE MEETING" : "HOMESTEAL BASEBALL CLUB"}</small>
          <h2>{live?.title || "홈스틸 OB"}</h2>
          <p>
            {live
              ? dateLabel(live.date) + "   ·   " + live.place
              : "중앙대학교 공과대학 야구동아리 동문회"}
          </p>
          <a
            className="button"
            href={live ? "#/meet/" + live.id : "#/schedule"}
          >
            {live ? "회의 입장" : "일정 보기"}
            <ArrowUpRight size={17} />
          </a>
        </div>
      </section>
      <section className="grid gap-5 lg:grid-cols-2">
        {(
          [
            ["공지사항", "notice", bullets],
            ["모임 일정", "schedule", events],
          ] as const
        ).map(([title, key, rows]) => (
          <div key={key} className="card">
            <div className="between">
              <h2>{title}</h2>
              <a className="link" href={"#/" + key}>
                전체 보기
                <ChevronRight size={15} />
              </a>
            </div>
            {!rows.length && <Empty>아직 등록된 소식이 없어요.</Empty>}
            {rows.slice(0, 4).map((x) => (
              <a key={x.id} href={"#/" + key + "/" + x.id} className="row">
                <div>
                  <small>
                    {x.important ? "중요 · " : ""}
                    {dateLabel(x.date)}
                  </small>
                  <h3>{x.title}</h3>
                </div>
                <ChevronRight size={16} />
              </a>
            ))}
          </div>
        ))}
      </section>
      {d.ballots
        .filter((v) => v.allowed && v.status === "진행")
        .map((v) => (
          <a
            className="row card"
            key={v.id}
            href={v.meeting ? "#/meet/" + v.meeting : "#/vote/" + v.id}
          >
            <div>
              <small>{v.joined ? "투표 완료" : "투표 진행 중"}</small>
              <h3>{v.title}</h3>
            </div>
            <b>
              {v.total}/{v.possible}명
            </b>
          </a>
        ))}
    </>
  );
}
function Layout() {
  const { data, route } = useApp(),
    [page] = route;
  const [expanded, toggle] = useState(false);
  useEffect(() => {
    toggle(false);
    if (page !== "schedule" || !/^\d{4}-\d\d-\d\d$/.test(route[1] || ""))
      window.scrollTo({ top: 0 });
  }, [route]);
  const m = data.me!,
    live = data.ballots.find(
      (x) => x.meeting && x.allowed && !x.joined && x.status === "진행",
    );
  if (page === "screen")
    return (
      <main className="stage stack">
        {rehearsal && <strong>총회 연습 · 모의 표결</strong>}
        <Meetings screen />
      </main>
    );
  const content =
    fullOnly.includes(page) && !m.full ? (
      <Empty>정회원만 열람할 수 있습니다.</Empty>
    ) : page === "account" ? (
      <Account />
    ) : page === "people" ? (
      <Members />
    ) : page === "fees" ? (
      <Fees />
    ) : page === "meet" ? (
      <Meetings />
    ) : page === "vote" ? (
      <Voting />
    ) : page === "rules" ? (
      <Rules />
    ) : page === "notice" ? (
      <Board kind="공지" />
    ) : page === "board" ? (
      <Board kind="게시판" />
    ) : page === "schedule" ? (
      <Board kind="일정" />
    ) : (
      <Home />
    );
  return (
    <div className="shell">
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        본문으로 이동
      </a>
      <header className="mobile">
        <a href="#/home" className="brand">
          <img alt="" src="/homesteal.png" width={30} height={30} />
          HOMESTEAL <b>OB</b>
        </a>
        <button
          className="icon"
          aria-label="메뉴"
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        >
          {expanded ? <X /> : <Menu />}
        </button>
      </header>
      {expanded && (
        <button
          className="scrim"
          aria-label="메뉴 닫기"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={expanded ? "shown" : ""}>
        <a href="#/home" className="brand">
          <img alt="" src="/homesteal.png" width={38} height={38} />
          HOMESTEAL <b>OB</b>
        </a>
        <nav>
          {nav
            .filter(([key]) => !rehearsal || ["meet", "vote"].includes(key))
            .filter(([key]) => m.full || !fullOnly.includes(key))
            .map(([key, title, Icon]) => (
              <a
                href={"#/" + key}
                key={key}
                onClick={() => toggle(false)}
                aria-current={key === page ? "page" : undefined}
              >
                <Icon size={18} />
                {title}
              </a>
            ))}
        </nav>
        <div className="mt-auto">
          <PolicyLinks />
          <div className="row">
            <a
              href={rehearsal ? "#/meet" : "#/account"}
              className="min-w-0 flex-1"
            >
              <b>{m.name}</b>
              {demo && <p>로컬 연습</p>}
              <MemberBadges />
            </a>
            <button className="icon" onClick={signOut} aria-label="로그아웃">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="desk stack">
        {rehearsal ? (
          <div className="alert between">
            <strong>총회 연습 · 가상 회원 전용</strong>
            <span>
              운영 기록에 반영되지 않으며 알림과 이메일을 보내지 않습니다.
            </span>
          </div>
        ) : (
          preview && (
            <p className="alert">
              테스트 환경 · 모의 자료만 등록해 주세요. 이메일은 발송되지
              않습니다.
              {data.root && (
                <a
                  className="link"
                  href="/?rehearsal=1#/meet/practice-founding"
                >
                  총회 연습실 입장
                </a>
              )}
            </p>
          )
        )}
        {!rehearsal &&
          live &&
          !(page === "meet" && route[1] === live.meeting) && (
            <a role="status" className="alert" href={"#/meet/" + live.meeting}>
              <Radio size={16} />
              <span>표결 중 · {live.title}</span>
              <ChevronRight size={17} />
            </a>
          )}
        <div className="stack" key={page}>
          {content}
        </div>
      </main>
    </div>
  );
}
function routeNow() {
  const route = (location.hash.slice(2) || "home").split("/");
  if (rehearsal && !["meet", "screen", "vote"].includes(route[0]))
    return ["meet", "practice-founding"];
  return route;
}
function App() {
  const [id, auth] = useState<string | null>(null),
    [data, set] = useState<View | null>(null),
    [busy, wait] = useState(false),
    [error, notify] = useState(""),
    [route, path] = useState(routeNow);
  const seq = useRef(0),
    uncertainVote = useRef<{ id: unknown; message: string } | null>(null),
    lock = useRef(false),
    pending = useRef(false);
  useEffect(() => {
    const handler = () => {
      path(routeNow());
      notify("");
    };
    window.addEventListener("hashchange", handler);
    const off = watch((key) => {
      seq.current++;
      uncertainVote.current = null;
      auth(key);
      set(null);
    }).catch(() => {
      notify("로그인 연결을 확인해 주세요.");
      auth("");
      return () => {};
    });
    return () => {
      void off.then((f) => f());
      window.removeEventListener("hashchange", handler);
    };
  }, []);
  const run = useCallback(async (p: Input, poll = false) => {
    if (lock.current) {
      if (p.action === "read") pending.current = true;
      return false;
    }
    const write = p.action !== "read",
      n = ++seq.current;
    if (write) {
      lock.current = true;
      uncertainVote.current = null;
      wait(true);
      notify("");
    }
    try {
      const r = await request(p, poll);
      if (n === seq.current && r) {
        const vote = uncertainVote.current;
        if (vote && r.ballots.some((b) => b.id === vote.id && b.joined)) {
          uncertainVote.current = null;
          notify((current) => (current === vote.message ? "" : current));
        }
        set(r);
      }
      return true;
    } catch (e) {
      if (n === seq.current) {
        const msg = e instanceof Error ? e.message : "요청 실패";
        if (p.action === "cast") {
          const message = "접수 여부를 다시 확인해 주세요. " + msg;
          uncertainVote.current = { id: p.id, message };
          notify(message);
        } else notify(msg);
        if (write) setTimeout(() => void run({ action: "read" }), 400);
      }
      return false;
    } finally {
      if (write) {
        lock.current = false;
        wait(false);
        if (pending.current) {
          pending.current = false;
          void run({ action: "read" });
        }
      }
    }
  }, []);
  useEffect(() => {
    if (id) void run({ action: "read" });
  }, [id, run]);
  const registered = !!data?.me;
  useEffect(() => {
    if (!id || !registered) return;
    const f = () => void run({ action: "read" }, true);
    const off = subscribe(f).catch(() => {
      notify("실시간 연결을 시작하지 못했습니다. 새로고침해 주세요.");
      return () => {};
    });
    window.addEventListener("online", f);
    window.addEventListener("focus", f);
    const timer = demo || rehearsal ? 0 : setInterval(f, 60000);
    return () => {
      void off.then((stop) => stop());
      window.removeEventListener("online", f);
      window.removeEventListener("focus", f);
      clearInterval(timer);
    };
  }, [id, registered, run]);
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => notify(""), 7000);
      return () => clearTimeout(timer);
    }
  }, [error]);
  if (route[0] === "privacy" || route[0] === "conduct")
    return <PolicyPage isPrivacy={route[0] === "privacy"} />;
  if (
    route[0] === "screen" &&
    (!route[1] || !data?.active || !data.me?.roles.includes("회의"))
  ) {
    const loading = !data && id !== "" && !error;
    return (
      <main className="join">
        <section className="card stack" role="status">
          <h1>
            {loading
              ? "회의장 화면을 준비하고 있습니다"
              : "회의장 화면이 중지되었습니다"}
          </h1>
          {!loading && (
            <p>
              진행자 기기에서 로그인 상태와 회의 권한을 확인한 뒤 회의장 화면을
              다시 열어 주세요.
            </p>
          )}
        </section>
      </main>
    );
  }
  if (id === "") return <Login />;
  if (!data)
    return (
      <main className="join">
        <section className="card stack">
          <h2>홈스틸 OB</h2>
          <p role="status">{error || "회원 정보 확인 중…"}</p>
          {id && (
            <>
              <button onClick={() => run({ action: "read" })}>다시 시도</button>
              <button className="link" onClick={signOut}>
                로그아웃
              </button>
            </>
          )}
        </section>
      </main>
    );
  return (
    <Ctx.Provider
      value={{
        data,
        run,
        busy,
        error,
        notify,
        route,
        can: (r) => !!data.me?.roles.includes(r),
      }}
    >
      {error && (
        <div className="toast" role="alert">
          {error}
        </div>
      )}
      {data.withdrawalAt ? <Suspended /> : data.active ? <Layout /> : <Join />}
    </Ctx.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
