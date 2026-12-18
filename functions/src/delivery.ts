import nodemailer from "nodemailer";
import {
  type Firestore,
  type DocumentReference,
} from "firebase-admin/firestore";
import { allowedMail, empty, type Club } from "./model.js";
import { apply } from "./club.js";
import { readClub } from "./store.js";

const routes = {
  "정회원 승인": "account",
  공지: "notice",
  일정: "schedule",
  "회의 시작": "meet",
  "일반 투표": "vote",
  미납: "fees",
};
const sendScope = "https://www.googleapis.com/auth/gmail.send";
const address = /^[^\s<>@,;:"]+@[^\s<>@,;:"]+\.[^\s<>@,;:"]+$/;
export type Envelope = {
  to: string;
  subject: string;
  html?: string;
  text: string;
};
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
  const post = c.articles.find((x) => x.id === j.target);
  const event =
    post?.kind === "일정"
      ? post
      : c.articles.find((x) => x.id === post?.scheduleId && x.kind === "일정");
  const meeting = c.meetings.find((x) => x.id === j.target);
  const approved = j.kind === "정회원 승인";
  const title = approved
    ? "정회원 승인이 완료되었습니다"
    : (
        post ||
        meeting ||
        c.ballots.find((x) => x.id === j.target) ||
        c.fees.find((x) => x.id === j.target)
      )?.title
        .replace(/[\r\n]+/g, " ")
        .trim() || j.kind;
  const kind = post?.important ? "중요 공지" : j.kind;
  const link =
    origin +
    "/#/" +
    routes[j.kind] +
    (probe || approved ? "" : "/" + encodeURIComponent(j.target));
  const [note, action] = {
    "정회원 승인": [
      "홈스틸 OB 정회원이 되신 것을 환영합니다. 이제 회원 명단과 게시판을 이용하고, 참여 자격에 맞는 회의와 투표에 함께하실 수 있습니다.",
      "내 회원 정보 확인하기",
    ],
    공지: [
      j.reminder
        ? "아래 공지에서 준비 사항을 다시 확인해 주세요."
        : "새로운 중요 공지가 올라왔습니다. 자세한 안내는 공지에서 확인해 주세요.",
      "공지 확인하기",
    ],
    일정: [
      "모임 일시와 장소를 다시 안내드립니다. 출발 전에 일정과 위치를 확인해 주세요.",
      "일정과 위치 보기",
    ],
    "일반 투표": [
      j.reminder
        ? "아직 투표에 참여하지 않으셨습니다. 마감 전에 의견을 들려주세요."
        : "새 투표가 시작됐습니다. 안건과 선택지를 확인하고 의견을 들려주세요.",
      "투표 참여하기",
    ],
    "회의 시작": [
      "회의가 시작됐습니다. 회의실에서 출석을 확인하고 발표자료와 안건을 열어 보세요.",
      "회의실 입장하기",
    ],
    미납: [
      "회비 납부 내역을 확인해 주세요. 이미 입금하셨다면 입금 확인을 요청하실 수 있습니다.",
      "내 회비 확인하기",
    ],
  }[j.kind];
  const intro = probe
    ? "최고운영자에게만 보내는 수신 확인 메일입니다. 실제 공지나 투표는 등록되지 않았습니다."
    : note;
  const when = event || meeting;
  const lines = when
    ? [
        event?.cancelled
          ? "일정 취소"
          : when.date.replace("T", " ") + " (한국시간)",
        when.place,
        event?.address,
      ].filter((s): s is string => !!s)
    : [];
  const subject =
    "[홈스틸 OB] " +
    (approved
      ? title
      : probe
        ? "[발송 시험] " + kind
        : (j.reminder ? "다시 안내드립니다 · " : kind + " · ") + title);
  const guide = "홈스틸 OB에 가입한 Google 계정으로 로그인해 주세요.";
  const footer = "홈스틸 OB 운영진 드림";
  const escape = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  return {
    to: m.email,
    subject,
    text: [
      "안녕하세요. 홈스틸 OB 운영진입니다.",
      "",
      title,
      ...lines,
      intro,
      "",
      guide,
      footer,
      "",
      action,
      link,
    ].join("\n"),
    html: `<div lang="ko" style="max-width:540px;margin:auto;padding:26px;font:16px/1.7 sans-serif;color:#2e2226;background:#fffcf7;border-top:5px solid #661c32">
      <strong style="color:#661c32">HOMESTEAL OB　·　${escape(kind)}${j.reminder ? " 재안내" : ""}</strong>
      <h1 style="font-size:22px;line-height:1.4;word-break:keep-all">${escape(title)}</h1>
      <p>안녕하세요. 홈스틸 OB 운영진입니다.<br>${escape(intro)}</p>
      ${lines.length ? `<p style="padding:14px;background:#f7efe4">${lines.map(escape).join("<br>")}</p>` : ""}
      <a href="${escape(link)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#661c32;color:#fff;text-decoration:none">${action}</a>
      <p style="font-size:14px;color:#65555a">${guide}</p><p>${footer}</p></div>`,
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
