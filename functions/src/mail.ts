import { getFirestore } from "firebase-admin/firestore";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { defineSecret } from "firebase-functions/params";
import { acceptsMail, deliver, gmailSend, gmailToken } from "./delivery.js";
const secret = defineSecret("CLUB_GMAIL");

export const sendClubMail = onDocumentCreated(
  {
    region: "asia-northeast3",
    document: "outbox/{job}",
    maxInstances: 2,
    concurrency: 4,
    secrets: [secret],
    retry: false,
  },
  async (e) => {
    if (!e.data) return;
    const probe = e.data.get("probe");
    if (
      !acceptsMail(
        process.env.CLUB_MAIL_ENABLED === "true",
        process.env.CLUB_MAIL_PROBE_ONLY === "true",
        probe,
      )
    )
      return;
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
      probe,
    );
  },
);
