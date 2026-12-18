import assert from "node:assert/strict";
import test from "node:test";
import { actor, fixture } from "../scripts/fixture";
import { apply, view } from "../functions/src/club";
import { allowedMail } from "../functions/src/model";
import { compose } from "../functions/src/delivery";
const staff = actor("captain"),
  member = actor("batter"),
  junior = actor("rookie");
const survey = {
  title: "모임 시간",
  kind: "설문",
  options: ["오전", "오후"],
  electorate: "준회원 포함",
  reveal: "마감 후",
};
const post = {
  action: "article",
  kind: "공지",
  all: true,
  important: true,
  title: "훈련 안내",
  body: "이번 모임 안내입니다.",
};
const host = "https://club.example.test";
test("중요 공지와 함께 만든 투표는 한 투표만 저장하고 이메일 수신 대상을 따로 제한한다", () => {
  const c = fixture();
  apply(c, staff, { ...post, poll: survey, mailFullOnly: true });
  const a = c.articles[0],
    v = c.ballots.at(-1)!;
  assert.equal(v.article, a.id);
  assert.equal(c.mail.length, 10);
  assert(c.mail.every((j) => j.kind === "공지" && j.uid !== junior.uid));
  assert(view(c, junior).articles.some((x) => x.id === a.id));
  assert(view(c, junior).ballots.some((x) => x.id === v.id));
  apply(c, member, { action: "cast", id: v.id, index: 1 });
  apply(c, member, { action: "cast", id: v.id, index: 0 });
  assert.equal(view(c, staff).ballots.at(-1)?.total, 1);
  assert.equal(view(c, member).ballots.at(-1)?.result, null);
  assert.throws(() => apply(c, staff, { action: "deleteArticle", id: a.id }));
  apply(c, staff, { ...post, id: a.id, all: false });
  assert(!view(c, junior).ballots.find((x) => x.id === v.id));
  assert.throws(() => apply(c, junior, { action: "cast", id: v.id, index: 0 }));
  const job = c.mail.find((j) => j.uid === member.uid)!;
  c.members.find((m) => m.id === member.uid)!.full = false;
  assert(!allowedMail(c, job));
  apply(c, staff, { action: "close", id: v.id });
  assert.deepEqual(view(c, staff).ballots.at(-1)?.result?.counts, [0, 1, 0]);
});
test("일정 투표의 원글 관리와 투표 관리 권한, 모임 취소, 연결 대상 제약을 서버가 검사한다", () => {
  const c = fixture(),
    schedule = c.articles.find((a) => a.kind === "일정")!;
  const cmd = { ...survey, action: "newVote", article: schedule.id };
  const m = c.members.find((x) => x.id === member.uid)!;
  m.roles = ["투표"];
  assert.throws(() => apply(c, member, cmd));
  m.roles = ["일정"];
  assert.throws(() => apply(c, member, cmd));
  m.roles.push("투표");
  assert.throws(() =>
    apply(c, member, {
      ...cmd,
      article: c.articles.find((a) => a.kind === "게시판")!.id,
    }),
  );
  assert.throws(() => apply(c, member, { ...cmd, meeting: c.meetings[0].id }));
  apply(c, member, cmd);
  const v = c.ballots.at(-1)!;
  assert.equal(v.article, schedule.id);
  assert.throws(() =>
    apply(c, member, { action: "article", ...schedule, cancelled: true }),
  );
  apply(c, member, { action: "close", id: v.id });
  assert.throws(
    () => apply(c, member, { action: "article", ...schedule, cancelled: true }),
    /진행 중인 회의/,
  );
  assert.equal(schedule.cancelled, false);
  const meeting = c.meetings[0];
  apply(c, staff, { action: "refreshQr", id: meeting.id });
  apply(c, staff, { action: "close", id: c.ballots[0].id });
  apply(c, staff, { action: "finish", id: meeting.id });
  apply(c, member, { action: "article", ...schedule, cancelled: true });
  assert.throws(() => apply(c, member, cmd));
});
test("수동 리마인드는 권한·확인 인원·재요청·발송 직전 참여 여부를 검증한다", () => {
  const c = fixture(),
    now = Date.now();
  apply(c, staff, { action: "newVote", ...survey, noMail: true }, now);
  const v = c.ballots.at(-1)!;
  apply(c, member, { action: "cast", id: v.id, index: 0 });
  assert(!view(c, member).reminders.length);
  const summary = view(c, staff).reminders.find((r) => r.id === v.id)!;
  assert.equal(summary.full, 9);
  assert.equal(summary.all, 10);
  const cmd = {
    action: "sendReminder",
    id: v.id,
    count: 9,
    last: 0,
    mailFullOnly: true,
    confirm: true,
  };
  assert.throws(() => apply(c, member, cmd));
  assert.throws(() => apply(c, staff, { ...cmd, confirm: false }));
  assert.throws(() => apply(c, staff, { ...cmd, count: 10 }));
  apply(c, staff, cmd, now);
  assert.equal(c.mail.length, 9);
  assert(!c.mail.some((j) => j.uid === junior.uid || j.uid === member.uid));
  assert.throws(() => apply(c, staff, cmd, now + 95000));
  assert.throws(() => apply(c, staff, { ...cmd, last: now }, now + 1200));
  const j = c.mail.find((j) => j.uid === staff.uid)!;
  assert(allowedMail(c, j));
  apply(c, staff, { action: "cast", id: v.id, index: 0 });
  assert(!allowedMail(c, j));
  apply(c, staff, { action: "close", id: v.id });
  assert(!allowedMail(c, c.mail[1]));
  assert.throws(() => apply(c, staff, { ...cmd, id: c.ballots[0].id }));
});
test("지도 좌표와 주소를 검증하고 공지 메일은 관련 일정의 위치와 안전한 링크를 담는다", () => {
  const c = fixture(),
    now = Date.now();
  const schedule = {
    action: "article",
    kind: "일정",
    title: "행사",
    body: "내용",
    date: "2028-04-05T15:00",
    place: "운동장",
    address: "가상로 10",
    point: { lat: 37, lng: 127 },
  };
  assert.throws(() =>
    apply(c, staff, { ...schedule, point: { lat: 91, lng: 0 } }),
  );
  assert.throws(() => apply(c, staff, { ...schedule, address: "" }));
  apply(c, staff, schedule);
  const a = c.articles[0];
  apply(c, staff, { ...post, title: '<img src="x">', scheduleId: a.id }, now);
  const mail = compose(c, c.mail[0].id, host, now)!;
  assert(
    mail.text.includes("가상로 10") && mail.text.includes("2028-04-05 15:00"),
  );
  assert(!mail.html!.includes("<img"));
  assert(mail.html!.includes(host + "/#/notice/" + c.articles[0].id));
  assert.throws(() => apply(c, staff, { action: "deleteArticle", id: a.id }));
  const r = view(c, staff).reminders.find((r) => r.id === a.id)!;
  apply(
    c,
    staff,
    {
      action: "sendReminder",
      id: a.id,
      count: r.all,
      last: 0,
      mailFullOnly: false,
      confirm: true,
    },
    now,
  );
  const job = c.mail.at(-1)!;
  assert.equal(job.kind, "일정");
  assert(compose(c, job.id, host, now)!.text.endsWith("/#/schedule/" + a.id));
  apply(c, staff, { ...schedule, id: a.id, cancelled: true });
  assert(!allowedMail(c, job));
});

import { findPlaces } from "../functions/src/places";
test("일정 담당자만 위치를 찾고 이전 일정 좌표를 재사용하며 우편번호가 다른 후보는 제외한다", async () => {
  const c = fixture();
  const p = { address: "가상시 예시로 123, 4층", zone: "00000" };
  let count = 0;
  const query: typeof fetch = async (url) => {
    count++;
    assert.equal(
      new URL(String(url)).searchParams.get("q"),
      "가상시 예시로 123",
    );
    const features = ["00000", "00001"].map((postcode) => ({
      properties: { name: "가상 운동장", postcode, countrycode: "KR" },
      geometry: { coordinates: [127, 37] },
    }));
    return Response.json({ features });
  };
  await assert.rejects(findPlaces(c, member, p, query));
  assert.equal(count, 0);
  const found = await findPlaces(c, staff, p, query);
  assert.equal(found.length, 1);
  assert.equal(found[0].label, "가상 운동장");
  await findPlaces(c, staff, p, query);
  assert.equal(count, 1);
  const a = c.articles.find((x) => x.kind === "일정")!;
  a.address = "가상시 예시로 123, 1층";
  a.point = { lat: 37.2, lng: 127.2 };
  assert.deepEqual((await findPlaces(c, staff, p, query))[0].point, a.point);
  assert.equal(count, 1);
});
test("일정 담당자만 두 건까지 고정하고 취소하면 고정 자리가 비워진다", () => {
  const c = fixture();
  const item = {
    action: "article",
    kind: "일정",
    title: "연습",
    date: "2028-02-29T19:00",
    place: "연습장",
    body: "일정",
    pinned: true,
  };
  assert.throws(() => apply(c, member, item));
  assert.throws(() => apply(c, staff, { ...item, date: "2027-02-29T19:00" }));
  apply(c, staff, item);
  apply(c, staff, { ...item, title: "둘째 일정" });
  const second = c.articles[0];
  assert.equal(view(c, junior).articles.filter((a) => a.pinned).length, 2);
  assert.throws(() => apply(c, staff, { ...item, title: "셋째 일정" }));
  apply(c, staff, { ...item, id: second.id, cancelled: true });
  assert(!second.pinned);
  apply(c, staff, { ...item, title: "셋째 일정" });
  assert.equal(c.articles.filter((a) => a.pinned).length, 2);
  assert.equal(c.mail.length, 0);
});
