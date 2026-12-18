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
test("모바일 정회원의 투표와 응답 유실 후 재확인, PC 실시간 집계", async ({
  browser,
}) => {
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
  await member.locator(".agenda-toggle").click();
  await expect(member.getByRole("radio")).toHaveCount(0);
  await member.getByRole("button", { name: /현재 투표로 이동/ }).click();
  await expect(member.locator(".agenda-toggle")).toBeFocused();
  await member.evaluate(() => window.scrollTo(0, 0));

  member.on("dialog", async (d) => d.accept());
  await member.getByText("찬성", { exact: true }).click();
  await member.screenshot({
    path: "test-results/meeting-mobile.png",
    fullPage: true,
  });
  let attempts = 0;
  await member.route("**/_practice", async (route) => {
    if (route.request().postDataJSON().action !== "cast")
      return route.continue();
    if (++attempts === 1) return route.abort("internetdisconnected");
    const accepted = await route.fetch();
    expect(accepted.ok()).toBe(true);
    return route.abort("connectionreset");
  });
  const submit = member.getByRole("button", { name: "투표 제출" });
  const warning = member.getByText(/접수 여부를 다시/);
  await submit.click();
  await expect(warning).toBeVisible();
  await expect(host.getByText("5 / 8명 참여")).toBeVisible();
  await submit.click();
  await expect(member.getByText(/정상 접수됐습니다/)).toBeVisible();
  await expect(warning).toHaveCount(0, { timeout: 1500 });
  await expect(submit).toHaveCount(0);
  expect(attempts).toBe(2);
  await expect(host.getByText("6 / 8명 참여")).toBeVisible();
  await host.getByRole("button", { name: "투표 마감", exact: true }).click();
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
  await p.goto("/#/schedule/2027-04-10");
  const meetingEvent = p
    .locator("main .article")
    .filter({ hasText: "홈스틸 OB 창립총회" });
  await expect(meetingEvent).toHaveJSProperty("open", false);
  await meetingEvent.locator("summary").click();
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
  await host.getByText("회의자료 등록").click();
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
  await host.getByText("자료 목록과 다운로드").click();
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
  await projector.getByRole("button", { name: "전체 화면 보기" }).click();
  const publicView = projector.locator(".slide-surface");
  await publicView
    .getByRole("button", { name: "안건 목록 열기", exact: true })
    .click();
  await expect(publicView.locator(".agenda-item").first()).toBeVisible();
  await expect(publicView.getByRole("radio")).toHaveCount(0);
  await expect(
    publicView.getByRole("button", {
      name: /투표 시작|무효 처리|투표 제출|판정 기준/,
    }),
  ).toHaveCount(0);
  await publicView.getByRole("button", { name: "전체 화면 종료" }).click();
  await projector.close();
  await enter(guest, "rookie");
  await guest.getByText("회의 입장").click();
  await expect(guest.locator("canvas")).toBeVisible();
  await guest.getByText("자료 목록과 다운로드").click();
  await expect(guest.getByText("원본 저장")).toHaveCount(0);
  await assertDownload(guest, "PDF 저장", "slides.pdf", pdf);
  await host.getByRole("button", { name: "안건 등록", exact: true }).click();
  const add = host.getByRole("dialog");
  await add.getByLabel("안건명").fill("정기 교류전 개최의 건");
  await add.getByLabel("기명 투표로 진행").check();
  await add.getByRole("button", { name: "안건 등록", exact: true }).click();
  await expect(add).toHaveCount(0);
  const material = host.locator(".file-list");
  await material.locator("summary").click();
  await host.setViewportSize({ width: 1440, height: 880 });
  await host.evaluate(() => window.scrollTo(0, 0));
  await host.screenshot({ path: "test-results/meeting-host.png" });
  await host.getByRole("button", { name: "전체 화면 발표" }).click();
  const full = host.locator(".slide-surface");
  await expect(full.locator("canvas")).toBeVisible();
  await expect(full.locator(".agenda-drawer")).toHaveCount(0);
  await expect
    .poll(() =>
      host.evaluate(
        () => !!document.fullscreenElement || !document.fullscreenEnabled,
      ),
    )
    .toBe(true);
  await host.keyboard.press("ArrowRight");
  await expect(full.getByText(/2 \/ 2 쪽/)).toBeVisible();
  await expect(guest.getByText(/2 \/ 2 쪽/)).toBeVisible();
  await full.getByLabel("발표 쪽 선택").selectOption("1");
  await expect(guest.getByText(/1 \/ 2 쪽/)).toBeVisible();
  await full
    .getByRole("button", { name: "안건 목록 열기", exact: true })
    .click();
  const sidebar = full.locator(".agenda-drawer");
  await expect(
    sidebar.getByRole("button", { name: "안건 목록 닫기" }),
  ).toBeFocused();
  await sidebar.getByRole("button", { name: /정기 교류전/ }).click();
  const actOnPanel = async (name: string) => {
    await sidebar.getByRole("button", { name, exact: true }).click();
    const modal = sidebar.locator("dialog[open]");
    await modal.getByRole("button", { name, exact: true }).click();
    await expect(modal).toHaveCount(0);
  };
  await actOnPanel("투표 시작");
  await expect(sidebar.getByText("투표 중", { exact: true })).toBeVisible();
  await expect(sidebar.getByRole("radio")).toHaveCount(0);
  const voter = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await enter(voter, "batter");
  await voter.getByText("회의 입장").click();
  voter.once("dialog", (d) => d.accept());
  await voter.getByRole("radio", { name: "찬성", exact: true }).check();
  await voter.getByRole("button", { name: "투표 제출", exact: true }).click();
  await expect(voter.getByText(/정상 접수됐습니다/)).toBeVisible();
  await expect(sidebar.getByText("1 / 8명 참여")).toBeVisible();
  await expect(sidebar.locator(".results")).toHaveCount(0);
  await expect(sidebar).not.toContainText("김타자");
  await voter.close();
  await sidebar.getByRole("button", { name: "안건 목록 닫기" }).focus();
  await host.keyboard.press("ArrowRight");
  await expect(full.getByText(/2 \/ 2 쪽/)).toBeVisible();
  await host.keyboard.press("ArrowLeft");
  await expect(full.getByText(/1 \/ 2 쪽/)).toBeVisible();
  await host.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>(".slide-fit canvas");
    return (
      c &&
      c.width > 2000 &&
      c.getContext("2d")!.getImageData(2, 2, 1, 1).data[0] > 75
    );
  });
  await expect(sidebar.getByRole("button", { name: "투표 제출" })).toHaveCount(
    0,
  );
  await fit(host);
  await full.locator(".slide-fit").click();
  await host.mouse.move(0, 0);
  await host.screenshot({ path: "test-results/presentation.png" });
  await actOnPanel("투표 일시정지");
  await actOnPanel("투표 재개");
  await actOnPanel("투표 마감");
  await expect(sidebar.locator(".results")).toBeVisible();
  await expect(sidebar.locator(".results")).toContainText("1표");
  await expect(sidebar.locator(".results")).not.toContainText("김타자");
  await sidebar.getByRole("button", { name: "안건 목록 닫기" }).click();
  await expect(
    full.getByRole("button", { name: "안건 목록 열기", exact: true }),
  ).toBeFocused();
  await full.getByRole("button", { name: "전체 화면 종료" }).click();
  await expect(full).toBeHidden();
  await expect(host.locator("#ballot-panel .results")).toContainText("김타자");
  await host.setViewportSize({ width: 375, height: 775 });
  await host.evaluate(() =>
    Object.defineProperty(document, "fullscreenEnabled", {
      value: false,
      configurable: true,
    }),
  );
  await host.getByRole("button", { name: "전체 화면 발표" }).click();
  await full
    .getByRole("button", { name: "안건 목록 열기", exact: true })
    .click();
  await expect(sidebar).toBeVisible();
  await fit(host);
  await host.screenshot({ path: "test-results/presentation-mobile.png" });
  await host.keyboard.press("Escape");
  await expect(sidebar).toHaveCount(0);
  await expect(full).toBeVisible();
  await expect(
    full.getByRole("button", { name: "안건 목록 열기" }),
  ).toBeFocused();
  await host.keyboard.press("Escape");
  await expect(full).toBeHidden();
  await host.setViewportSize({ width: 1280, height: 820 });
  await material.locator("summary").click();
  await expect(
    guest.getByRole("button", { name: /마감 정기 교류전/ }),
  ).toBeVisible();
  await expect(guest.getByText(/1 \/ 2 쪽/)).toBeVisible();
  await guest.getByText("동기화 해제").click();
  await expect(guest.getByText("자유 열람", { exact: true })).toBeVisible();
  const received = guest.waitForResponse(
    async (r) =>
      r.url().endsWith("/_practice") &&
      r.ok() &&
      (await r.json()).data?.meetings[0]?.page === 2,
  );
  await host.getByLabel("다음 쪽").click();
  await expect(host.getByText(/2 \/ 2 쪽/)).toBeVisible();
  await received;
  await expect(guest.getByText(/1 \/ 2 쪽/)).toBeVisible();
  await guest.getByText("발표 따라가기").click();
  await expect(guest.getByText(/2 \/ 2 쪽/)).toBeVisible();
  await fit(guest);
  await guest.getByRole("button", { name: "PDF 저장" }).click();
  await expect(guest.getByRole("link", { name: "기기에 저장" })).toBeVisible();
  await host
    .getByRole("button", { name: "자료 공개 범위 수정", exact: true })
    .click();
  const access = host.getByRole("dialog");
  await access.getByRole("combobox", { name: "PDF" }).selectOption("관리자");
  await access.getByRole("button", { name: "자료 공개 범위 수정" }).click();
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
  const entry = host.getByRole("button", {
    name: "수입·지출 등록",
    exact: true,
  });
  await entry.click();
  const form = host.getByRole("dialog");
  const key = form.locator('[name="requestId"]');
  const first = await key.inputValue();
  await form.getByLabel("공개 항목명").fill("모의 대관비");
  await form.getByLabel("금액").fill("12000");
  await form.getByLabel("지출로 등록").check();
  await expect(key).toHaveValue(first);
  await form.getByRole("button", { name: "수입·지출 등록" }).click();
  await expect(form).toBeHidden();
  await expect(p.getByText("모의 대관비")).toBeVisible();
  await p.setViewportSize({ width: 1440, height: 900 });
  await fit(p);
  await p.screenshot({ path: "test-results/finance.png", fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 });
  await fit(p);
  await p.screenshot({
    path: "test-results/finance-mobile.png",
    fullPage: true,
  });
  await entry.click();
  await expect(key).not.toHaveValue(first);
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
  await member.goto("/#/home");
  await member.getByText("회의 입장").click();
  await member.getByRole("link", { name: "회의장 화면 열기" }).waitFor();
  await member.goto(member.url().replace("#/meet/", "#/screen/"));
  await expect(member.locator(".stage")).toBeVisible();
  await update();
  await expect(member.getByText("회의장 화면이 중지되었습니다")).toBeVisible();
  await expect(member.locator("body")).not.toContainText("오투수");
  await expect(member.locator(".shell, .stage, form")).toHaveCount(0);
  await member.screenshot({ path: "test-results/projector-stopped.png" });
  await member.setViewportSize({ width: 360, height: 800 });
  await fit(member);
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
  const entry = page
    .locator(".agenda-item")
    .filter({ hasText: "기록부장 선임" });
  await entry.getByRole("button", { name: /기록부장 선임/ }).click();
  const card = entry.locator(".ballot");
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

test("고정 공지 안의 투표와 투표 페이지는 같은 집계와 마감을 사용한다", async ({
  browser,
}) => {
  const admin = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  const user = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await enter(admin, "captain");
  await admin.getByRole("link", { name: "공지사항", exact: true }).click();
  await admin.getByRole("button", { name: "공지 작성" }).click();
  const d = admin.getByRole("dialog");
  const title = "봄 정기모임 안내";
  await d.getByLabel("제목").fill(title);
  await d
    .getByLabel("내용", { exact: true })
    .fill("정기모임에 참석하실 분은 아래에서 시간을 선택해 주세요.");
  await d.getByLabel(/중요 공지로 게시/).check();
  await d.getByLabel("준회원에게도 공개").check();
  await d.getByLabel("본문에 투표 추가").check();
  await d.getByLabel("안건명").fill("희망하는 모임 시간");
  await d.getByLabel(/선택지 또는 후보/).fill("오전 10시\n오후 2시");
  await d.getByText("이메일 발송 설정").click();
  await d.getByLabel("정회원에게만 이메일 발송").check();
  await d.getByRole("button", { name: "공지 작성" }).click();
  await expect(d).toHaveCount(0);
  await admin.getByRole("button", { name: "공지 작성" }).click();
  await d.getByLabel("제목").fill("일반 소식");
  await d.getByLabel("내용", { exact: true }).fill("모임 후기");
  await d.getByRole("button", { name: "공지 작성" }).click();
  await expect(d).toHaveCount(0);
  await expect(
    admin.locator("main .article summary").filter({ hasText: "일반 소식" }),
  ).toBeVisible();
  await expect(admin.locator("main .article").first()).toContainText(title);
  await expect(admin.locator("main .article[open]")).toHaveCount(0);
  for (const post of await admin.locator("main .article").all()) {
    await expect(post).not.toHaveCSS("box-shadow", /inset/);
    await expect(post).toHaveCSS("border-left-width", "1px");
  }
  await fit(admin);
  await admin.screenshot({ path: "test-results/notice-list.png" });
  await admin
    .locator("main .article")
    .filter({ hasText: title })
    .locator("summary")
    .click();
  await enter(user, "batter");
  await user.getByRole("link", { name: /봄 정기모임 안내/ }).click();
  const card = user.locator(".article").filter({ hasText: title });
  await expect(card.getByText("희망하는 모임 시간")).toBeVisible();
  await expect(card.locator(".ballot")).toHaveCSS("border-left-width", "1px");
  await expect(card.locator("summary em")).toHaveText("중요 공지");
  await fit(user);
  await user.screenshot({
    path: "test-results/notice-poll.png",
    fullPage: true,
  });
  user.on("dialog", (x) => x.accept());
  await card.getByText("오전 10시").click();
  await card.getByRole("button", { name: "투표 제출" }).click();
  await card.getByText("투표 페이지에서 보기").click();
  const standalone = user
    .locator(".ballot")
    .filter({ hasText: "희망하는 모임 시간" });
  await expect(standalone.getByText(/정상 접수/)).toBeVisible();
  const inline = admin
    .locator(".article")
    .filter({ hasText: title })
    .locator(".ballot");
  await expect(inline.getByText(/1 \/ 10명 참여/)).toBeVisible();
  await inline.getByText("리마인드 메일", { exact: true }).click();
  await expect(d).toContainText("발송 대상 9명");
  await admin.setViewportSize({ width: 390, height: 844 });
  await d.getByLabel("정회원으로 한정").check();
  await expect(d).toContainText("발송 대상 9명");
  await fit(admin);
  await admin.screenshot({ path: "test-results/reminder-mobile.png" });
  await d.getByLabel("수신 대상과 인원을 확인했습니다.").check();
  await d.getByRole("button", { name: "발송 연습" }).click();
  await admin.setViewportSize({ width: 1440, height: 960 });
  await expect(inline).toContainText("9명 발송 연습 완료");
  await inline.getByRole("button", { name: "마감", exact: true }).click();
  await d.getByRole("button", { name: "마감", exact: true }).click();
  await expect(standalone.getByText(/집계 완료/)).toBeVisible();
  await expect(standalone.getByText(/1표/)).toBeVisible();
  await admin.evaluate(() => window.scrollTo(0, 0));
  await admin.screenshot({
    path: "test-results/notice-results.png",
    fullPage: true,
  });
  await admin.close();
  await user.close();
});

test("모바일에서 일정에 주소와 좌표를 저장하고 지도와 연동 투표를 확인한다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 840 });
  await enter(page, "captain");
  await page.getByRole("button", { name: "메뉴", exact: true }).click();
  await page.getByRole("link", { name: "일정", exact: true }).click();
  await page.getByRole("button", { name: "일정 작성" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("제목").fill("봄 연습");
  await dlg.getByLabel("일시 (한국시간)").fill("2028-06-20T10:00");
  await dlg.getByLabel("장소", { exact: true }).fill("야구장");
  await dlg.getByLabel(/도로명 주소/).fill("예시로 123");
  await dlg.getByText("위도·경도 직접 입력").click();
  await dlg.getByLabel("위도", { exact: true }).fill("37.51");
  await dlg.getByLabel("경도", { exact: true }).fill("127.07");
  await dlg.getByLabel("내용", { exact: true }).fill("연습 안내");
  await dlg.getByRole("button", { name: "일정 작성" }).click();
  const card = page.locator("main .article").filter({ hasText: "봄 연습" });
  await expect(card).toHaveJSProperty("open", false);
  await card.locator("summary").click();
  await expect(
    card.getByRole("link", { name: "카카오맵 열기" }),
  ).toHaveAttribute("href", /37\.51,127\.07/);
  await card.getByText("지도 보기", { exact: true }).click();
  await expect(card.locator(".ob-pin")).toBeVisible();
  await fit(page);
  await card.getByRole("button", { name: "글에 투표 추가" }).click();
  await dlg.getByLabel("안건명").fill("참석하시나요?");
  await dlg.getByLabel(/선택지 또는 후보/).fill("참석\n불참");
  await dlg.getByRole("button", { name: "글에 투표 추가" }).click();
  await expect(card).toContainText("참석하시나요?");
  await card.getByText("투표 페이지에서 보기").click();
  await expect(page.locator("main .ballot").first()).toContainText(
    "참석하시나요?",
  );
  await fit(page);
});

test("두 고정 일정과 월별 달력에서 날짜 이동·같은 날 여러 건·직접 링크·모바일 확인", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await enter(page, "captain");
  await page.getByRole("link", { name: "일정", exact: true }).click();
  const d = page.getByRole("dialog");
  const make = async (title: string, date: string, pin = false) => {
    await page.getByRole("button", { name: "일정 작성" }).click();
    await d.getByLabel("제목").fill(title);
    await d.getByLabel("일시 (한국시간)").fill("2028-05-" + date);
    await d.getByLabel("장소", { exact: true }).fill("동문 야구장");
    if (pin) await d.getByLabel(/도로명 주소/).fill("가상로 123");
    await d.getByLabel("내용", { exact: true }).fill("모임 안내");
    if (pin) await d.getByLabel(/일정 상단에 고정/).check();
    await d.getByRole("button", { name: "일정 작성" }).click();
    await expect(d).toHaveCount(0);
  };
  await make("정기 훈련", "06T09:00");
  await make("선후배 교류전", "13T11:00", true);
  await make("봄 연습", "20T10:00", true);
  await make("정기 회의", "20T16:00");
  await make("동문 친선전", "27T15:00");
  const cal = page.getByRole("region", { name: "월별 일정" });
  await expect(
    page.getByRole("region", { name: "고정 일정" }).getByRole("link"),
  ).toHaveCount(2);
  await cal.getByRole("button", { name: "이전 달" }).click();
  await expect(cal).toContainText("2028년 4월");
  await cal.getByRole("button", { name: "다음 달" }).click();
  await expect(cal).toContainText("2028년 5월");
  const day = cal.getByRole("button", { name: /5월 20일 .*일정 2건/ });
  await day.click();
  await expect(page.locator("main .article")).toHaveCount(2);
  await expect(page.locator("main .article[open]")).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(0, 0);
  await fit(page);
  await page.screenshot({ path: "test-results/calendar.png", fullPage: true });
  await day.press("ArrowRight");
  await expect(cal.getByRole("button", { name: /5월 21일/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("등록된 일정이 없습니다.")).toBeVisible();
  await cal.getByRole("button", { name: "오늘" }).click();
  await expect(cal.locator('[aria-current="date"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.setViewportSize({ width: 375, height: 860 });
  await page.getByRole("link", { name: /고정 일정.*봄 연습/ }).click();
  await expect(page.locator("main .article")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "카카오맵 열기" })).toBeVisible();
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => window.scrollTo(0, 0));
  await fit(page);
  await expect(page.locator("main .article[open]")).toHaveCount(1);
  await page.locator("main .article[open] summary").click();
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "test-results/calendar-mobile.png",
    fullPage: true,
  });
  await page.reload();
  await expect(page.locator("main .article")).toHaveCount(2);
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await page.clock.setFixedTime(new Date("2028-05-19T15:00:00Z"));
  await page.goto("/#/home");
  await expect(
    page.getByRole("link", { name: "2028.05.20 10:00 봄 연습", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator("main").getByText("동문 친선전", { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator("main").getByText("선후배 교류전", { exact: true }),
  ).toHaveCount(0);
});

test("운영자 정회원 승인 확인창은 연습 환경의 미발송 상태를 알린다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page, "captain");
  await page.goto("/#/people");
  const row = page.locator("main .row").filter({ hasText: "최신입" });
  await row.getByRole("button", { name: "정회원 승인" }).click();
  const d = page.getByRole("dialog");
  await expect(d).toContainText(
    "이 환경에서는 승인 이메일이 발송되지 않습니다.",
  );
  await fit(page);
  await page.screenshot({ path: "test-results/approval-mobile.png" });
  await d.getByRole("button", { name: "정회원 승인" }).click();
  await expect(row.getByRole("button", { name: "준회원 전환" })).toBeVisible();
});

test("총회 연습실에서 가상 출석과 모의 투표 후 초기화한다", async ({
  page,
}) => {
  await enter(page, "captain");
  await page.goto("/?rehearsal=1#/meet/practice-founding");
  await expect(page.getByText("총회 연습 · 가상 회원 전용")).toBeVisible();
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const act = async (name: string) => {
    await btn(name).first().click();
    const modal = page.getByRole("dialog");
    await modal.getByRole("button", { name, exact: true }).click();
    await expect(modal).toHaveCount(0);
  };
  await act("회의 시작");
  await act("가상 회원 일괄 출석");
  await expect(page.getByText("10명 출석", { exact: true })).toBeVisible();
  await act("투표 시작");
  await expect(btn("가상 회원 투표")).toBeVisible();
  await expect(
    page
      .getByRole("link", { name: "회의장 화면 열기" })
      .evaluate((a) => (a as HTMLAnchorElement).href),
  ).resolves.toContain("?rehearsal=1#/screen/");
  await fit(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-results/rehearsal.png", fullPage: true });
  await act("가상 회원 투표");
  await expect(page.getByText("9 / 10명 참여")).toBeVisible();
  await page.getByRole("radio", { name: "찬성", exact: true }).check();
  page.once("dialog", (d) => d.accept());
  await btn("투표 제출").click();
  await expect(page.getByText("10 / 10명 참여")).toBeVisible();
  await act("투표 마감");
  await expect(page.getByText(/가결/).first()).toBeVisible();
  await act("회의 종료");
  await page.setViewportSize({ width: 390, height: 844 });
  await act("연습 초기화");
  await expect(btn("회의 시작")).toBeVisible();
  await expect(btn("가상 회원 투표")).toHaveCount(0);
  await fit(page);
});
