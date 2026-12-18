import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Plus, ShieldCheck, Star, X } from "lucide-react";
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
      <Check name="noMail" label="이번에는 이메일 보내지 않기" />
      <p>권한이 있는 회원에게만 발송합니다. 제외할 회원을 선택하세요.</p>
      <div className="checks">
        {data.contacts.map((x) => (
          <Check name="exclude" key={x.id} value={x.id} label={x.name} />
        ))}
      </div>
    </details>
  );
}
export const values = (fd: FormData) => {
  const p: Input = Object.fromEntries(fd);
  for (const k of [
    "all",
    "important",
    "named",
    "publicNames",
    "noMail",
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
}: {
  label: string;
  title?: string;
  command: Input;
  children?: ReactNode;
  primary?: boolean;
  small?: boolean;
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
            if (await run({ ...payload, ...command })) close();
          }}
        >
          {children || <p>이 작업을 진행할까요?</p>}
        </Form>
      )}
    </Modal>
  );
}
