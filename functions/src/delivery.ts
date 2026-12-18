import nodemailer from "nodemailer";
import {
  type Firestore,
  type DocumentReference,
} from "firebase-admin/firestore";
import { allowedMail, empty, type Club } from "./model.js";
import { apply } from "./club.js";
import { readClub } from "./store.js";

const routes = {
  공지: "notice",
  "회의 시작": "meet",
  "일반 투표": "vote",
  미납: "fees",
};
const sendScope = "https://www.googleapis.com/auth/gmail.send";
const address = /^[^\s<>@,;:"]+@[^\s<>@,;:"]+\.[^\s<>@,;:"]+$/;
export type Envelope = { to: string; subject: string; text: string };
export function acceptsMail(
  enabled: boolean,
  probeOnly: boolean,
  probe: unknown,
) {
  return probeOnly
    ? probe === "공지" || probe === "일반 투표"
    : enabled && probe === undefined;
}
export function compose(
  club: Club,
  id: string,
  origin: string,
  now: number,
  probe?: { kind: unknown; admin: string; time: number },
): Envelope | null {
  let c = club;
  if (probe) {
    // Server-created checks use a separate in-memory copy with a single
    // recipient. No test post, ballot or notification reaches the club.
    const m = club.members.find((x) => x.id === probe.admin);
    if (
      !m?.full ||
      m.withdrawalAt ||
      !Number.isSafeInteger(probe.time) ||
      now - probe.time > 600_000 ||
      probe.time > now ||
      (probe.kind !== "공지" && probe.kind !== "일반 투표")
    )
      return null;
    c = empty();
    c.members = [structuredClone(m)];
    c.rules = club.rules;
    const a = { uid: m.id, email: m.email, root: true };
    apply(
      c,
      a,
      probe.kind === "공지"
        ? {
            action: "article",
            kind: "공지",
            title: "중요 공지 발송 확인",
            body: "수신 확인용",
            important: true,
          }
        : {
            action: "newVote",
            kind: "일반 안건",
            title: "일반 투표 발송 확인",
            electorate: "정회원",
            reveal: "마감 후",
          },
      probe.time,
    );
    if (c.mail.length !== 1 || c.mail[0].uid !== m.id) return null;
    id = c.mail[0].id;
  }
  const j = c.mail.find((x) => x.id === id);
  if (
    !j ||
    !allowedMail(c, j) ||
    now - j.created > 20 * 3600_000 ||
    j.created > now
  )
    return null;
  const m = c.members.find((x) => x.id === j.uid);
  if (!m || !address.test(m.email)) return null;
  const kind = j.kind === "공지" ? "중요 공지" : j.kind;
  const title = (
    j.kind === "공지"
      ? c.articles
      : j.kind === "일반 투표"
        ? c.ballots
        : j.kind === "회의 시작"
          ? c.meetings
          : c.fees
  )
    .find((x) => x.id === j.target)
    ?.title.replace(/[\r\n]+/g, " ")
    .trim();
  const link =
    origin +
    "/#/" +
    routes[j.kind] +
    (probe ? "" : "/" + encodeURIComponent(j.target));
  return {
    to: m.email,
    subject: "[홈스틸 OB] " + (probe ? "[발송 시험] " + kind : kind + " 안내"),
    text: [
      probe
        ? "최고운영자에게만 보내는 수신 확인 메일입니다. 실제 공지나 투표는 등록되지 않았습니다."
        : "홈스틸 OB " + kind + " 안내입니다.",
      title,
      "",
      "가입한 Google 계정으로 아래 링크를 열어 주세요.",
      link,
    ].join("\n"),
  };
}

export async function gmailToken(secret: string, from: string) {
  const keys = JSON.parse(secret);
  if (
    !address.test(from) ||
    keys.email !== from ||
    !keys.clientId ||
    !keys.clientSecret ||
    !keys.refreshToken
  )
    throw Error("발신 계정 확인");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      client_id: keys.clientId,
      client_secret: keys.clientSecret,
      refresh_token: keys.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw Error("Google 인증 실패");
  const token = (await res.json()) as { access_token?: string; scope?: string };
  if (!token.access_token || !token.scope?.split(" ").includes(sendScope))
    throw Error("발송 권한 확인");
  return token.access_token;
}
export async function gmailSend(
  from: string,
  token: string,
  mail: Envelope,
  id: string,
) {
  const transport = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: "windows",
  });
  const result = await transport.sendMail({
    ...mail,
    from: { name: "홈스틸 OB", address: from },
    messageId: "<" + id + "@" + from.split("@")[1] + ">",
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  if (!Buffer.isBuffer(result.message)) throw Error("메일 형식 확인");
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        raw: result.message.toString("base64url"),
      }),
    },
  );
  return res.status;
}
export async function deliver(
  db: Firestore,
  ref: DocumentReference,
  origin: string,
  admin: string,
  connect: () => Promise<(mail: Envelope, id: string) => Promise<number>>,
  expectedProbe?: unknown,
) {
  if ((await ref.get()).get("status") !== "대기") return;
  let send;
  try {
    if (new URL(origin).origin !== origin || !origin.startsWith("https://"))
      throw Error();
    send = await connect();
  } catch {
    await db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).get("status") === "대기")
        tx.update(ref, { status: "설정 확인" });
    });
    return;
  }
  // Gmail lacks an idempotency key. Claim exactly once before the network
  // call. An ambiguous timeout needs reconciliation, never a blind re-send.
  const envelope = await db.runTransaction(async (tx) => {
    const row = await tx.get(ref);
    if (row.get("status") !== "대기") return null;
    const c = await readClub(db, tx);
    const probe = row.get("probe");
    if (probe !== expectedProbe) return null;
    const mail = compose(
      c,
      ref.id,
      origin,
      Date.now(),
      probe === undefined
        ? undefined
        : { kind: probe, time: row.get("time"), admin },
    );
    tx.update(ref, {
      status: mail ? "발송 중" : "제외",
      checkedAt: Date.now(),
    });
    return mail;
  });
  if (!envelope) return;
  let code: number;
  try {
    code = await send(envelope, ref.id);
  } catch {
    await ref.update({ status: "확인 필요" });
    return;
  }
  await ref.update({
    status: code >= 200 && code < 300 ? "발송" : "발송 실패",
    code,
  });
}
