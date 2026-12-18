import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, view, fileAccess, validateUpload } from "../functions/src/club";
import { fixture, actor } from "../scripts/fixture";
import { allowedMail, assess, uid } from "../functions/src/model";
const admin = actor("captain"),
  player = actor("batter"),
  rookie = actor("rookie");
test("본인 요청 직후 명단·파일·동의·재가입·메일·운영 권한을 모두 차단한다", () => {
  const c = fixture(),
    id = player.uid;
  const request = { action: "requestWithdrawal", confirm: true, id };
  assert.throws(() => apply(c, admin, { ...request, id: admin.uid }));
  assert.throws(() => apply(c, rookie, request));
  assert.throws(() => apply(c, player, { ...request, confirm: false }));
  apply(c, admin, { action: "roles", id, roles: ["회의", "회원"] });
  const pdf = { id: uid(), name: "자료.pdf", scope: "준회원" };
  apply(c, admin, {
    action: "material",
    id: c.meetings[0].id,
    title: "자료",
    pdf,
    pages: 1,
  });
  assert.equal(fileAccess(c, player, pdf.id), pdf.id);
  apply(c, admin, {
    action: "article",
    kind: "공지",
    title: "점검",
    body: "가상 알림",
    important: true,
  });
  const message = c.mail.find((x) => x.uid === id)!;
  assert(allowedMail(c, message));
  apply(c, player, request, 1234);
  assert(!allowedMail(c, message));
  const result = view(c, player);
  assert(
    !result.me &&
      !result.active &&
      !result.rule &&
      result.withdrawalAt === 1234,
  );
  for (const rows of [
    result.meetings,
    result.articles,
    result.ledger,
    result.members,
    result.rules,
    result.ballots,
    result.fees,
    result.contacts,
    result.withdrawals,
    result.history,
  ])
    assert.equal(rows.length, 0);
  assert.throws(() => fileAccess(c, player, pdf.id));
  assert.throws(() => validateUpload(c, player, "자료.pdf", 1024));
  for (const action of [
    "consent",
    "profile",
    "register",
    "approve",
    "requestWithdrawal",
    "cast",
    "attend",
  ])
    assert.throws(() =>
      apply(c, player, {
        action,
        id,
        confirm: true,
        version: "draft",
        agree: true,
      }),
    );
  assert.throws(() => apply(c, admin, { action: "approve", id }));
  assert(!view(c, admin).contacts.some((x) => x.id === id));
  assert.equal(view(c, admin).withdrawals.length, 1);
  assert(!view(c, actor("pitcher")).members.some((x) => x.id === id));
  assert.equal(view(c, actor("pitcher")).withdrawals.length, 0);
});
test("최종 처리는 투표 마감과 정산 후 한 번만 반영하고 재가입 시 과거 권한과 표를 연결하지 않는다", () => {
  const c = fixture(),
    id = player.uid;
  apply(c, admin, {
    action: "newVote",
    kind: "일반 안건",
    title: "모의",
    reveal: "마감 후",
    electorate: "정회원",
    named: true,
  });
  const v = c.ballots.at(-1)!;
  apply(c, player, { action: "cast", id: v.id, index: 0 });
  const original = view(c, admin).ballots.at(-1)!.possible;
  apply(c, player, { action: "requestWithdrawal", confirm: true, id }, 5678);
  const done = {
    action: "finishWithdrawal",
    id,
    requested: 5678,
    confirm: true,
  };
  assert.equal(view(c, admin).ballots.at(-1)!.possible, original);
  assert.throws(() => apply(c, admin, done), /투표/);
  apply(c, admin, { action: "close", id: v.id });
  assert.throws(() => apply(c, admin, done), /회비/);
  const fee = c.fees.find((x) => x.member === id)!;
  apply(c, admin, { action: "request", id: fee.id, memo: "입금 자료" });
  assert.throws(() => apply(c, admin, done), /회비/);
  apply(c, admin, { action: "paid", id: fee.id });
  assert.throws(() => apply(c, actor("pitcher"), done));
  assert.throws(() => apply(c, admin, { ...done, requested: 2222 }));
  assert.throws(() => apply(c, admin, { ...done, confirm: false }));
  apply(c, admin, done);
  assert.throws(() => apply(c, admin, done));
  assert(!JSON.stringify(c).includes('"batter"'));
  assert.equal(fee.memo, "");
  assert.equal(c.ledger.filter((x) => x.fee === fee.id).length, 1);
  assert.equal(
    view(c, admin).ballots.at(-1)?.result?.names[0].name,
    "탈퇴 회원",
  );
  apply(c, player, {
    action: "register",
    name: "새회원",
    year: "2020",
    major: "공학부",
    status: "졸업",
    part: "선수",
    agree: true,
    version: "draft",
  });
  const back = view(c, player);
  assert(
    !back.me?.full &&
      !back.me?.founder &&
      !back.withdrawalAt &&
      !back.me?.roles.length,
  );
  assert(!v.joined.includes(id));
  assert.equal(v.counts[0], 1);
});
test("준회원·비회원이 명단, 회비와 게시판에 접근하거나 승급할 수 없다", () => {
  const c = fixture();
  for (const a of [rookie, actor("newbie")]) {
    const u = view(c, a);
    assert.equal(u.members.length + u.fees.length, 0);
    assert(!u.articles.some((x) => x.kind === "게시판"));
    assert.throws(() => apply(c, a, { action: "approve", id: a.uid }));
    assert.throws(() =>
      apply(c, a, { action: "cast", id: c.ballots[0].id, index: 0 }),
    );
  }
  apply(c, admin, { action: "approve", id: rookie.uid });
  assert(view(c, rookie).members.length);
  assert.deepEqual(view(c, rookie).me?.roles, []);
});
test("관리자도 QR을 검증하고 수동 출석은 대상 지정과 권한이 필요하다", () => {
  const c = fixture(),
    g = c.meetings[0];
  const q = { action: "attend", id: g.id, qr: g.qr };
  assert.throws(() => apply(c, admin, q, g.expires), /QR/);
  assert.throws(() => apply(c, admin, { ...q, qr: "other" }), /QR/);
  assert.throws(() => apply(c, admin, { ...q, member: "c8" }));
  assert.throws(() => apply(c, player, { ...q, member: "c8" }));
  const manual = { action: "attend", id: g.id, member: "c8" };
  assert.throws(() => apply(c, player, manual));
  apply(c, admin, manual, g.expires);
  assert(g.attendance.includes("c8"));
});
test("QR 중복 출석, 늦은 출석, 무기명, 회칙 제정 기준, 마감 후 제출", () => {
  const c = fixture(),
    g = c.meetings[0],
    v = c.ballots[0],
    late = actor("c8"),
    vote = { action: "cast", id: v.id, index: 0 };
  assert.throws(() => apply(c, late, vote));
  const q = { action: "attend", id: g.id, qr: g.qr };
  assert.throws(() => apply(c, late, q, g.expires));
  apply(c, late, q);
  apply(c, late, q);
  assert.equal(g.attendance.length, 9);
  apply(c, late, vote);
  apply(c, late, { ...vote, index: 1 });
  assert.equal(v.joined.length, 6);
  assert.deepEqual(v.choices, []);
  assert.equal(view(c, admin).ballots[0].result, null);
  apply(c, player, vote);
  apply(c, admin, vote);
  apply(c, admin, { action: "close", id: v.id });
  assert.equal(assess(v).outcome, "가결");
  assert.throws(() => apply(c, late, vote));
});
test("일반 투표의 공개 기준과 기명 선택을 준회원에 대해 분리한다", () => {
  const c = fixture();
  for (const reveal of ["실시간", "마감 후", "본인 투표 후"]) {
    apply(c, admin, {
      action: "newVote",
      title: "일정",
      kind: "설문",
      options: ["토", "일"],
      named: true,
      publicNames: true,
      reveal,
      electorate: "준회원 포함",
    });
    const v = c.ballots.at(-1)!,
      get = () => view(c, rookie).ballots.at(-1)!;
    assert.equal(!!get().result, reveal === "실시간");
    apply(c, rookie, { action: "cast", id: v.id, index: 1 });
    assert.equal(!!get().result, reveal !== "마감 후");
    apply(c, admin, { action: "close", id: v.id });
    assert.deepEqual(get().result?.names, []);
    assert.equal(view(c, player).ballots.at(-1)?.result?.names.length, 1);
  }
});
test("정지, 재개, 무효 및 현장 결과를 독립 보존한다", () => {
  const c = fixture(),
    v = c.ballots[0],
    id = v.id;
  apply(c, admin, { action: "pause", id });
  assert.throws(() => apply(c, player, { action: "cast", id, index: 1 }));
  apply(c, admin, { action: "resume", id });
  apply(c, admin, { action: "void", id, reason: "장애" });
  apply(c, admin, {
    action: "manual",
    id,
    counts: [6, 1, 1],
    eligible: 8,
    reason: "거수",
  });
  assert.equal(assess(v).outcome, "무효");
  assert.equal(assess(c.ballots[1]).outcome, "부결");
  assert.equal(v.joined.length, 5);
});
test("동률 후보를 누락하지 않고 관리자가 결선 후보를 선택한다", () => {
  const c = fixture();
  apply(c, admin, {
    action: "newVote",
    kind: "복수 후보",
    title: "회장",
    options: ["가", "나", "다"],
    reveal: "마감 후",
    electorate: "정회원",
  });
  const v = c.ballots[1];
  v.counts = [4, 2, 2, 0];
  apply(c, admin, { action: "close", id: v.id });
  assert.deepEqual(assess(v).recommended, ["가", "나", "다"]);
  apply(c, admin, {
    action: "runoff",
    id: v.id,
    options: ["가", "다"],
    reason: "현장 합의",
  });
  assert.deepEqual(c.ballots[2].counts, [0, 0, 0]);
});
test("회원 담당자의 본인 창립 지정과 회계 담당자의 본인 면제는 허용하되 본인 입금 승인은 차단한다", () => {
  const c = fixture(),
    id = player.uid;
  const founder = { action: "founder", id, founder: false };
  const fee = c.fees.find((f) => f.member === id)!;
  const exempt = { action: "exempt", id: fee.id, reason: "모의 면제" };
  apply(c, admin, { action: "roles", id, roles: ["회원"] });
  apply(c, player, founder);
  apply(c, player, { ...founder, founder: true });
  assert.equal(view(c, player).me?.founder, true);
  assert.throws(() => apply(c, player, exempt));
  apply(c, admin, { action: "roles", id, roles: ["회계"] });
  assert.throws(() => apply(c, player, founder));
  apply(c, player, { action: "request", id: fee.id, memo: "모의 입금" });
  assert.throws(() => apply(c, player, { action: "paid", id: fee.id }), /본인/);
  apply(c, player, exempt);
  assert.equal(fee.state, "면제");
  assert.equal(c.ledger.length, 0);
});
test("창립회원 지정과 해제를 중복 요청해도 자격은 한 번만 바뀐다", () => {
  const c = fixture(),
    id = admin.uid;
  const request = { action: "founder", id };
  assert.throws(() => apply(c, admin, request));
  assert.throws(() => apply(c, player, { ...request, founder: false }));
  const n = c.history.length;
  for (const founder of [false, false, true, true]) {
    apply(c, admin, { ...request, founder });
    assert.equal(view(c, admin).me?.founder, founder);
  }
  assert.equal(c.history.length, n + 2);
  assert.throws(
    () =>
      apply(c, admin, {
        action: "founder",
        id: c.ballots[0].joined[0],
        founder: false,
      }),
    /참여 중/,
  );
});
test("종료된 회의의 온라인 후속 투표는 차단하고 현장 기록은 허용한다", () => {
  const c = fixture(),
    v = c.ballots[0],
    id = v.id;
  apply(c, admin, { action: "close", id });
  apply(c, admin, { action: "finish", id: v.meeting });
  apply(c, admin, { action: "void", id, reason: "표결 정정" });
  for (const action of ["runoff", "redo"]) {
    assert.throws(() => apply(c, admin, { action, id }), /종료된 회의/);
  }
  assert.equal(c.ballots.length, 1);
  apply(c, admin, {
    action: "manual",
    id,
    counts: [7, 1, 0],
    eligible: 8,
    reason: "거수",
  });
  assert.equal(c.ballots[1].status, "마감");
  assert.equal(c.ballots[1].parent, id);
});
test("단독 후보의 고정 찬성 기준과 과반을 구분한다", () => {
  const b = fixture().ballots[0];
  b.kind = "단독 후보";
  b.status = "마감";
  b.counts = [6, 4, 0];
  assert.equal(assess(b).outcome, "찬성 기준 미달");
  b.majority = true;
  assert.equal(assess(b).outcome, "당선");
  b.counts = [5, 5, 0];
  assert.equal(assess(b).outcome, "과반 미달");
});
test("장부 재시도는 막고 새 거래는 같은 항목과 금액으로도 등록한다", () => {
  const c = fixture(),
    entry = {
      action: "entry",
      date: "2026-05-05",
      amount: 10000,
      title: "대관",
      expense: true,
    };
  const first = { ...entry, requestId: uid() };
  assert.throws(() => apply(c, admin, entry));
  assert.throws(() => apply(c, player, first));
  apply(c, admin, first);
  assert.throws(() => apply(c, admin, first), /이미 등록/);
  assert.equal(c.ledger.length, 1);
  assert(!("requestId" in view(c, player).ledger[0]));
  apply(c, admin, { ...entry, requestId: uid() });
  assert.equal(c.ledger.length, 2);
});
test("회계 중복 승인과 비공개 증빙", () => {
  const c = fixture(),
    id = c.fees[1].id,
    receipt = { id: uid(), name: "증빙.pdf" };
  apply(c, admin, {
    action: "entry",
    requestId: uid(),
    opening: true,
    date: "2026-05-01",
    amount: 100000,
  });
  apply(c, player, { action: "request", id, memo: "이체" });
  apply(c, admin, { action: "paid", id });
  assert.throws(() => apply(c, admin, { action: "paid", id }));
  apply(c, admin, {
    action: "entry",
    requestId: uid(),
    date: "2026-05-05",
    amount: 10000,
    title: "대관",
    expense: true,
    receipt,
  });
  assert.equal(
    c.ledger.reduce((a, b) => a + b.amount, 0),
    120000,
  );
  assert.throws(() => fileAccess(c, player, receipt.id));
  assert.equal(view(c, player).fees.length, 1);
});
test("메일 제외 대상과 발송 직전의 권한 변경을 반영한다", () => {
  const c = fixture();
  apply(c, admin, {
    action: "article",
    kind: "공지",
    important: true,
    title: "공지",
    body: "본문",
    exclude: ["batter"],
  });
  assert.equal(c.mail.length, 9);
  assert(!c.mail.some((j) => j.uid === "batter"));
  const job = c.mail.find((j) => j.uid === "pitcher")!;
  c.members[2].full = false;
  assert(!allowedMail(c, job));
});
test("확정본 동의와 자료별 권한", () => {
  const c = fixture(),
    g = c.meetings[0],
    original = { id: uid(), name: "원본.pptx", scope: "관리자" },
    pdf = { id: uid(), name: "발표.pdf", scope: "준회원" };
  apply(c, admin, {
    action: "material",
    id: g.id,
    original,
    pdf,
    pages: 12,
    title: "안건",
  });
  assert.equal(fileAccess(c, rookie, pdf.id), pdf.id);
  assert.throws(() => fileAccess(c, player, original.id));
  apply(c, admin, { action: "rule", title: "확정본", body: "본문" });
  assert.equal(view(c, player).active, false);
  apply(c, player, { action: "consent", version: c.rules.at(-1)!.id });
  assert(view(c, player).active);
});
test("안건별 기준은 개시 전까지만 수정하고 출석과 재적 수를 구분한다", () => {
  const c = fixture(),
    g = c.meetings[0];
  apply(c, admin, { action: "close", id: c.ballots[0].id });
  apply(c, admin, {
    action: "newVote",
    title: "조정",
    kind: "일반 안건",
    meeting: g.id,
    quorum: 6,
    electorate: "현장",
  });
  const v = c.ballots.at(-1)!;
  const change = {
    action: "configureVote",
    id: v.id,
    quorum: 6,
    electorate: "정회원",
    majority: false,
    threshold: 7,
  };
  apply(c, admin, change);
  apply(c, admin, { action: "openVote", id: v.id });
  assert.equal(view(c, player).ballots.at(-1)?.possible, 10);
  assert.throws(() => apply(c, admin, change));
  for (const m of c.members.slice(0, 5))
    apply(c, actor(m.id), { action: "cast", id: v.id, index: 0 });
  apply(c, admin, { action: "close", id: v.id });
  assert.equal(assess(v).outcome, "정족수 미달");
});
test("권한 회수는 새 원본·PDF 조회와 회의 진행을 막는다", () => {
  const c = fixture(),
    g = c.meetings[0],
    pdf = { id: uid(), name: "발표.pdf", scope: "준회원" };
  apply(c, admin, {
    action: "material",
    id: g.id,
    pdf,
    pages: 2,
    title: "회의",
  });
  apply(c, admin, { action: "roles", id: player.uid, roles: ["회의"] });
  apply(c, player, {
    action: "sharing",
    id: g.id,
    file: g.current,
    pdfScope: "관리자",
  });
  assert.throws(() => fileAccess(c, rookie, pdf.id));
  assert.equal(fileAccess(c, player, pdf.id), pdf.id);
  apply(c, admin, { action: "roles", id: player.uid, roles: [] });
  assert.throws(() => fileAccess(c, player, pdf.id));
  assert.throws(() =>
    apply(c, player, { action: "present", id: g.id, file: g.current, page: 2 }),
  );
});
test("회의 시작은 한 번, 안건 개시와 QR 갱신은 추가 메일 없음", () => {
  const c = fixture(),
    g = c.meetings[0];
  g.open = false;
  apply(c, admin, { action: "start", id: g.id, exclude: ["rookie"] });
  assert.equal(c.mail.length, 10);
  assert.throws(() => apply(c, admin, { action: "start", id: g.id }));
  apply(c, admin, { action: "refreshQr", id: g.id });
  apply(c, admin, { action: "close", id: c.ballots[0].id });
  apply(c, admin, {
    action: "newVote",
    kind: "일반 안건",
    meeting: g.id,
    quorum: 6,
    electorate: "현장",
    title: "두 번째 안건",
  });
  apply(c, admin, { action: "openVote", id: c.ballots.at(-1)!.id });
  assert.equal(c.mail.length, 10);
});

test("회의·회계 권한이 있는 회원만 허용된 형식과 용량으로 파일을 전송한다", () => {
  const c = fixture();
  const check = (person: typeof admin, name = "발표 자료.pdf", size = 1024) =>
    validateUpload(c, person, name, size);
  assert.throws(() => check(player));
  assert.throws(() => check(rookie));
  assert.throws(() => check(admin, "자료.pdf.exe"));
  assert.throws(() => check(admin, "자료.pdf", 0));
  assert.throws(() => check(admin, "자료.doc", 25 * 1024 * 1024 + 1));
  assert.equal(check(admin, "발표.PPTX", 25 * 1024 * 1024).name, "발표.PPTX");
  apply(c, admin, { action: "roles", id: player.uid, roles: ["회의"] });
  assert.equal(check(player).size, 1024);
  apply(c, admin, { action: "roles", id: player.uid, roles: [] });
  assert.throws(() => check(player));
});
test("정회원 회의 내용과 후보 미정 선거를 분리하고 후보 확정 전 개시를 차단한다", () => {
  const c = fixture(),
    g = c.meetings[0];
  g.all = false;
  const details = { action: "meetingDetails", id: g.id, details: "현장 설명" };
  assert.throws(() => apply(c, player, details));
  apply(c, admin, details);
  assert.equal(view(c, player).meetings[0].details, "현장 설명");
  assert.equal(view(c, rookie).meetings.length, 0);
  apply(c, admin, { action: "close", id: c.ballots[0].id });
  const create = {
    action: "newVote",
    meeting: g.id,
    title: "회장 선임",
    kind: "후보 미정",
    quorum: 6,
    electorate: "현장",
  };
  assert.throws(() => apply(c, admin, { ...create, meeting: "" }));
  apply(c, admin, create);
  const v = c.ballots.at(-1)!;
  const nominate = {
    action: "setCandidates",
    id: v.id,
    candidates: ["김후보"],
  };
  const open = { action: "openVote", id: v.id };
  assert.throws(() => apply(c, admin, open), /후보/);
  assert.throws(() => apply(c, player, nominate));
  assert.throws(() =>
    apply(c, admin, { ...nominate, candidates: ["김후보", "김후보"] }),
  );
  apply(c, admin, nominate);
  assert.equal(v.singleCandidate, "김후보");
  assert.deepEqual(v.options, ["찬성", "반대", "기권"]);
  apply(c, admin, { ...nominate, candidates: ["김후보", "이후보"] });
  assert.deepEqual(v.options, ["김후보", "이후보", "기권"]);
  assert(!v.singleCandidate && !v.named);
  apply(c, admin, open);
  assert.throws(() => apply(c, admin, nominate));
  assert.throws(() =>
    apply(c, actor("c9"), { action: "cast", id: v.id, index: 0 }),
  );
  c.members.find((m) => m.id === player.uid)!.founder = false;
  assert.throws(() => apply(c, player, { action: "cast", id: v.id, index: 0 }));
  assert.equal(c.mail.length, 0);
});
