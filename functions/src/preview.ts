import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { onRequest, HttpsError } from "firebase-functions/v2/https";
import { actorFromToken, handler } from "./portal.js";
import { readClub } from "./store.js";
import { fileAccess, validateUpload } from "./club.js";
import { Fault, str, uid } from "./model.js";

export const previewPortal = handler(true);

// Proxy the test bucket without granting the runtime permission to sign blobs.
export const previewFiles = onRequest(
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
    const bucketName = process.env.CLUB_PREVIEW_BUCKET;
    if (
      !bucketName ||
      !process.env.CLUB_PREVIEW_ORIGIN ||
      req.get("origin") !== process.env.CLUB_PREVIEW_ORIGIN ||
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
      const actor = actorFromToken(token, true);
      const db = getFirestore(),
        prefix = "preview/club/";
      const club = await readClub(db, undefined, prefix);
      const bucket = getStorage().bucket(bucketName);
      if (req.method === "GET") {
        const id = fileAccess(club, actor, str(req.query.id));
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
