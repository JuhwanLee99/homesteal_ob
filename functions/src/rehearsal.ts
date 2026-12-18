import type { Firestore } from "firebase-admin/firestore";
import { apply, view } from "./club.js";
import {
  ensure,
  find,
  num,
  eligible,
  uid,
  type Actor,
  type Club,
  type Input,
} from "./model.js";
import { chunks, readClub } from "./store.js";

export const rehearsalRoot = "preview/rehearsal/";
export const rehearsalHost: Actor = {
  uid: "practice-host",
  email: "host@example.test",
  root: true,
};

export function exercise(c: Club, host: Actor, p: Input) {
  ensure(host.root && c.mail.length === 0);
  if (p.action === "practiceAttendance") {
    const g = find(c.meetings, p.id);
    for (const member of c.members.filter(
      (m) => m.founder && m.full && !m.withdrawalAt,
    ))
      apply(c, host, {
        action: "attend",
        id: g.id,
        member: member.id,
        noMail: true,
      });
  } else if (p.action === "practiceVotes") {
    const v = find(c.ballots, p.id),
      g = find(c.meetings, v.meeting);
    ensure(
      v.status === "진행" && g.open && p.before === v.joined.length,
      "참여 현황이 바뀌었습니다. 다시 확인해 주세요.",
    );
    const voters = c.members.filter(
      (m) => m.id !== host.uid && eligible(m, v, g) && !v.joined.includes(m.id),
    );
    const amount = num(p.amount, 1, voters.length);
    for (const m of voters.slice(0, amount))
      apply(
        c,
        { uid: m.id, email: m.email },
        { action: "cast", id: v.id, index: p.index, noMail: true },
      );
  } else {
    ensure(
      [
        "start",
        "finish",
        "present",
        "refreshQr",
        "attend",
        "removeAttendance",
        "meetingDetails",
        "newVote",
        "setCandidates",
        "configureVote",
        "openVote",
        "pause",
        "resume",
        "cast",
        "close",
        "void",
        "redo",
        "runoff",
        "manual",
      ].includes(String(p.action)),
      "회의 연습에서만 사용할 수 있습니다.",
    );
    if (p.action === "newVote") find(c.meetings, p.meeting);
    apply(c, host, { ...p, noMail: true });
  }
  ensure(!c.mail.length);
}

// The test entry point alone provides this callback. The client cannot choose a path or actor.
export async function rehearse(db: Firestore, a: Actor, p: Input) {
  ensure(a.root, "지정된 연습용 관리자 계정으로 로그인해 주세요.");
  const rev = db.doc(rehearsalRoot + "sync/revision");
  const seed = db.doc(rehearsalRoot + "control/template");
  const data = db.collection(rehearsalRoot + "privateClub");
  if (
    p.action === "read" &&
    p.revision &&
    (await rev.get()).get("revision") === p.revision
  )
    return null;
  return db.runTransaction(async (tx) => {
    const revision = (await tx.get(rev)).get("revision");
    const prior = await readClub(db, tx, rehearsalRoot);
    const before = chunks(prior);
    const reset = p.action === "practiceReset";
    if (reset) ensure(p.confirm === true, "초기화 확인이 필요합니다.");
    const fresh = reset || !prior.meetings.length;
    const c: Club = fresh
      ? JSON.parse((await tx.get(seed)).get("template") || "null")
      : prior;
    ensure(
      c &&
        c.meetings.length === 1 &&
        c.members[0]?.id === rehearsalHost.uid &&
        !c.mail.length,
      "연습 회의실을 준비하고 있습니다.",
    );
    if (!reset && p.action !== "read") exercise(c, rehearsalHost, p);
    let next = revision;
    if (fresh || p.action !== "read") {
      for (const [key, value] of chunks(c)) {
        if (before.get(key) !== value) tx.set(data.doc(key), { data: value });
        before.delete(key);
      }
      for (const key of before.keys()) tx.delete(data.doc(key));
      next = uid();
      tx.set(rev, { revision: next });
    }
    return { ...view(c, rehearsalHost), revision: next, mailEnabled: false };
  });
}
