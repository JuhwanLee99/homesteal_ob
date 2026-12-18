import { createHash } from "node:crypto";
import {
  can,
  ensure,
  str,
  type Club,
  type Actor,
  type Input,
} from "./model.js";
import { view } from "./club.js";

export type Place = { label: string; point: { lat: number; lng: number } };
const road = (v: string) =>
  v
    .split(/[,（(]/)[0]
    .trim()
    .replace(/\s+/g, " ");
const addressKey = (v: string) =>
  road(v).replace(/(특별자치도|특별자치시|특별시|광역시) /, " ");
const cache = new Map<string, { until: number; rows: Place[] }>();
let next = 0;
export function candidates(data: unknown, zone: string): Place[] {
  const features = (data as { features?: unknown[] })?.features;
  if (!Array.isArray(features)) return [];
  const rows: Place[] = [];
  for (const item of features.slice(0, 5)) {
    const feature = item as {
      properties?: Record<string, unknown>;
      geometry?: { coordinates?: number[] };
    };
    const p = feature?.properties;
    const xy = feature?.geometry?.coordinates;
    if (
      !p ||
      p.countrycode !== "KR" ||
      !Array.isArray(xy) ||
      (zone && p.postcode && p.postcode !== zone)
    )
      continue;
    const [lng, lat] = xy;
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < 32 ||
      lat > 40 ||
      lng < 124 ||
      lng > 133
    )
      continue;
    const label = [p.state, p.city, p.district, p.street, p.housenumber, p.name]
      .filter((s) => typeof s === "string" && s)
      .join(" ")
      .slice(0, 180);
    if (label) rows.push({ label, point: { lat, lng } });
  }
  return rows;
}
export async function findPlaces(c: Club, a: Actor, p: Input, lookup = fetch) {
  const session = view(c, a);
  ensure(
    session.active && can(session.me ?? undefined, "일정"),
    "일정 관리 권한이 필요합니다.",
  );
  const q = road(str(p.address, 180)),
    zone = str(p.zone ?? "", 5, true);
  ensure(
    q.length >= 2 && !/[\r\n@]/.test(q) && (!zone || /^\d{5}$/.test(zone)),
    "건물 주소를 확인해 주세요.",
  );
  const saved = session.articles.find(
    (x) =>
      x.kind === "일정" &&
      x.address &&
      x.point &&
      addressKey(x.address) === addressKey(q),
  );
  if (saved?.point)
    return [{ label: "기존 일정 · " + saved.address, point: saved.point }];
  const key = createHash("sha256")
    .update(JSON.stringify([q, zone]))
    .digest("hex");
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.rows;
  ensure(now >= next, "잠시 후 다시 검색해 주세요.");
  next = now + 2000;
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "5");
  url.searchParams.set("countrycode", "KR");
  const res = await lookup(url, {
    signal: AbortSignal.timeout(7500),
    redirect: "error",
    headers: {
      "User-Agent": "HomestealOB/1.0 (" + process.env.CLUB_BASE_URL + ")",
      Accept: "application/json",
    },
  });
  ensure(res.ok, "위치 검색을 이용할 수 없습니다.");
  const rows = candidates(await res.json(), zone);
  for (const [id, value] of cache)
    if (value.until <= now || cache.size >= 80) cache.delete(id);
  cache.set(key, { until: now + 3600000, rows });
  return rows;
}
