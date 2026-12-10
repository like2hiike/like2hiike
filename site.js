// Public site: next hike, sign-up, galleries, photo sharing.
import { connect, CONFIGURED, IG, $, esc, say, niceDate, safeImg, safeUrl, shrink, dropzone, frame, DEF_NEXT, SAMPLE_HIKES } from "./shared.js";

let fb = null;
let NEXT = DEF_NEXT;
let HIKES = SAMPLE_HIKES;
let cur = 0;
const photoCache = {};   // hikeId -> [{src, caption}]

$("rays").innerHTML = Array.from({ length: 16 }, (_, i) =>
  `<path d="M100 100L97 0h6z" fill="#f2b134" opacity=".35" transform="rotate(${i * 22.5} 100 100)"/>`).join("");
$("iglink").href = `https://www.instagram.com/${encodeURIComponent(IG)}/`;
$("iglink").textContent = `@${IG} on Instagram`;

// ---------- Next hike ----------
function renderNext() {
  $("nh").textContent = NEXT.title;
  $("sh").textContent = NEXT.title;
  $("nhd").innerHTML = [["When", niceDate(NEXT.date)], ["Time", NEXT.time || "TBC"], ["Meet", NEXT.meet || "TBC"],
    ["Route", [NEXT.distance, NEXT.level].filter(Boolean).join(" · ") || "TBC"]]
    .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
  $("ninfo").hidden = !NEXT.info;
  $("ninfo").textContent = NEXT.info || "";
  $("nlinks").innerHTML = (NEXT.links || []).filter(l => safeUrl(l.url))
    .map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || "Link")} ↗</a>`).join("");
  $("nsample").hidden = !NEXT.sample;
}

// ---------- Galleries ----------
async function renderGalleries() {
  if (cur >= HIKES.length) cur = 0;
  $("galnote").textContent = HIKES.some(h => h.sample) ? "Sample galleries — photos coming soon!" : "";
  $("tabs").innerHTML = HIKES.map((h, i) =>
    `<button class="tab" role="tab" id="t${i}" aria-selected="${i === cur}" tabindex="${i === cur ? 0 : -1}">${esc(h.name)}</button>`).join("");
  const h = HIKES[cur];
  if (!h) { $("gt").textContent = "Galleries coming soon!"; $("gm").textContent = ""; $("strip").innerHTML = ""; return; }
  $("gt").textContent = h.name;

  let photos = photoCache[h.id];
  if (!photos && fb && !h.sample) {
    $("gm").textContent = h.date || "";
    $("strip").innerHTML = [0, 1, 2].map(k => `<figure>${frame(k + cur)}<figcaption>Loading…</figcaption></figure>`).join("");
    try {
      const { fs, db } = fb;
      const snap = await fs.getDocs(fs.query(fs.collection(db, "photos"), fs.where("hikeId", "==", h.id)));
      photos = snap.docs.map(d => d.data()).filter(p => safeImg(p.src)).sort((a, b) => (a.order || 0) - (b.order || 0));
    } catch (e) { photos = []; }
    photoCache[h.id] = photos;
    if (HIKES[cur] !== h) return; // user switched tabs while loading
  }
  photos = photos || [];
  $("gm").textContent = [h.date, photos.length ? photos.length + (photos.length === 1 ? " photo" : " photos") : ""].filter(Boolean).join(" · ");
  $("strip").innerHTML = photos.length
    ? photos.map(p => `<figure><img src="${esc(p.src)}" alt="${esc(p.caption || h.name)}" loading="lazy"><figcaption>${esc(p.caption || "")}</figcaption></figure>`).join("")
    : [0, 1, 2].map(k => `<figure>${frame(k + cur)}<figcaption>Photos coming soon</figcaption></figure>`).join("");
  $("strip").scrollTo({ left: 0 });
}
$("tabs").addEventListener("click", e => { const t = e.target.closest(".tab"); if (t) { cur = +t.id.slice(1); renderGalleries(); } });
$("tabs").addEventListener("keydown", e => {
  if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && HIKES.length) {
    cur = (cur + (e.key === "ArrowRight" ? 1 : -1) + HIKES.length) % HIKES.length;
    renderGalleries(); $("t" + cur)?.focus();
  }
});
const step = d => { const s = $("strip"); const w = s.firstElementChild ? s.firstElementChild.offsetWidth + 16 : 300; s.scrollBy({ left: d * w, behavior: "smooth" }); };
$("prev").addEventListener("click", () => step(-1));
$("next").addEventListener("click", () => step(1));
$("strip").addEventListener("keydown", e => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); });

function renderShareSelect() {
  const keep = $("shike").value;
  $("shike").innerHTML = [`<option value="${esc(NEXT.id)}">${esc(NEXT.title)} (next hike)</option>`]
    .concat(HIKES.filter(h => !h.sample).map(h => `<option value="${esc(h.id)}">${esc(h.name)}${h.date ? " · " + esc(h.date) : ""}</option>`)).join("");
  if ([...$("shike").options].some(o => o.value === keep)) $("shike").value = keep;
}

// ---------- Sign-up: one person per form ----------
$("form").addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("name").value.trim();
  if (!name) { say("msg", "err", "Ah, we need your name! 🙂"); $("name").focus(); return; }
  if (!$("ack").checked) { say("msg", "err", "Just tick the little box about risks and you're sorted."); return; }
  if (!fb) { say("msg", "err", `Sign-ups aren't switched on yet — DM us on Instagram @${IG} and we'll add you.`); return; }
  if (NEXT.sample) { say("msg", "err", `The next hike hasn't been announced yet — keep an eye on @${IG}!`); return; }
  $("go").disabled = true;
  try {
    const { fs, db } = fb;
    await fs.addDoc(fs.collection(db, "signups"), {
      hikeId: NEXT.id, name: name.slice(0, 80), contact: $("contact").value.trim().slice(0, 80), at: fs.serverTimestamp()
    });
    say("msg", "ok", `Yesss ${name}, you're on the list for ${NEXT.title}! See you at the trailhead 🥾`);
    $("form").reset();
  } catch (err) {
    console.error(err);
    say("msg", "err", `Hmm, that didn't save. Give it another go, or DM us on Instagram @${IG}.`);
  } finally { $("go").disabled = false; }
});

// ---------- Share photos ----------
let picked = [];
dropzone($("sdrop"), $("sfiles"), files => {
  picked = picked.concat(files.filter(f => /^image\//.test(f.type))).slice(0, 20);
  $("spicks").innerHTML = picked.map((f, i) => `<img src="${URL.createObjectURL(f)}" alt="Photo ${i + 1}">`).join("");
  if (picked.length) say("smsg", "info", picked.length + (picked.length === 1 ? " photo" : " photos") + " ready to send");
});
$("shareform").addEventListener("submit", async e => {
  e.preventDefault();
  if (!picked.length) { say("smsg", "err", "Pick at least one photo first 📸"); return; }
  if (!fb) { say("smsg", "err", `Photo sharing isn't switched on yet — DM them to us on Instagram @${IG}!`); return; }
  $("sgo").disabled = true;
  const { fs, db } = fb;
  const sel = $("shike");
  const hikeId = sel.value, hikeName = sel.options[sel.selectedIndex]?.text || "";
  let done = 0, failed = 0;
  for (const f of picked) {
    say("smsg", "info", `Uploading ${done + failed + 1} of ${picked.length}…`);
    try {
      const src = await shrink(f);
      await fs.addDoc(fs.collection(db, "shared"), {
        hikeId: hikeId.slice(0, 120), hikeName: hikeName.slice(0, 120), by: $("sname").value.trim().slice(0, 60), src, at: fs.serverTimestamp()
      });
      done++;
    } catch (err) { console.error(err); failed++; }
  }
  picked = []; $("spicks").innerHTML = "";
  $("sgo").disabled = false;
  if (done) say("smsg", "ok", `Legend! ${done} photo${done === 1 ? "" : "s"} sent to the host 🙌` + (failed ? ` (${failed} didn't work — try a JPEG or PNG)` : ""));
  else say("smsg", "err", "Those photos couldn't be sent — try JPEG or PNG, or DM them to us.");
});

// ---------- Load ----------
renderNext(); renderGalleries(); renderShareSelect();
(async () => {
  if (!CONFIGURED) return;
  try { fb = await connect(); } catch (e) { console.error("Firebase didn't load", e); return; }
  const { fs, db } = fb;
  try {
    const n = await fs.getDoc(fs.doc(db, "config", "next"));
    if (n.exists()) NEXT = { ...DEF_NEXT, ...n.data(), sample: false };
  } catch (e) { console.error(e); }
  try {
    const hs = await fs.getDocs(fs.collection(db, "hikes"));
    const list = hs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.order || 0) - (a.order || 0));
    if (list.length) HIKES = list;
  } catch (e) { console.error(e); }
  renderNext(); renderGalleries(); renderShareSelect();
})();
