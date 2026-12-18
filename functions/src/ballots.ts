import {
  type Club,
  type Input,
  type Member,
  type Ballot,
  can,
  canReadParent,
  eligible,
  find,
  num,
  str,
  ensure,
  uid,
  one,
  enqueue,
  assess,
} from "./model.js";
// A member who stops using the site after voting still counts in this round.
function electorateSize(c: Club, v: Ballot, g?: Club["meetings"][number]) {
  const ids = new Set(v.joined);
  for (const member of c.members)
    if (canReadParent(c, member, v) && eligible(member, v, g))
      ids.add(member.id);
  return ids.size;
}
const votingOptions = (v: unknown) => {
  ensure(
    Array.isArray(v) && v.length >= 2 && v.length <= 25,
    "선택지는 2~25개로 작성해 주세요.",
  );
  const choices = v.map((s) => str(s, 60));
  ensure(
    new Set(choices).size === choices.length && !choices.includes("기권"),
    "선택지 중복 또는 기권 항목을 제거해 주세요.",
  );
  return choices;
};
export function voteCommand(c: Club, m: Member, p: Input, time: number) {
  const action = p.action,
    manage = can(m, "투표");
  if (action === "newVote") {
    ensure(manage);
    const g = p.meeting ? find(c.meetings, p.meeting) : undefined;
    const parent = p.article ? find(c.articles, p.article) : undefined;
    if (parent) {
      ensure(!g && parent.kind !== "게시판" && can(m, parent.kind));
      ensure(!parent.cancelled, "취소된 일정에는 투표를 추가할 수 없습니다.");
      ensure(
        parent.all || p.electorate === "정회원",
        "글의 공개 범위 안에서 투표 대상을 선택해 주세요.",
      );
    }
    ensure(!g?.finished, "종료된 회의입니다.");
    const kind = one(p.kind, [
      "일반 안건",
      "회칙 제정",
      "단독 후보",
      "복수 후보",
      "후보 미정",
      "설문",
    ]);
    if (kind === "후보 미정") ensure(g);
    const options =
      kind === "복수 후보" || kind === "설문"
        ? votingOptions(p.options)
        : ["찬성", "반대"];
    if (p.abstain !== false) options.push("기권");
    const quorum = g ? num(p.quorum, 1, g.roster) : 1;
    const v: Ballot = {
      id: uid(),
      meeting: g?.id || "",
      ...(parent ? { article: parent.id } : {}),
      kind,
      ...(kind === "후보 미정" ? { nomination: true } : {}),
      title: str(p.title),
      options,
      author: m.id,
      created: time,
      closed: 0,
      round: 1,
      parent: "",
      electorate: g
        ? one(p.electorate, ["정회원", "현장"])
        : one(p.electorate, ["정회원", "준회원 포함"]),
      named: p.named === true,
      publicNames: p.named === true && p.publicNames === true,
      reveal: g
        ? "마감 후"
        : one(p.reveal, ["마감 후", "본인 투표 후", "실시간"]),
      quorum,
      majority: !g || p.majority !== false,
      threshold: g && p.majority === false ? num(p.threshold, 1, g.roster) : 0,
      status: g ? "준비" : "진행",
      joined: [],
      counts: options.map(() => 0),
      choices: [],
      reason: "",
      eligibleAtClose: 0,
      manual: false,
    };
    c.ballots.push(v);
    if (!g) enqueue(c, "일반 투표", v.id, p, time);
    return v.id;
  }
  const v = find(c.ballots, p.id),
    g = v.meeting ? find(c.meetings, v.meeting) : undefined;
  ensure(canReadParent(c, m, v));
  const count = () => electorateSize(c, v, g);
  if (action === "setCandidates") {
    ensure(
      manage &&
        g &&
        !g.finished &&
        v.nomination &&
        v.status === "준비" &&
        !v.parent,
      "첫 투표 시작 전에만 후보를 등록할 수 있습니다.",
    );
    ensure(
      Array.isArray(p.candidates) && p.candidates.length > 0,
      "후보를 입력해 주세요.",
    );
    const candidates = p.candidates.map((name) => str(name, 60));
    ensure(
      candidates.every((name) => !["찬성", "반대", "기권"].includes(name)),
      "후보 이름을 확인해 주세요.",
    );
    const abstain = v.options.includes("기권");
    const options =
      candidates.length === 1 ? ["찬성", "반대"] : votingOptions(candidates);
    v.kind = candidates.length === 1 ? "단독 후보" : "복수 후보";
    v.singleCandidate = candidates.length === 1 ? candidates[0] : "";
    v.options = options;
    if (abstain) v.options.push("기권");
    v.counts = v.options.map(() => 0);
    return v.id;
  }
  if (action === "configureVote") {
    ensure(
      manage && g && !g.finished && v.status === "준비",
      "투표를 시작하면 판정 기준을 변경할 수 없습니다.",
    );
    v.quorum = num(p.quorum, 1, g.roster);
    v.majority = p.majority === true;
    v.threshold = v.majority ? 0 : num(p.threshold, 1, g.roster);
    v.electorate = one(p.electorate, ["현장", "정회원"]);
    return v.id;
  }
  if (action === "cast") {
    ensure(v.status === "진행" && (!g || g.open), "현재 투표를 받지 않습니다.");
    ensure(eligible(m, v, g), "출석 또는 투표 자격을 확인해 주세요.");
    if (v.joined.includes(m.id)) return v.id;
    const index = num(p.index, 0, v.options.length - 1);
    v.joined.push(m.id);
    v.counts[index]++;
    if (v.named) v.choices.push({ uid: m.id, index });
    return v.id;
  }
  ensure(manage || (!!g && can(m, "회의")));
  if (action === "void") {
    ensure(manage && v.status !== "무효" && v.status !== "준비");
    v.reason = str(p.reason, 300);
    if (!v.closed) v.eligibleAtClose = count();
    v.status = "무효";
    v.closed = time;
  } else if (action === "redo" || action === "runoff" || action === "manual") {
    ensure(
      manage && !c.ballots.some((x) => x.parent === v.id),
      "이미 후속 투표가 있습니다.",
    );
    const manual = action === "manual",
      run = action === "runoff";
    ensure(
      manual || !g?.finished,
      "종료된 회의에서는 온라인 재투표나 결선을 준비할 수 없습니다.",
    );
    if (run) ensure(assess(v).outcome === "결선 필요");
    else ensure(v.status === "무효", "기존 투표를 먼저 무효 처리해 주세요.");
    const options = run ? votingOptions(p.options) : [...v.options];
    if (run) {
      ensure(options.every((o) => v.options.includes(o)));
      if (v.options.includes("기권")) options.push("기권");
    }
    const next: Ballot = {
      ...v,
      id: uid(),
      parent: v.id,
      author: m.id,
      round: v.round + 1,
      created: time,
      closed: 0,
      status: "준비",
      eligibleAtClose: 0,
      options,
      joined: [],
      choices: [],
      counts: options.map(() => 0),
      manual,
      reason: run ? str(p.reason, 300) : "",
      title: run ? v.title + " 결선" : v.title,
    };
    if (manual) {
      ensure(Array.isArray(p.counts) && p.counts.length === options.length);
      next.counts = p.counts.map((n) => num(n));
      next.eligibleAtClose = num(p.eligible, 1, g?.roster || 10000);
      ensure(
        next.counts.reduce((a, b) => a + b, 0) <= next.eligibleAtClose,
        "대상자보다 투표수가 많습니다.",
      );
      next.reason = str(p.reason, 300);
      next.closed = time;
      next.status = "마감";
      next.named = false;
      next.publicNames = false;
    }
    c.ballots.push(next);
    return next.id;
  } else if (action === "openVote") {
    if (v.article)
      ensure(!find(c.articles, v.article).cancelled, "취소된 일정입니다.");
    ensure(v.kind !== "후보 미정", "먼저 후보를 확정해 주세요.");
    ensure(
      v.status === "준비" && (!g || g.open),
      "회의와 투표 상태를 확인해 주세요.",
    );
    ensure(
      !g ||
        !c.ballots.some(
          (x) => x.meeting === g.id && ["진행", "정지"].includes(x.status),
        ),
      "진행 중인 안건을 먼저 마감해 주세요.",
    );
    v.status = "진행";
    if (!g) enqueue(c, "일반 투표", v.id, p, time);
  } else if (action === "pause") {
    ensure(v.status === "진행");
    v.status = "정지";
  } else if (action === "resume") {
    ensure(v.status === "정지" && (!g || g.open));
    v.status = "진행";
  } else if (action === "close") {
    ensure(["진행", "정지"].includes(v.status));
    v.eligibleAtClose = count();
    v.status = "마감";
    v.closed = time;
  } else ensure(false, "알 수 없는 작업입니다.");
  return v.id;
}
export function voteView(c: Club, m: Member, v: Ballot) {
  if (!canReadParent(c, m, v)) return [];
  const g = c.meetings.find((x) => x.id === v.meeting),
    manager = can(m, "투표") || (!!g && can(m, "회의"));
  const allowed = eligible(m, v, g),
    joined = v.joined.includes(m.id);
  if (!manager && (v.status === "준비" || !(g ? g.all || m.full : allowed)))
    return [];
  const closed = v.status === "마감" || v.status === "무효";
  const reveal =
    closed ||
    (!g && (v.reveal === "실시간" || (v.reveal === "본인 투표 후" && joined)));
  const names =
    reveal &&
    v.named &&
    m.full &&
    (can(m, "투표") || m.id === v.author || (v.publicNames && allowed));
  const { joined: members, choices, counts, author, ...base } = v;
  const total = counts.reduce((n, x) => n + x, 0);
  return [
    {
      ...base,
      manager,
      allowed,
      joined,
      total,
      possible: closed ? v.eligibleAtClose : electorateSize(c, v, g),
      result: reveal
        ? {
            counts,
            ...assess(v),
            names: names
              ? choices.map((x) => ({
                  name:
                    c.members.find(
                      (member) => member.id === x.uid && !member.withdrawalAt,
                    )?.name ?? "탈퇴 회원",
                  index: x.index,
                }))
              : [],
          }
        : null,
    },
  ];
}
