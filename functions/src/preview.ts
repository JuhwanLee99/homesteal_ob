import { handler } from "./portal.js";
import { fileHandler } from "./files.js";
export const previewPortal = handler(true);
export const previewFiles = fileHandler(true);
