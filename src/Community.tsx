import { useState, useEffect } from "react";
import { ScheduleCalendar, selectedDay, visitDate } from "./ScheduleCalendar";
import { Pin } from "lucide-react";
import { BallotFields, NewVote, VoteCard } from "./Voting";
import { LocationFields, pointFromForm, EventLocation } from "./Location";
import {
  useApp,
  Title,
  Check,
  Form,
  Fields,
  Action,
  MailFields,
  Reminder,
  Empty,
  MemberBadges,
  FounderBadge,
  OperatorBadge,
  dateLabel,
} from "./ui";
import { demo, preview, signOut } from "./api";
import { PolicyLinks } from "./Policies";
import { Withdrawal, WithdrawalQueue } from "./Withdrawal";
import { roles, type Article } from "../functions/src/model";

export function Join() {
  const { data: d, run } = useApp();
  const r = d.rule;
  return (
    <main className="join">
      <section className="card stack">
        <img width="48" height="48" src="/homesteal.png" alt="홈스틸" />
        <div className="between">
          <h1>{d.me ? "회칙 동의" : "회원가입"}</h1>
          <button className="link" onClick={signOut}>
            로그아웃
          </button>
        </div>
        <p>{d.email}</p>
        {preview && (
          <p>
            테스트 환경입니다. Google 계정 인증 외에 가입과 회계 연습에는 가상
            정보만 사용해 주세요.
          </p>
        )}
        {!r && !d.root ? (
          <p>
            회원 모집 준비 중입니다. 관리자가 회칙을 등록하면 가입할 수
            있습니다.
          </p>
        ) : (
          <Form
            submit={d.me ? "동의하고 계속" : "가입 완료"}
            onSave={async (f) =>
              run({
                ...f,
                agree: true,
                action: d.me ? "consent" : "register",
                version: r?.id,
              })
            }
          >
            {!d.me && (
              <>
                <label>
                  실명
                  <input
                    name="name"
                    autoComplete="name"
                    required
                    maxLength={30}
                  />
                </label>
                <div className="pair">
                  <label>
                    입학 연도
                    <input
                      name="year"
                      placeholder="예) 2019…"
                      inputMode="numeric"
                      required
                      pattern="[0-9]{4}"
                    />
                  </label>
                  <label>
                    학과
                    <input name="major" required maxLength={50} />
                  </label>
                  <Fields
                    name="status"
                    label="졸업 여부"
                    options={["졸업", "졸업 예정"]}
                  />
                  <Fields
                    name="part"
                    label="활동 구분"
                    options={["선수", "매니저"]}
                  />
                  <label>
                    전화번호 (선택)
                    <input name="phone" type="tel" autoComplete="tel" />
                  </label>
                </div>
              </>
            )}
            {r && (
              <>
                <section className="legal">
                  <h3>{r.title}</h3>
                  <p>{r.body}</p>
                </section>
                <label className="check">
                  <input type="checkbox" required name="agree" />
                  {r.draft
                    ? "회칙안을 확인했습니다."
                    : "확정된 회칙에 동의합니다."}
                </label>
              </>
            )}
            <p>
              연락처는 기본 비공개입니다. 내 정보에서 공개 범위를 변경할 수
              있습니다.
            </p>
          </Form>
        )}
        <PolicyLinks separate />
      </section>
      {d.me && <Withdrawal />}
    </main>
  );
}
export function Account() {
  const { data: d, run, can } = useApp(),
    m = d.me!;
  const [saved, set] = useState(false);
  return (
    <>
      <Title kicker="MY PROFILE" title="내 정보" />
      <section className="card stack">
        <div className="actions">
          <h2>{m.name}</h2>
          <MemberBadges />
        </div>
        <p>
          {m.email} · {m.major} {m.year}학번 · {m.part}
        </p>
        {m.rejected && <p role="alert">{m.rejected}</p>}
        {m.roles.length > 0 && (
          <p>{m.roles.map((x) => x + " 관리").join(" · ")}</p>
        )}
        <Form
          submit="정보 저장"
          onSave={async (p) => {
            set(await run({ ...p, action: "profile" }));
          }}
        >
          <label>
            전화번호
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              defaultValue={m.phone}
            />
          </label>
          <Check
            name="showEmail"
            checked={m.showEmail}
            label="정회원에게 이메일 공개"
          />
          <Check
            name="showPhone"
            checked={m.showPhone}
            label="정회원에게 전화번호 공개"
          />
          {saved && <p role="status">저장했습니다.</p>}
        </Form>
        <button className="secondary" onClick={signOut}>
          로그아웃
        </button>
      </section>
      {d.root && (
        <details className="card">
          <summary>운영 이력</summary>
          {d.history.map((h, i) => (
            <p key={i}>
              {new Date(h.time).toLocaleString("ko-KR")} ·{" "}
              {d.members.find((x) => x.id === h.actor)?.name ?? "탈퇴 회원"} ·{" "}
              {h.action} · {h.reason}
            </p>
          ))}
        </details>
      )}
      <PolicyLinks />
      <Withdrawal />
    </>
  );
}
export function Members() {
  const { data: d, can } = useApp(),
    [term, search] = useState("");
  return (
    <>
      <Title kicker="DIRECTORY" title="회원 명단" />
      <WithdrawalQueue />
      <input
        aria-label="회원 검색"
        type="search"
        value={term}
        placeholder="이름 또는 학번으로 찾기…"
        onChange={(e) => search(e.target.value)}
      />
      {[false, true].map((full) => {
        const list = d.members.filter(
          (x) => x.full === full && (x.name + x.year).includes(term),
        );
        return (
          list.length > 0 && (
            <section className="card" key={String(full)}>
              <h2>
                {full ? "정회원" : "승인 대기"} · {list.length}
              </h2>
              {list.map((x) => (
                <div className="row" key={x.id}>
                  <div>
                    <h3 className="actions">
                      {x.name} {x.founder && <FounderBadge />}
                      <OperatorBadge member={x} />
                    </h3>
                    <p>
                      {x.year} · {x.major} · {x.part} {x.status}
                    </p>
                    <p>{[x.phone, x.email].filter(Boolean).join(" · ")}</p>
                    {x.rejected && <p>{x.rejected}</p>}
                    {can("회원") && (
                      <p>
                        {x.consents.length
                          ? d.rules.find(
                              (r) => r.id === x.consents.at(-1)?.version,
                            )?.title + " 확인"
                          : "회칙 기록 없음"}
                      </p>
                    )}
                  </div>
                  {can("회원") && (
                    <div className="actions">
                      {full ? (
                        <>
                          <Action
                            label={
                              x.founder ? "창립 지정 해제" : "창립 회원 지정"
                            }
                            key={String(x.founder)}
                            command={{
                              action: "founder",
                              id: x.id,
                              founder: !x.founder,
                            }}
                            small
                          />
                          {x.id !== d.me?.id && (
                            <>
                              <Action
                                small
                                label="준회원 전환"
                                command={{ action: "demote", id: x.id }}
                              />
                              {d.root && (
                                <Action
                                  label="권한 설정"
                                  title={x.name + " 업무 권한"}
                                  command={{ action: "roles", id: x.id }}
                                >
                                  {roles.map((r) => (
                                    <Check
                                      key={r}
                                      name="roles"
                                      label={r + " 관리"}
                                      value={r}
                                      checked={x.roles.includes(r)}
                                    />
                                  ))}
                                </Action>
                              )}
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          <Action
                            label="승인 보류"
                            command={{ action: "reject", id: x.id }}
                            small
                          >
                            <label>
                              사유
                              <input name="reason" required />
                            </label>
                          </Action>
                          <Action
                            label="정회원 승인"
                            command={{ action: "approve", id: x.id }}
                          >
                            <p>
                              {x.name} 회원의 자격과 중복 가입 여부를
                              확인했나요?
                            </p>
                            <p>
                              {preview || demo || !d.mailEnabled
                                ? "이 환경에서는 승인 이메일이 발송되지 않습니다."
                                : "승인하면 해당 회원의 Google 계정으로 정회원 승인 메일 한 통을 보냅니다."}
                            </p>
                            {d.members.some(
                              (t) =>
                                t.id !== x.id &&
                                t.name === x.name &&
                                t.year === x.year,
                            ) && (
                              <strong>
                                동일한 이름과 학번의 회원이 있습니다.
                              </strong>
                            )}
                          </Action>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </section>
          )
        );
      })}
    </>
  );
}
export function Rules() {
  const { data, can } = useApp();
  return (
    <>
      <Title kicker="CLUB RULES" title="회칙">
        {can("회원") && (
          <Action primary label="회칙 등록" command={{ action: "rule" }}>
            <label>
              버전명
              <input name="title" required />
            </label>
            <label>
              내용
              <textarea
                rows={13}
                name="body"
                defaultValue={data.rule?.body}
                required
              />
            </label>
            {(!data.rule || data.rule.draft) && (
              <Check name="draft" label="제정 전 회칙안" checked />
            )}
            <p>확정본을 게시하면 다음 접속부터 회원별 동의를 받습니다.</p>
          </Action>
        )}
      </Title>
      {!data.rule && (
        <Empty>가입을 받으려면 회칙안을 먼저 등록해 주세요.</Empty>
      )}
      {[...data.rules].reverse().map((x, i) => (
        <details key={x.id} className="card" open={!i}>
          <summary>
            {x.title} · {x.draft ? "회칙안" : "확정본"}
          </summary>
          <p className="whitespace-pre-wrap">{x.body}</p>
        </details>
      ))}
    </>
  );
}
function Editor({ kind, x }: { kind: Article["kind"]; x?: Article }) {
  return (
    <Action
      primary={!x}
      label={x ? "수정" : kind + " 작성"}
      small={!!x}
      onSaved={
        kind === "일정"
          ? (v) => visitDate(String(v.date).slice(0, 10))
          : undefined
      }
      command={{ kind, id: x?.id || "", action: "article" }}
      transform={(v, fd) => ({
        ...v,
        ...(kind === "일정" ? { point: pointFromForm(v) } : {}),
        ...(fd.has("addPoll")
          ? {
              poll: {
                title: v.pollTitle,
                kind: v.pollKind,
                options: String(v.options || "")
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean),
                named: v.named,
                publicNames: v.publicNames,
                reveal: v.reveal,
                electorate: v.electorate,
                abstain: fd.has("abstain"),
              },
            }
          : {}),
      })}
    >
      <ArticleFields kind={kind} x={x} />
    </Action>
  );
}
function ArticleFields({ kind, x }: { kind: Article["kind"]; x?: Article }) {
  const { can, data } = useApp();
  const [include, setInclude] = useState(false),
    [all, setAll] = useState(x?.all || false);
  const [important, mark] = useState(x?.important || false);
  const schedules = data.articles.filter(
    (a) => a.kind === "일정" && !a.cancelled,
  );
  return (
    <>
      <label>
        제목
        <input name="title" defaultValue={x?.title} required />
      </label>
      {kind === "일정" && (
        <>
          <label>
            일시 (한국시간)
            <input
              name="date"
              type="datetime-local"
              defaultValue={x?.date}
              required
            />
          </label>
          <label>
            장소
            <input name="place" defaultValue={x?.place} required />
          </label>
          <LocationFields article={x} />
          <Check
            name="pinned"
            label="일정 상단에 고정 (최대 2개)"
            checked={x?.pinned}
          />
          {x && (
            <Check
              name="cancelled"
              label="취소된 일정"
              checked={x?.cancelled}
            />
          )}
        </>
      )}
      <label>
        내용
        <textarea name="body" defaultValue={x?.body} required rows={6} />
      </label>
      {kind === "공지" && (
        <>
          <label>
            관련 일정 (선택)
            <select name="scheduleId" defaultValue={x?.scheduleId || ""}>
              <option value="">선택하지 않음</option>
              {schedules.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              name="all"
              checked={all}
              onChange={(e) => setAll(e.currentTarget.checked)}
            />
            준회원에게도 공개
          </label>
          <label className="check">
            <input
              type="checkbox"
              name="important"
              checked={important}
              onChange={(e) => mark(e.currentTarget.checked)}
            />
            중요 공지로 게시 · 상단 고정
          </label>
        </>
      )}
      {kind !== "게시판" && can("투표") && (
        <>
          <label className="check">
            <input
              type="checkbox"
              name="addPoll"
              checked={include}
              onChange={(e) => setInclude(e.currentTarget.checked)}
            />
            본문에 투표 추가
          </label>
          {include && (
            <div className="stack poll-composer">
              <p>
                글을 저장하면 투표가 바로 시작되고 투표 페이지에도 표시됩니다.
              </p>
              <BallotFields inline fullOnly={kind === "공지" && !all} />
            </div>
          )}
        </>
      )}
      {(include || (important && !x?.important)) && (
        <>
          <p>
            {important && !x?.important
              ? "중요 공지 알림을 한 번 발송합니다. 함께 만든 투표는 별도 메일을 보내지 않습니다."
              : "참여 대상에게 투표 알림을 보냅니다."}
          </p>
          <MailFields />
        </>
      )}
    </>
  );
}
export function Board({ kind }: { kind: Article["kind"] }) {
  const { data, can, route } = useApp(),
    schedule = kind === "일정";
  const active = route[1];
  useEffect(() => {
    if (!active) return;
    const frame = requestAnimationFrame(() => {
      const el = document.getElementById("post-" + active);
      if (el instanceof HTMLDetailsElement) {
        el.open = true;
        el.scrollIntoView({ block: "start" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [active, kind]);
  const list = data.articles
    .filter((a) => a.kind === kind)
    .sort((a, b) =>
      schedule
        ? a.date.localeCompare(b.date)
        : Number(b.important) - Number(a.important),
    );
  const day = schedule ? selectedDay(list, active) : "";
  const displayed = schedule
    ? list.filter((x) => x.date.startsWith(day))
    : list;
  return (
    <>
      <Title
        kicker={
          schedule ? "SCHEDULE" : kind === "공지" ? "NOTICE" : "COMMUNITY"
        }
        title={kind}
      >
        {(kind === "게시판" ? data.me?.full : can(kind)) && (
          <Editor kind={kind} />
        )}
      </Title>
      {schedule && <ScheduleCalendar items={list} day={day} />}
      {!schedule && !list.length && <Empty>등록된 글이 없습니다.</Empty>}
      {displayed.map((x) => (
        <details
          id={"post-" + x.id}
          data-kind={kind}
          className={"card article" + (x.important ? " pinned" : "")}
          open={x.id === active}
          key={x.id + "/" + (active || "")}
        >
          <summary>
            {x.important && (
              <em>
                <Pin size={13} aria-hidden />
                중요 공지
              </em>
            )}
            {x.cancelled && <em>취소</em>}
            {x.title}
            <span className="meta">
              {dateLabel(x.date)} · {schedule ? x.place : x.by}
            </span>
          </summary>
          <p className="whitespace-pre-wrap">{x.body}</p>
          {schedule && <EventLocation event={x} />}
          {x.scheduleId &&
            data.articles
              .filter((a) => a.id === x.scheduleId)
              .map((a) => (
                <div key={a.id} className="mt-3">
                  <a href={"#/schedule/" + a.id} className="link">
                    {a.cancelled ? "취소된 일정" : "관련 일정"} · {a.title} →
                  </a>
                  <p>
                    {dateLabel(a.date)} · {a.place}
                  </p>
                  <EventLocation event={a} />
                </div>
              ))}
          {data.ballots
            .filter((v) => v.article === x.id)
            .map((v) => (
              <VoteCard v={v} key={v.id} />
            ))}
          {schedule &&
            data.meetings
              .filter((g) => g.event === x.id)
              .map((g) => (
                <a className="button" key={g.id} href={"#/meet/" + g.id}>
                  회의실 열기
                </a>
              ))}
          {(kind === "게시판" ? x.author === data.me?.id : can(kind)) && (
            <div className="actions mt-3">
              {kind !== "게시판" && !x.cancelled && can("투표") && (
                <NewVote post={x} />
              )}
              {kind !== "게시판" && <Reminder id={x.id} title={x.title} />}
              <Editor kind={kind} x={x} />
              <Action
                small
                label="삭제"
                command={{ action: "deleteArticle", id: x.id }}
              >
                <p>‘{x.title}’ 글을 삭제할까요?</p>
              </Action>
            </div>
          )}
        </details>
      ))}
    </>
  );
}
