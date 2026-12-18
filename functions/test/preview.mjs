import { strict as assert } from "node:assert";
import { once, EventEmitter } from "node:events";
import { mock } from "node:test";
import { getApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { getFirestore } from "firebase-admin/firestore";
import { createHash } from "node:crypto";
import { commit, readClub } from "../lib/store.js";

if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ""))
  throw Error("Requires local emulator");
const origin = "https://club.example.test";
Object.assign(process.env, {
  GCLOUD_PROJECT: "demo-homesteal-ob",
  CLUB_ADMIN_UID: "local-root",
  CLUB_BUCKET: "live.example.test",
  CLUB_BASE_URL: "https://demo-homesteal-ob.web.app",
  CLUB_MAIL_ENABLED: "false",
  CLUB_PREVIEW_BUCKET: "local.example.test",
  CLUB_PREVIEW_ORIGIN: origin,
  CLUB_PREVIEW_END: new Date(Date.now() + 60000).toISOString(),
  CLUB_PREVIEW_ADMIN_HASH: "",
});
const { previewFiles, previewPortal } = await import("../lib/preview.js");
const { clubFiles, portal } = await import("../lib/index.js");
const db = getFirestore();
const actor = { uid: "local-root", email: "local@example.test", root: true };
const run = (action, p) =>
  commit(db, actor, { action, ...p }, Date.now, "preview/club/");

// This process uses the synthetic account registered by transaction.mjs,
// a local Firestore emulator, and memory-only substitutes for Auth and Storage.
const objects = new Map();
mock.method(getStorage(), "bucket", (bucket) => ({
  file: (path) => ({
    save: async (data) => objects.set(bucket + "/" + path, Buffer.from(data)),
    download: async () => [objects.get(bucket + "/" + path)],
  }),
}));
mock.method(getAuth(), "verifyIdToken", async (key) => ({
  uid: key,
  email: "local@example.test",
  email_verified: key !== "unverified",
  firebase: { sign_in_provider: key === "other" ? "password" : "google.com" },
}));
const data = Buffer.from("%PDF-1.7 test");
const name = "발표 자료.pdf";
async function send(key, id, from = origin, route = previewFiles, rehearsal) {
  const headers = {
    origin: from,
    authorization: key ? "Bearer " + key : "",
    "x-file-name": encodeURIComponent(name),
  };
  const req = {
    method: id ? "GET" : "POST",
    headers,
    get: (k) => headers[k.toLowerCase()],
    query: { id, rehearsal },
    rawBody: data,
  };
  const res = new EventEmitter();
  Object.assign(res, {
    code: 200,
    set: () => res,
    setHeader: () => res,
    getHeader: () => undefined,
    type: () => res,
    status(code) {
      res.code = code;
      return res;
    },
    end() {
      res.emit("finish");
    },
    send(body) {
      res.body = body;
      res.end();
    },
    json(body) {
      res.send(body);
    },
  });
  const done = once(res, "finish");
  await route(req, res);
  await done;
  return res;
}
try {
  assert.equal((await send("")).code, 401);
  for (const key of ["guest", "unverified", "other"])
    assert.equal((await send(key)).code, 403);
  assert.equal(
    (await send(actor.uid, "", "https://other.example.test")).code,
    403,
  );
  assert.equal(objects.size, 0);
  const upload = await send(actor.uid);
  assert.equal(upload.code, 200);
  const { id } = upload.body;
  assert.equal((await send(actor.uid, id)).code, 403);
  const rows = await run("article", {
    kind: "일정",
    title: "연습",
    date: "2027-01-01T12:00",
    body: "연습",
    place: "회의실",
  });
  const meeting = await run("meeting", {
    event: rows.articles[0].id,
    roster: 1,
  });
  const item = {
    id: meeting.meetings[0].id,
    title: "자료",
    pdf: { id, name, scope: "관리자" },
    pages: 1,
  };
  await run("material", item);
  await assert.rejects(run("material", item));
  assert.deepEqual((await send(actor.uid, id)).body, data);
  assert.equal((await send("guest", id)).code, 403);
  const live = process.env.CLUB_BASE_URL;
  const invoke = (uid, data) =>
    portal.run({
      auth: {
        uid,
        token: {
          uid,
          email: "local@example.test",
          email_verified: true,
          firebase: { sign_in_provider: "google.com" },
        },
      },
      data,
    });
  const normal = await readClub(db, undefined, "preview/club/");
  const seed = structuredClone(normal);
  const g = seed.meetings[0];
  g.foundersOnly = true;
  g.roster = 3;
  const host = {
    ...seed.members[0],
    id: "practice-host",
    email: "host@example.test",
    full: true,
    founder: true,
  };
  seed.members = [
    host,
    { ...host, id: "m2", roles: [] },
    { ...host, id: "m3", roles: [] },
  ];
  await db
    .doc("preview/rehearsal/control/template")
    .create({ template: JSON.stringify(seed) });
  const exercise = (action, p = {}, email = actor.email) =>
    previewPortal.run({
      auth: {
        uid: actor.uid,
        token: {
          uid: actor.uid,
          email,
          email_verified: true,
          firebase: { sign_in_provider: "google.com" },
        },
      },
      data: { action, rehearsal: true, noMail: false, ...p },
    });
  await assert.rejects(invoke(actor.uid, { action: "read", rehearsal: true }));
  await assert.rejects(exercise("read"));
  await assert.rejects(exercise("read", {}, "other@example.test"));
  assert.equal(
    (await send(actor.uid, id, origin, previewFiles, "1")).code,
    403,
  );
  process.env.CLUB_PREVIEW_ADMIN_HASH = createHash("sha256")
    .update(actor.email)
    .digest("hex");
  await assert.rejects(exercise("read", {}, "other@example.test"));
  const base = await exercise("read");
  assert.equal(base.me.id, host.id);
  assert.equal(base.mailEnabled, false);
  assert.equal(await exercise("read", { revision: base.revision }), null);
  assert.equal(
    (await send(actor.uid, "", origin, previewFiles, "1")).code,
    403,
  );
  assert.deepEqual(
    (await send(actor.uid, id, origin, previewFiles, "1")).body,
    data,
  );
  assert.equal((await send(actor.uid, id, live, clubFiles, "1")).code, 403);
  for (const action of [
    "approve",
    "sendReminder",
    "article",
    "material",
    "practiceReset",
  ])
    await assert.rejects(exercise(action));
  await exercise("start", { id: g.id });
  await exercise("practiceAttendance", { id: g.id });
  const created = await exercise("newVote", {
    meeting: g.id,
    kind: "일반 안건",
    title: "모의 표결",
    electorate: "현장",
    quorum: 2,
  });
  const vote = { id: created.ballots[0].id };
  await exercise("openVote", vote);
  const batch = () =>
    exercise("practiceVotes", { ...vote, index: 0, amount: 2, before: 0 });
  const tries = await Promise.allSettled([batch(), batch()]);
  assert.equal(tries.filter((t) => t.status === "fulfilled").length, 1);
  const voted = await exercise("cast", { ...vote, index: 1 });
  assert.equal(voted.ballots[0].total, 3);
  assert(!voted.ballots[0].result);
  const end = await exercise("close", vote);
  assert.deepEqual(end.ballots[0].result.counts, [2, 1, 0]);
  assert.equal(
    (await readClub(db, undefined, "preview/rehearsal/")).mail.length,
    0,
  );
  assert((await db.collection("preview/rehearsal/outbox").get()).empty);
  const reset = await exercise("practiceReset", { confirm: true });
  assert(
    !reset.meetings[0].open &&
      !reset.meetings[0].attendance.length &&
      !reset.ballots.length,
  );
  assert.deepEqual(await readClub(db, undefined, "preview/club/"), normal);
  process.env.CLUB_PREVIEW_ADMIN_HASH = "";
  console.log(
    "OK: rehearsal isolation, admin access, files, duplicate ballots, no mail and reset",
  );
  const me = await invoke(actor.uid, { action: "read" });
  assert.equal(me.root, true);
  assert.equal(me.mailEnabled, false);
  assert.equal((await invoke("stranger", { action: "read" })).root, false);
  assert.equal((await send(actor.uid, id, origin, clubFiles)).code, 403);
  assert.equal((await send(actor.uid, id, live, clubFiles)).code, 403);
  assert.equal((await send("guest", "", live, clubFiles)).code, 403);
  const original = await send(actor.uid, "", live, clubFiles);
  assert.equal(original.code, 200);
  const storedId = original.body.id;
  assert.ok(objects.has("live.example.test/club/" + storedId));
  assert.equal((await send(actor.uid, storedId, origin)).code, 403);
  await invoke(actor.uid, {
    action: "article",
    kind: "공지",
    title: "검증 공지",
    body: "발송하지 않음",
    important: true,
    noMail: false,
  });
  assert.equal((await db.collection("outbox").get()).size, 0);
  const schedule = await invoke(actor.uid, {
    action: "article",
    kind: "일정",
    title: "모의",
    date: "2027-02-02T12:00",
    body: "검증",
    place: "시험",
  });
  const room = await invoke(actor.uid, {
    action: "meeting",
    event: schedule.articles[0].id,
    roster: 1,
  });
  await invoke(actor.uid, {
    action: "material",
    id: room.meetings[0].id,
    title: "검증",
    pdf: { id: storedId, name, scope: "관리자" },
    pages: 1,
  });
  for (const from of [live, live.replace(".web.app", ".firebaseapp.com")]) {
    assert.deepEqual(
      (await send(actor.uid, storedId, from, clubFiles)).body,
      data,
    );
  }
  assert.equal((await send("guest", storedId, live, clubFiles)).code, 403);
  const draft = await invoke(actor.uid, {
    action: "rule",
    title: "가안",
    body: "가입 확인",
    draft: true,
  });
  const idMember = "leaving-member";
  const entry = {
    action: "register",
    agree: true,
    version: draft.rule.id,
    name: "탈퇴 시험",
    year: "2019",
    major: "공학",
    part: "선수",
    status: "졸업",
  };
  await invoke(idMember, entry);
  await invoke(actor.uid, { action: "approve", id: idMember });
  await invoke(actor.uid, { action: "roles", id: idMember, roles: ["회의"] });
  assert.equal((await send(idMember, storedId, live, clubFiles)).code, 200);
  const subscriber = db.doc("subscribers/" + idMember);
  assert((await subscriber.get()).exists);
  const leave = () =>
    invoke(idMember, {
      action: "requestWithdrawal",
      confirm: true,
      id: idMember,
    });
  const countSuccess = (results) =>
    results.filter((x) => x.status === "fulfilled").length;
  assert.equal(countSuccess(await Promise.allSettled([leave(), leave()])), 1);
  assert(!(await subscriber.get()).exists);
  const blocked = await invoke(idMember, { action: "read" });
  assert(blocked.withdrawalAt && !blocked.active && !blocked.me);
  await assert.rejects(invoke(idMember, entry));
  assert.equal((await send(idMember, storedId, live, clubFiles)).code, 403);
  assert.equal((await send(idMember, "", live, clubFiles)).code, 403);
  const finish = () =>
    invoke(actor.uid, {
      action: "finishWithdrawal",
      confirm: true,
      id: idMember,
      requested: blocked.withdrawalAt,
    });
  assert.equal(countSuccess(await Promise.allSettled([finish(), finish()])), 1);
  const again = await invoke(idMember, entry);
  assert(again.active && !again.me.full && !again.me.roles.length);
  assert((await subscriber.get()).exists);
  console.log(
    "OK: concurrent withdrawal, file denial, subscription revocation and rejoin",
  );
  process.env.CLUB_PREVIEW_END = new Date(0).toISOString();
  assert.equal((await send(actor.uid, id)).code, 403);
  console.log(
    "OK: simulated file transfer, rejection, ticket consumption and expiration",
  );
} finally {
  mock.restoreAll();
  await deleteApp(getApp());
}
