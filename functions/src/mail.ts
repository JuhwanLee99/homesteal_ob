import { getFirestore } from "firebase-admin/firestore";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { defineSecret } from "firebase-functions/params";
import { deliver, gmailSend, gmailToken } from "./delivery.js";
const secret = defineSecret("CLUB_GMAIL");

export const sendClubMail = onDocumentCreated(
  {
    region: "asia-northeast3",
    document: "outbox/{job}",
    maxInstances: 2,
    concurrency: 4,
    secrets: [secret],
    retry: true,
  },
  async (e) => {
    if (!e.data || process.env.CLUB_MAIL_ENABLED !== "true") return;
    const from = process.env.CLUB_FROM || "";
    await deliver(
      getFirestore(),
      e.data.ref,
      process.env.CLUB_BASE_URL || "",
      process.env.CLUB_ADMIN_UID || "",
      async () => {
        const token = await gmailToken(secret.value(), from);
        return (mail, id) => gmailSend(from, token, mail, id);
      },
    );
  },
);
