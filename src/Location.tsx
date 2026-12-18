import { useEffect, useRef, useState } from "react";
import { MapPin, Navigation, Search } from "lucide-react";
import type { Article, Input } from "../functions/src/model";
import type { Map as LeafletMap } from "leaflet";
import { demo } from "./api";

type Point = NonNullable<Article["point"]>;
type Address = { roadAddress: string; jibunAddress: string; address: string };
type Postcode = new (options: { oncomplete: (address: Address) => void }) => {
  open: () => void;
};
declare global {
  interface Window {
    kakao?: { Postcode?: Postcode };
  }
}
let loader: Promise<Postcode> | undefined;
function loadPostcode() {
  if (window.kakao?.Postcode) return Promise.resolve(window.kakao.Postcode);
  return (loader ??= new Promise<Postcode>((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
    const fail = () => {
      loader = undefined;
      reject(
        Error("주소 검색을 불러오지 못했습니다. 주소를 직접 입력해 주세요."),
      );
    };
    script.onerror = fail;
    script.onload = () =>
      window.kakao?.Postcode ? resolve(window.kakao.Postcode) : fail();
    document.head.append(script);
  }));
}
const valid = (lat: number, lng: number) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180;
export function pointFromForm(p: Input) {
  const { latitude: lat, longitude: lng } = p;
  if (!lat && !lng) return null;
  if (
    !lat ||
    !lng ||
    !valid(Number(lat), Number(lng)) ||
    !String(p.address || "").trim()
  )
    throw Error("지도에 표시할 주소와 위도, 경도를 함께 입력해 주세요.");
  return { lat: Number(lat), lng: Number(lng) };
}
function LocationMap({
  value,
  onPick,
}: {
  value?: Point;
  onPick?: (point: Point) => void;
}) {
  const element = useRef<HTMLDivElement>(null),
    mapRef = useRef<LeafletMap | null>(null);
  const [failed, fail] = useState(false);
  const picker = useRef(onPick);
  picker.current = onPick;
  const lat = value?.lat,
    lng = value?.lng;
  useEffect(() => {
    const container = element.current;
    if (!container) return;
    let alive = true;
    const observer = new ResizeObserver(() => mapRef.current?.invalidateSize());
    observer.observe(container);
    void Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")])
      .then(([L]) => {
        if (!alive) return;
        const map = L.map(container, {
          scrollWheelZoom: false,
          attributionControl: false,
        });
        mapRef.current = map;
        const center = L.latLng(lat ?? 36.4, lng ?? 127.8);
        map.setView(center, lat === undefined ? 6 : 17);
        const attribution = L.control.attribution({ prefix: false }).addTo(map);
        attribution.addAttribution(
          '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>',
        );
        if (!demo)
          L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            referrerPolicy: "origin",
          })
            .on("tileerror", () => fail(true))
            .addTo(map);
        if (lat !== undefined)
          L.marker(center, {
            icon: L.divIcon({
              className: "ob-pin",
              iconSize: [24, 24],
              iconAnchor: [12, 24],
            }),
            title: "모임 위치",
            alt: "모임 위치",
          }).addTo(map);
        map.on("click", (e) =>
          picker.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }),
        );
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
      observer.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [lat, lng]);
  return (
    <div>
      <div ref={element} aria-label="모임 위치 지도" className="ob-map" />
      {demo && <small>연습 환경에서는 외부 지도를 불러오지 않습니다.</small>}
      {failed && (
        <p role="status">
          지도를 불러오지 못했습니다. 주소나 외부 지도 링크를 확인해 주세요.
        </p>
      )}
      {onPick && (
        <button
          type="button"
          className="link"
          onClick={() => {
            const c = mapRef.current?.getCenter();
            if (c) onPick({ lat: c.lat, lng: c.lng });
          }}
        >
          지도 중심으로 위치 지정
        </button>
      )}
    </div>
  );
}
type SearchResult = { label: string; point: Point };
export function LocationFields({ article }: { article?: Article }) {
  const [address, setAddress] = useState(article?.address || "");
  const [lat, setLat] = useState(String(article?.point?.lat ?? "")),
    [lng, setLng] = useState(String(article?.point?.lng ?? ""));
  const [busy, wait] = useState(false),
    [msg, say] = useState("");
  const [options, setOptions] = useState<SearchResult[]>([]),
    [show, open] = useState(!!article?.point);
  const change = (text: string) => {
    setAddress(text);
    setLat("");
    setLng("");
    setOptions([]);
    say("");
    open(false);
  };
  const pick = (p: Point) => {
    setLat(p.lat.toFixed(7));
    setLng(p.lng.toFixed(7));
    open(true);
    say("표시한 지점이 맞는지 확인해 주세요.");
  };
  const selected =
    lat && lng && valid(Number(lat), Number(lng))
      ? { lat: Number(lat), lng: Number(lng) }
      : undefined;
  async function lookup() {
    if (!address.trim() || busy) return;
    if (demo) {
      say("연습 환경에서는 좌표를 직접 입력해 주세요.");
      open(true);
      return;
    }
    wait(true);
    say("");
    setOptions([]);
    try {
      const url = new URL("https://photon.komoot.io/api/");
      url.searchParams.set("q", address.trim());
      url.searchParams.set("limit", "5");
      const res = await fetch(url, {
        signal: AbortSignal.timeout(8500),
        referrerPolicy: "origin",
      });
      if (!res.ok) throw Error();
      const data = (await res.json()) as {
        features: {
          geometry: { coordinates: number[] };
          properties: Record<string, string>;
        }[];
      };
      const rows = data.features.flatMap(({ geometry, properties: p }) => {
        const [x, y] = geometry.coordinates;
        if (!valid(y, x)) return [];
        const label = [
          p.state,
          p.city,
          p.district,
          p.street,
          p.housenumber,
          p.name,
        ]
          .filter(Boolean)
          .join(" ");
        return label ? [{ label, point: { lat: y, lng: x } }] : [];
      });
      setOptions(rows);
      say(
        rows.length
          ? "후보 주소를 확인한 뒤 정확한 위치를 선택해 주세요."
          : "검색 결과가 없습니다. 지도에서 직접 위치를 지정해 주세요.",
      );
    } catch {
      say(
        "위치를 검색하지 못했습니다. 지도에서 직접 지정하거나 좌표를 입력하세요.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack place-form">
      <label>
        도로명 주소 (선택)
        <input
          name="address"
          value={address}
          maxLength={180}
          readOnly={busy}
          onChange={(e) => change(e.target.value)}
          placeholder="시·구와 도로명, 건물 번호"
        />
      </label>
      <div className="actions">
        {!demo && (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={async () => {
              try {
                const Post = await loadPostcode();
                new Post({
                  oncomplete: (r) =>
                    change(r.roadAddress || r.jibunAddress || r.address),
                }).open();
              } catch {
                say("주소 검색을 열지 못했습니다. 직접 입력해 주세요.");
              }
            }}
          >
            <Search size={16} />
            주소 찾기
          </button>
        )}
        <button
          type="button"
          disabled={busy || !address.trim()}
          onClick={() => void lookup()}
        >
          <MapPin size={16} />
          {busy ? "검색 중…" : "위치 검색"}
        </button>
        {address.trim() && (
          <button type="button" className="link" onClick={() => open(!show)}>
            {show ? "지도 접기" : "지도에서 직접 지정"}
          </button>
        )}
      </div>
      <small>
        주소 찾기는 카카오, 위치 검색은 Photon을 사용합니다. 층·호수는 장소에
        적고 공개된 건물 주소만 검색해 주세요.
      </small>
      {msg && <p role="status">{msg}</p>}
      {options.map((r, i) => (
        <button
          type="button"
          className="secondary"
          key={i}
          onClick={() => {
            pick(r.point);
            setOptions([]);
          }}
        >
          {r.label}
        </button>
      ))}
      {show && (
        <>
          <LocationMap value={selected} onPick={pick} />
          <small>
            지도를 누르거나 방향키로 이동해 중심을 지정할 수 있습니다.
          </small>
        </>
      )}
      <details>
        <summary>
          {selected ? "지도 위치 지정됨 · 좌표 수정" : "위도·경도 직접 입력"}
        </summary>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <label>
            위도
            <input
              type="number"
              step="any"
              min="-90"
              max="90"
              name="latitude"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
            />
          </label>
          <label>
            경도
            <input
              type="number"
              step="any"
              min="-180"
              max="180"
              name="longitude"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          className="link"
          onClick={() => {
            setLat("");
            setLng("");
            open(false);
            say("");
          }}
        >
          위치 지우기
        </button>
      </details>
    </div>
  );
}
export function EventLocation({ event }: { event: Article }) {
  const [show, open] = useState(false);
  const point = event.point;
  const [copied, setCopied] = useState("");
  if (!event.address) return null;
  const url = point
    ? "https://map.kakao.com/link/map/" +
      encodeURIComponent(event.place) +
      "," +
      point.lat +
      "," +
      point.lng
    : "https://map.kakao.com/link/search/" + encodeURIComponent(event.address);
  return (
    <div className="event-place">
      <strong>
        <MapPin size={17} aria-hidden />
        {event.address}
      </strong>
      <div className="actions">
        {point && (
          <button
            type="button"
            className="link"
            aria-expanded={show}
            onClick={() => open(!show)}
          >
            {show ? "지도 접기" : "지도 보기"}
          </button>
        )}
        <a className="link" href={url} target="_blank" rel="noreferrer">
          <Navigation size={15} />
          카카오맵 열기
        </a>
        <button
          type="button"
          className="link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(event.address!);
              setCopied("주소를 복사했습니다.");
            } catch {
              setCopied("주소를 선택해 직접 복사해 주세요.");
            }
          }}
        >
          주소 복사
        </button>
      </div>
      {copied && <small role="status">{copied}</small>}
      {show && point && <LocationMap value={point} />}
    </div>
  );
}
