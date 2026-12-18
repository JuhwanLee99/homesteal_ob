import { fileHandler } from "./files.js";
import { handler } from "./portal.js";

export const portal = handler(false);
export const clubFiles = fileHandler(false);

// Keep the secret declaration and the mail trigger out of web-only deployments.
export const sendClubMail =
  process.env.CLUB_MAIL_ENABLED === "true" && process.env.CLUB_FROM
    ? (await import("./mail.js")).sendClubMail
    : undefined;
