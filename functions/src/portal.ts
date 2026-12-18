import type { DecodedIdToken } from "firebase-admin/auth";
import { createHash } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { ensure, Fault, type Actor, type Input } from "./model.js";
import { commit, readClub } from "./store.js";
import { findPlaces } from "./places.js";
initializeApp();
const db = getFirestore();
const region = "asia-northeast3";

export function actorFromToken(
  token: DecodedIdToken | undefined,
  preview: boolean,
): Actor {
  if (
    !token ||
    token.firebase.sign_in_provider !== "google.com" ||
    !token.email_verified ||
    !token.email
  )
    throw new HttpsError("unauthenticated", "Google 로그인이 필요합니다.");
  if (preview && !(Date.parse(process.env.CLUB_PREVIEW_END || "") > Date.now()))
    throw new HttpsError("failed-precondition", "테스트 기간이 종료됐습니다.");
  return {
    uid: token.uid,
    email: token.email,
    root: preview
      ? createHash("sha256").update(token.email.toLowerCase()).digest("hex") ===
        process.env.CLUB_PREVIEW_ADMIN_HASH
      : token.uid === process.env.CLUB_ADMIN_UID,
  };
}
export const handler = (
  preview: boolean,
  simulation?: typeof import("./rehearsal.js").rehearse,
) =>
  onCall(
    {
      region,
      maxInstances: preview ? 2 : 4,
      timeoutSeconds: 45,
      minInstances: 0,
    },
    async (req) => {
      const a = actorFromToken(req.auth?.token, preview);
      const prefix = preview ? "preview/club/" : "";
      try {
        const p = req.data as Input;
        ensure(p && typeof p.action === "string", "잘못된 요청입니다.");
        if (p.rehearsal !== undefined) {
          ensure(
            p.rehearsal === true && preview && simulation && a.root,
            "지정된 테스트 관리자만 연습할 수 있습니다.",
          );
          return await simulation(db, a, p);
        }
        if (p.action === "findPlaces") {
          ensure(!preview, "미리보기에서는 좌표를 직접 입력해 주세요.");
          return await findPlaces(await readClub(db), a, p);
        }
        const mailEnabled =
          !preview &&
          process.env.CLUB_MAIL_PROBE_ONLY !== "true" &&
          process.env.CLUB_MAIL_ENABLED === "true" &&
          !!process.env.CLUB_FROM &&
          !!process.env.CLUB_BASE_URL;
        ensure(
          mailEnabled || !["remind", "sendReminder"].includes(p.action),
          "이메일 발송 설정이 필요합니다.",
        );
        const data = await commit(
          db,
          a,
          p.action === "approve"
            ? { ...p, noMail: !mailEnabled }
            : mailEnabled
              ? p
              : { ...p, noMail: true },
          Date.now,
          prefix,
        );
        return { ...data, mailEnabled };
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
