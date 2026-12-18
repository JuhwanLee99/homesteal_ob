import test from "node:test";
import assert from "node:assert/strict";
import {
  acceptsMail,
  compose,
  gmailSend,
  gmailToken,
} from "../functions/src/delivery";
import { actor, fixture } from "../scripts/fixture";
import { apply } from "../functions/src/club";

const base = "https://club.example.test";
const admin = actor("captain");
test("수신 시험과 회원 발송은 동시에 허용되지 않는다", () => {
  for (const enabled of [true, false]) {
    assert(!acceptsMail(enabled, true, undefined));
    assert(!acceptsMail(enabled, true, "회의 시작"));
    assert(acceptsMail(enabled, true, "일반 투표"));
    assert(acceptsMail(enabled, true, "공지"));
    assert(!acceptsMail(enabled, false, "공지"));
  }
  assert(acceptsMail(true, false, undefined));
  assert(!acceptsMail(false, false, undefined));
});
test("중요 공지와 일반 투표는 대상자 한 명에게만 해당 상세 링크를 보낸다", () => {
  const c = fixture(),
    now = Date.now();
  c.mail = [];
  const post = {
    action: "article",
    kind: "공지",
    title: "공지 제목",
    body: "개인 정보는 메일에 포함하지 않음",
    exclude: ["pitcher"],
  };
  apply(c, admin, post, now);
  assert.equal(c.mail.length, 0);
  apply(c, admin, { ...post, important: true, id: c.articles[0].id }, now);
  assert(!c.mail.some((j) => ["pitcher", "rookie"].includes(j.uid)));
  const job = c.mail.find((j) => j.uid === "batter")!;
  const mail = compose(c, job.id, base, now)!;
  assert.equal(mail.to, actor("batter").email);
  assert(mail.text.endsWith("/#/notice/" + c.articles[0].id));
  assert(!mail.text.includes(post.body));
  assert.equal(compose(c, job.id, base, now + 21 * 3600_000), null);
  c.articles[0].important = false;
  assert.equal(compose(c, job.id, base, now), null);
  apply(
    c,
    admin,
    {
      action: "newVote",
      title: "안건",
      kind: "일반 안건",
      electorate: "준회원 포함",
      reveal: "마감 후",
    },
    now,
  );
  const poll = c.mail.find(
    (j) => j.kind === "일반 투표" && j.uid === "rookie",
  )!;
  assert(
    compose(c, poll.id, base, now)?.text.endsWith("/#/vote/" + poll.target),
  );
  const v = c.ballots.find((v) => v.id === poll.target)!;
  v.status = "마감";
  assert.equal(compose(c, poll.id, base, now), null);
  v.status = "진행";
  c.rules.push({
    title: "개정",
    body: "내용",
    draft: false,
    id: "amended",
    time: now,
  });
  assert.equal(compose(c, poll.id, base, now), null);
});
test("분리된 수신 시험은 게시와 투표 생성 없이 최고운영자 한 명으로 제한된다", () => {
  const c = fixture(),
    time = Date.now(),
    original = structuredClone(c);
  for (const kind of ["공지", "일반 투표"]) {
    const probe = { kind, time, admin: admin.uid };
    const mail = compose(c, "check", base, time, probe)!;
    assert.equal(mail.to, admin.email);
    assert.match(mail.subject, /발송 시험/);
    assert.equal(compose(c, "check", base, time + 600001, probe), null);
    assert.equal(
      compose(c, "check", base, time, { ...probe, admin: "missing" }),
      null,
    );
    assert.equal(
      compose(c, "check", base, time, { ...probe, kind: "미납" }),
      null,
    );
  }
  assert.deepEqual(c, original);
});
test("Gmail 인증과 개별 MIME 발송 형식을 외부 통신 없이 검증한다", async (t) => {
  const from = "club@example.test",
    to = "member@example.test";
  const secret = JSON.stringify({
    email: from,
    clientId: "example",
    clientSecret: "test",
    refreshToken: "example",
  });
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push(url);
    if (url === "https://oauth2.googleapis.com/token")
      return Response.json({
        access_token: "fake",
        scope: "https://www.googleapis.com/auth/gmail.send",
      });
    assert.equal(
      url,
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    );
    const raw = Buffer.from(
      JSON.parse(String(init.body)).raw,
      "base64url",
    ).toString();
    assert(raw.includes("To: " + to + "\r\n"));
    assert(raw.includes("<" + from + ">"));
    assert(!/^(?:bcc|cc):/im.test(raw));
    assert(raw.includes(base + "/#/notice/abc"));
    return Response.json({ id: "mail" });
  });
  await assert.rejects(gmailToken(secret, to));
  const token = await gmailToken(secret, from);
  assert.equal(
    await gmailSend(
      from,
      token,
      { to, subject: "중요 공지", text: base + "/#/notice/abc" },
      "sample",
    ),
    200,
  );
  assert.equal(calls.length, 2);
});

test("정회원으로 전환될 때 본인만 한 통 받고 강등·탈퇴·과거 승인 건은 발송하지 않는다", () => {
  const c = fixture(),
    now = Date.now();
  const id = "rookie",
    approve = { action: "approve", id };
  assert.throws(() => apply(c, actor("batter"), approve));
  apply(c, admin, { action: "approve", id: "batter" }, now);
  assert.equal(c.mail.length, 0);
  apply(c, admin, approve, now);
  apply(c, admin, approve, now);
  assert.equal(c.mail.length, 1);
  const j = c.mail[0],
    msg = compose(c, j.id, base, now)!;
  assert.equal(msg.to, actor(id).email);
  assert.equal(msg.subject, "[홈스틸 OB] 정회원 승인이 완료되었습니다");
  assert(msg.text.endsWith("/#/account") && msg.html?.includes("/#/account"));
  assert(!msg.text.includes(j.target));
  apply(c, admin, { action: "demote", id }, now);
  assert.equal(compose(c, j.id, base, now), null);
  apply(c, admin, approve, now);
  assert.equal(compose(c, j.id, base, now), null);
  assert(compose(c, c.mail[1].id, base, now));
  apply(c, actor(id), { action: "requestWithdrawal", id, confirm: true }, now);
  assert.equal(compose(c, c.mail[1].id, base, now), null);
});
