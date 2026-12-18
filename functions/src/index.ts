import { getFirestore } from "firebase-admin/firestore";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { defineSecret } from "firebase-functions/params";
import { allowedMail } from "./model.js";
import { readClub } from "./store.js";
import { handler } from "./portal.js";
const db = getFirestore();
const region = "asia-northeast3";
const secret = defineSecret("RESEND_API_KEY");
export const portal = handler(false);

const routes = {
  공지: "notice",
  "회의 시작": "meet",
  "일반 투표": "vote",
  미납: "fees",
};
export const sendClubMail = onDocumentCreated(
  {
    region,
    document: "outbox/{job}",
    maxInstances: 2,
    secrets: [secret],
    retry: true,
  },
  async (e) => {
    if (!e.data) return;
    const ref = e.data.ref;
    const state = await ref.get();
    if (state.get("status") !== "대기") return;
    const c = await readClub(db),
      j = c.mail.find((x) => x.id === e.params.job);
    if (!j || !allowedMail(c, j) || Date.now() - j.created > 20 * 3600000) {
      await ref.update({ status: "제외" });
      return;
    }
    const address = c.members.find((x) => x.id === j.uid)?.email;
    const { CLUB_BASE_URL: base, CLUB_FROM: from } = process.env;
    if (!address || !base?.startsWith("https://") || !from || !secret.value()) {
      await ref.update({ status: "설정 확인" });
      return;
    }
    const link =
      base.replace(/\/$/, "") +
      "/#/" +
      routes[j.kind] +
      "/" +
      encodeURIComponent(j.target);
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + secret.value(),
        "Content-Type": "application/json",
        "Idempotency-Key": j.id,
      },
      body: JSON.stringify({
        from,
        to: [address],
        subject: "[홈스틸 OB] " + j.kind + " 안내",
        text:
          "홈스틸 OB " +
          j.kind +
          " 안내입니다. 가입한 Google 계정으로 확인해 주세요.\n" +
          link,
      }),
    });
    if (r.status === 429 || r.status >= 500) throw Error("메일 일시 오류");
    await ref.update({ status: r.ok ? "발송" : "발송 실패", code: r.status });
  },
);
