import { type Firestore, type Transaction } from "firebase-admin/firestore";
import {
  type Club,
  type Actor,
  type Input,
  type Meeting,
  empty,
  ensure,
  uid,
} from "./model.js";
import { apply, view } from "./club.js";
// Keep documents under Firestore's size limit. Only changed chunks are written.
export function chunks(c: Club) {
  const map = new Map<string, string>();
  // Participation and anonymous aggregate counts live in different documents.
  const sections = {
    ...c,
    ballots: c.ballots.map(({ joined, choices, counts, ...v }) => v),
    participation: c.ballots.map(({ id, joined }) => ({
      id,
      joined: [...joined].sort(),
    })),
    tallies: c.ballots.map(({ id, counts }) => ({ id, counts })),
    named: c.ballots
      .filter((v) => v.named)
      .map(({ id, choices }) => ({ id, choices })),
  };
  for (const [key, section] of Object.entries(sections)) {
    const data = JSON.stringify(section);
    for (let i = 0; i < data.length;) {
      let end = Math.min(i + 210000, data.length);
      if (end < data.length && /[\uD800-\uDBFF]/.test(data[end - 1])) end--;
      map.set(key + "-" + String(i).padStart(10, "0"), data.slice(i, end));
      i = end;
    }
  }
  return map;
}
export async function readClub(db: Firestore, tx?: Transaction, prefix = "") {
  const ref = db.collection(prefix + "privateClub");
  const docs = (tx ? await tx.get(ref) : await ref.get()).docs;
  const c = empty();
  const read = (k: string) => {
    const rows = docs.filter((d) => d.id.startsWith(k + "-"));
    return rows.length
      ? JSON.parse(rows.map((d) => d.get("data")).join(""))
      : [];
  };
  for (const k of Object.keys(c) as (keyof Club)[]) c[k] = read(k);
  type B = Club["ballots"][number];
  const participation: Pick<B, "id" | "joined">[] = read("participation");
  const tallies: Pick<B, "id" | "counts">[] = read("tallies");
  const named: Pick<B, "id" | "choices">[] = read("named");
  for (const v of c.ballots) {
    v.joined = participation.find((p) => p.id === v.id)?.joined ?? v.joined;
    v.counts = tallies.find((t) => t.id === v.id)?.counts ?? v.counts;
    v.choices = v.named
      ? (named.find((n) => n.id === v.id)?.choices ?? v.choices)
      : [];
    ensure(v.joined && v.counts && v.choices, "투표 데이터를 확인해 주세요.");
  }
  return c;
}
export async function commit(
  db: Firestore,
  actor: Actor,
  p: Input,
  now = () => Date.now(),
  prefix = "",
) {
  // Only the server can provision a timed rehearsal. Reuse normal membership
  // and QR checks without changing the club register, history or mail queue.
  const check = p.action === "read" ? p.attendanceCheck : p.id;
  if (
    !prefix &&
    (p.action === "read" || p.action === "attend") &&
    typeof check === "string" &&
    /^check-[a-f0-9-]{36}$/.test(check)
  ) {
    return db.runTransaction(async (tx) => {
      const ref = db.collection("attendanceChecks").doc(check);
      const ticket = await tx.get(ref);
      const c = await readClub(db, tx);
      const time = now();
      const g = ticket.get("meeting") as Meeting | undefined;
      if (
        !g ||
        g.id !== check ||
        ticket.get("uid") !== actor.uid ||
        !c.members.some(
          (m) => m.id === actor.uid && m.full && !m.withdrawalAt,
        ) ||
        time >= g.expires + 60000
      ) {
        ensure(
          p.action === "read",
          "출석 시험 대상과 만료 시간을 확인해 주세요.",
        );
        return view(c, actor);
      }
      c.meetings.push(g);
      if (p.action === "attend") {
        ensure(p.member === undefined);
        apply(c, actor, p, time);
        if (!ticket.get("acceptedAt"))
          tx.update(ref, {
            "meeting.attendance": g.attendance,
            acceptedAt: time,
          });
      }
      return view(c, actor);
    });
  }
  if (p.action === "read")
    return view(await readClub(db, undefined, prefix), actor);
  return db.runTransaction(async (tx) => {
    const c = await readClub(db, tx, prefix),
      prior = chunks(c),
      start = c.mail.length;
    apply(c, actor, prefix ? { ...p, noMail: true } : p, now());
    const assets =
      p.action === "material"
        ? [p.pdf, p.original]
        : p.action === "entry"
          ? [p.receipt]
          : [];
    const used = [];
    for (const a of assets) {
      if (!a) continue;
      const id = String((a as Input).id);
      const doc = db.collection(prefix + "uploads").doc(id),
        ticket = await tx.get(doc);
      ensure(
        ticket.get("owner") === actor.uid &&
          ticket.get("ready") === true &&
          ticket.get("name") === (a as Input).name,
        "파일을 다시 업로드해 주세요.",
      );
      used.push(doc);
    }
    used.forEach((doc) => tx.delete(doc));
    const next = chunks(c);
    if (
      p.action === "cast" &&
      [...next].every(([key, value]) => prior.get(key) === value)
    )
      return view(c, actor);
    for (const [key, data] of next) {
      if (prior.get(key) !== data)
        tx.set(db.collection(prefix + "privateClub").doc(key), { data });
      prior.delete(key);
    }
    for (const key of prior.keys())
      tx.delete(db.collection(prefix + "privateClub").doc(key));
    if (!prefix)
      for (const job of c.mail.slice(start))
        tx.create(db.collection("outbox").doc(job.id), {
          status: "대기",
          time: job.created,
        });
    if (p.action === "register")
      tx.set(db.collection(prefix + "subscribers").doc(actor.uid), {
        enabled: true,
      });
    if (p.action === "requestWithdrawal")
      tx.delete(db.collection(prefix + "subscribers").doc(actor.uid));
    tx.set(db.doc(prefix + "sync/revision"), { revision: uid() });
    return view(c, actor);
  });
}
