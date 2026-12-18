import { createRequire } from "node:module";
import { commit, chunks, readClub } from "../lib/store.js";
import { apply } from "../lib/club.js";
import assert from "node:assert/strict";
const require = createRequire(new URL("../package.json", import.meta.url));
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
assert(/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ""));
const app = initializeApp({ projectId: "demo-homesteal-ob" }),
  db = getFirestore(app);
const members = Array.from({ length: 10 }, (_, i) => ({
    uid: "sim" + i,
    email: "sim" + i + "@example.test",
    root: i === 0,
  })),
  host = members[0];
const run = (u, action, p = {}) =>
  commit(db, u, { ...p, action, noMail: true }, Date.now, "qa/rehearsal-load/");
const invoke = (action, p) => run(host, action, p);
const load = () => readClub(db, undefined, "qa/rehearsal-load/");
const settle = async (label, requests) => {
  const start = Date.now(),
    r = await Promise.allSettled(requests);
  console.log(
    label,
    JSON.stringify({
      done: r.filter((x) => x.status === "fulfilled").length,
      failed: r
        .filter((x) => x.status === "rejected")
        .map((x) => x.reason.code || "denied"),
      ms: Date.now() - start,
    }),
  );
  return r;
};
try {
  const c = await load(),
    go = (action, p = {}) => apply(c, host, { ...p, action, noMail: true });
  assert.equal(c.members.length, 0);
  const reg = {
    action: "register",
    major: "공학부",
    year: "2015",
    part: "선수",
    status: "졸업",
    agree: true,
  };
  go("register", { ...reg, name: "모의 진행자" });
  go("rule", { draft: true, title: "회칙안", body: "모의 회칙" });
  for (const [i, m] of members.entries()) {
    if (i)
      apply(c, m, { ...reg, version: c.rules[0].id, name: "모의 회원 " + i });
    Object.assign(c.members[i], { founder: true, full: true });
  }
  go("article", {
    kind: "일정",
    title: "모의 총회",
    date: "2027-01-10T09:00",
    place: "회의실",
    body: "시험",
  });
  go("meeting", { roster: 10, foundersOnly: true, event: c.articles[0].id });
  const g = c.meetings[0];
  go("start", { id: g.id });
  for (let i = 0; i < 11; i++)
    go("newVote", {
      title: "모의 표결 " + i,
      kind: i === 0 ? "회칙 제정" : i <= 8 ? "후보 미정" : "일반 안건",
      quorum: 6,
      threshold: 7,
      majority: !!i,
      meeting: g.id,
      electorate: "현장",
    });
  const id = c.ballots[0].id;
  const batch = db.batch();
  for (const [key, data] of chunks(c))
    batch.create(db.doc("qa/rehearsal-load/privateClub/" + key), { data });
  await batch.commit();
  const stale = g.qr;
  const fresh = await invoke("refreshQr", { id: g.id });
  await assert.rejects(run(host, "attend", { id: g.id, qr: stale }), /QR/);
  g.qr = fresh.meetings[0].qr;
  await settle(
    "9 attend",
    members.slice(0, 9).map((m) => run(m, "attend", { id: g.id, qr: g.qr })),
  );
  assert.equal((await load()).meetings[0].attendance.length, 9);

  await invoke("openVote", { id });
  await run(members[9], "attend", { id: g.id, qr: g.qr });
  await settle(
    "10 votes + 2 duplicates",
    members.concat([host, host]).map((m) => run(m, "cast", { id, index: 0 })),
  );
  const first = (await load()).ballots[0];
  assert.equal(first.joined.length, 10);
  console.log(
    "first tally",
    first.joined.length,
    first.counts.reduce((x, y) => x + y),
    first.choices.length,
  );

  const closed = await invoke("close", { id });
  assert.equal(closed.ballots[0].total, 10);
  assert.equal(closed.ballots[0].result.outcome, "가결");
  for (const v of c.ballots.slice(1, 3)) {
    const id = v.id;
    await invoke("setCandidates", { id, candidates: ["모의 후보"] });
    await invoke("openVote", { id });
    const r = await settle(
      "concurrent vote",
      members.map((m, i) => run(m, "cast", { id, index: i < 6 ? 0 : 1 })),
    );
    assert(r.every((x) => x.status === "fulfilled"));
    const before = await invoke("read", {});
    assert.equal(before.ballots.find((b) => b.id === id).result, null);
    const start = Date.now();
    const after = await invoke("close", { id });
    const result = after.ballots.find((b) => b.id === id).result;
    assert.deepEqual(result.counts, [6, 4, 0]);
    assert.deepEqual(result.names, []);
    console.log("close ms", Date.now() - start, "verified anonymous tally");
  }
  const last = c.ballots.at(-1).id;
  await invoke("openVote", { id: last });
  const race = await settle("close race", [
    ...members.slice(0, 3).map((m) => run(m, "cast", { id: last, index: 1 })),
    invoke("close", { id: last }),
  ]);
  const b = (await load()).ballots.at(-1);
  console.log(
    "race",
    b.status,
    b.joined.length,
    b.counts.reduce((x, y) => x + y),
  );
  assert(b.closed);
  assert.equal(
    b.joined.length,
    race.slice(0, -1).filter((x) => x.status === "fulfilled").length,
  );
  await assert.rejects(run(members[8], "cast", { id: last, index: 0 }));
  await invoke("bill", {
    members: [members[1].uid],
    title: "시연",
    category: "행사비",
    date: "2027-02-10",
    amount: 1000,
  });
  const fee = { id: (await load()).fees[0].id };
  await run(members[1], "request", { ...fee, memo: "연습" });
  await settle("2 concurrent approvals", [
    invoke("paid", fee),
    invoke("paid", fee),
  ]);
  assert.equal((await load()).ledger.length, 1);
  await settle("2 same actions for founder", [
    invoke("founder", { id: members[8].uid, founder: false }),
    invoke("founder", { id: members[8].uid, founder: false }),
  ]);
  console.log(
    "founder initial true, remove twice actual",
    (await load()).members[8].founder,
  );
  await invoke("finish", { id: g.id });
  await invoke("void", { id, reason: "폐회 이후 시험" });
  await assert.rejects(invoke("redo", { id }), /종료된 회의/);
  console.log("archive: redo blocked");
  assert.equal((await load()).members[8].founder, false);
  const entry = {
    requestId: crypto.randomUUID(),
    title: "모의 장부",
    date: "2026-12-18",
    amount: 300,
  };
  await settle("2 concurrent same manual entries", [
    invoke("entry", entry),
    invoke("entry", entry),
  ]);
  assert.equal(
    (await load()).ledger.filter((x) => x.title === entry.title).length,
    1,
  );
  assert.equal(first.joined.length, 10);
  assert.equal(
    first.counts.reduce((x, y) => x + y),
    10,
  );
  assert.equal(first.choices.length, 0);
  assert.equal(
    b.joined.length,
    b.counts.reduce((x, y) => x + y),
  );
  assert.equal((await load()).mail.length, 0);
} finally {
  await deleteApp(app);
}
