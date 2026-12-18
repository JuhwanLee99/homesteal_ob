import type { View } from "../functions/src/club";
import type { Input, Asset } from "../functions/src/model";
declare global {
  const __PRACTICE__: boolean;
}
export const demo = __PRACTICE__;
export const preview = import.meta.env.MODE === "preview";
export const rehearsal =
  (preview || demo) &&
  new URLSearchParams(location.search).get("rehearsal") === "1";
let rehearsalRevision = "";
let roomUpdates: BroadcastChannel | undefined;
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const ready = demo || Object.values(config).every(Boolean);
let practiceId = "",
  rev = -1;
export const practiceUsers: Record<string, string> = __PRACTICE__
  ? {
      captain: "운영자 · 이감독",
      batter: "정회원 · 김타자",
      pitcher: "정회원 · 오투수",
      rookie: "준회원 · 최신입",
      newbie: "신규 가입",
    }
  : {};
async function firebase() {
  const [{ initializeApp }, auth, functions] = await Promise.all([
    import("firebase/app"),
    import("firebase/auth"),
    import("firebase/functions"),
  ]);
  const app = initializeApp(config);
  return {
    auth,
    user: auth.getAuth(app),
    app,
    call: functions.httpsCallable<Input, unknown>(
      functions.getFunctions(app, "asia-northeast3"),
      preview ? "previewPortal" : "portal",
    ),
  };
}
let cached: ReturnType<typeof firebase>;
const cloud = () => (cached ??= firebase());
export async function watch(cb: (id: string) => void) {
  if (__PRACTICE__) {
    practiceId = sessionStorage.getItem("practice") || "";
    cb(practiceId);
    return () => {};
  }
  if (!ready) {
    cb("");
    return () => {};
  }
  const f = await cloud();
  return f.auth.onAuthStateChanged(f.user, (u) => cb(u?.uid || ""));
}
export async function signIn(stay: boolean, id: string) {
  if (__PRACTICE__) {
    sessionStorage.setItem("practice", id);
    location.reload();
    return;
  }
  if (!ready)
    throw Error(
      "Google 로그인 설정이 준비되지 않았습니다. 관리자에게 문의해 주세요.",
    );
  const f = await cloud();
  await f.auth.setPersistence(
    f.user,
    stay ? f.auth.browserLocalPersistence : f.auth.browserSessionPersistence,
  );
  const provider = new f.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  await f.auth.signInWithPopup(f.user, provider);
}
export async function signOut() {
  if (__PRACTICE__) {
    sessionStorage.removeItem("practice");
    location.replace("/");
    location.reload();
    return;
  }
  const f = await cloud();
  await f.auth.signOut(f.user);
  location.replace("/");
}
async function practice(p: Input, file?: File) {
  const r = await fetch("/_practice", {
    method: "POST",
    headers: {
      "x-practice": "yes",
      "x-user": practiceId,
      ...(file ? { "x-file": encodeURIComponent(file.name) } : {}),
    },
    body: file || JSON.stringify(p),
  });
  if (!r.ok) throw Error((await r.json()).error);
  return r;
}
async function call<T>(p: Input) {
  return (await (await cloud()).call(p)).data as T;
}
export async function searchPlaces(address: string, zone: string) {
  if (__PRACTICE__ || preview) return [];
  return call<import("../functions/src/places").Place[]>({
    action: "findPlaces",
    address,
    zone,
  });
}
export async function request(p: Input, poll = false): Promise<View | null> {
  if (rehearsal) p = { ...p, rehearsal: true };
  if (__PRACTICE__) {
    const r = await (await practice(poll ? { ...p, revision: rev } : p)).json();
    if (r.revision < rev) return null;
    rev = r.revision;
    return r.data || null;
  }
  if (rehearsal) {
    const result = await call<(View & { revision: string }) | null>(
      poll ? { ...p, revision: rehearsalRevision } : p,
    );
    if (result) rehearsalRevision = result.revision;
    if (p.action !== "read") roomUpdates?.postMessage("changed");
    return result;
  }
  const check = /^#\/meet\/(check-[a-f0-9-]{36})(?:\/|$)/.exec(location.hash);
  return call<View>(
    check && p.action === "read" ? { ...p, attendanceCheck: check[1] } : p,
  );
}
export async function subscribe(cb: () => void) {
  if (__PRACTICE__) {
    const tid = setInterval(cb, 1100);
    return () => clearInterval(tid);
  }
  if (rehearsal) {
    if (typeof BroadcastChannel !== "undefined") {
      roomUpdates = new BroadcastChannel("ob-rehearsal");
      roomUpdates.onmessage = cb;
    }
    const refresh = () => {
      if (document.visibilityState === "visible") cb();
    };
    const timer = setInterval(refresh, 4000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      roomUpdates?.close();
      roomUpdates = undefined;
    };
  }
  const [f, db] = await Promise.all([cloud(), import("firebase/firestore")]);
  return db.onSnapshot(
    db.doc(
      db.getFirestore(f.app),
      preview ? "preview/club/sync/revision" : "sync/revision",
    ),
    () => cb(),
    () => cb(),
  );
}
async function cloudFile(id: string, file?: File, signal?: AbortSignal) {
  const user = (await cloud()).user.currentUser;
  if (!user) throw Error("다시 로그인해 주세요.");
  const url = new URL(
    `https://asia-northeast3-${config.projectId}.cloudfunctions.net/${preview ? "previewFiles" : "clubFiles"}`,
  );
  if (rehearsal) url.searchParams.set("rehearsal", "1");
  if (!file) url.searchParams.set("id", id);
  const headers = new Headers({
    Authorization: "Bearer " + (await user.getIdToken()),
  });
  if (file) {
    headers.set("Content-Type", "application/octet-stream");
    headers.set("X-File-Name", encodeURIComponent(file.name));
  }
  const response = await fetch(url, {
    method: file ? "POST" : "GET",
    headers,
    body: file,
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (!response.ok) throw Error("자료 접근 권한과 파일 형식을 확인해 주세요.");
  return response;
}
export async function upload(file: File, scope: string) {
  if (rehearsal) throw Error("연습용 자료는 교체할 수 없습니다.");
  if (!file.size || file.size > 25 * 1024 * 1024)
    throw Error("파일은 25MB까지 등록할 수 있습니다.");
  const transfer = __PRACTICE__
    ? await practice({}, file)
    : await cloudFile("", file);
  const { id } = await transfer.json();
  return { id, name: file.name, scope };
}
export async function readFile(id: string, signal?: AbortSignal) {
  const r = __PRACTICE__
    ? await practice({ action: "download", id })
    : await cloudFile(id, undefined, signal);
  if (!r.ok) throw Error("자료를 불러올 수 없습니다.");
  return r.blob();
}
export async function saveFile(a: Asset) {
  const url = URL.createObjectURL(await readFile(a.id)),
    el = document.createElement("a");
  el.href = url;
  el.download = a.name;
  el.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
