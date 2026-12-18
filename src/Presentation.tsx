import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Maximize,
  Minimize,
  PanelRightOpen,
  X,
  Layers,
} from "lucide-react";
import { rehearsal, readFile } from "./api";
import { Empty, useApp, type Room, type Vote } from "./ui";
import { VoteCard, NewVote } from "./Voting";
import type { PDFDocumentProxy } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export async function loadPDF(blob: Blob) {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = worker;
  return lib.getDocument({ data: await blob.arrayBuffer() }).promise;
}

// Both views use one authorized download. Revoking access unmounts the whole viewer.
function useDocument(id: string) {
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [error, fail] = useState("");
  const [retry, attempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    let pdf: PDFDocumentProxy | undefined;
    readFile(id, request.signal)
      .then(loadPDF)
      .then((result) => {
        pdf = result;
        if (request.signal.aborted) void result.loadingTask.destroy();
        else setDoc(result);
      })
      .catch(() => {
        if (!request.signal.aborted)
          fail("자료를 열 수 없습니다. 파일과 열람 권한을 확인해 주세요.");
      });
    return () => {
      request.abort();
      void pdf?.loadingTask.destroy();
    };
  }, [id, retry]);
  return {
    doc,
    error,
    retry: () => {
      fail("");
      attempt((x) => x + 1);
    },
  };
}
function Slide({
  doc,
  page,
  large = false,
}: {
  doc: PDFDocumentProxy;
  page: number;
  large?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let off = false,
      cancel = () => {};
    fail(false);
    doc
      .getPage(page)
      .then((p) => {
        if (off || !canvas.current) return;
        const c = canvas.current,
          base = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({
          scale: Math.min(
            (large ? 2880 : 1700) / base.width,
            (large ? 2880 : 2200) / base.height,
          ),
        });
        c.width = viewport.width;
        c.height = viewport.height;
        const task = p.render({ canvas: c, viewport });
        cancel = () => task.cancel();
        return task.promise;
      })
      .catch(() => {
        if (!off) fail(true);
      });
    return () => {
      off = true;
      cancel();
    };
  }, [doc, page, large]);
  return (
    <>
      {failed && (
        <p role="alert">
          이 쪽을 불러오지 못했습니다. 다른 쪽을 선택해 주세요.
        </p>
      )}
      <canvas
        ref={canvas}
        hidden={failed}
        className="w-full"
        aria-label={"회의자료 " + page + "쪽"}
      />
    </>
  );
}

const running = (v: Vote) => v.status === "진행" || v.status === "정지";

export function Agenda({
  g,
  screen,
  drawer = false,
}: {
  g: Room;
  screen: boolean;
  drawer?: boolean;
}) {
  const { data, can } = useApp();
  const votes = data.ballots.filter((v) => v.meeting === g.id);
  const live = votes.find(running);
  const agenda = useRef<HTMLElement>(null);
  useEffect(() => {
    if (drawer && live) agenda.current?.parentElement?.scrollTo(0, 0);
  }, [drawer, live?.id]);
  const last = votes
    .filter((v) => v.closed)
    .sort((a, b) => b.closed - a.closed)[0];
  const [selection, pick] = useState<{ id: string; active?: string }>();
  const selected =
    selection?.active === live?.id && selection
      ? selection.id
      : (live?.id ?? last?.id ?? (drawer ? "" : votes[0]?.id));
  const list = live ? [live, ...votes.filter((v) => v !== live)] : votes;
  const reveal = (id: string) =>
    pick({ id: id === selected ? "" : id, active: live?.id });
  return (
    <section ref={agenda} className="agenda" aria-label="회의 안건">
      {!drawer && (
        <div className="between agenda-head">
          <h2>
            안건 목록 <span>{votes.length}</span>
          </h2>
          {!screen && can("투표") && !g.finished && <NewVote room={g} />}
        </div>
      )}
      {!votes.length && <Empty>등록된 안건이 없습니다.</Empty>}
      {list.map((v) => {
        const open = v.id === selected;
        const label =
          v.status === "준비" && v.kind === "후보 미정"
            ? "후보 미정"
            : v.status === "진행"
              ? "투표 중"
              : v.status === "정지"
                ? "일시정지"
                : v.status;
        return (
          <div key={v.id} className={"agenda-item" + (open ? " expanded" : "")}>
            <button
              type="button"
              aria-expanded={open}
              className="agenda-toggle"
              onClick={(e) => {
                const button = e.currentTarget;
                reveal(v.id);
                if (!open)
                  requestAnimationFrame(() =>
                    button.parentElement?.scrollIntoView({ block: "nearest" }),
                  );
              }}
            >
              <span className="agenda-state" data-status={v.status}>
                {label}
              </span>
              <span>
                {v.title}
                {v.round > 1 && " · " + v.round + "차"}
              </span>
              <ChevronDown size={18} aria-hidden />
            </button>
            {open && (
              <VoteCard v={v} screen={screen} presenting={drawer} compact />
            )}
          </div>
        );
      })}
    </section>
  );
}

type PagerProps = {
  page: number;
  pages: number;
  move: (page: number) => void;
  readOnly: boolean;
};
function PageControls({ page, pages, move, readOnly }: PagerProps) {
  const { busy } = useApp();
  if (readOnly)
    return (
      <b>
        {page} / {pages} 쪽
      </b>
    );
  return (
    <div className="slide-pager">
      <button
        className="secondary"
        title="이전 쪽"
        aria-label="이전 쪽"
        disabled={busy || page <= 1}
        onClick={() => move(page - 1)}
      >
        <ChevronLeft size={20} />
      </button>
      <label className="jump-page">
        <span aria-live="polite">
          {page} / {pages} 쪽
        </span>
        <select
          aria-label="발표 쪽 선택"
          value={page}
          disabled={busy}
          onChange={(e) => move(Number(e.target.value))}
        >
          {Array.from({ length: pages }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}쪽
            </option>
          ))}
        </select>
        <ChevronDown size={14} aria-hidden />
      </label>
      <button
        className="secondary"
        title="다음 쪽"
        aria-label="다음 쪽"
        disabled={busy || page >= pages}
        onClick={() => move(page + 1)}
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}

export function SlideViewer({
  id,
  title,
  g,
  screen,
  control,
  ...pager
}: PagerProps & {
  id: string;
  title: string;
  g: Room;
  screen: boolean;
  control: boolean;
}) {
  const { doc, error, retry } = useDocument(id);
  const { data, busy, error: actionError } = useApp();
  const root = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const dismiss = useRef<HTMLButtonElement>(null);
  const [full, expand] = useState(false),
    [drawer, show] = useState(false);
  const votes = data.ballots.filter((v) => v.meeting === g.id),
    live = votes.find(running);
  const open = () => {
    const panel = surface.current;
    if (!panel || !doc || root.current?.open) return;
    expand(true);
    root.current?.showModal();
    // A viewport-sized modal also works on devices without the Fullscreen API.
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      void panel.requestFullscreen?.().catch(() => {});
    }
  };
  const close = () => {
    if (
      document.fullscreenElement === surface.current &&
      document.fullscreenElement
    )
      void document.exitFullscreen().catch(() => {});
    root.current?.close();
    show(false);
    expand(false);
  };
  useEffect(() => {
    const panel = surface.current,
      dialog = root.current;
    const handle = () => {
      if (!document.fullscreenElement && dialog?.open) dialog.close();
    };
    document.addEventListener("fullscreenchange", handle);
    return () => {
      document.removeEventListener("fullscreenchange", handle);
      if (panel && document.fullscreenElement === panel)
        void document.exitFullscreen().catch(() => {});
    };
  }, [doc]);
  useEffect(() => {
    if (drawer) dismiss.current?.focus();
  }, [drawer]);
  function hide() {
    show(false);
    requestAnimationFrame(() => toggle.current?.focus());
  }
  function keys(e: KeyboardEvent<HTMLDialogElement>) {
    const target = e.target as HTMLElement;
    if (
      target.closest("dialog") !== root.current ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return;
    if (e.key === "Escape" && drawer) {
      e.preventDefault();
      hide();
      return;
    }
    if (
      pager.readOnly ||
      busy ||
      target.closest("input,textarea,select") ||
      (e.key.startsWith("Page") && target.closest(".agenda-drawer"))
    )
      return;
    const step = ["ArrowLeft", "PageUp"].includes(e.key)
      ? -1
      : ["ArrowRight", "PageDown"].includes(e.key)
        ? 1
        : 0;
    if (!step) return;
    e.preventDefault();
    const next = pager.page + step;
    if (next > 0 && next <= pager.pages) pager.move(next);
  }
  if (error)
    return (
      <div className="stack">
        <p role="alert">{error}</p>
        <button className="secondary" onClick={retry}>
          다시 불러오기
        </button>
      </div>
    );
  if (!doc) return <p role="status">발표자료 여는 중…</p>;
  return (
    <>
      <div className="slide-preview">
        {!full && <Slide doc={doc} page={pager.page} />}
      </div>
      <div className="between slide-actions">
        <PageControls {...pager} />
        <button onClick={open}>
          <Maximize size={17} aria-hidden />
          {control ? "전체 화면 발표" : "전체 화면 보기"}
        </button>
      </div>
      <dialog
        ref={root}
        aria-label="발표자료 전체 화면"
        className="slide-dialog"
        onKeyDown={keys}
        onClose={(e) => {
          if (e.target === root.current) close();
        }}
      >
        <div className="slide-surface" ref={surface}>
          {full && (
            <>
              <div className="slide-main">
                <div className="slide-fit">
                  <Slide doc={doc} page={pager.page} large />
                </div>
                <div className="slide-bar">
                  <div className="slide-name">
                    <b>
                      {rehearsal ? "연습 · " : ""}
                      {control
                        ? "발표 중"
                        : screen
                          ? "회의장 화면"
                          : "자료 열람"}
                    </b>
                    <span>{title}</span>
                  </div>
                  <PageControls {...pager} />
                  <div className="slide-tools">
                    {(control || screen) && (
                      <button
                        ref={toggle}
                        aria-expanded={drawer}
                        aria-label={
                          drawer ? "안건 목록 접기" : "안건 목록 열기"
                        }
                        onClick={() => (drawer ? hide() : show(true))}
                        className="slide-votes"
                      >
                        <PanelRightOpen size={19} aria-hidden />
                        <span>안건</span>
                        <b>
                          {live
                            ? live.status === "진행"
                              ? "투표 중"
                              : "일시정지"
                            : votes.length}
                        </b>
                      </button>
                    )}
                    <button
                      title="전체 화면 종료"
                      aria-label="전체 화면 종료"
                      onClick={close}
                    >
                      <Minimize size={20} />
                    </button>
                  </div>
                </div>
              </div>
              {drawer && (control || screen) && (
                <section className="agenda-drawer" aria-label="안건 사이드바">
                  <div className="between drawer-top">
                    <h2>
                      <Layers size={19} aria-hidden />
                      안건 목록 <span>{votes.length}</span>
                    </h2>
                    <button
                      className="secondary"
                      ref={dismiss}
                      onClick={hide}
                      aria-label="안건 목록 닫기"
                    >
                      <X size={20} />
                    </button>
                  </div>
                  <div className="drawer-body">
                    {rehearsal && (
                      <p className="drawer-note">
                        연습 전용 · 실제 알림과 메일은 발송되지 않습니다.
                      </p>
                    )}
                    {!screen && (
                      <p className="drawer-note">
                        본인 투표는 일반 회의실에서 제출하세요.
                      </p>
                    )}
                    <Agenda g={g} screen={screen} drawer />
                  </div>
                </section>
              )}
              {actionError && (
                <div role="alert" className="toast">
                  {actionError}
                </div>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
