import { rehearse, rehearsalRoot, rehearsalHost } from "./rehearsal.js";
import { handler } from "./portal.js";
import { fileHandler } from "./files.js";
export const previewPortal = handler(true, rehearse);
export const previewFiles = fileHandler(true, {
  prefix: rehearsalRoot,
  actor: rehearsalHost,
});
