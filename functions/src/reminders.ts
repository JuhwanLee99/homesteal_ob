import {
  allowedMail,
  can,
  ensure,
  uid,
  type Club,
  type Input,
  type Mail,
  type Member,
} from "./model.js";

type Target = { kind: "공지" | "일정" | "일반 투표"; id: string };
function targets(c: Club, m: Member): Target[] {
  const items: Target[] = [];
  for (const a of c.articles)
    if (a.kind !== "게시판" && !a.cancelled && can(m, a.kind))
      items.push({ kind: a.kind, id: a.id });
  if (can(m, "투표"))
    for (const v of c.ballots)
      if (!v.meeting && v.status === "진행")
        items.push({ kind: "일반 투표", id: v.id });
  return items;
}
function audience(c: Club, target: Target) {
  const job = {
    kind: target.kind,
    target: target.id,
    reminder: true,
    id: "",
    created: 0,
  };
  const recipients = c.members.filter((m) =>
    allowedMail(c, { ...job, uid: m.id }),
  );
  const last =
    c.mail.findLast(
      (j) => j.target === target.id && j.kind === target.kind && j.reminder,
    )?.created ?? 0;
  return { recipients, last };
}
// Expose only counts, never a list of voters or non-voters.
export function reminderSummary(c: Club, m: Member) {
  return targets(c, m).map((t) => {
    const { recipients, last } = audience(c, t);
    return {
      ...t,
      last,
      all: recipients.length,
      full: recipients.filter((m) => m.full).length,
    };
  });
}
export function sendReminder(c: Club, m: Member, p: Input, time: number) {
  const t = targets(c, m).find((t) => t.id === p.id);
  ensure(
    t &&
      p.noMail !== true &&
      p.confirm === true &&
      typeof p.mailFullOnly === "boolean",
    "발송 권한과 대상을 확인해 주세요.",
  );
  const { recipients, last } = audience(c, t);
  const selected = recipients.filter((r) => !p.mailFullOnly || r.full);
  ensure(
    p.last === last && selected.length === p.count && selected.length > 0,
    "대상이 바뀌었거나 이미 요청했습니다. 새로고침 후 확인해 주세요.",
  );
  ensure(
    !last || time - last >= 60000,
    "같은 항목은 1분 후 다시 발송할 수 있습니다.",
  );
  for (const recipient of selected) {
    const j: Mail = {
      id: uid(),
      uid: recipient.id,
      created: time,
      kind: t.kind,
      target: t.id,
      fullOnly: p.mailFullOnly,
      reminder: true,
    };
    c.mail.push(j);
  }
  return t.id;
}
