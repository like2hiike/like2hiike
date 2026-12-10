// Shared helpers for the public site and the host page.
import { firebaseConfig, HOST_EMAILS, INSTAGRAM } from "./config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
export const CONFIGURED = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
export const IG = INSTAGRAM;

let cached = null;
/** Loads Firebase only when config.js is filled in. Returns null otherwise. */
export async function connect() {
  if (!CONFIGURED) return null;
  if (cached) return cached;
  const [app, fs, auth] = await Promise.all([
    import(SDK + "firebase-app.js"),
    import(SDK + "firebase-firestore.js"),
    import(SDK + "firebase-auth.js")
  ]);
  const a = app.initializeApp(firebaseConfig);
  cached = { fs, auth, db: fs.getFirestore(a), au: auth.getAuth(a) };
  return cached;
}

export const isHostEmail = email =>
  !!email && HOST_EMAILS.map(e => e.trim().toLowerCase()).includes(String(email).toLowerCase());

export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const say = (id, cls, text) => { const m = $(id); if (!m) return; m.className = "msg " + cls; m.textContent = text; };
export const quiet = id => { const m = $(id); if (m) { m.className = "msg"; m.textContent = ""; } };
export const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "hike";
export const safeImg = src => typeof src === "string" && src.startsWith("data:image/jpeg;base64,");
export const safeUrl = url => typeof url === "string" && /^https:\/\/\S+$/i.test(url);

export function niceDate(d) {
  if (!d) return "Date TBC";
  const [y, m, dd] = String(d).split("-").map(Number);
  const x = new Date(y, m - 1, dd);
  return isNaN(x) ? d : x.toLocaleDateString("en-IE", { weekday: "short", day: "numeric", month: "short" });
}

// Shown until the host saves real details (or when Firebase isn't connected yet)
export const DEF_NEXT = { id: "sample-next", title: "Djouce Mountain Loop", date: "", time: "10:00", meet: "Djouce Woods car park",
  distance: "9 km", level: "Moderate", info: "", links: [], sample: true };
export const SAMPLE_HIKES = [
  { id: "s1", name: "Sugarloaf sunrise", date: "November", sample: true },
  { id: "s2", name: "Glendalough Spinc", date: "October", sample: true },
  { id: "s3", name: "Howth cliff path", date: "September", sample: true }
];

/**
 * Turns a phone photo into a compressed JPEG data URL small enough for one
 * Firestore document (under ~800 KB). Keeps everything on the free plan.
 */
export async function shrink(file) {
  if (!/^image\//.test(file.type)) throw new Error("not-image");
  let img;
  try { img = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch (e) {
    img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  }
  let max = 1600, q = 0.82;
  for (let n = 0; n < 7; n++) {
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", q);
    if (url.length < 800000) return url;
    max = Math.round(max * 0.8); q = Math.max(0.6, q - 0.05);
  }
  throw new Error("too-big");
}

/** Click / keyboard / drag-and-drop file picker. */
export function dropzone(zone, input, onFiles) {
  zone.addEventListener("click", () => input.click());
  zone.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
  zone.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", e => { e.preventDefault(); zone.classList.remove("over"); onFiles([...e.dataTransfer.files]); });
  input.addEventListener("change", () => { onFiles([...input.files]); input.value = ""; });
}

// Placeholder frame in logo colours, used before a gallery has photos
const pal = [["#2e7d4a","#f2b134"],["#22695f","#ee8a3c"],["#8cbf5a","#fde3b0"],["#2e7d4a","#f7c6a0"]];
export const frame = i => { const [a, b] = pal[i % pal.length];
  return `<svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="500" fill="${b}"/><circle cx="${110 + (i * 70) % 180}" cy="150" r="46" fill="#fff" opacity=".6"/><path d="M0 380L110 220 190 320 290 170 400 340V500H0z" fill="${a}"/><path d="M0 440L140 360 250 410 400 350V500H0z" fill="#000" opacity=".2"/></svg>`; };
