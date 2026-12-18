import { strict as assert } from "node:assert";
import { once, EventEmitter } from "node:events";
import { mock } from "node:test";
import { getApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { getFirestore } from "firebase-admin/firestore";
import { commit } from "../lib/store.js";

if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ""))
  throw Error("Requires local emulator");
const origin = "https://club.example.test";
Object.assign(process.env, {
  GCLOUD_PROJECT: "demo-homesteal-ob",
  CLUB_PREVIEW_BUCKET: "local.example.test",
  CLUB_PREVIEW_ORIGIN: origin,
  CLUB_PREVIEW_END: new Date(Date.now() + 60000).toISOString(),
  CLUB_PREVIEW_ADMIN_HASH: "",
});
const { previewFiles } = await import("../lib/preview.js");
const db = getFirestore();
const actor = { uid: "local-root", email: "local@example.test", root: true };
const run = (action, p) =>
  commit(db, actor, { action, ...p }, Date.now, "preview/club/");

// This process uses the synthetic account registered by transaction.mjs,
// a local Firestore emulator, and memory-only substitutes for Auth and Storage.
const objects = new Map();
mock.method(getStorage(), "bucket", () => ({
  file: (path) => ({
    save: async (data) => objects.set(path, Buffer.from(data)),
    download: async () => [objects.get(path)],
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
async function send(key, id, from = origin) {
  const headers = {
    origin: from,
    authorization: key ? "Bearer " + key : "",
    "x-file-name": encodeURIComponent(name),
  };
  const req = {
    method: id ? "GET" : "POST",
    headers,
    get: (k) => headers[k.toLowerCase()],
    query: { id },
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
  await previewFiles(req, res);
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
  process.env.CLUB_PREVIEW_END = new Date(0).toISOString();
  assert.equal((await send(actor.uid, id)).code, 403);
  console.log(
    "OK: simulated file transfer, rejection, ticket consumption and expiration",
  );
} finally {
  mock.restoreAll();
  await deleteApp(getApp());
}
