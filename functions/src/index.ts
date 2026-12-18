import { fileHandler } from "./files.js";
import { handler } from "./portal.js";

export const portal = handler(false);
export const clubFiles = fileHandler(false);
// Firebase discovers exports before it supplies deployed runtime variables.
export { sendClubMail } from "./mail.js";
