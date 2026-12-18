import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
async function enter(page: Page, id: string) {
  await page.goto("/");
  await page.getByLabel("로컬 체험 계정").selectOption(id);
  await page.getByRole("button", { name: "연습 환경 입장" }).click();
}
async function fit(p: Page) {
  await p.evaluate(() => document.fonts.ready);
  expect(
    await p.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
}
test("첫 화면, 원본 로고와 반응형", async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
  await page.goto("http://127.0.0.1:5196");
  await expect(page.getByText("Google로 로그인")).toBeVisible();
  await expect(page.getByText("연습 환경 입장")).toHaveCount(0);
  await expect(page.locator("img")).toHaveJSProperty("naturalWidth", 1080);
  await expect(page.locator("input[type=checkbox]")).toBeChecked();
  await page.getByText("이 기기에서 로그인 유지").click();
  await expect(page.locator("input[type=checkbox]")).not.toBeChecked();
  await page.getByText("이 기기에서 로그인 유지").click();
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: width > 800 ? 900 : 844 });
    await fit(page);
    await page.screenshot({
      path: "test-results/login-" + width + ".png",
      fullPage: true,
    });
  }
  for (const name of ["개인정보 처리방침", "이용수칙"]) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/서울|미국/);
    await fit(page);
    await page.getByText("홈스틸 OB로 돌아가기").click();
    await expect(page.getByText("Google로 로그인")).toBeVisible();
  }
});
test("모바일 정회원의 투표와 PC 실시간 집계", async ({ browser }) => {
  const host = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const member = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await enter(host, "captain");
  await expect(host.getByText("이감독님, 반갑습니다.")).toBeVisible();
  await fit(host);
  await host.screenshot({ path: "test-results/home.png" });
  await host.getByText("회의 입장").click();
  await expect(host.getByText("5 / 8명 참여")).toBeVisible();
  await enter(member, "batter");
  await member.getByText("회의 입장").click();
  await expect(member.getByText("5 / 8명 참여")).toBeVisible();
  await fit(member);

  member.on("dialog", async (d) => d.accept());
  await member.getByText("찬성", { exact: true }).click();
  await member.screenshot({
    path: "test-results/meeting-mobile.png",
    fullPage: true,
  });
  await member.getByRole("button", { name: "투표 제출" }).click();
  await expect(member.getByText(/정상 접수됐습니다/)).toBeVisible();
  await expect(host.getByText("6 / 8명 참여")).toBeVisible();
  await host.getByRole("button", { name: "마감", exact: true }).click();
  await host
    .locator("dialog[open] button[type=submit],dialog[open] form button")
    .last()
    .click();
  await expect(member.getByText(/부결/)).toBeVisible();
  await host.close();
  await member.close();
});

test("준회원 탈퇴 즉시 접근 중지와 회원 담당자의 최종 처리", async ({
  browser,
}) => {
  const host = await browser.newPage(),
    leaving = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await enter(host, "captain");
  await expect(host.getByText("이감독님, 반갑습니다.")).toBeVisible();
  await host.goto("/#/account");
  await expect(host.getByText(/최고운영자는 운영 권한/)).toBeVisible();
  await expect(host.getByRole("button", { name: "탈퇴 요청" })).toHaveCount(0);
  await enter(leaving, "newbie");
  await leaving.getByLabel("실명").fill("홈런왕");
  await leaving.getByLabel("입학 연도").fill("2018");
  await leaving.getByLabel("학과").fill("공학부");
  await leaving.getByLabel("회칙안을 확인했습니다.").check();
  await leaving.getByText("가입 완료").click();
  await expect(leaving.getByText("홈런왕님, 반갑습니다.")).toBeVisible();
  await leaving.goto("/#/account");
  await leaving.getByRole("button", { name: "탈퇴 요청" }).click();
  const modal = leaving.getByRole("dialog");
  await modal.getByRole("checkbox").check();
  await modal.getByRole("button", { name: "탈퇴 요청" }).click();
  await expect(
    leaving.getByRole("heading", { name: "탈퇴 처리 중" }),
  ).toBeVisible();
  await leaving.goto("/#/meet");
  await leaving.reload();
  await expect(leaving.getByText("처리 상태 확인")).toBeVisible();
  await expect(leaving.locator("aside")).toHaveCount(0);
  await fit(leaving);
  await host.goto("/#/people");
  await expect(host.getByText("탈퇴 요청 · 1건")).toBeVisible();
  await host.getByRole("button", { name: "탈퇴 완료" }).click();
  const confirm = host.getByRole("dialog");
  await confirm.getByRole("checkbox").check();
  await confirm.getByRole("button", { name: "탈퇴 완료" }).click();
  await expect(host.getByText("탈퇴 요청 · 1건")).toHaveCount(0);
  await leaving.getByText("처리 상태 확인").click();
  await expect(leaving.getByText("가입 완료")).toBeVisible();
  await leaving.close();
  await host.close();
});
test("준회원 직접 접근 거부와 회원가입", async ({ browser }) => {
  const p = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await enter(p, "rookie");
  await expect(p.getByText("최신입님, 반갑습니다.")).toBeVisible();
  await p.goto("/#/people");
  await expect(p.getByText("정회원만 열람할 수 있습니다.")).toBeVisible();
  await p.goto("/#/schedule");
  await expect(p.getByText("회의실 열기")).toBeVisible();
  await fit(p);
  const n = await browser.newPage();
  await enter(n, "newbie");
  await expect(n.locator("main")).not.toContainText(/서울|미국/);
  await n.getByLabel("실명").fill("홈런왕");
  await n.getByLabel("입학 연도").fill("2015");
  await n.getByLabel("학과").fill("공학부");
  await n.getByLabel("회칙안을 확인했습니다.").check();
  await n.getByText("가입 완료").click();
  await expect(n.getByText("홈런왕님, 반갑습니다.")).toBeVisible();
  await expect(n.locator("main .member-badges")).toHaveText("준회원");
  await p.close();
  await n.close();
});
async function assertDownload(
  page: Page,
  label: string,
  filename: string,
  expected: Buffer,
) {
  await page.getByRole("button", { name: label, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(filename, { exact: true })).toBeVisible();
  const save = dialog.getByRole("link", { name: "기기에 저장" });
  await expect(save).toHaveAttribute("download", filename);
  const [file] = await Promise.all([
    page.waitForEvent("download", { timeout: 8000 }),
    save.click(),
  ]);
  expect(file.suggestedFilename()).toBe(filename);
  const bytes = await readFile(await file.path());
  expect(bytes.equals(expected)).toBe(true);
  // A test-only picker avoids writing outside Playwright's temporary profile.
  await page.evaluate(() => {
    let calls = 0;
    Object.defineProperty(window, "showSaveFilePicker", {
      configurable: true,
      value: async ({ suggestedName }: { suggestedName: string }) => {
        if (++calls === 1) throw new DOMException("cancel", "AbortError");
        if (calls === 2) throw new DOMException("denied", "NotAllowedError");
        const chunks: Uint8Array[] = [];
        return {
          name: suggestedName,
          createWritable: async () =>
            new WritableStream<Uint8Array>({
              write(chunk) {
                chunks.push(chunk);
              },
              close() {
                Object.assign(window, {
                  savedBytes: chunks.flatMap((c) => [...c]),
                });
              },
            }),
        };
      },
    });
  });
  const picker = dialog.getByRole("button", { name: "저장 위치 선택" });
  await picker.click();
  await expect(dialog.getByText("저장을 취소했습니다.")).toBeVisible();
  await picker.click();
  await expect(dialog.getByRole("alert")).toContainText("저장하지 못했습니다");
  await expect(save).toBeVisible();
  await picker.click();
  await expect(
    dialog.getByText(filename + " 저장이 완료됐습니다."),
  ).toBeVisible();
  const selectedBytes = await page.evaluate(() =>
    Reflect.get(window, "savedBytes"),
  );
  expect(Buffer.from(selectedBytes).equals(expected)).toBe(true);
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(save).toHaveCount(0);
}

test("발표 PDF 동기화, 자유 열람과 원본 보호", async ({ browser }) => {
  const host = await browser.newPage(),
    guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const sample = await browser.newPage();
  await sample.setContent(`<style>
   @page{size:1280px 720px;margin:0}
   body{margin:0;background:#681a31;color:#fbefdc;font-family:'Apple SD Gothic Neo',sans-serif}
   section{height:720px;box-sizing:border-box;padding:83px 98px;border-bottom:18px solid #e9b556;position:relative;overflow:hidden}
   i{font-style:normal;font-size:28px;letter-spacing:4px;color:#ffce72}
   h1{font-size:85px;letter-spacing:-4px;margin:104px 0 30px}
   p{font-size:37px;margin:0;line-height:1.6}
   b{position:absolute;bottom:70px;font-size:23px;letter-spacing:4px}
   aside{position:absolute;border:3px solid #efbf6d;width:430px;height:430px;transform:rotate(45deg);right:-120px;top:147px;opacity:.58;box-shadow:0 0 0 42px #681a31,0 0 0 44px #efbf6d}
   </style>
   <section><i>01 &nbsp; / &nbsp; 모의 총회</i><h1>회칙 제정의 건</h1><p>회칙안의 주요 내용을 함께 확인한 뒤<br>회원별로 한 표를 행사합니다.</p><aside></aside><b>HOMESTEAL &nbsp; · &nbsp; BASEBALL CLUB</b></section>
   <section><i>02 &nbsp; / &nbsp; 모의 총회</i><h1>표결 절차</h1><p>선택 후 투표 제출을 눌러 주세요.</p></section>`);
  const pdf = await sample.pdf({
    preferCSSPageSize: true,
    printBackground: true,
  });
  await sample.close();
  await enter(host, "captain");
  await host.getByText("회의 입장").click();
  await host.getByText("자료 등록").click();
  await expect(host.getByRole("dialog")).not.toContainText(/서울|미국/);
  await expect(host.getByRole("dialog")).toContainText("25MB");
  await host.getByLabel("자료명").fill("발표 연습");
  await host.locator('input[name="pdf"]').setInputFiles({
    name: "slides.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  await host.locator('input[name="original"]').setInputFiles({
    name: "slides.pptx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("sample"),
  });
  await host.locator('select[name="pdfScope"]').selectOption("준회원");
  await host.locator("dialog[open] form button").click();
  await expect(host.getByText("원본 저장")).toBeVisible({ timeout: 10000 });
  await assertDownload(host, "원본 저장", "slides.pptx", Buffer.from("sample"));
  await assertDownload(host, "PDF 저장", "slides.pdf", pdf);
  const projector = await browser.newPage({
    viewport: { width: 1440, height: 820 },
  });
  await enter(projector, "captain");
  await projector.getByText("회의 입장").click();
  await projector.goto(projector.url().replace("#/meet/", "#/screen/"));
  await expect(projector.locator("canvas")).toBeVisible();
  await projector.waitForFunction(() => {
    const c = document.querySelector("canvas");
    return (
      c &&
      c.width > 1000 &&
      c.getContext("2d")!.getImageData(2, 2, 1, 1).data[0] > 75 &&
      c.getContext("2d")!.getImageData(2, 2, 1, 1).data[0] < 150
    );
  });
  await expect(
    projector.getByRole("button", { name: /PDF 저장|원본 저장/ }),
  ).toHaveCount(0);
  await fit(projector);
  await projector.screenshot({
    path: "test-results/meeting.png",
    fullPage: true,
  });
  await projector.close();
  await enter(guest, "rookie");
  await guest.getByText("회의 입장").click();
  await expect(guest.locator("canvas")).toBeVisible();
  await expect(guest.getByText("원본 저장")).toHaveCount(0);
  await assertDownload(guest, "PDF 저장", "slides.pdf", pdf);
  await guest.getByText("동기화 해제").click();
  await host.getByLabel("다음 쪽").click();
  await expect(host.getByText(/2 \/ 2 쪽/)).toBeVisible();
  await expect(guest.getByText(/1 \/ 2 쪽/)).toBeVisible();
  await guest.getByText("발표 따라가기").click();
  await expect(guest.getByText(/2 \/ 2 쪽/)).toBeVisible();
  await fit(guest);
  await guest.getByRole("button", { name: "PDF 저장" }).click();
  await expect(guest.getByRole("link", { name: "기기에 저장" })).toBeVisible();
  await host.getByRole("button", { name: "공개 범위", exact: true }).click();
  const access = host.getByRole("dialog");
  await access.getByRole("combobox", { name: "PDF" }).selectOption("관리자");
  await access.getByRole("button", { name: "공개 범위" }).click();
  await expect(guest.getByRole("link", { name: "기기에 저장" })).toHaveCount(0);
  await expect(
    guest.getByRole("button", { name: "저장 위치 선택" }),
  ).toHaveCount(0);
  await expect(guest.getByRole("button", { name: "PDF 저장" })).toHaveCount(0);
  await expect(guest.locator("canvas")).toHaveCount(0);
  await host.close();
  await guest.close();
});
test("관리자의 모바일 화면과 명단·회비 처리", async ({ browser }) => {
  const host = await browser.newPage({ viewport: { width: 360, height: 800 } }),
    p = await browser.newPage();
  await enter(host, "captain");
  await expect(host.getByText("이감독님, 반갑습니다.")).toBeVisible();
  for (const key of [
    "people",
    "notice",
    "schedule",
    "vote",
    "meet",
    "rules",
    "board",
    "fees",
    "account",
  ]) {
    await host.goto("/#/" + key);
    await expect(host.locator("main h1").first()).toBeVisible();
    await fit(host);
  }
  await enter(p, "batter");
  await expect(p.getByText("김타자님, 반갑습니다.")).toBeVisible();
  await p.goto("/#/fees");
  await p.getByText("입금 확인 요청").click();
  await p.getByLabel("입금자와 입금 시각").fill("모의 이체 12시");
  await p.locator("dialog[open] form button").click();
  await host.goto("/#/fees");
  await host.getByText("납부 승인").click();
  await host.locator("dialog[open] form button").click();
  await expect(p.getByText("나의 납부액 30,000원")).toBeVisible();
  await host.close();
  await p.close();
});
test("최고운영자와 위임 관리자의 등급은 구분하고 권한 회수를 반영한다", async ({
  browser,
}) => {
  const host = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const member = await browser.newPage();
  await enter(host, "captain");
  await expect(host.locator("main .member-badges")).toHaveText(
    "정회원창립회원최고운영자",
  );
  await host.getByRole("button", { name: "메뉴", exact: true }).click();
  await expect(host.locator("aside .operator-badge")).toHaveText("최고운영자");
  await expect(host.locator("aside .founder-badge")).toHaveText("창립회원");
  await fit(host);
  await host.getByRole("link", { name: "내 정보", exact: true }).click();
  await expect(host.locator("main .operator-badge")).toHaveText("최고운영자");
  await expect(host.getByText("운영 이력")).toBeVisible();
  await host.screenshot({ path: "test-results/admin-mobile.png" });
  await host.goto("/#/people");
  await host.getByLabel("회원 검색").fill("오투수");
  await enter(member, "pitcher");
  await expect(member.locator("main .member-badges")).toHaveText(
    "정회원창립회원",
  );
  const update = async () => {
    await host.getByRole("button", { name: "권한 설정" }).click();
    const panel = host.getByRole("dialog");
    await panel.getByLabel("회의 관리").click();
    await panel.getByRole("button", { name: "권한 설정" }).click();
    await expect(panel).toBeHidden();
  };
  await update();
  await expect(host.locator("main .operator-badge")).toHaveText("관리자");
  await expect(member.locator("aside .operator-badge")).toHaveText("관리자");
  await member.goto("/#/account");
  await expect(member.locator("main .member-badges")).toHaveText(
    "정회원창립회원관리자",
  );
  await expect(member.getByText("회의 관리", { exact: true })).toBeVisible();
  await expect(member.getByText("운영 이력")).toHaveCount(0);
  await member.goto("/#/people");
  await expect(member.locator("main .operator-badge")).toHaveCount(1);
  await expect(member.getByText("최고운영자")).toHaveCount(0);
  await update();
  await expect(member.locator(".operator-badge")).toHaveCount(0);
  await member.goto("/#/account");
  const changeFounder = async (name: string) => {
    await host.getByRole("button", { name, exact: true }).click();
    const dialog = host.getByRole("dialog");
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  await changeFounder("창립 지정 해제");
  await expect(member.locator("main .member-badges")).toHaveText("정회원");
  await expect(member.locator("aside .founder-badge")).toHaveCount(0);
  await changeFounder("창립 회원 지정");
  await expect(member.locator("main .member-badges")).toHaveText(
    "정회원창립회원",
  );
  await expect(member.locator("aside .founder-badge")).toHaveText("창립회원");
  await expect(member.locator(".operator-badge")).toHaveCount(0);
  await host.close();
  await member.close();
});
test("모바일 회의 안건에서 선거 후보를 정해야 시작할 수 있다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page, "captain");
  await page.getByText("회의 입장").click();
  await page.getByRole("button", { name: "안건 등록", exact: true }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("안건명").fill("기록부장 선임");
  await dlg.getByLabel("투표 종류").selectOption("후보 미정");
  await dlg.getByRole("button", { name: "안건 등록", exact: true }).click();
  const card = page.locator(".ballot").filter({ hasText: "기록부장 선임" });
  await expect(card.getByText("후보 등록", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "투표 시작" })).toHaveCount(0);
  await card.getByText("후보 등록", { exact: true }).click();
  await dlg.getByLabel(/동의한 후보/).fill("김타자");
  await dlg.getByRole("button", { name: "후보 등록", exact: true }).click();
  await expect(
    card.getByText("단독 후보 · 김타자", { exact: true }),
  ).toBeVisible();
  await expect(card.getByRole("button", { name: "투표 시작" })).toBeVisible();
  await fit(page);
});
