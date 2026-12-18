import { rehearsal } from "./api";
import { useState } from "react";
import {
  useApp,
  Title,
  Action,
  Check,
  Fields,
  MailFields,
  Reminder,
  Empty,
  type Vote,
  type Room,
} from "./ui";

import type { Article } from "../functions/src/model";
export function NewVote({ room, post }: { room?: Room; post?: Article }) {
  return (
    <Action
      primary={!post}
      small={!!post}
      label={room ? "안건 등록" : post ? "글에 투표 추가" : "투표 작성"}
      command={{
        action: "newVote",
        meeting: room?.id || "",
        article: post?.id || "",
      }}
      transform={(v) => ({
        ...v,
        options: String(v.options || "")
          .split("\n")
          .filter(Boolean),
        majority: v.mode !== "고정 찬성 수",
        abstain: !!v.abstain,
      })}
    >
      <BallotFields room={room} fullOnly={post && !post.all} />
    </Action>
  );
}
export function BallotFields({
  room,
  fullOnly,
  inline = false,
}: {
  room?: Room;
  fullOnly?: boolean;
  inline?: boolean;
}) {
  const [kind, set] = useState(room ? "일반 안건" : "설문"),
    [named, byName] = useState(false);
  return (
    <>
      <label>
        안건명
        <input name={inline ? "pollTitle" : "title"} required maxLength={100} />
      </label>
      <Fields
        label="투표 종류"
        name={inline ? "pollKind" : "kind"}
        options={
          room
            ? [
                "일반 안건",
                "회칙 제정",
                "후보 미정",
                "단독 후보",
                "복수 후보",
                "설문",
              ]
            : ["설문", "일반 안건", "단독 후보", "복수 후보"]
        }
        value={kind}
        onChange={set}
      />
      {["설문", "복수 후보"].includes(kind) && (
        <label>
          선택지 또는 후보 (한 줄에 하나씩)
          <textarea required name="options" rows={4} />
        </label>
      )}
      <Fields
        name="electorate"
        label="투표 대상"
        options={
          room
            ? ["현장", "정회원"]
            : fullOnly
              ? ["정회원"]
              : ["정회원", "준회원 포함"]
        }
      />
      <Check name="abstain" label="기권 선택지 포함" checked />
      <label className="check">
        <input
          type="checkbox"
          name="named"
          checked={named}
          onChange={(e) => byName(e.target.checked)}
        />
        기명 투표로 진행
      </label>
      {named ? (
        <Check
          name="publicNames"
          label="투표 대상 정회원에게도 개인별 선택 공개"
        />
      ) : (
        <p>
          무기명으로 진행합니다. 실시간 집계 공개 시 소수의 선택이 추정될 수
          있습니다.
        </p>
      )}
      {room ? (
        <div className="stack" key={kind}>
          <p>재적 {room.roster}명 · 개시 후 변경할 수 없습니다.</p>
          <label>
            의사 정족수
            <input
              name="quorum"
              type="number"
              min={1}
              max={room.roster}
              required
              defaultValue={Math.floor(room.roster / 2) + 1}
            />
          </label>
          {kind !== "설문" && (
            <>
              <Fields
                name="mode"
                label="판정 기준"
                value={kind === "회칙 제정" ? "고정 찬성 수" : "참여자 과반"}
                options={["참여자 과반", "고정 찬성 수"]}
              />
              <label>
                고정 기준 선택 시 필요한 표
                <input
                  type="number"
                  min={1}
                  max={room.roster}
                  defaultValue={Math.ceil((room.roster * 2) / 3)}
                  name="threshold"
                />
              </label>
            </>
          )}
        </div>
      ) : (
        <>
          <Fields
            name="reveal"
            label="결과 공개"
            options={["마감 후", "본인 투표 후", "실시간"]}
          />
          {!inline && <MailFields />}
        </>
      )}
    </>
  );
}
export function VoteCard({
  v,
  screen = false,
  presenting = false,
  compact = false,
}: {
  v: Vote;
  screen?: boolean;
  presenting?: boolean;
  compact?: boolean;
}) {
  const { can, busy, run, data } = useApp(),
    [choice, pick] = useState(-1);
  const remaining = v.possible - v.total - (v.allowed && !v.joined ? 1 : 0);
  const ratio = v.possible ? Math.round((100 * v.total) / v.possible) : 0;
  const cmd = (action: string) => ({ action, id: v.id });
  const result = v.result;
  const parent = data.articles.find((a) => a.id === v.article);
  const { route } = useApp();
  const meeting = data.meetings.find((g) => g.id === v.meeting);
  const hasNext = data.ballots.some((b) => b.parent === v.id);
  const canPrepare = can("투표") && !meeting?.finished;
  const canEdit = canPrepare && v.status === "준비";
  const founders = meeting?.foundersOnly;
  const shared = screen || presenting;
  const blocked =
    meeting && !meeting.open
      ? meeting.finished
        ? "종료된 회의입니다."
        : "회의를 시작하면 투표를 열 수 있습니다."
      : meeting &&
          data.ballots.some(
            (b) =>
              b.meeting === meeting.id &&
              b.id !== v.id &&
              ["진행", "정지"].includes(b.status),
          )
        ? "진행 중인 투표를 먼저 마감해 주세요."
        : "";
  return (
    <section className="card stack ballot">
      <div className="between">
        <small>
          {v.kind} · {v.round}차 {v.manual && "· 현장 등록"}
        </small>
        {!compact && <em>{v.status}</em>}
      </div>
      {parent &&
        (route[0] === "vote" ? (
          <a
            className="link"
            href={
              "#/" +
              (parent.kind === "공지" ? "notice" : "schedule") +
              "/" +
              parent.id
            }
          >
            {parent.kind} · {parent.title}
          </a>
        ) : (
          <a className="link" href={"#/vote/" + v.id}>
            투표 페이지에서 보기
          </a>
        ))}
      {v.meeting && route[0] === "vote" && (
        <a className="link" href={"#/meet/" + v.meeting}>
          회의실 · {data.meetings.find((g) => g.id === v.meeting)?.title}
        </a>
      )}
      {!compact && <h2>{v.title}</h2>}
      {v.singleCandidate && <strong>단독 후보 · {v.singleCandidate}</strong>}
      {v.kind === "후보 미정" && (
        <p>추천과 본인 동의를 마친 뒤 후보를 등록해 주세요.</p>
      )}
      <p>
        {founders
          ? v.electorate === "현장"
            ? "현장 출석 창립회원"
            : "창립회원"
          : v.electorate === "현장"
            ? "현장 정회원"
            : v.electorate}{" "}
        · {v.named ? "기명" : "무기명"} · {v.reveal} 공개
      </p>
      {v.named && !shared && (
        <p>
          개인별 선택은 작성자와 투표 관리자
          {v.publicNames ? " 및 투표 대상 정회원" : ""}에게 공개됩니다.
        </p>
      )}
      {v.meeting && (
        <p>
          정족수 {v.quorum}명{" "}
          {v.kind !== "설문" &&
            (v.majority ? "· 참여자 과반" : "· " + v.threshold + "표 이상")}
        </p>
      )}
      <div>
        <div className="between">
          <strong>
            {v.total} / {v.possible}명 참여
          </strong>
          <b>{ratio}%</b>
        </div>
        <progress aria-label="투표율" value={ratio} max={100} />
      </div>
      {shared && !result && v.kind !== "후보 미정" && (
        <p className="agenda-options">{v.options.join(" · ")}</p>
      )}
      {!shared &&
        v.status === "진행" &&
        (v.joined ? (
          <strong className="success">투표 완료 · 정상 접수됐습니다.</strong>
        ) : v.allowed ? (
          <div className="stack">
            {v.options.map((o, i) => (
              <label
                key={o}
                className={"choice " + (choice === i ? "chosen" : "")}
              >
                <input
                  type="radio"
                  name={"option-" + v.id}
                  checked={choice === i}
                  onChange={() => pick(i)}
                />
                {o}
              </label>
            ))}
            <button
              disabled={busy || choice < 0}
              onClick={() => {
                if (
                  confirm(
                    "‘" +
                      v.options[choice] +
                      "’ 선택으로 투표할까요? 제출 후 바꿀 수 없습니다.",
                  )
                )
                  void run({ ...cmd("cast"), index: choice });
              }}
            >
              {busy ? "접수 확인 중…" : "투표 제출"}
            </button>
          </div>
        ) : (
          <p>
            현재 투표 대상이 아닙니다. 회원 자격과 출석 여부를 확인해 주세요.
          </p>
        ))}
      {result && (
        <div className="results">
          <h3>
            {result.outcome}{" "}
            {v.closed > 0 && "· 미투표 " + (v.possible - v.total) + "명"}
          </h3>
          {result.counts.map((n, i) => (
            <div className="between" key={i}>
              <span>
                {v.options[i]}
                {!shared && result.names.length > 0 && (
                  <small>
                    {" " +
                      result.names
                        .filter((x) => x.index === i)
                        .map((x) => x.name)
                        .join(", ")}
                  </small>
                )}
              </span>
              <strong>{n}표</strong>
            </div>
          ))}
        </div>
      )}
      {v.reason && !shared && <p>처리 사유 · {v.reason}</p>}
      {v.manager && !screen && (
        <div className="actions">
          {!v.meeting && <Reminder id={v.id} title={v.title} />}
          {canEdit && v.meeting && (
            <Action
              label="투표 대상·기준 수정"
              command={cmd("configureVote")}
              transform={(p) => ({
                ...p,
                majority: p.mode === "참여자 과반",
              })}
            >
              <Fields
                name="electorate"
                label="투표 대상"
                options={["정회원", "현장"]}
                value={v.electorate}
              />
              <label>
                의사 정족수
                <input
                  name="quorum"
                  type="number"
                  min={1}
                  defaultValue={v.quorum}
                  required
                />
              </label>
              <Fields
                name="mode"
                label="찬성 기준"
                options={["참여자 과반", "고정 찬성 수"]}
                value={v.majority ? "참여자 과반" : "고정 찬성 수"}
              />
              <label>
                고정 기준 선택 시 필요한 표
                <input
                  name="threshold"
                  type="number"
                  min={1}
                  defaultValue={v.threshold || 1}
                  required
                />
              </label>
            </Action>
          )}
          {canEdit && v.nomination && !v.parent && (
            <Action
              label={v.kind === "후보 미정" ? "후보 등록" : "후보 수정"}
              command={cmd("setCandidates")}
              transform={(p) => ({
                ...p,
                candidates: String(p.candidates || "")
                  .split("\n")
                  .map((n) => n.trim())
                  .filter(Boolean),
              })}
            >
              <label>
                동의한 후보 이름 (한 줄에 한 명)
                <textarea
                  name="candidates"
                  required
                  rows={4}
                  defaultValue={
                    v.singleCandidate ||
                    (v.kind === "복수 후보"
                      ? v.options.filter((x) => x !== "기권").join("\n")
                      : "")
                  }
                />
              </label>
              <p>
                한 명이면 찬반 투표, 두 명 이상이면 후보 선택 투표로 진행합니다.
              </p>
            </Action>
          )}
          {v.status === "준비" && blocked && <p>{blocked}</p>}
          {v.status === "준비" && !blocked && v.kind !== "후보 미정" && (
            <Action label="투표 시작" command={cmd("openVote")}>
              <p>투표 대상과 판정 기준을 확인했나요?</p>
              {v.singleCandidate && <p>단독 후보 · {v.singleCandidate}</p>}
              <p>{v.options.join(" / ")}</p>
              {!v.meeting && <MailFields />}
            </Action>
          )}
          {rehearsal && v.meeting && v.status === "진행" && remaining > 0 && (
            <Action
              label="가상 회원 투표"
              command={{ ...cmd("practiceVotes"), before: v.total }}
            >
              <p>
                진행자 본인의 표는 제외됩니다. 표를 나누려면 인원을 줄이고 다시
                실행하세요.
              </p>
              <label>
                선택 항목
                <select name="index">
                  {v.options.map((option, i) => (
                    <option key={i} value={i}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                투표 인원 (최대 {remaining}명)
                <input
                  type="number"
                  name="amount"
                  defaultValue={remaining}
                  min={1}
                  max={remaining}
                  required
                />
              </label>
            </Action>
          )}
          {v.status === "진행" && (
            <Action
              label={v.meeting ? "투표 일시정지" : "일시정지"}
              command={cmd("pause")}
            />
          )}
          {v.status === "정지" && (
            <Action
              label={v.meeting ? "투표 재개" : "재개"}
              command={cmd("resume")}
            />
          )}
          {["진행", "정지"].includes(v.status) && (
            <Action
              label={v.meeting ? "투표 마감" : "마감"}
              command={cmd("close")}
            >
              <p>지금 마감하고 집계 결과를 공개할까요?</p>
            </Action>
          )}
          {can("투표") && v.status !== "준비" && v.status !== "무효" && (
            <Action
              small
              label={v.meeting ? "투표 무효 처리" : "무효 처리"}
              command={cmd("void")}
            >
              <label>
                무효 사유
                <input name="reason" required />
              </label>
            </Action>
          )}
          {can("투표") && !hasNext && v.status === "무효" && (
            <>
              {!meeting?.finished && (
                <Action label="재투표 준비" command={cmd("redo")} />
              )}
              <Action
                label="현장 결과 입력"
                command={cmd("manual")}
                transform={(p) => ({
                  ...p,
                  counts: v.options.map((_, i) => p["n" + i]),
                })}
              >
                <label>
                  현장 투표 대상 인원
                  <input type="number" name="eligible" min="1" required />
                </label>
                {v.options.map((o, i) => (
                  <label key={i}>
                    {o}
                    <input type="number" name={"n" + i} min={0} required />
                  </label>
                ))}
                <label>
                  전환 사유
                  <input name="reason" required />
                </label>
              </Action>
            </>
          )}
          {canPrepare && !hasNext && !!result?.recommended.length && (
            <Action
              label="결선 준비"
              command={cmd("runoff")}
              transform={(p, f) => ({ ...p, options: f.getAll("candidate") })}
            >
              <p>추천 후보 · {result.recommended.join(", ")}</p>
              {v.options
                .filter((o) => o !== "기권")
                .map((o) => (
                  <Check
                    key={o}
                    label={o}
                    name="candidate"
                    value={o}
                    checked={result.recommended.includes(o)}
                  />
                ))}
              <label>
                현장 합의 내용
                <input name="reason" required />
              </label>
            </Action>
          )}
        </div>
      )}
    </section>
  );
}
export function Voting() {
  const { data, route, can } = useApp();
  const list = data.ballots
    .filter((v) => !v.meeting || v.status !== "준비")
    .reverse()
    .sort((a, b) => Number(b.id === route[1]) - Number(a.id === route[1]));
  return (
    <>
      <Title title="투표" kicker="BALLOTS">
        {!rehearsal && can("투표") && <NewVote />}
      </Title>
      {!list.length && (
        <Empty>
          등록된 투표가 없습니다. 회의 안건은 표결을 시작하면 표시됩니다.
        </Empty>
      )}
      {list.map((v) => (
        <VoteCard key={v.id} v={v} />
      ))}
    </>
  );
}
