import { createHash } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { onCall, HttpsError } from "firebase-functions/v2/https";

import { view, fileAccess } from "./club.js";
import {
  ensure,
  Fault,
  can,
  uid,
  str,
  num,
  type Actor,
  type Input,
} from "./model.js";
import { readClub, commit } from "./store.js";
initializeApp();
const db = getFirestore();
const region = "asia-northeast3";

function file(id: string, preview: boolean) {
  const bucket = preview
    ? process.env.CLUB_PREVIEW_BUCKET
    : process.env.CLUB_BUCKET;
  ensure(
    !!bucket && /^[a-f0-9-]{36}$/.test(id),
    "저장소 설정을 확인해 주세요.",
  );
  return getStorage()
    .bucket(bucket)
    .file("club/" + id);
}
async function assets(a: Actor, p: Input, prefix: string) {
  const c = await readClub(db, undefined, prefix),
    m = view(c, a);
  ensure(m.active && m.me);
  if (p.action === "download") {
    const id = fileAccess(c, a, str(p.id));
    const [url] = await file(id, !!prefix).getSignedUrl({
      action: "read",
      version: "v4",
      expires: Date.now() + 90000,
      responseType: "application/octet-stream",
      responseDisposition: "attachment",
    });
    return { url };
  }
  ensure(can(m.me, "회의") || can(m.me, "회계"));
  if (p.action === "prepare") {
    const id = uid(),
      name = str(p.name, 160),
      size = num(p.size, 1, 25 * 1024 * 1024);
    ensure(/\.(pdf|pptx?|docx?|jpe?g|png)$/i.test(name));
    const [url] = await file(id, !!prefix).getSignedUrl({
      action: "write",
      version: "v4",
      expires: Date.now() + 300000,
      contentType: "application/octet-stream",
      extensionHeaders: {
        "x-goog-if-generation-match": "0",
        "x-goog-content-length-range": "1," + size,
      },
    });
    await db
      .doc(prefix + "uploads/" + id)
      .create({ owner: a.uid, name, size, created: Date.now(), ready: false });
    return { url, id };
  }
  const id = str(p.id),
    object = file(id, !!prefix),
    ref = db.doc(prefix + "uploads/" + id),
    ticket = await ref.get();
  ensure(ticket.get("owner") === a.uid);
  const [metadata] = await object.getMetadata();
  ensure(
    Number(metadata.size) === ticket.get("size"),
    "전송된 용량이 다릅니다.",
  );
  await ref.update({ ready: true });
  return { id };
}
export const handler = (preview: boolean) =>
  onCall(
    {
      region,
      maxInstances: preview ? 2 : 4,
      timeoutSeconds: 45,
      minInstances: 0,
    },
    async (req) => {
      if (
        !req.auth ||
        req.auth.token.firebase.sign_in_provider !== "google.com" ||
        !req.auth.token.email_verified ||
        !req.auth.token.email
      )
        throw new HttpsError("unauthenticated", "Google 로그인이 필요합니다.");
      const prefix = preview ? "preview/club/" : "";
      if (
        preview &&
        !(Date.parse(process.env.CLUB_PREVIEW_END || "") > Date.now())
      )
        throw new HttpsError(
          "failed-precondition",
          "테스트 기간이 종료됐습니다.",
        );
      const a = {
        uid: req.auth.uid,
        email: req.auth.token.email,
        root: preview
          ? createHash("sha256")
              .update(req.auth.token.email.toLowerCase())
              .digest("hex") === process.env.CLUB_PREVIEW_ADMIN_HASH
          : req.auth.uid === process.env.CLUB_ADMIN_UID,
      };
      try {
        const p = req.data as Input;
        ensure(p && typeof p.action === "string", "잘못된 요청입니다.");
        if (["prepare", "uploaded", "download"].includes(p.action))
          return await assets(a, p, prefix);
        return await commit(db, a, p, Date.now, prefix);
      } catch (err) {
        if (err instanceof Fault)
          throw new HttpsError("failed-precondition", err.message);
        throw new HttpsError(
          "internal",
          "처리하지 못했습니다. 접수 상태를 다시 확인해 주세요.",
        );
      }
    },
  );
