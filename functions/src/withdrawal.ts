import { ensure, uid, type Club, type Input, type Member } from "./model.js";

export function withdrawalBlocker(c: Club, id: string) {
  if (c.ballots.some((v) => !v.closed && v.joined.includes(id)))
    return "참여한 투표를 마감하거나 무효 처리해 주세요.";
  if (
    c.fees.some(
      (f) => f.member === id && (f.state === "미납" || f.state === "확인 대기"),
    )
  )
    return "회계 담당자가 미정산 회비를 먼저 처리해야 합니다.";
  return "";
}

export function finishWithdrawal(c: Club, member: Member, p: Input) {
  const id = member.id;
  ensure(
    member.withdrawalAt &&
      p.requested === member.withdrawalAt &&
      p.confirm === true,
    "탈퇴 요청과 접수 시각을 다시 확인해 주세요.",
  );
  const blocker = withdrawalBlocker(c, id);
  ensure(!blocker, blocker);
  const archived = uid();
  const replace = (key: string) => (key === id ? archived : key);
  // Keep the historical totals, but never bind them to a later registration.
  for (const g of c.meetings)
    g.attendance = g.finished
      ? g.attendance.map(replace)
      : g.attendance.filter((x) => x !== id);
  for (const b of c.ballots) {
    b.author = replace(b.author);
    b.joined = b.joined.map(replace);
    for (const row of b.choices) row.uid = replace(row.uid);
  }
  for (const article of c.articles) {
    if (article.author !== id) continue;
    article.author = archived;
    article.by = "탈퇴 회원";
  }
  for (const fee of c.fees) {
    if (fee.member !== id) continue;
    fee.member = archived;
    fee.memo = fee.reason = "";
  }
  for (const h of c.history) {
    if (h.target === id || h.actor === id || h.reason === id) h.reason = "";
    h.actor = replace(h.actor);
    h.target = replace(h.target);
  }
  c.mail = c.mail.filter((j) => j.uid !== id);
  c.members = c.members.filter((x) => x.id !== id);
  return archived;
}
