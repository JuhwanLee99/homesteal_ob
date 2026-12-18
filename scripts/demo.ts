import type { Plugin } from "vite";
import { fixture, actor } from "./fixture.ts";
import { apply, view, fileAccess } from "../functions/src/club.ts";
import { ensure, can, uid, Fault } from "../functions/src/model.ts";
import { exercise } from "../functions/src/rehearsal.ts";

function mockRoom() {
  const c = fixture(),
    g = c.meetings[0],
    v = c.ballots[0];
  c.members = c.members.filter((m) => m.full);
  c.articles = c.articles.filter((a) => a.id === g.event);
  c.history = [];
  c.fees = [];
  g.id = v.meeting = "practice-founding";
  g.all = false;
  g.open = false;
  g.attendance = [];
  g.qr = "";
  g.expires = 0;
  v.status = "준비";
  v.joined = [];
  v.counts.fill(0);
  apply(c, actor("captain"), {
    action: "newVote",
    meeting: g.id,
    kind: "후보 미정",
    title: "제2호 · 임원 선출",
    electorate: "현장",
    quorum: 6,
  });
  return c;
}
export function demo(): Plugin {
  const allowed = ["captain", "batter", "pitcher", "rookie", "newbie"];
  let room = mockRoom(),
    roomRev = 0;
  let club = fixture(),
    revision = 0;
  const files = new Map<
    string,
    { owner: string; name: string; body: Buffer }
  >();
  return {
    name: "homesteal-local",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/_practice", async (req, res) => {
        const send = (obj: unknown) => {
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(obj));
        };
        try {
          ensure(
            ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
              req.socket.remoteAddress || "",
            ),
          );
          ensure(
            req.method === "POST" &&
              req.headers.origin === "http://" + req.headers.host &&
              req.headers["x-practice"] === "yes",
          );
          const id = String(req.headers["x-user"]);
          ensure(allowed.includes(id));
          const a = actor(id);
          const buffers: Buffer[] = [];
          let length = 0;
          for await (const b of req) {
            length += b.length;
            ensure(length <= 26 * 1024 * 1024);
            buffers.push(b);
          }
          const raw = Buffer.concat(buffers);
          if (req.headers["x-file"]) {
            const m = view(club, a).me;
            ensure(m && (can(m, "회의") || can(m, "회계")));
            const key = uid();
            files.set(key, {
              owner: id,
              name: decodeURIComponent(String(req.headers["x-file"])),
              body: raw,
            });
            return send({ id: key });
          }
          const p = JSON.parse(raw.toString());
          if (p.rehearsal === true) {
            ensure(a.root);
            if (p.action === "read" && roomRev === p.revision)
              return send({ revision: roomRev });
            if (p.action !== "read") {
              const next = structuredClone(room);
              if (p.action === "practiceReset") {
                ensure(p.confirm === true);
                room = mockRoom();
              } else {
                exercise(next, a, p);
                room = next;
              }
              roomRev++;
            }
            return send({
              revision: roomRev,
              data: { ...view(room, a), mailEnabled: false },
            });
          }
          if (p.action === "download") {
            const f = files.get(fileAccess(club, a, p.id));
            ensure(f);
            res.setHeader("Content-Type", "application/octet-stream");
            return res.end(f.body);
          }
          if (p.action === "read" && revision === p.revision)
            return send({ revision });
          if (p.action !== "read") {
            for (const x of [p.receipt, p.original, p.pdf])
              if (x) ensure(files.get(x.id)?.owner === id);
            const next = structuredClone(club);
            apply(next, a, p);
            club = next;
            revision++;
          }
          send({ revision, data: { ...view(club, a), mailEnabled: true } });
        } catch (err) {
          res.statusCode = 400;
          send({
            error: err instanceof Fault ? err.message : "처리할 수 없습니다.",
          });
        }
      });
    },
  };
}
