import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { onRequest, HttpsError } from "firebase-functions/v2/https";
import { actorFromToken } from "./portal.js";
import { readClub } from "./store.js";
import { fileAccess, validateUpload } from "./club.js";
import type { Actor } from "./model.js";
import { Fault, str, uid } from "./model.js";

// Check the requesting site and the member's current permissions on every transfer.
export const fileHandler = (
  preview: boolean,
  practice?: { prefix: string; actor: Actor },
) =>
  onRequest(
    {
      region: "asia-northeast3",
      maxInstances: 2,
      minInstances: 0,
      concurrency: 2,
      memory: "512MiB",
      timeoutSeconds: 60,
      cors: true,
    },
    async (req, res) => {
      res.set("Cache-Control", "private, no-store");
      res.set("X-Content-Type-Options", "nosniff");
      const bucketName = preview
        ? process.env.CLUB_PREVIEW_BUCKET
        : process.env.CLUB_BUCKET;
      const origin = preview
        ? process.env.CLUB_PREVIEW_ORIGIN
        : process.env.CLUB_BASE_URL;
      const source = req.get("origin");
      const alias =
        !preview && origin?.endsWith(".web.app")
          ? origin.replace(/\.web\.app$/, ".firebaseapp.com")
          : null;
      if (
        !bucketName ||
        !origin ||
        !source ||
        (source !== origin && source !== alias) ||
        !["GET", "POST"].includes(req.method)
      ) {
        res.status(403).end();
        return;
      }
      const bearer = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
      const token = bearer
        ? await getAuth()
            .verifyIdToken(bearer)
            .catch(() => null)
        : null;
      if (!token) {
        res.status(401).end();
        return;
      }
      try {
        const actor = actorFromToken(token, preview);
        const rehearsal = req.query.rehearsal !== undefined;
        if (
          rehearsal &&
          (!preview ||
            !practice ||
            req.query.rehearsal !== "1" ||
            !actor.root ||
            req.method !== "GET")
        ) {
          res.status(403).end();
          return;
        }
        const db = getFirestore(),
          prefix = rehearsal
            ? practice!.prefix
            : preview
              ? "preview/club/"
              : "";
        const club = await readClub(db, undefined, prefix);
        const bucket = getStorage().bucket(bucketName);
        if (req.method === "GET") {
          const id = fileAccess(
            club,
            rehearsal ? practice!.actor : actor,
            str(req.query.id),
          );
          const [data] = await bucket.file("club/" + id).download();
          res.set("Content-Disposition", "attachment");
          res.type("application/octet-stream").send(data);
          return;
        }
        const { name, size } = validateUpload(
          club,
          actor,
          decodeURIComponent(req.get("x-file-name") || ""),
          req.rawBody.length,
        );
        const id = uid();
        await bucket.file("club/" + id).save(req.rawBody, {
          resumable: false,
          contentType: "application/octet-stream",
          preconditionOpts: { ifGenerationMatch: 0 },
        });
        await db.doc(prefix + "uploads/" + id).create({
          owner: actor.uid,
          name,
          size,
          created: Date.now(),
          ready: true,
        });
        res.json({ id });
      } catch (err) {
        const denied =
          err instanceof Fault ||
          err instanceof URIError ||
          err instanceof HttpsError;
        res.status(denied ? 403 : 500).end();
      }
    },
  );
