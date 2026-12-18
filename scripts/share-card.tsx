import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { Park } from "../src/Park";

// Render only the local logo, stadium and bundled fonts. No account data is used.
const file = (path: string) => pathToFileURL(resolve(path)).href;
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<link rel="stylesheet" href="${file("node_modules/@fontsource-variable/noto-sans-kr/index.css")}">
<link rel="stylesheet" href="${file("node_modules/@fontsource/oswald/latin-700.css")}">
<style>
body {margin:0; background:#4b1026; color:#fff4df; text-align:center}
.park {position:absolute; inset:auto 0 0; width:1200px; height:842px; z-index:-2}
body::before {content:"";position:absolute; inset:0; background:linear-gradient(#4b1026 0%,#571127c9 36%,#59102996 62%,#300e2038 84%); z-index:-1}
main {padding-top:66px}
img {display:block; margin:auto; width:188px; height:188px; border-radius:50%; box-shadow:0 0 0 5px #ffebc4,0 12px 30px #23051166}
h1 {margin:26px 0 14px; font:700 106px/1.15 Oswald; letter-spacing:-3px; text-shadow:0 6px #461226}
span {color:#ffcf40}
p {margin:0; font:700 31px/1.4 'Noto Sans KR Variable'; letter-spacing:-1px; text-shadow:0 2px 6px #320e1c}
</style></head>
<body>${renderToStaticMarkup(<Park />)}
<main><img alt="홈스틸" src="${file("public/homesteal.png")}">
<h1>HOMESTEAL <span>OB</span></h1><p>중앙대학교 공과대학 야구동아리 동문회</p></main></body></html>`;
await mkdir(".tmp", { recursive: true });
await writeFile(".tmp/share-card.html", html);
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    offline: true,
  });
  await page.goto(file(".tmp/share-card.html"));
  const ready = await page.evaluate(async () => {
    await document.fonts.ready;
    return (
      document.images[0].naturalWidth > 0 &&
      document.fonts.check("700 106px Oswald") &&
      document.fonts.check("700 31px 'Noto Sans KR Variable'", "중앙대학교")
    );
  });
  if (!ready) throw Error("로고와 글꼴을 확인해 주세요.");
  const tags = await readFile("index.html", "utf8");
  const filename = tags.match(
    /property="og:image"\s+content="https:\/\/homesteal-ob.web.app\/(homesteal-ob-v\d+\.png)"/,
  )?.[1];
  if (!filename) throw Error("공유용 이미지 경로를 확인해 주세요.");
  await page.screenshot({ path: "public/" + filename });
} finally {
  await browser.close();
}
