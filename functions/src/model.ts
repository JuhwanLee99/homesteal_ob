export const roles = ["회원", "회계", "일정", "공지", "투표", "회의"] as const;
export type Role = (typeof roles)[number];
export type Actor = { uid: string; email: string; root?: boolean };
export type Member = {
  id: string;
  name: string;
  email: string;
  phone: string;
  year: string;
  major: string;
  status: string;
  part: string;
  full: boolean;
  founder: boolean;
  roles: Role[];
  showPhone: boolean;
  showEmail: boolean;
  consents: { version: string; time: number }[];
  rejected: string;
  withdrawalAt?: number;
  approval?: string;
};
export type Scope = "관리자" | "정회원" | "준회원";
export type Asset = { id: string; name: string; scope: Scope };
export type Meeting = {
  id: string;
  event: string;
  details?: string;
  title: string;
  date: string;
  place: string;
  open: boolean;
  finished: boolean;
  foundersOnly: boolean;
  all: boolean;
  roster: number;
  attendance: string[];
  files: {
    id: string;
    title: string;
    original?: Asset;
    pdf: Asset;
    pages: number;
  }[];
  current: string;
  page: number;
  qr: string;
  expires: number;
};
export type Article = {
  id: string;
  scheduleId?: string;
  pinned?: boolean;
  address?: string;
  point?: { lat: number; lng: number } | null;
  kind: "공지" | "게시판" | "일정";
  title: string;
  body: string;
  date: string;
  place: string;
  author: string;
  by: string;
  all: boolean;
  important: boolean;
  cancelled: boolean;
};
export type Rule = {
  id: string;
  title: string;
  body: string;
  draft: boolean;
  time: number;
};
export type Ballot = {
  id: string;
  article?: string;
  title: string;
  singleCandidate?: string;
  nomination?: boolean;
  author: string;
  meeting: string;
  kind: string;
  options: string[];
  electorate: string;
  named: boolean;
  publicNames: boolean;
  reveal: string;
  quorum: number;
  threshold: number;
  majority: boolean;
  status: "준비" | "진행" | "정지" | "마감" | "무효";
  created: number;
  closed: number;
  round: number;
  parent: string;
  joined: string[];
  counts: number[];
  choices: { uid: string; index: number }[];
  reason: string;
  eligibleAtClose: number;
  manual: boolean;
};
export type Fee = {
  id: string;
  title: string;
  category: string;
  amount: number;
  date: string;
  member: string;
  state: "미납" | "확인 대기" | "납부" | "면제";
  memo: string;
  reason: string;
};
export type Entry = {
  id: string;
  requestId?: string;
  title: string;
  amount: number;
  date: string;
  event: string;
  fee: string;
  receipt?: Asset;
};
export type Mail = {
  id: string;
  uid: string;
  kind: "공지" | "일정" | "일반 투표" | "회의 시작" | "미납" | "정회원 승인";
  reminder?: boolean;
  fullOnly?: boolean;
  target: string;
  created: number;
};
export type Club = {
  members: Member[];
  rules: Rule[];
  articles: Article[];
  meetings: Meeting[];
  ballots: Ballot[];
  fees: Fee[];
  ledger: Entry[];
  mail: Mail[];
  history: {
    actor: string;
    action: string;
    target: string;
    time: number;
    reason: string;
  }[];
};
export type Input = Record<string, unknown>;
export const empty = (): Club => ({
  members: [],
  rules: [],
  articles: [],
  meetings: [],
  ballots: [],
  fees: [],
  ledger: [],
  mail: [],
  history: [],
});
export class Fault extends Error {}
export function ensure(ok: unknown, msg = "권한이 없습니다."): asserts ok {
  if (!ok) throw new Fault(msg);
}
export function find<T extends { id: string }>(list: T[], id: unknown) {
  const item = list.find((i) => i.id === id);
  ensure(item, "대상을 찾을 수 없습니다.");
  return item;
}
export function str(v: unknown, max = 100, optional = false) {
  ensure(
    typeof v === "string" &&
      v.trim().length <= max &&
      (optional || v.trim().length > 0),
    "필수 항목과 글자 수를 확인해 주세요.",
  );
  return v.trim();
}
export function num(v: unknown, min = 0, max = 10000) {
  const n = Number(v);
  ensure(
    ((typeof v === "string" && v.trim()) || typeof v === "number") &&
      Number.isSafeInteger(n) &&
      n >= min &&
      n <= max,
    "입력한 숫자를 확인해 주세요.",
  );
  return n;
}
export function one<T extends string>(v: unknown, items: readonly T[]): T {
  ensure(
    typeof v === "string" && items.includes(v as T),
    "유효한 항목을 선택해 주세요.",
  );
  return v as T;
}
export const uid = () => crypto.randomUUID() as string;
export const can = (m: Member | undefined, r: Role) =>
  !!m?.full && !m.withdrawalAt && m.roles.includes(r);
export const kst = (n: number) =>
  new Date(n + 32400000).toISOString().slice(0, 10);
export function day(v: unknown) {
  const d = str(v, 10);
  ensure(
    /^\d{4}-\d\d-\d\d$/.test(d) &&
      Number.isFinite(Date.parse(d)) &&
      new Date(d).toISOString().startsWith(d),
    "날짜를 확인해 주세요.",
  );
  return d;
}
export const meetingAllowed = (m: Member, g: Meeting) =>
  !m.withdrawalAt && (g.all || m.full);
export const eligible = (m: Member, v: Ballot, g?: Meeting) =>
  !m.withdrawalAt &&
  (g
    ? m.full &&
      (!g.foundersOnly || m.founder) &&
      (v.electorate !== "현장" || g.attendance.includes(m.id))
    : m.full || v.electorate === "준회원 포함");
export function canReadParent(c: Club, m: Member, v: Ballot) {
  if (!v.article) return true;
  return c.articles.some(
    (a) => a.id === v.article && a.kind !== "게시판" && (a.all || m.full),
  );
}
export const assetAllowed = (m: Member, a: Asset) =>
  !m.withdrawalAt &&
  (can(m, "회의") || a.scope === "준회원" || (a.scope === "정회원" && m.full));
export function assess(b: Ballot) {
  const total = b.counts.reduce((a, c) => a + c, 0),
    need = b.majority ? Math.floor(total / 2) + 1 : b.threshold;
  const election = b.kind === "복수 후보";
  const ranks = b.options
    .map((name, i) => ({ name, n: b.counts[i] }))
    .filter((x) => x.name !== "기권")
    .sort((a, b) => b.n - a.n);
  const tie = ranks.filter((x) => x.n >= (ranks[1]?.n ?? 0)).map((x) => x.name);
  const outcome =
    b.status === "무효"
      ? "무효"
      : b.status !== "마감"
        ? "집계 중"
        : total < b.quorum
          ? "정족수 미달"
          : b.kind === "설문"
            ? "집계 완료"
            : election
              ? ranks[0].n >= need && ranks[0].n > ranks[1].n
                ? ranks[0].name + " 당선"
                : "결선 필요"
              : b.counts[0] >= need
                ? b.kind === "단독 후보"
                  ? "당선"
                  : "가결"
                : b.kind === "단독 후보"
                  ? b.majority
                    ? "과반 미달"
                    : "찬성 기준 미달"
                  : "부결";
  return { outcome, need, recommended: outcome === "결선 필요" ? tie : [] };
}
export function allowedMail(c: Club, j: Mail) {
  const m = c.members.find((x) => x.id === j.uid);
  if (!m || m.withdrawalAt || (j.fullOnly && !m.full)) return false;
  const latest = c.rules.at(-1);
  if (
    latest &&
    !latest.draft &&
    !m.consents.some((x) => x.version === latest.id)
  )
    return false;
  if (j.kind === "정회원 승인")
    return !!m.full && !!m.approval && m.approval === j.target && !j.reminder;
  if (j.kind === "공지")
    return c.articles.some(
      (a) =>
        a.id === j.target &&
        a.kind === "공지" &&
        (a.important || j.reminder === true) &&
        (m.full || a.all),
    );
  if (j.kind === "일정")
    return (
      j.reminder === true &&
      c.articles.some(
        (a) =>
          a.id === j.target &&
          a.kind === "일정" &&
          !a.cancelled &&
          (m.full || a.all),
      )
    );
  if (j.kind === "회의 시작")
    return c.meetings.some(
      (g) => g.id === j.target && g.open && meetingAllowed(m, g),
    );
  if (j.kind === "일반 투표")
    return c.ballots.some(
      (v) =>
        v.id === j.target &&
        !v.meeting &&
        v.status === "진행" &&
        canReadParent(c, m, v) &&
        (!j.reminder || !v.joined.includes(m.id)) &&
        eligible(m, v),
    );
  return (
    m.full &&
    c.fees.some(
      (f) => f.id === j.target && f.member === m.id && f.state === "미납",
    )
  );
}
export function enqueue(
  c: Club,
  kind: Mail["kind"],
  target: string,
  p: Input,
  time: number,
) {
  if (p.noMail === true) return;
  const exclude = Array.isArray(p.exclude) ? p.exclude : [];
  for (const m of c.members) {
    const j = {
      id: uid(),
      uid: m.id,
      kind,
      target,
      created: time,
      fullOnly: p.mailFullOnly === true,
    };
    if (exclude.includes(m.id) || !allowedMail(c, j)) continue;
    if (
      c.mail.some(
        (x) =>
          x.kind === kind &&
          !x.reminder &&
          x.uid === m.id &&
          x.target === target &&
          (kind !== "미납" || kst(x.created) === kst(time)),
      )
    )
      continue;
    c.mail.push(j);
  }
}
