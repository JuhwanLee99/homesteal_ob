import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("공유용 HTML에 로그인 없이 읽을 수 있는 제목, 설명과 1200×630 이미지가 있다", async () => {
  const html = await readFile("index.html", "utf8");
  const tags = new Map(
    [
      ...html.matchAll(
        /<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]+)"/g,
      ),
    ].map((m) => [m[1], m[2]]),
  );
  const url = new URL(tags.get("og:image")!);
  assert.equal(url.origin + "/", tags.get("og:url"));
  assert.equal(url.protocol, "https:");
  assert.match(url.pathname, /^\/homesteal-ob-v\d+\.png$/);
  assert.equal(tags.get("twitter:image"), url.href);
  assert.equal(tags.get("og:image:secure_url"), url.href);
  assert.match(tags.get("og:title")!, /홈스틸 OB/);
  assert.match(tags.get("og:description")!, /야구동아리/);
  const image = await readFile("public" + url.pathname);
  assert.equal(image.readUInt32BE(0), 0x89504e47);
  assert.equal(image.readUInt32BE(16), 1200);
  assert.equal(image.readUInt32BE(20), 630);
  assert.equal(tags.get("og:image:width"), "1200");
  assert.equal(tags.get("og:image:height"), "630");
});
