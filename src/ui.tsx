import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Plus, ShieldCheck, Star, X } from "lucide-react";
import { demo } from "./api";
import type { View } from "../functions/src/club";
import type { Input, Role } from "../functions/src/model";
export type { View };
export type Vote = View["ballots"][number];
export type Room = View["meetings"][number];
export const Ctx = createContext<{
  data: View;
  run: (p: Input) => Promise<boolean>;
  busy: boolean;
  error: string;
  notify: (s: string) => void;
  route: string[];
  can: (role: Role) => boolean;
}>(null!);
export const useApp = () => useContext(Ctx);
export function OperatorBadge({
  member,
}: {
  member: Pick<View["members"][number], "id" | "roles" | "full">;
}) {
  const { data } = useApp();
  const self = member.id === data.me?.id;
  const root = self && data.root;
  const assigned = self ? data.me!.roles : member.roles;
  if (!member.full || (!root && !assigned.length)) return null;
  return (
    <span className="operator-badge">
      <ShieldCheck size={14} aria-hidden="true" />
      {root ? "최고운영자" : "관리자"}
    </span>
  );
}
export function FounderBadge() {
  return (
    <span className="founder-badge">
      <Star size={13} fill="currentColor" aria-hidden="true" />
      창립회원
    </span>
  );
}
export function MemberBadges() {
  const { data } = useApp();
  const m = data.me!;
  return (
    <span className="member-badges">
      <em>{m.full ? "정회원" : "준회원"}</em>
      {m.full && m.founder && <FounderBadge />}
      <OperatorBadge member={m} />
    </span>
  );
}
export const dateLabel = (s: string) =>
  s.replace("T", " ").replaceAll("-", ".");
export const money = (n: number) => n.toLocaleString("ko-KR") + "원";
export const today = () =>
  new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
export function Title({
  title,
  kicker,
  children,
}: {
  title: string;
  kicker: string;
  children?: ReactNode;
}) {
  return (
    <header className="title">
      <div>
        <small>{kicker}</small>
        <h1>{title}</h1>
      </div>
      {children}
    </header>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export function Fields({
  name,
  label,
  options,
  value,
  onChange,
}: {
  name: string;
  label: string;
  options: readonly string[];
  value?: string;
  onChange?: (s: string) => void;
}) {
  return (
    <label>
      {label}
      <select
        name={name}
        defaultValue={value}
        onChange={(e) => onChange?.(e.target.value)}
      >
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
export function Check({
  name,
  label,
  checked = false,
  value = "yes",
}: {
  name: string;
  label: string;
  checked?: boolean;
  value?: string;
}) {
  return (
    <label className="check">
      <input
        defaultChecked={checked}
        type="checkbox"
        name={name}
        value={value}
      />
      {label}
    </label>
  );
}
export function MailFields() {
  const { data } = useApp();
  if (!data.mailEnabled)
    return <p>이메일 발송이 꺼져 있습니다. 웹에서만 안내합니다.</p>;
  return (
    <details>
      <summary>이메일 발송 설정</summary>
      {demo && <p>연습 환경에서는 실제 메일을 보내지 않습니다.</p>}
      <Check name="noMail" label="이번에는 이메일 보내지 않기" />
      <Check name="mailFullOnly" label="정회원에게만 이메일 발송" />
      <p>권한이 있는 회원에게만 발송합니다. 제외할 회원을 선택하세요.</p>
      <div className="checks">
        {data.contacts.map((x) => (
          <Check name="exclude" key={x.id} value={x.id} label={x.name} />
        ))}
      </div>
    </details>
  );
}
export function Reminder({ id, title }: { id: string; title: string }) {
  const { data, run } = useApp();
  const r = data.reminders?.find((x) => x.id === id);
  const [fullOnly, select] = useState(false);
  const [sent, record] = useState(0);
  if (!data.mailEnabled || !r) return null;
  const n = fullOnly ? r.full : r.all;
  return (
    <>
      <Modal label="리마인드 메일" small title="리마인드 메일 보내기">
        {(close) => (
          <Form
            submit={demo ? "발송 연습" : "이메일 보내기"}
            onSave={async (p) => {
              if (!p.confirm || !n) throw Error("대상과 인원을 확인해 주세요.");
              if (
                await run({
                  action: "sendReminder",
                  id,
                  last: r.last,
                  count: n,
                  confirm: true,
                  mailFullOnly: fullOnly,
                })
              ) {
                record(n);
                close();
              }
            }}
          >
            <strong>{title}</strong>
            <p>
              {r.kind === "일반 투표"
                ? "참여 자격이 있는 미투표자에게만 보냅니다."
                : "이 글을 열람할 수 있는 회원에게 개별 발송합니다."}
            </p>
            {r.last > 0 && (
              <p>
                최근 요청 ·{" "}
                {new Date(r.last).toLocaleString("ko-KR", {
                  timeZone: "Asia/Seoul",
                })}
              </p>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={fullOnly}
                onChange={(e) => select(e.currentTarget.checked)}
              />
              정회원으로 한정
            </label>
            <strong>발송 대상 {n}명</strong>
            {demo && <p>연습 환경에서는 실제 메일을 보내지 않습니다.</p>}
            {n > 0 ? (
              <label key={String(fullOnly) + n + r.last} className="check">
                <input type="checkbox" name="confirm" required />
                수신 대상과 인원을 확인했습니다.
              </label>
            ) : (
              <p>발송할 회원이 없습니다.</p>
            )}
          </Form>
        )}
      </Modal>
      {sent > 0 && (
        <small role="status">
          {sent}명 {demo ? "발송 연습 완료" : "발송 요청 완료"}
        </small>
      )}
    </>
  );
}
export const values = (fd: FormData) => {
  const p: Input = Object.fromEntries(fd);
  for (const k of [
    "all",
    "important",
    "pinned",
    "named",
    "publicNames",
    "noMail",
    "mailFullOnly",
    "showPhone",
    "showEmail",
    "draft",
    "expense",
    "foundersOnly",
    "agree",
    "confirm",
    "opening",
    "cancelled",
  ])
    p[k] = fd.has(k);
  for (const k of ["exclude", "members", "roles"]) p[k] = fd.getAll(k);
  return p;
};
export function Form({
  children,
  submit = "저장",
  onSave,
}: {
  children: ReactNode;
  submit?: string;
  onSave: (v: Input, f: FormData) => Promise<boolean | void>;
}) {
  const [sending, set] = useState(false),
    [msg, say] = useState(""),
    { error, busy } = useApp();
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (sending) return;
        const f = new FormData(e.currentTarget);
        set(true);
        say("");
        try {
          await onSave(values(f), f);
        } catch (e) {
          say(e instanceof Error ? e.message : "저장에 실패했습니다.");
        } finally {
          set(false);
        }
      }}
    >
      {children}
      {(msg || error) && <p role="alert">{msg || error}</p>}
      <button disabled={sending || busy}>
        {sending ? "처리 중…" : submit}
      </button>
    </form>
  );
}
export function Modal({
  label,
  title,
  children,
  small = false,
  primary = false,
}: {
  label: string;
  title?: string;
  small?: boolean;
  primary?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    [show, set] = useState(false);
  useEffect(() => {
    if (show) ref.current?.showModal();
  }, [show]);
  return (
    <>
      <button
        className={primary ? "" : small ? "link" : "secondary"}
        onClick={() => set(true)}
      >
        {primary && <Plus size={16} />}
        {label}
      </button>
      <dialog ref={ref} onClose={() => set(false)}>
        {show && (
          <>
            <div className="between mb-5">
              <h2>{title || label}</h2>
              <button
                aria-label="닫기"
                className="icon"
                onClick={() => ref.current?.close()}
              >
                <X size={20} />
              </button>
            </div>
            {children(() => ref.current?.close())}
          </>
        )}
      </dialog>
    </>
  );
}
export function Action({
  label,
  command,
  children,
  primary,
  small,
  title,
  transform,
  onSaved,
}: {
  label: string;
  title?: string;
  command: Input;
  children?: ReactNode;
  primary?: boolean;
  small?: boolean;
  onSaved?: (p: Input) => void;
  transform?: (p: Input, f: FormData) => Input | Promise<Input>;
}) {
  const { run } = useApp();
  return (
    <Modal label={label} primary={primary} small={small} title={title}>
      {(close) => (
        <Form
          submit={label}
          onSave={async (v, f) => {
            const payload = transform ? await transform(v, f) : v;
            if (await run({ ...payload, ...command })) {
              close();
              onSaved?.(payload);
            }
          }}
        >
          {children || <p>이 작업을 진행할까요?</p>}
        </Form>
      )}
    </Modal>
  );
}
