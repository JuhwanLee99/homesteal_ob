import { empty, type Actor } from "../functions/src/model.ts";
import { apply } from "../functions/src/club.ts";
export const actor = (uid: string): Actor => ({
  uid,
  email: uid + "@example.test",
  root: uid === "captain",
});
export function fixture() {
  const c = empty(),
    root = actor("captain");
  const names = [
    "이감독",
    "김타자",
    "오투수",
    "박포수",
    "한코치",
    "유유격",
    "전좌익",
    "배중견",
    "강주자",
    "나마무리",
    "최신입",
  ];
  const ids = [
    "captain",
    "batter",
    "pitcher",
    "c3",
    "c4",
    "c5",
    "c6",
    "c7",
    "c8",
    "c9",
    "rookie",
  ];
  c.rules.push({
    id: "draft",
    time: Date.now(),
    title: "홈스틸 OB 회칙안 · 연습용",
    draft: true,
    body: "제1조 목적\n회원 간 친목과 홈스틸의 발전을 도모합니다.\n\n제2조 가입\n졸업생과 졸업 예정자는 가입 후 회원 관리자의 승인을 받습니다.\n\n이 예시는 모의 운영용입니다.",
  });
  for (const [i, id] of ids.entries()) {
    apply(c, actor(id), {
      action: "register",
      name: names[i],
      year: String(2010 + i),
      part: i === 4 ? "매니저" : "선수",
      major: "공학부",
      status: "졸업",
      agree: true,
      version: "draft",
    });
    const m = c.members[i];
    m.full = i < 10;
    m.founder = m.full;
  }
  const run = (action: string, data = {}) =>
    apply(c, root, { action, ...data, noMail: true });
  run("article", {
    kind: "일정",
    date: "2027-04-10T15:00",
    title: "홈스틸 OB 창립총회",
    body: "총회 개회 및 회칙 제정, 임원 선거",
    place: "중앙대학교 · 모의 회의실",
  });
  run("meeting", {
    event: c.articles[0].id,
    roster: 10,
    all: true,
    foundersOnly: true,
  });
  const g = c.meetings[0];
  run("start", { id: g.id });
  g.attendance = ids.slice(0, 8);
  run("newVote", {
    title: "제1호 · 회칙 제정의 건",
    meeting: g.id,
    kind: "회칙 제정",
    quorum: 6,
    threshold: 7,
    majority: false,
    electorate: "현장",
  });
  const v = c.ballots[0];
  run("openVote", { id: v.id });
  ids
    .slice(2, 7)
    .forEach((id, i) =>
      apply(c, actor(id), { action: "cast", id: v.id, index: i === 4 ? 2 : 0 }),
    );
  run("article", {
    kind: "공지",
    all: true,
    important: true,
    title: "창립총회 참여 안내",
    body: "회의실에서 출석을 확인하고 안건별로 표결해 주세요.",
  });
  run("article", {
    kind: "게시판",
    title: "선후배 여러분, 반갑습니다!",
    body: "오랜만에 한자리에 모이게 되었습니다.",
  });
  run("bill", {
    members: ids.slice(0, 10),
    title: "연말 모임",
    category: "행사비",
    amount: 30000,
    date: "2027-04-10",
  });
  return c;
}
