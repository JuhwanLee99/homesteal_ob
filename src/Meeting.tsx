import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ChevronLeft,
  ChevronRight,
  Monitor,
  FileText,
  Download,
} from "lucide-react";
import {
  Action,
  Fields,
  Form,
  Check,
  MailFields,
  Modal,
  Empty,
  Title,
  dateLabel,
  useApp,
  type Room,
} from "./ui";
import { VoteCard, NewVote } from "./Voting";
import { rehearsal, upload, readFile } from "./api";
import type { Asset } from "../functions/src/model";
import type { PDFDocumentProxy } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
async function loadPDF(blob: Blob) {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = worker;
  return lib.getDocument({ data: await blob.arrayBuffer() }).promise;
}
function Pdf({ id, page }: { id: string; page: number }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [pdf, set] = useState<PDFDocumentProxy>(),
    [error, say] = useState("");
  useEffect(() => {
    let off = false,
      doc: PDFDocumentProxy | undefined;
    readFile(id)
      .then(loadPDF)
      .then((result) => {
        doc = result;
        if (!off) set(result);
        else void doc.loadingTask.destroy();
      })
      .catch(() =>
        say("자료를 열 수 없습니다. 파일과 접근 권한을 확인해 주세요."),
      );
    return () => {
      off = true;
      void doc?.loadingTask.destroy();
    };
  }, [id]);
  useEffect(() => {
    if (!pdf) return;
    let off = false,
      cancel = () => {};
    pdf
      .getPage(page)
      .then((p) => {
        if (off || !canvas.current) return;
        const c = canvas.current,
          base = p.getViewport({ scale: 1 }),
          viewport = p.getViewport({
            scale: Math.min(1700 / base.width, 2200 / base.height),
          });
        c.width = viewport.width;
        c.height = viewport.height;
        const task = p.render({ canvas: c, viewport });
        cancel = () => task.cancel();
        return task.promise;
      })
      .catch(() => {
        if (!off) say("페이지를 불러올 수 없습니다.");
      });
    return () => {
      off = true;
      cancel();
    };
  }, [page, pdf]);
  return error ? (
    <p role="alert">{error}</p>
  ) : (
    <>
      {!pdf && <p>발표자료 여는 중…</p>}
      <canvas
        className="w-full"
        ref={canvas}
        aria-label={"회의자료 " + page + "쪽"}
      />
    </>
  );
}
function AddMaterial({ g }: { g: Room }) {
  const { run } = useApp(),
    scopes = ["관리자", "정회원", "준회원"];
  return (
    <Modal label="자료 등록">
      {(close) => (
        <Form
          submit="자료 등록"
          onSave={async (p, f) => {
            const original = f.get("original") as File,
              pdf = f.get("pdf") as File;
            const doc = await loadPDF(pdf).catch(() => {
              throw Error("발표용 PDF를 확인해 주세요.");
            });
            const pages = doc.numPages;
            await doc.loadingTask.destroy();
            const data = {
              action: "material",
              id: g.id,
              title: p.title,
              pages,
              pdf: await upload(pdf, String(p.pdfScope)),
              ...(original.size
                ? { original: await upload(original, String(p.originalScope)) }
                : {}),
            };
            if (await run(data)) close();
          }}
        >
          <label>
            자료명
            <input name="title" required />
          </label>
          <label>
            발표용 PDF
            <input type="file" name="pdf" required accept=".pdf" />
          </label>
          <Fields
            label="PDF 공개 범위"
            name="pdfScope"
            options={scopes}
            value="정회원"
          />
          <label>
            원본 (선택)
            <input type="file" name="original" accept=".ppt,.pptx,.doc,.docx" />
          </label>
          <Fields
            label="원본 공개 범위"
            name="originalScope"
            options={scopes}
          />
          <p>
            파일당 최대 25MB입니다. 불필요한 개인정보는 가리고 등록해 주세요.
          </p>
        </Form>
      )}
    </Modal>
  );
}
function Attendance({ g }: { g: Room }) {
  const { data, run } = useApp();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);
  const url =
    location.origin +
    (rehearsal ? "/?rehearsal=1" : "/") +
    "#/meet/" +
    g.id +
    "/" +
    g.qr;
  return (
    <details className="card">
      <summary>출석 관리 · {g.attendance.length}명 출석</summary>
      <div className="stack mt-4">
        {g.expires > now ? (
          <>
            <QRCodeSVG value={url} size={190} marginSize={3} />
            <p>{new Date(g.expires).toLocaleTimeString("ko-KR")}까지 유효</p>
          </>
        ) : (
          <p>QR 코드가 만료됐습니다.</p>
        )}
        <button
          className="secondary"
          onClick={() => run({ action: "refreshQr", id: g.id })}
        >
          출석 QR 갱신
        </button>
        {data.contacts
          .filter((x) => g.all || x.full)
          .map((x) => (
            <div className="between" key={x.id}>
              <span>
                {x.name} · {x.full ? "정회원" : "준회원"}
              </span>
              <Action
                label={g.attendance.includes(x.id) ? "출석 취소" : "직접 출석"}
                command={{
                  action: g.attendance.includes(x.id)
                    ? "removeAttendance"
                    : "attend",
                  id: g.id,
                  member: x.id,
                }}
              >
                <p>{x.name} 회원의 출석을 변경할까요?</p>
              </Action>
            </div>
          ))}
      </div>
    </details>
  );
}
type SaveWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string;
  }) => Promise<FileSystemFileHandle>;
};

function SaveToFolder({ name, blob }: { name: string; blob: Blob }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const expired = useRef(false);
  useEffect(() => {
    expired.current = false;
    return () => {
      expired.current = true;
    };
  }, []);
  const target = window as SaveWindow;
  if (typeof target.showSaveFilePicker !== "function") return null;
  async function save() {
    if (saving || !target.showSaveFilePicker) return;
    setSaving(true);
    setMessage("");
    setFailed(false);
    try {
      const file = await target.showSaveFilePicker({ suggestedName: name });
      // The dialog may have expired or visibility may have changed while choosing a path.
      if (expired.current) return;
      const writer = await file.createWritable();
      if (expired.current) {
        await writer.abort();
        return;
      }
      await blob.stream().pipeTo(writer);
      setMessage(`${file.name} 저장이 완료됐습니다.`);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setMessage("저장을 취소했습니다.");
      } else {
        setFailed(true);
        setMessage(
          "파일을 저장하지 못했습니다. 다른 위치를 선택하거나 기기에 저장을 이용해 주세요.",
        );
      }
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="secondary"
        onClick={save}
        disabled={saving}
      >
        {saving ? "저장 중…" : "저장 위치 선택"}
      </button>
      {message && (
        <p className="break-all" role={failed ? "alert" : "status"}>
          {message}
        </p>
      )}
    </>
  );
}

// Both save paths use the same authorized bytes and expire together.
function MaterialDownload({ file, pdf }: { file: Asset; pdf: boolean }) {
  const [ready, setReady] = useState<{ url: string; blob: Blob }>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let closed = false,
      url = "";
    const abort = new AbortController();
    const dispose = () => {
      closed = true;
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
    setReady(undefined);
    setError("");
    let timer: number | undefined;
    readFile(file.id, abort.signal)
      .then((data) => {
        if (closed) return;
        if (!data.size) throw Error("빈 파일입니다.");
        const blob = pdf ? data.slice(0, data.size, "application/pdf") : data;
        url = URL.createObjectURL(blob);
        setReady({ url, blob });
        timer = window.setTimeout(() => {
          dispose();
          setReady(undefined);
          setError("저장 링크가 만료됐습니다. 다시 준비해 주세요.");
        }, 90000);
      })
      .catch(() => {
        if (!closed) {
          clearTimeout(timer);
          setError(
            "파일을 불러오지 못했습니다. 연결과 열람 권한을 확인해 주세요.",
          );
        }
      });
    return () => {
      clearTimeout(timer);
      dispose();
    };
  }, [file.id, attempt, pdf]);
  return (
    <div className="stack">
      <strong className="break-all">{file.name}</strong>
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button onClick={() => retry((x) => x + 1)}>다시 준비</button>
        </>
      ) : !ready ? (
        <p role="status">파일을 준비하고 있습니다…</p>
      ) : (
        <>
          <p role="status">
            {ready.blob.size.toLocaleString("ko-KR")}바이트 · 90초 동안 저장할
            수 있습니다.
          </p>
          <a className="button" href={ready.url} download={file.name}>
            <Download size={17} />
            기기에 저장
          </a>
          <SaveToFolder name={file.name} blob={ready.blob} />
          <p>
            저장이 시작되지 않으면 링크를 길게 누르거나 마우스 오른쪽 버튼으로
            눌러 저장하세요.
          </p>
        </>
      )}
    </div>
  );
}
function DownloadAction({ file, pdf = false }: { file: Asset; pdf?: boolean }) {
  return (
    <Modal small label={pdf ? "PDF 저장" : "원본 저장"}>
      {() => <MaterialDownload key={file.id} file={file} pdf={pdf} />}
    </Modal>
  );
}
function Presentation({ g, screen }: { g: Room; screen: boolean }) {
  const { can, run } = useApp(),
    host = can("회의") && !screen && !g.finished;
  const [local, browse] = useState<{ file: string; page: number } | null>(null);
  const id = local?.file || g.current,
    page = local?.page || g.page,
    selected = g.files.find(
      (f) =>
        f.id === id &&
        f.pdf &&
        (!screen ||
          f.pdf.scope === "준회원" ||
          (!g.all && f.pdf.scope === "정회원")),
    );
  const move = (file: string, n: number) => {
    if (host && !local)
      void run({ action: "present", id: g.id, file, page: n });
    else browse({ file, page: n });
  };
  return (
    <section className="card stack">
      <div className="between">
        <h2>{selected?.title || "회의자료"}</h2>
        {!screen && g.files.length > 0 && (
          <button
            className="secondary"
            onClick={() => browse(local ? null : { file: id, page })}
          >
            {local ? "발표 따라가기" : host ? "개인 열람" : "동기화 해제"}
          </button>
        )}
      </div>
      {selected?.pdf ? (
        <>
          <Pdf id={selected.pdf.id} key={selected.pdf.id} page={page} />
          <div className="between">
            {!screen && (
              <button
                className="secondary"
                aria-label="이전 쪽"
                disabled={page <= 1}
                onClick={() => move(id, page - 1)}
              >
                <ChevronLeft size={18} />
              </button>
            )}
            <b>
              {page} / {selected.pages} 쪽{" "}
              {local ? "· 자유 열람" : host ? "· 발표 제어" : ""}
            </b>
            {!screen && (
              <button
                className="secondary"
                aria-label="다음 쪽"
                disabled={page >= selected.pages}
                onClick={() => move(id, page + 1)}
              >
                <ChevronRight size={18} />
              </button>
            )}
          </div>
        </>
      ) : (
        <Empty>
          {screen
            ? "회의 참석자 모두에게 공개된 발표자료만 표시됩니다."
            : "현재 열람할 발표자료가 없습니다."}
        </Empty>
      )}
      {!screen &&
        g.files.map((f) => (
          <div className="row" key={f.id}>
            <b>{f.title}</b>
            <div className="actions">
              {f.pdf && (
                <button className="link" onClick={() => move(f.id, 1)}>
                  <FileText size={16} />
                  {host && !local ? "발표" : "PDF 열기"}
                </button>
              )}
              {f.pdf && <DownloadAction key={f.pdf.id} file={f.pdf} pdf />}
              {f.original && (
                <DownloadAction key={f.original.id} file={f.original} />
              )}
              {host && !rehearsal && f.pdf && (
                <Action
                  label="공개 범위"
                  small
                  command={{ action: "sharing", id: g.id, file: f.id }}
                >
                  <Fields
                    name="pdfScope"
                    label="PDF"
                    options={["관리자", "정회원", "준회원"]}
                    value={f.pdf.scope}
                  />
                  {f.original && (
                    <Fields
                      name="originalScope"
                      label="원본"
                      options={["관리자", "정회원", "준회원"]}
                      value={f.original.scope}
                    />
                  )}
                </Action>
              )}
            </div>
          </div>
        ))}
      {host && !rehearsal && <AddMaterial g={g} />}
    </section>
  );
}
function RoomPage({ g, screen }: { g: Room; screen: boolean }) {
  const { data, can, route, run } = useApp(),
    host = can("회의") && !screen;
  const votes = data.ballots.filter((v) => v.meeting === g.id);
  const current =
    votes.find((v) => ["진행", "정지"].includes(v.status)) ||
    votes.filter((v) => v.closed).sort((a, b) => b.closed - a.closed)[0];
  const qr = route[2],
    tried = useRef("");
  useEffect(() => {
    if (!screen && qr && tried.current !== qr) {
      tried.current = qr;
      void run({ action: "attend", id: g.id, qr }).then((ok) => {
        if (ok) location.replace("#/meet/" + g.id);
      });
    }
  }, [qr, g.id, screen, run]);
  return (
    <>
      <Title
        title={g.title}
        kicker={g.open ? "LIVE MEETING" : g.finished ? "ARCHIVE" : "MEETING"}
      >
        {host && (
          <a
            href={"#/screen/" + g.id}
            target="_blank"
            rel="noreferrer"
            className="button secondary"
          >
            <Monitor size={16} />
            회의장 화면
          </a>
        )}
      </Title>
      {!screen && (
        <div className="between">
          <p>
            {dateLabel(g.date)} · {g.place} ·{" "}
            {g.attended
              ? "출석 완료"
              : g.open
                ? "출석 전"
                : g.finished
                  ? "종료"
                  : "준비 중"}
          </p>
          {host &&
            !g.finished &&
            (g.open ? (
              <Action
                label="회의 종료"
                command={{ action: "finish", id: g.id }}
              />
            ) : (
              <Action label="회의 시작" command={{ action: "start", id: g.id }}>
                {rehearsal ? (
                  <p>
                    가상 회원으로 회의 진행을 연습합니다. 실제 알림과 메일은
                    발송되지 않습니다.
                  </p>
                ) : (
                  <MailFields />
                )}
              </Action>
            ))}
        </div>
      )}
      {rehearsal && host && (
        <div className="card between">
          <div>
            <strong>진행 연습</strong>
            <p>
              {g.finished
                ? "다시 연습하려면 초기화해 주세요."
                : g.open
                  ? "출석 후 안건을 시작하면 가상 회원의 투표를 진행할 수 있습니다."
                  : "회의 시작 후 출석과 표결을 연습할 수 있습니다."}
            </p>
          </div>
          <div className="actions">
            {g.open && g.attendance.length < g.roster && (
              <Action
                label="가상 회원 일괄 출석"
                command={{ action: "practiceAttendance", id: g.id }}
              >
                <p>
                  진행자 본인을 포함해 가상 창립회원 {g.roster}명 모두 출석
                  처리할까요?
                </p>
              </Action>
            )}
            <Action
              small
              label="연습 초기화"
              command={{ action: "practiceReset", confirm: true }}
            >
              <p>
                현재 연습의 출석, 후보, 투표 기록과 발표 위치를 지우고 회의 시작
                전으로 돌아갑니다.
              </p>
            </Action>
          </div>
        </div>
      )}
      {host && g.open && <Attendance g={g} />}
      {!screen && (g.details || (host && !g.finished)) && (
        <details className="card" open={!g.open && !!g.details}>
          <summary>회의 내용과 안건 안내</summary>
          {g.details && <p className="whitespace-pre-wrap">{g.details}</p>}
          {host && !g.finished && (
            <Action
              small
              label="회의 내용 수정"
              command={{ action: "meetingDetails", id: g.id }}
            >
              <label>
                회의 내용과 안건 안내
                <textarea
                  name="details"
                  rows={12}
                  maxLength={8000}
                  defaultValue={g.details}
                />
              </label>
            </Action>
          )}
        </details>
      )}
      <div className="room" id="room">
        <div>
          <Presentation g={g} screen={screen} />
        </div>
        <div className="stack" id="ballot-panel">
          <div className="between">
            <h2>안건 목록</h2>
            {!screen && can("투표") && !g.finished && <NewVote room={g} />}
          </div>
          {!votes.length && <Empty>등록된 안건이 없습니다.</Empty>}
          {screen ? (
            <>
              {votes.map((v) => (
                <p key={v.id}>
                  {v.title} · {v.status}
                </p>
              ))}
              {current && <VoteCard v={current} screen />}
            </>
          ) : (
            [...votes]
              .sort(
                (a, b) =>
                  Number(b.id === current?.id) - Number(a.id === current?.id),
              )
              .map((v) => <VoteCard key={v.id} v={v} />)
          )}
        </div>
      </div>
    </>
  );
}
export function Meetings({ screen = false }: { screen?: boolean }) {
  const { data, can, route } = useApp(),
    room = data.meetings.find((g) => g.id === route[1]);
  if (route[1])
    return room ? (
      <RoomPage g={room} key={room.id + screen} screen={screen} />
    ) : (
      <Empty>회의가 없거나 접근할 수 없습니다.</Empty>
    );
  const events = data.articles.filter((a) => a.kind === "일정" && !a.cancelled);
  return (
    <>
      <Title title="회의실" kicker="MEETINGS">
        {!rehearsal && can("회의") && (
          <Action label="회의 만들기" primary command={{ action: "meeting" }}>
            <label>
              연결할 일정
              <select name="event" required>
                <option value="">일정 선택</option>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              재적 인원
              <input
                name="roster"
                type="number"
                min={1}
                required
                defaultValue={data.members.filter((x) => x.full).length}
              />
            </label>
            <Check name="foundersOnly" label="창립총회 · 창립 회원만 표결" />
            <label>
              회의 내용과 안건 안내 (선택)
              <textarea name="details" rows={6} maxLength={8000} />
            </label>
            <Check name="all" label="준회원도 회의 열람 가능" />
          </Action>
        )}
      </Title>
      {!data.meetings.length && <Empty>준비된 회의가 없습니다.</Empty>}
      {data.meetings.map((g) => (
        <a key={g.id} className="card row" href={"#/meet/" + g.id}>
          <div>
            <small>
              {g.open ? "진행 중" : g.finished ? "종료" : "준비 중"}
            </small>
            <h2>{g.title}</h2>
            <p>
              {dateLabel(g.date)} · {g.place}
            </p>
          </div>
          <ChevronRight />
        </a>
      ))}
    </>
  );
}
