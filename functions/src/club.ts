import {
  type Actor,
  type Club,
  type Input,
  type Member,
  type Asset,
  type Article,
  type Role,
  assetAllowed,
  can,
  meetingAllowed,
  ensure,
  find,
  uid,
  num,
  str,
  one,
  day,
  kst,
  roles,
  enqueue,
} from "./model.js";
import { voteCommand, voteView } from "./ballots.js";
import { reminderSummary, sendReminder } from "./reminders.js";
import { finishWithdrawal, withdrawalBlocker } from "./withdrawal.js";
function asset(x: unknown, receipt = false): Asset {
  ensure(!!x && typeof x === "object");
  const a = x as Input,
    id = str(a.id),
    name = str(a.name, 160);
  ensure(
    /^[0-9a-f-]{36}$/.test(id) && /\.(pdf|pptx?|docx?|png|jpe?g)$/i.test(name),
    "파일 형식이 올바르지 않습니다.",
  );
  return {
    id,
    name,
    scope: receipt ? "관리자" : one(a.scope, ["관리자", "정회원", "준회원"]),
  };
}
function admin(c: Club, a: Actor) {
  const m = c.members.find((x) => x.id === a.uid);
  if (m && a.root && !m.withdrawalAt) {
    m.full = true;
    m.roles = [...roles];
  }
  return m;
}
export function apply(c: Club, a: Actor, p: Input, time = Date.now()) {
  const action = str(p.action),
    id = uid(),
    rule = c.rules.at(-1);
  const audit = (target: string, reason = "") => {
    c.history.push({ actor: a.uid, action, target, time, reason });
  };
  const m = admin(c, a);
  if (action === "register") {
    ensure(
      !m &&
        p.agree === true &&
        (!rule || p.version === rule.id) &&
        (rule || a.root),
      "회칙을 다시 확인해 주세요.",
    );
    const year = str(p.year, 4);
    ensure(/^\d{4}$/.test(year), "입학 연도 네 자리를 입력해 주세요.");
    c.members.push({
      id: a.uid,
      email: a.email,
      name: str(p.name, 30),
      year,
      major: str(p.major, 50),
      part: one(p.part, ["선수", "매니저"]),
      status: one(p.status, ["졸업", "졸업 예정"]),
      phone: str(p.phone ?? "", 24, true),
      full: !!a.root,
      founder: false,
      showPhone: false,
      showEmail: false,
      roles: a.root ? [...roles] : [],
      consents: rule ? [{ version: rule.id, time }] : [],
      rejected: "",
    });
    audit(a.uid);
    return;
  }
  ensure(m);
  ensure(!m.withdrawalAt, "탈퇴 요청이 접수되어 이용이 중지됐습니다.");
  if (action === "requestWithdrawal") {
    ensure(!a.root, "다른 회원에게 최고운영자 권한을 이전한 뒤 요청해 주세요.");
    ensure(
      p.confirm === true && p.id === m.id,
      "본인의 탈퇴 요청을 확인해 주세요.",
    );
    m.withdrawalAt = time;
    m.showPhone = m.showEmail = false;
    m.roles = [];
    m.full = m.founder = false;
    audit(m.id);
    return;
  }
  if (action === "consent") {
    ensure(rule && rule.id === p.version);
    if (!m.consents.some((x) => x.version === rule.id))
      m.consents.push({ version: rule.id, time });
    return;
  }
  ensure(
    !rule || rule.draft || m.consents.some((x) => x.version === rule.id),
    "확정된 회칙에 동의해 주세요.",
  );
  if (action === "profile") {
    m.showEmail = p.showEmail === true;
    m.showPhone = p.showPhone === true;
    m.phone = str(p.phone ?? "", 24, true);
    return;
  }
  if (action === "finishWithdrawal") {
    ensure(can(m, "회원") && m.id !== p.id);
    const archived = finishWithdrawal(c, find(c.members, p.id), p);
    audit(archived);
    return;
  }
  if (
    action === "approve" ||
    action === "reject" ||
    action === "demote" ||
    action === "founder" ||
    action === "roles"
  ) {
    const t = find(c.members, p.id);
    ensure(!t.withdrawalAt, "탈퇴 처리 중인 회원입니다.");
    if (action === "roles") {
      ensure(a.root && t.id !== a.uid && t.full && Array.isArray(p.roles));
      t.roles = p.roles.map((r) => one(r, roles));
    } else {
      ensure(can(m, "회원"));
      if (action === "founder") {
        ensure(t.full);
        ensure(
          typeof p.founder === "boolean",
          "새로고침 후 창립회원 여부를 다시 설정해 주세요.",
        );
        if (t.founder === p.founder) return;
        ensure(
          !t.founder ||
            !c.ballots.some(
              (v) =>
                !v.closed &&
                v.joined.includes(t.id) &&
                c.meetings.some((g) => g.id === v.meeting && g.foundersOnly),
            ),
          "먼저 참여 중인 창립총회 표결을 마감하거나 무효 처리해 주세요.",
        );
        t.founder = p.founder;
      } else {
        ensure(t.id !== a.uid && (a.root || !t.roles.length));
        if (action === "approve") {
          if (t.full) return;
          t.full = true;
          t.rejected = "";
          t.approval = id;
          if (p.noMail !== true)
            c.mail.push({
              id: uid(),
              kind: "정회원 승인",
              uid: t.id,
              target: id,
              created: time,
              fullOnly: true,
            });
        } else {
          ensure(
            !c.ballots.some((v) => !v.closed && v.joined.includes(t.id)),
            "참여한 투표를 마감하거나 무효 처리해 주세요.",
          );
          delete t.approval;
          t.full = false;
          t.founder = false;
          t.roles = [];
          t.rejected = action === "reject" ? str(p.reason, 200) : "";
        }
      }
    }
    audit(
      t.id,
      t.roles.join(",") +
        " " +
        String(t.full) +
        " " +
        String(t.founder) +
        " " +
        t.rejected,
    );
    return;
  }
  if (action === "rule") {
    ensure(can(m, "회원"));
    ensure(
      !rule || rule.draft || p.draft !== true,
      "확정 회칙은 회칙안으로 되돌릴 수 없습니다.",
    );
    c.rules.push({
      id,
      title: str(p.title),
      body: str(p.body, 40000),
      draft: p.draft === true,
      time,
    });
    audit(id);
    return;
  }
  if (action === "sendReminder") {
    audit(sendReminder(c, m, p, time));
    return;
  }
  if (action === "article" || action === "deleteArticle") {
    const old = p.id ? find(c.articles, p.id) : null;
    const kind = old?.kind || one(p.kind, ["공지", "일정", "게시판"] as const);
    ensure(
      kind === "게시판"
        ? m.full && (!old || old.author === m.id)
        : can(m, kind),
    );
    if (action === "deleteArticle") {
      ensure(old);
      ensure(
        !c.ballots.some((v) => v.article === old.id) &&
          !c.articles.some((a) => a.scheduleId === old.id),
        "투표나 공지가 연결된 글은 삭제할 수 없습니다.",
      );
      ensure(
        !c.meetings.some((g) => g.event === old.id),
        "회의에 연결한 일정은 삭제할 수 없습니다.",
      );
      c.articles.splice(c.articles.indexOf(old), 1);
      audit(old.id);
      return;
    }
    const date = kind === "일정" ? str(p.date, 16) : kst(time);
    if (kind === "일정")
      ensure(
        /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(date) &&
          Number(date.slice(0, 4)) >= 1000 &&
          Number.isFinite(Date.parse(date + "Z")) &&
          new Date(date + "Z").toISOString().slice(0, 16) === date,
      );
    const scheduleId =
      kind === "공지"
        ? str(p.scheduleId ?? old?.scheduleId ?? "", 100, true)
        : "";
    if (scheduleId)
      ensure(
        find(c.articles, scheduleId).kind === "일정",
        "일정을 확인해 주세요.",
      );
    const address =
      kind === "일정" ? str(p.address ?? old?.address ?? "", 180, true) : "";
    let point: Article["point"] = null;
    if (kind === "일정") {
      const coords =
        p.point === undefined && old?.address === address ? old.point : p.point;
      if (coords != null) {
        const { lat, lng } = coords as Input;
        ensure(
          address &&
            typeof lat === "number" &&
            typeof lng === "number" &&
            lat >= -90 &&
            lat <= 90 &&
            lng >= -180 &&
            lng <= 180,
          "주소와 지도 좌표를 확인해 주세요.",
        );
        point = { lat, lng };
      }
      if (p.cancelled === true && old) {
        ensure(
          !c.ballots.some((v) => v.article === old.id && !v.closed),
          "연결된 투표를 먼저 마감해 주세요.",
        );
        ensure(
          !c.meetings.some((g) => g.event === old.id && g.open),
          "진행 중인 회의를 먼저 종료한 뒤 일정을 취소해 주세요.",
        );
      }
    }
    const pinned =
      kind === "일정" &&
      p.cancelled !== true &&
      (p.pinned === true || (p.pinned === undefined && old?.pinned === true));
    if (pinned)
      ensure(
        c.articles.filter(
          (x) =>
            x.kind === "일정" && x.id !== old?.id && x.pinned && !x.cancelled,
        ).length < 2,
        "고정 일정은 두 개까지 가능합니다. 다른 일정을 먼저 해제해 주세요.",
      );
    const row = {
      pinned,
      scheduleId,
      address,
      point,
      id: old?.id || id,
      kind,
      title: str(p.title),
      body: str(p.body, 8000),
      date,
      author: old?.author || m.id,
      by: kind === "공지" ? "홈스틸 OB 운영진" : old?.by || m.name,
      all: kind === "일정" || (kind === "공지" && p.all === true),
      important: kind === "공지" && p.important === true,
      place: kind === "일정" ? str(p.place, 150) : "",
      cancelled: kind === "일정" && p.cancelled === true,
    };
    const notify = row.important && !old?.important;
    if (old) Object.assign(old, row);
    else c.articles.unshift(row);
    if (kind === "일정")
      for (const g of c.meetings)
        if (g.event === row.id && !g.open && !g.finished)
          Object.assign(g, {
            date: row.date,
            title: row.title,
            place: row.place,
          });
    if (p.poll) {
      ensure(typeof p.poll === "object" && kind !== "게시판");
      const vote = voteCommand(
        c,
        m,
        {
          ...p.poll,
          action: "newVote",
          article: row.id,
          meeting: "",
          noMail: notify || p.noMail === true,
          exclude: p.exclude,
          mailFullOnly: p.mailFullOnly,
        },
        time,
      );
      audit(vote);
    }
    if (notify) enqueue(c, "공지", row.id, p, time);
    return;
  }
  if (action === "meeting") {
    ensure(can(m, "회의"));
    const event = find(c.articles, p.event);
    ensure(event.kind === "일정" && !event.cancelled);
    c.meetings.unshift({
      id,
      title: event.title,
      details: str(p.details ?? "", 8000, true),
      date: event.date,
      place: event.place,
      event: event.id,
      open: false,
      finished: false,
      all: p.all === true,
      foundersOnly: p.foundersOnly === true,
      roster: num(p.roster, 1),
      attendance: [],
      files: [],
      current: "",
      page: 1,
      qr: "",
      expires: 0,
    });
    audit(id);
    return;
  }
  if (
    [
      "start",
      "finish",
      "refreshQr",
      "attend",
      "removeAttendance",
      "material",
      "present",
      "sharing",
      "meetingDetails",
    ].includes(action)
  ) {
    const g = find(c.meetings, p.id);
    ensure(!g.finished, "종료된 회의입니다.");
    const mgr = can(m, "회의");
    if (action === "attend" && p.member === undefined) {
      ensure(meetingAllowed(m, g));
      ensure(
        g.open && !!g.qr && p.qr === g.qr && g.expires > time,
        "만료되었거나 유효하지 않은 출석 코드입니다. 새 QR을 스캔해 주세요.",
      );
    } else {
      ensure(mgr);
      if (action === "attend" || action === "removeAttendance")
        ensure(p.qr === undefined && !!p.member);
    }
    if (action === "meetingDetails") {
      g.details = str(p.details ?? "", 8000, true);
      audit(g.id);
      return;
    }
    if (action === "sharing") {
      const f = find(g.files, p.file);
      f.pdf.scope = one(p.pdfScope, ["관리자", "정회원", "준회원"]);
      if (f.original)
        f.original.scope = one(p.originalScope, ["관리자", "정회원", "준회원"]);
      audit(f.id);
      return;
    }
    if (action === "start" || action === "refreshQr") {
      ensure(action === "start" ? !g.open : g.open);
      ensure(!find(c.articles, g.event).cancelled, "취소된 일정입니다.");
      g.open = true;
      g.qr = uid();
      g.expires = time + 5 * 60000;
      if (action === "start") enqueue(c, "회의 시작", g.id, p, time);
    } else if (action === "finish") {
      ensure(
        g.open &&
          !c.ballots.some(
            (v) => v.meeting === g.id && ["진행", "정지"].includes(v.status),
          ),
        "표결을 먼저 마감해 주세요.",
      );
      g.finished = true;
      g.open = false;
      g.qr = "";
      g.expires = 0;
    } else if (action === "attend" || action === "removeAttendance") {
      ensure(g.open);
      const t = mgr && p.member ? find(c.members, p.member) : m;
      ensure(meetingAllowed(t, g));
      if (action === "removeAttendance") {
        ensure(
          !c.ballots.some(
            (v) =>
              v.meeting === g.id &&
              v.electorate === "현장" &&
              !v.closed &&
              v.joined.includes(t.id),
          ),
          "진행 중인 투표에 참여했습니다. 먼저 마감하거나 무효 처리해 주세요.",
        );
        g.attendance = g.attendance.filter((x) => x !== t.id);
      } else {
        if (g.attendance.includes(t.id)) return;
        g.attendance.push(t.id);
      }
      audit(g.id, t.id);
      return;
    } else if (action === "material") {
      const pdf = asset(p.pdf);
      ensure(/\.pdf$/i.test(pdf.name));
      const original = p.original ? asset(p.original) : undefined;
      if (original) ensure(/\.(pptx?|docx?)$/i.test(original.name));
      g.files.push({
        id,
        title: str(p.title),
        pdf,
        pages: num(p.pages, 1, 2000),
        ...(original ? { original } : {}),
      });
      if (!g.current) g.current = id;
    } else {
      const f = find(g.files, p.file);
      g.current = f.id;
      g.page = num(p.page, 1, f.pages);
      return;
    }
    audit(g.id);
    return;
  }
  if (action === "bill") {
    ensure(can(m, "회계") && Array.isArray(p.members) && p.members.length);
    const title = str(p.title),
      date = day(p.date),
      category = one(p.category, ["공통 회비", "야구 회비", "행사비"]),
      amount = num(p.amount, 1, 1000000000);
    for (const member of new Set(p.members)) {
      const t = find(c.members, member);
      ensure(t.full && !t.withdrawalAt);
      ensure(
        !c.fees.some(
          (f) =>
            f.title === title &&
            f.category === category &&
            f.date === date &&
            f.member === member,
        ),
        "같은 항목이 이미 부과됐습니다.",
      );
      c.fees.push({
        id: uid(),
        title,
        category,
        amount,
        date,
        member: t.id,
        state: "미납",
        memo: "",
        reason: "",
      });
    }
    audit(id, title);
    return;
  }
  if (["request", "paid", "return", "exempt", "remind"].includes(action)) {
    const f = find(c.fees, p.id);
    ensure(f.state !== "납부" && f.state !== "면제", "처리가 끝난 회비입니다.");
    if (action === "request") {
      const settling =
        can(m, "회계") &&
        c.members.some((t) => t.id === f.member && t.withdrawalAt);
      ensure(m.full && (m.id === f.member || settling) && f.state === "미납");
      f.memo = str(p.memo, 100);
      f.state = "확인 대기";
      f.reason = "";
    } else {
      ensure(can(m, "회계"));
      if (action === "paid") {
        ensure(
          m.id !== f.member,
          "본인의 입금은 다른 회계 담당자가 승인해 주세요.",
        );
        ensure(f.state === "확인 대기");
        f.state = "납부";
        c.ledger.push({
          id,
          date: kst(time),
          title: f.category,
          amount: f.amount,
          fee: f.id,
          event: f.title,
        });
      } else if (action === "remind") {
        ensure(f.state === "미납");
        enqueue(c, "미납", f.id, p, time);
      } else {
        f.reason = str(p.reason, 200);
        f.state = action === "exempt" ? "면제" : "미납";
      }
    }
    audit(f.id);
    return;
  }
  if (action === "entry") {
    ensure(can(m, "회계"));
    const requestId = p.requestId;
    ensure(
      typeof requestId === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
          requestId,
        ),
      "새로고침 후 거래를 다시 입력해 주세요.",
    );
    ensure(
      !c.ledger.some((e) => e.requestId === requestId),
      "이미 등록된 요청입니다. 입력창을 닫고 장부를 확인해 주세요.",
    );
    const amount = num(p.amount, 1, 1000000000) * (p.expense === true ? -1 : 1);
    const title = p.opening === true ? "기초 잔액" : str(p.title);
    if (title === "기초 잔액")
      ensure(!c.ledger.some((e) => e.title === title), "이미 이월했습니다.");
    c.ledger.push({
      id,
      requestId,
      title,
      amount,
      date: day(p.date),
      event: str(p.event ?? "", 100, true),
      fee: "",
      ...(p.receipt ? { receipt: asset(p.receipt, true) } : {}),
    });
    audit(id);
    return;
  }
  const vote = voteCommand(c, m, p, time);
  if (action !== "cast") audit(vote, find(c.ballots, vote).reason);
}
export function view(c: Club, a: Actor) {
  const m = admin(c, a),
    rule = c.rules.at(-1);
  const active =
    m &&
    !m.withdrawalAt &&
    (!rule || rule.draft || m.consents.some((x) => x.version === rule.id))
      ? m
      : undefined;
  const staff = can(active, "회원"),
    fin = can(active, "회계"),
    host = can(active, "회의");
  const full = !!active?.full;
  const members = active
    ? c.members
        .filter((x) => !x.withdrawalAt && (staff || (full && x.full)))
        .map((x) => ({
          id: x.id,
          name: x.name,
          year: x.year,
          major: x.major,
          part: x.part,
          full: x.full,
          founder: x.founder,
          roles: a.root ? x.roles : [],
          email: x.showEmail || staff ? x.email : "",
          phone: x.showPhone || staff ? x.phone : "",
          consents: staff ? x.consents : [],
          status: staff ? x.status : "",
          rejected: staff ? x.rejected : "",
        }))
    : [];
  const meetings = active
    ? c.meetings
        .filter((g) => meetingAllowed(active, g))
        .map((g) => {
          const files = g.files.flatMap((f) => {
            const pdf = assetAllowed(active, f.pdf) ? f.pdf : null,
              original =
                f.original && assetAllowed(active, f.original)
                  ? f.original
                  : null;
            return pdf || original
              ? [
                  {
                    id: f.id,
                    title: f.title,
                    pdf,
                    original,
                    pages: pdf ? f.pages : 0,
                  },
                ]
              : [];
          });
          const readable = files.some((f) => f.id === g.current && f.pdf);
          return {
            ...g,
            files,
            qr: host ? g.qr : "",
            expires: host ? g.expires : 0,
            attendance: host ? g.attendance : [],
            attended: g.attendance.includes(active.id),
            current: readable ? g.current : "",
            page: readable ? g.page : 1,
          };
        })
    : [];
  const contacts =
    active && (["공지", "회의", "투표"] as Role[]).some((r) => can(active, r))
      ? c.members
          .filter((x) => !x.withdrawalAt)
          .map(({ id, name, full }) => ({ id, name, full }))
      : [];
  return {
    me: m?.withdrawalAt ? null : m || null,
    withdrawalAt: m?.withdrawalAt ?? null,
    withdrawals: staff
      ? c.members
          .filter((x) => x.withdrawalAt)
          .map((x) => ({
            id: x.id,
            name: x.name,
            year: x.year,
            requested: x.withdrawalAt!,
            blocker: withdrawalBlocker(c, x.id),
          }))
      : [],
    email: a.email,
    root: !!a.root,
    rule: m?.withdrawalAt ? null : rule || null,
    active: !!active,
    rules: active ? c.rules : [],
    members,
    contacts,
    reminders: active ? reminderSummary(c, active) : [],
    meetings,
    articles: active ? c.articles.filter((x) => full || x.all) : [],
    ballots: active ? c.ballots.flatMap((v) => voteView(c, active, v)) : [],
    fees:
      active && full
        ? c.fees
            .filter((f) => fin || f.member === m?.id)
            .map((f) => ({
              ...f,
              settlingFor: fin
                ? c.members.find((t) => t.id === f.member && t.withdrawalAt)
                    ?.name
                : undefined,
            }))
        : [],
    ledger: full
      ? c.ledger.map((e) =>
          fin
            ? e
            : {
                id: e.id,
                title: e.title,
                amount: e.amount,
                date: e.date,
                event: e.event,
                fee: "",
                receipt: undefined,
              },
        )
      : [],
    history: active && a.root ? c.history.slice(-40).reverse() : [],
  };
}
export type View = ReturnType<typeof view> & { mailEnabled?: boolean };
export function validateUpload(
  c: Club,
  actor: Actor,
  fileName: unknown,
  length: unknown,
) {
  const m = view(c, actor);
  ensure(
    m.active &&
      (can(m.me || undefined, "회의") || can(m.me || undefined, "회계")),
  );
  const name = str(fileName, 160),
    size = num(length, 1, 25 * 1024 * 1024);
  ensure(/\.(pdf|pptx?|docx?|jpe?g|png)$/i.test(name));
  return { name, size };
}
export function fileAccess(c: Club, a: Actor, id: string) {
  const u = view(c, a);
  const ok =
    u.meetings.some((g) =>
      g.files.some((f) => f.pdf?.id === id || f.original?.id === id),
    ) || u.ledger.some((e) => e.receipt?.id === id);
  ensure(ok);
  return id;
}
