import { ChevronLeft, ChevronRight, Clock3, MapPin, Pin } from "lucide-react";
import { type KeyboardEvent } from "react";
import { type Article, kst } from "../functions/src/model";

const weeks = ["일", "월", "화", "수", "목", "금", "토"];
const iso = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(date + "T00:00:00Z").getUTCDay();
export function isCalendarDate(s?: string): s is string {
  return (
    !!s &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number(s.slice(0, 4)) >= 1000 &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function selectedDay(items: Article[], active?: string) {
  if (isCalendarDate(active)) return active;
  const today = kst(Date.now());
  return (
    items.find((x) => x.id === active)?.date.slice(0, 10) ||
    items
      .find(
        (x) =>
          !x.cancelled &&
          x.date.startsWith(today.slice(0, 7)) &&
          x.date.slice(0, 10) >= today,
      )
      ?.date.slice(0, 10) ||
    today
  );
}
export function visitDate(date: string) {
  if (isCalendarDate(date)) location.hash = "#/schedule/" + date;
}
export function ScheduleCalendar({
  items,
  day,
}: {
  items: Article[];
  day: string;
}) {
  const today = kst(Date.now());
  const [year, month, num] = day.split("-").map(Number);
  const pins = items.filter((a) => a.pinned && !a.cancelled).slice(0, 2);
  const offset = weekday(iso(year, month, 1));
  const end = Number(iso(year, month + 1, 0).slice(-2));
  const count = Math.ceil((offset + end) / 7) * 7;
  const byDate = new Map<string, Article[]>();
  for (const item of items) {
    const d = item.date.slice(0, 10);
    const entries = byDate.get(d) ?? [];
    entries.push(item);
    byDate.set(d, entries);
  }
  function moveMonth(delta: number) {
    const date = iso(year, month + delta, 1);
    visitDate(
      items
        .find((x) => !x.cancelled && x.date.startsWith(date.slice(0, 7)))
        ?.date.slice(0, 10) || date,
    );
  }
  function onKey(e: KeyboardEvent, date: string) {
    const shift: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowDown: 7,
      ArrowUp: -7,
    };
    if (!(e.key in shift)) return;
    e.preventDefault();
    const target = iso(year, month, Number(date.slice(-2)) + shift[e.key]);
    visitDate(target);
    requestAnimationFrame(() =>
      document.getElementById("day-" + target)?.focus(),
    );
  }
  const selected = byDate.get(day) ?? [];
  return (
    <>
      {pins.length > 0 && (
        <section aria-label="고정 일정" className="notable-dates">
          {pins.map((x) => {
            const start = x.date.slice(0, 10);
            return (
              <a
                key={x.id}
                className="notable"
                href={"#/schedule/" + x.id}
                onClick={() => {
                  if (location.hash === "#/schedule/" + x.id) {
                    const el = document.getElementById("post-" + x.id);
                    if (el instanceof HTMLDetailsElement) {
                      el.open = true;
                      el.scrollIntoView({ block: "start" });
                    }
                  }
                }}
              >
                <span className="date-ticket">
                  <span>{Number(start.slice(5, 7))}월</span>
                  <b>{start.slice(-2)}</b>
                  <span>{weeks[weekday(start)]}요일</span>
                </span>
                <span className="notable-copy">
                  <small>
                    <Pin size={13} aria-hidden /> 고정 일정
                  </small>
                  <strong>{x.title}</strong>
                  <span>
                    <Clock3 size={14} aria-hidden />
                    {x.date.slice(11)} <MapPin size={14} aria-hidden />
                    {x.place}
                  </span>
                </span>
                <ChevronRight size={18} aria-hidden />
              </a>
            );
          })}
        </section>
      )}
      <section className="card calendar" aria-label="월별 일정">
        <div className="calendar-nav">
          <h2 aria-live="polite">
            {year}년 {month}월
          </h2>
          <div>
            <button
              type="button"
              className="secondary"
              onClick={() => visitDate(today)}
            >
              오늘
            </button>
            <button
              type="button"
              className="icon"
              aria-label="이전 달"
              disabled={year === 1000 && month === 1}
              onClick={() => moveMonth(-1)}
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              className="icon"
              aria-label="다음 달"
              disabled={year === 9999 && month === 12}
              onClick={() => moveMonth(1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
        <div className="month-grid">
          {weeks.map((w) => (
            <span key={w} className="day-name">
              {w}
            </span>
          ))}
          {Array.from({ length: count }, (_, index) => {
            const n = index - offset + 1;
            if (n < 1 || n > end)
              return <span className="blank-day" key={index} aria-hidden />;
            const date = iso(year, month, n);
            const events = byDate.get(date) ?? [];
            const label = month + "월 " + n + "일 " + weeks[index % 7] + "요일";
            return (
              <button
                key={index}
                id={"day-" + date}
                type="button"
                className="day-cell"
                aria-current={today === date ? "date" : undefined}
                aria-pressed={day === date}
                aria-label={
                  label +
                  (today === date ? " 오늘" : "") +
                  " 일정 " +
                  events.length +
                  "건"
                }
                tabIndex={day === date ? 0 : -1}
                onKeyDown={(e) => onKey(e, date)}
                onClick={() => {
                  visitDate(date);
                  if (events.length)
                    requestAnimationFrame(() =>
                      document
                        .getElementById("day-list")
                        ?.scrollIntoView({ block: "nearest" }),
                    );
                }}
              >
                <b>{n}</b>
                {events.length > 0 && (
                  <>
                    <span
                      className="day-preview"
                      title={events.map((x) => x.title).join(" · ")}
                    >
                      {events[0].cancelled
                        ? "취소 · "
                        : events[0].pinned
                          ? "★ "
                          : ""}
                      {events[0].title}
                    </span>
                    {events.length > 1 && (
                      <span className="more-dates">+{events.length - 1}</span>
                    )}
                    <span className="day-count">{events.length}건</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </section>
      <div className="day-heading" id="day-list" aria-live="polite">
        <h2>
          {month}월 {num}일 ({weeks[weekday(day)]})
        </h2>
        <span>
          {selected.length
            ? "일정 " + selected.length + "건"
            : "등록된 일정이 없습니다."}
        </span>
      </div>
    </>
  );
}
