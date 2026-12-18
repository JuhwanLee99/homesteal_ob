import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import assert from "node:assert/strict";
import { commit, readClub } from "../lib/store.js";
import { deliver } from "../lib/delivery.js";
if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ""))
  throw Error("Requires local emulator");
const app = initializeApp({ projectId: "demo-homesteal-ob" });
const db = getFirestore(app);
const a = { uid: "local-root", email: "local@example.test", root: true };
try {
  const run = (action, p = {}) => commit(db, a, { action, ...p });
  await run("register", {
    name: "시험 회원",
    year: 2020 + "",
    major: "공학",
    part: "선수",
    status: "졸업",
    agree: true,
  });
  const before = await run("newVote", {
    title: "동시 제출",
    kind: "일반 안건",
    reveal: "마감 후",
    electorate: "정회원",
    noMail: true,
  });
  const id = before.ballots[0].id;
  await Promise.all([0, 1, 0].map((index) => run("cast", { id, index })));
  const after = await run("close", { id });
  assert.equal(after.ballots[0].total, 1);
  const c = await readClub(db);
  assert.equal(c.ballots[0].joined.length, 1);
  assert.equal(c.ballots[0].choices.length, 0);
  const records = (await db.collection("privateClub").get()).docs;
  const readPart = (name) =>
    records.find((d) => d.id.startsWith(name + "-")).get("data");
  assert.ok(!readPart("tallies").includes(a.uid));
  assert.ok(!readPart("participation").includes("counts"));
  assert.ok(!readPart("ballots").includes("joined"));
  const practice = (action, fields = {}) =>
    commit(db, a, { action, ...fields }, Date.now, "preview/club/");
  assert.equal((await practice("read")).me, null);
  await practice("register", {
    name: "테스트",
    year: "2015",
    major: "기계",
    part: "매니저",
    status: "졸업",
    agree: true,
  });
  await practice("article", {
    kind: "공지",
    title: "중요",
    body: "미발송",
    important: true,
  });
  const preview = await readClub(db, undefined, "preview/club/");
  assert.equal(preview.mail.length, 0);
  assert.equal(preview.articles.length, 1);
  assert.equal(preview.ballots.length, 0);
  assert.equal((await readClub(db)).articles.length, 0);
  const check = "check-" + crypto.randomUUID();
  const ticket = db.collection("attendanceChecks").doc(check);
  const qr = crypto.randomUUID();
  const expires = Date.now() + 300000;
  await ticket.create({
    uid: a.uid,
    meeting: {
      id: check,
      title: "출석 확인",
      all: false,
      open: true,
      finished: false,
      files: [],
      attendance: [],
      qr,
      expires,
    },
  });
  const checkRead = { action: "read", attendanceCheck: check };
  const attend = { action: "attend", id: check, qr };
  const other = { uid: "other", email: "other@example.test" };
  assert.equal((await commit(db, other, checkRead)).meetings.length, 0);
  assert.equal((await run("read")).meetings.length, 0);
  assert.equal((await commit(db, a, checkRead)).meetings.length, 1);
  await assert.rejects(commit(db, other, attend));
  await assert.rejects(commit(db, a, attend, () => expires));
  await assert.rejects(commit(db, a, { ...attend, member: a.uid }));
  await assert.rejects(commit(db, a, { ...attend, qr: "x" }));
  assert.equal((await ticket.get()).get("acceptedAt"), undefined);
  await Promise.all([commit(db, a, attend), commit(db, a, attend)]);
  assert.deepEqual((await ticket.get()).get("meeting.attendance"), [a.uid]);
  assert.equal((await commit(db, a, checkRead)).meetings[0].attended, true);
  assert.equal((await readClub(db)).meetings.length, 0);
  assert.equal((await readClub(db)).mail.length, 0);
  const origin = "https://club.example.test";
  const outbox = db.collection("outbox");
  const messages = [];
  const processJob = (
    doc,
    connect = async () => async (mail) => {
      messages.push(mail);
      return 200;
    },
  ) => deliver(db, doc, origin, a.uid, connect);
  await run("article", {
    kind: "공지",
    title: "공지",
    body: "알림",
    important: true,
  });
  const job = (await readClub(db)).mail.at(-1);
  const event = outbox.doc(job.id);
  await Promise.all([processJob(event), processJob(event), processJob(event)]);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, a.email);
  assert.equal((await event.get()).get("status"), "발송");
  await run("newVote", {
    kind: "일반 안건",
    title: "종료",
    electorate: "정회원",
    reveal: "마감 후",
  });
  const poll = (await readClub(db)).mail.at(-1);
  await run("close", { id: poll.target });
  await processJob(outbox.doc(poll.id));
  assert.equal(messages.length, 1);
  assert.equal((await outbox.doc(poll.id).get()).get("status"), "제외");
  const probe = outbox.doc();
  await probe.create({ probe: "일반 투표", time: Date.now(), status: "대기" });
  await processJob(probe);
  assert.equal((await probe.get()).get("status"), "대기");
  await deliver(
    db,
    probe,
    origin,
    a.uid,
    async () => async () => {
      throw Error("timeout");
    },
    "일반 투표",
  );
  await processJob(probe);
  assert.equal((await probe.get()).get("status"), "확인 필요");
  assert.equal(messages.length, 1);
  const manual = {
    id: job.target,
    count: 1,
    mailFullOnly: true,
    last: 0,
    confirm: true,
  };
  const duplicates = await Promise.allSettled([
    run("sendReminder", manual),
    run("sendReminder", manual),
  ]);
  assert.equal(duplicates.filter((x) => x.status === "fulfilled").length, 1);
  const reminders = (await readClub(db)).mail.filter((j) => j.reminder);
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].uid, a.uid);
  await outbox.doc(reminders[0].id).delete();
  await Promise.all([
    event.delete(),
    outbox.doc(poll.id).delete(),
    probe.delete(),
  ]);
  console.log("OK: mail claim, eligibility recheck and ambiguous response");
  const concurrentPins = await Promise.allSettled(
    [1, 2, 3].map((i) =>
      run("article", {
        kind: "일정",
        title: "연습 " + i,
        date: "2028-02-29T10:00",
        place: "운동장",
        body: "모의 일정",
        pinned: true,
      }),
    ),
  );
  assert.equal(
    concurrentPins.filter((r) => r.status === "fulfilled").length,
    2,
  );
  assert.equal((await readClub(db)).articles.filter((x) => x.pinned).length, 2);
  console.log("OK: concurrent event pins limited to two");
  const applicant = { uid: "applicant", email: "applicant@example.test" };
  await run("rule", { draft: true, title: "회칙안", body: "모의" });
  const reg = {
    action: "register",
    name: "가입자",
    year: "2023",
    major: "야구",
    part: "선수",
    status: "졸업",
    agree: true,
    version: (await run("read")).rule.id,
  };
  await commit(db, applicant, reg);
  await Promise.all([1, 2].map(() => run("approve", { id: applicant.uid })));
  const approval = (await readClub(db)).mail.filter(
    (j) => j.kind === "정회원 승인",
  );
  assert.equal(approval.length, 1);
  const confirmation = outbox.doc(approval[0].id);
  const sent = messages.length;
  await Promise.all([processJob(confirmation), processJob(confirmation)]);
  assert.equal(messages.length, sent + 1);
  assert.equal(messages.at(-1).to, applicant.email);
  await confirmation.delete();
  console.log("OK: concurrent approval produces one recipient and one send");
  const designate = () => run("founder", { id: applicant.uid, founder: true });
  await Promise.all([designate(), designate()]);
  const club = await readClub(db);
  assert.equal(club.members.find((m) => m.id === applicant.uid).founder, true);
  assert.equal(club.history.filter((h) => h.action === "founder").length, 1);
  const expense = {
    requestId: crypto.randomUUID(),
    title: "모의 대관료",
    date: "2028-02-29",
    amount: 10000,
    expense: true,
  };
  const entries = await Promise.allSettled([
    run("entry", expense),
    run("entry", expense),
  ]);
  assert.equal(entries.filter((r) => r.status === "fulfilled").length, 1);
  assert.deepEqual((await readClub(db)).ledger.map((e) => e.amount), [-10000]);
  console.log("OK: concurrent founder designation and manual expense retry");
  const endpoint =
    "http://" +
    process.env.FIRESTORE_EMULATOR_HOST +
    "/v1/projects/demo-homesteal-ob/databases/(default)/documents/";
  for (const key of ["privateClub/members-0000000000", "sync/revision"]) {
    const r = await fetch(endpoint + key);
    assert.equal(r.status, 403);
  }
  console.log(
    "OK: concurrent transaction, anonymous storage, unauthenticated read denial",
  );
} finally {
  await deleteApp(app);
}
