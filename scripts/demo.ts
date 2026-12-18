import type { Plugin } from "vite";
import { fixture, actor } from "./fixture.ts";
import { apply, view, fileAccess } from "../functions/src/club.ts";
import { ensure, can, uid, Fault } from "../functions/src/model.ts";
export function demo(): Plugin {
  const allowed = ["captain", "batter", "pitcher", "rookie", "newbie"];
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
