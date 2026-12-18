import { Action, useApp } from "./ui";
import { signOut } from "./api";
import { PolicyLinks } from "./Policies";

const when = (time: number) =>
  new Date(time).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
function Confirmation({ text }: { text: string }) {
  return (
    <label className="check">
      <input type="checkbox" name="confirm" required />
      {text}
    </label>
  );
}
export function Withdrawal() {
  const { data } = useApp();
  return (
    <section className="card stack">
      <h2>회원 탈퇴</h2>
      {data.root ? (
        <p>
          최고운영자는 운영 권한을 다른 계정으로 이전한 뒤 탈퇴를 요청할 수
          있습니다.
        </p>
      ) : (
        <>
          <p>
            요청 즉시 회원 기능과 알림이 중지됩니다. 이미 확정된 비용을 정산하고
            참여한 투표가 마감되면 회원 담당자가 최종 처리합니다.
          </p>
          <Action
            label="탈퇴 요청"
            command={{ action: "requestWithdrawal", id: data.me!.id }}
          >
            <p>
              접수 후에는 처리 상태만 확인할 수 있으며 직접 취소할 수 없습니다.
              최종 처리하면 회원 프로필과 연락처가 삭제됩니다.
            </p>
            <p>
              게시물과 첨부파일, 회의·표결·회계 기록은 남습니다. 정리가 필요하면
              기존 연락 채널로 운영진에게 알려 주세요.
            </p>
            <Confirmation text="이용이 즉시 중지되는 것을 확인하고 탈퇴를 요청합니다." />
          </Action>
        </>
      )}
    </section>
  );
}
export function Suspended() {
  const { data, run, busy } = useApp();
  return (
    <main className="join">
      <section className="card stack">
        <small>HOMESTEAL OB</small>
        <h1>탈퇴 처리 중</h1>
        <p>요청 접수와 함께 회원 기능 사용이 중지됐습니다.</p>
        <p>접수 일시 · {when(data.withdrawalAt!)}</p>
        <p>
          회원 담당자가 정산과 표결을 확인하고 최종 처리합니다. 문의는 기존 연락
          채널로 홈스틸 OB 운영진에게 알려 주세요.
        </p>
        <button disabled={busy} onClick={() => run({ action: "read" })}>
          처리 상태 확인
        </button>
        <button className="secondary" onClick={signOut}>
          로그아웃
        </button>
        <PolicyLinks />
      </section>
    </main>
  );
}
export function WithdrawalQueue() {
  const { data } = useApp();
  if (!data.withdrawals?.length) return null;
  return (
    <section className="card stack">
      <h2>탈퇴 요청 · {data.withdrawals.length}건</h2>
      {data.withdrawals.map((x) => (
        <div key={x.id} className="between">
          <div>
            <h3>
              {x.name} · {x.year}학번
            </h3>
            <p>이용 중지 · {when(x.requested)}</p>
            {x.blocker && <p>{x.blocker}</p>}
          </div>
          {!x.blocker && (
            <Action
              label="탈퇴 완료"
              title={x.name + " 회원 탈퇴 처리"}
              command={{
                action: "finishWithdrawal",
                id: x.id,
                requested: x.requested,
              }}
            >
              <p>
                이 회원의 프로필과 연락처를 삭제합니다. 게시물과 첨부파일은 남고
                기록의 작성자 표시는 탈퇴 회원으로 바뀝니다. 완료 후에는 되돌릴
                수 없습니다.
              </p>
              <Confirmation text="요청자와 정산 내역을 확인했으며 탈퇴를 최종 처리합니다." />
            </Action>
          )}
        </div>
      ))}
    </section>
  );
}
