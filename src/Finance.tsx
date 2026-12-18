import { useState } from "react";
import {
  Action,
  Check,
  Empty,
  Fields,
  Title,
  money,
  today,
  useApp,
} from "./ui";
import { upload, saveFile } from "./api";
function EntryRequestId() {
  const [requestId] = useState(() => crypto.randomUUID());
  return <input type="hidden" name="requestId" value={requestId} />;
}
export function Fees() {
  const { data: d, can, route, notify } = useApp(),
    [period, set] = useState(""),
    [event, choose] = useState("");
  const finance = can("회계");
  const ledger = d.ledger.filter(
    (x) => (!event || event === x.event) && x.date.startsWith(period),
  );
  const income = ledger.reduce((a, e) => a + Math.max(0, e.amount), 0),
    expense = ledger.reduce((a, e) => a - Math.min(0, e.amount), 0);
  const entries = [
    ...new Set(
      d.ledger.flatMap((x) => [x.date.slice(0, 4), x.date.slice(0, 7)]),
    ),
  ]
    .sort()
    .reverse();
  const dues = [...d.fees].sort(
    (a, b) => Number(b.id === route[1]) - Number(a.id === route[1]),
  );
  return (
    <>
      <Title title="회비와 결산" kicker="FINANCE" />
      <div className="balance">
        <small>현재 잔액</small>
        <h1>{money(d.ledger.reduce((n, e) => n + e.amount, 0))}</h1>
        <p>
          나의 납부액{" "}
          {money(
            d.fees
              .filter((x) => x.member === d.me?.id && x.state === "납부")
              .reduce((a, e) => a + e.amount, 0),
          )}
        </p>
      </div>
      {finance && (
        <div className="actions">
          <Action primary label="회비 부과" command={{ action: "bill" }}>
            <Fields
              name="category"
              label="구분"
              options={["공통 회비", "야구 회비", "행사비"]}
            />
            <label>
              부과명
              <input name="title" required />
            </label>
            <label>
              납부 기한
              <input type="date" name="date" required />
            </label>
            <label>
              금액
              <input name="amount" type="number" min="1" required />
            </label>
            <div className="checks">
              {d.members
                .filter((m) => m.full)
                .map((m) => (
                  <Check
                    key={m.id}
                    value={m.id}
                    name="members"
                    label={m.name}
                    checked
                  />
                ))}
            </div>
          </Action>
          <Action
            label="수입·지출 등록"
            command={{ action: "entry" }}
            transform={async (p, f) => {
              const r = f.get("receipt") as File;
              delete p.receipt;
              if (r?.size) p.receipt = await upload(r, "관리자");
              return p;
            }}
          >
            <EntryRequestId />
            <label>
              공개 항목명
              <input name="title" required />
            </label>
            <label>
              행사명
              <input name="event" />
            </label>
            <p>
              정회원에게 공개됩니다. 개인 이름이나 계좌번호를 입력하지 마세요.
            </p>
            <label>
              거래일
              <input type="date" name="date" defaultValue={today()} required />
            </label>
            <label>
              금액
              <input name="amount" type="number" min="1" required />
            </label>
            <Check name="expense" label="지출로 등록" />
            <Check name="opening" label="기초 잔액으로 이월" />
            <label>
              영수증 (회계 담당자 전용)
              <input name="receipt" type="file" accept=".pdf,.jpg,.jpeg,.png" />
            </label>
          </Action>
        </div>
      )}
      <section className="card">
        <h2>{finance ? "회원별 부과 내역" : "내 회비"}</h2>
        {!dues.length && <Empty>부과된 회비가 없습니다.</Empty>}
        {dues.map((x) => {
          const own = x.member === d.me?.id,
            cmd = (action: string) => ({ action, id: x.id });
          return (
            <div key={x.id} className="row">
              <div>
                <h3>
                  {finance &&
                    (x.settlingFor
                      ? x.settlingFor + " (탈퇴 정산)"
                      : (d.members.find((m) => m.id === x.member)?.name ??
                        "탈퇴 회원")) + " · "}
                  {x.title}
                </h3>
                <p>
                  {x.category} · {x.date}까지
                </p>
                {x.memo && <p>요청 · {x.memo}</p>}
                {x.reason && <p>{x.reason}</p>}
                <strong>
                  {money(x.amount)} · {x.state}
                </strong>
              </div>
              <div className="actions">
                {own && x.state === "미납" && (
                  <Action label="입금 확인 요청" command={cmd("request")}>
                    <label>
                      입금자와 입금 시각
                      <input name="memo" required />
                    </label>
                  </Action>
                )}
                {finance && x.state === "확인 대기" && (
                  <>
                    {!own && (
                      <Action label="납부 승인" command={cmd("paid")}>
                        <p>실제 입금액과 요청 내용을 확인했나요?</p>
                      </Action>
                    )}
                    <Action label="정정 요청" command={cmd("return")}>
                      <label>
                        사유
                        <input name="reason" required />
                      </label>
                    </Action>
                  </>
                )}
                {finance && x.settlingFor && x.state === "미납" && (
                  <Action label="정산 입금 접수" command={cmd("request")}>
                    <label>
                      확인한 입금자와 입금 시각
                      <input name="memo" required maxLength={100} />
                    </label>
                    <p>입금을 접수한 뒤 납부 승인으로 장부에 반영해 주세요.</p>
                  </Action>
                )}
                {finance &&
                  !x.settlingFor &&
                  d.mailEnabled &&
                  x.state === "미납" && (
                    <Action small label="미납 안내" command={cmd("remind")}>
                      <p>
                        미납 회원에게 이메일을 보낼까요? 같은 날에는 한 번만
                        발송됩니다.
                      </p>
                    </Action>
                  )}
                {finance && ["미납", "확인 대기"].includes(x.state) && (
                  <Action small label="면제" command={cmd("exempt")}>
                    <label>
                      사유
                      <input name="reason" required />
                    </label>
                  </Action>
                )}
              </div>
            </div>
          );
        })}
      </section>
      <section className="card stack">
        <h2>수입·지출 보고서</h2>
        <div className="pair">
          <label>
            결산 기간
            <select value={period} onChange={(e) => set(e.target.value)}>
              <option value="">전체 기간</option>
              {entries.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            행사별 정산
            <select value={event} onChange={(e) => choose(e.target.value)}>
              <option value="">모든 행사</option>
              {[...new Set(d.ledger.map((e) => e.event).filter(Boolean))].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
          </label>
        </div>
        <p>
          수입 {money(income)} · 지출 {money(expense)}
        </p>
        <strong>차액 {money(income - expense)}</strong>
        {ledger
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((x) => (
            <div className="row" key={x.id}>
              <div>
                <h3>{x.title}</h3>
                <p>
                  {x.date}
                  {x.event && " · " + x.event}
                </p>
              </div>
              <strong>{money(x.amount)}</strong>
              {x.receipt && (
                <button
                  className="link"
                  onClick={() =>
                    saveFile(x.receipt!).catch(() =>
                      notify("증빙을 열 수 없습니다."),
                    )
                  }
                >
                  증빙 저장
                </button>
              )}
            </div>
          ))}
      </section>
    </>
  );
}
