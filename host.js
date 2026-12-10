// Host page: Google sign-in, edit next hike, sign-ups, galleries, shared-photo inbox.
import { connect, CONFIGURED, isHostEmail, $, esc, say, quiet, slug, niceDate, safeImg, shrink, dropzone, DEF_NEXT } from "./shared.js";

let fb = null;
let NEXT = DEF_NEXT;
let HIKES = [];
let signups = [];
let selHike = null;
let photos = [];       // photos in the selected gallery
let inbox = [];
const unsubs = [];      // listeners to stop on sign-out
let unsubSign = null, unsubPhotos = null;

const showGate = (text, cls) => {
  $("gate").hidden = false; $("panel").hidden = true;
  if (text) say("gmsg", cls || "info", text); else quiet("gmsg");
};

// ---------- Sign in ----------
(async () => {
  if (!CONFIGURED) {
    $("signin").disabled = true;
    showGate("Firebase isn't connected yet. Fill in js/config.js (see README.md) and the host login will work.", "err");
    return;
  }
  try { fb = await connect(); } catch (e) { showGate("Couldn't load Firebase. Check your internet connection and js/config.js.", "err"); return; }
  const { auth, au } = fb;

  $("signin").addEventListener("click", async () => {
    $("signin").disabled = true;
    try { await auth.signInWithPopup(au, new auth.GoogleAuthProvider()); }
    catch (e) {
      if (e.code === "auth/unauthorized-domain") showGate("This web address isn't allowed yet. Add it in Firebase → Authentication → Settings → Authorised domains.", "err");
      else if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") showGate("Sign-in didn't work: " + (e.message || e.code), "err");
    } finally { $("signin").disabled = false; }
  });
  $("signout").addEventListener("click", () => auth.signOut(au));

  auth.onAuthStateChanged(au, user => {
    stopAll();
    $("who").hidden = $("signout").hidden = !user;
    $("who").textContent = user ? user.email : "";
    if (!user) { showGate(); return; }
    if (!isHostEmail(user.email)) { showGate(`${user.email} isn't a host account. Sign out and try your host Google account.`, "err"); return; }
    $("gate").hidden = true; $("panel").hidden = false;
    start();
  });
})();

function stopAll() {
  unsubs.splice(0).forEach(u => u());
  if (unsubSign) { unsubSign(); unsubSign = null; }
  if (unsubPhotos) { unsubPhotos(); unsubPhotos = null; }
  signFor = null; photosFor = null;
}

// ---------- Live data ----------
function start() {
  const { fs, db } = fb;
  unsubs.push(fs.onSnapshot(fs.doc(db, "config", "next"), snap => {
    NEXT = snap.exists() ? { ...DEF_NEXT, ...snap.data(), sample: false } : DEF_NEXT;
    if (!$("nform").contains(document.activeElement)) fillNextForm();
    watchSignups();
  }, err => say("nmsg", "err", permissionHint(err))));

  unsubs.push(fs.onSnapshot(fs.collection(db, "hikes"), snap => {
    HIKES = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.order || 0) - (a.order || 0));
    renderHostGalleries(); renderInbox();
  }, err => say("hmsg", "err", permissionHint(err))));

  unsubs.push(fs.onSnapshot(fs.collection(db, "shared"), snap => {
    inbox = snap.docs.map(d => ({ docId: d.id, ...d.data() })).filter(p => safeImg(p.src))
      .sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
    renderInbox();
  }, err => say("imsg", "err", permissionHint(err))));
}
const permissionHint = err => err?.code === "permission-denied"
  ? "Firebase refused access — check your email is in firestore.rules and the rules are published."
  : "Something went wrong loading data: " + (err?.message || err);

// ---------- Next hike ----------
function fillNextForm() {
  $("f_title").value = NEXT.sample ? "" : NEXT.title || "";
  $("f_date").value = NEXT.date || ""; $("f_time").value = NEXT.time || "";
  $("f_meet").value = NEXT.meet || ""; $("f_distance").value = NEXT.distance || "";
  $("f_level").value = NEXT.level || "Moderate"; $("f_info").value = NEXT.info || "";
  $("f_links").value = (NEXT.links || []).map(l => `${l.label} | ${l.url}`).join("\n");
}
$("nform").addEventListener("submit", async e => {
  e.preventDefault();
  const title = $("f_title").value.trim();
  if (!title) { say("nmsg", "err", "Give the hike a name first."); $("f_title").focus(); return; }
  const links = [], bad = [];
  $("f_links").value.split("\n").map(s => s.trim()).filter(Boolean).forEach(line => {
    const [a, b] = line.includes("|") ? line.split("|").map(s => s.trim()) : ["Link", line];
    if (/^https:\/\/\S+$/i.test(b)) links.push({ label: (a || "Link").slice(0, 40), url: b.slice(0, 500) }); else bad.push(line);
  });
  const fresh = $("f_new").checked || NEXT.sample;
  const data = {
    id: fresh ? slug(title + "-" + ($("f_date").value || Date.now().toString(36))) : NEXT.id,
    title: title.slice(0, 80), date: $("f_date").value, time: $("f_time").value, meet: $("f_meet").value.trim().slice(0, 120),
    distance: $("f_distance").value.trim().slice(0, 40), level: $("f_level").value, info: $("f_info").value.trim().slice(0, 600), links
  };
  $("nsave").disabled = true;
  try {
    const { fs, db } = fb;
    await fs.setDoc(fs.doc(db, "config", "next"), data);
    $("f_new").checked = false;
    say("nmsg", "ok", `Saved! The site now shows ${data.title}.` + (fresh ? " Sign-up list starts fresh." : "")
      + (bad.length ? ` Skipped ${bad.length} link${bad.length === 1 ? "" : "s"} that didn't start with https://.` : ""));
  } catch (err) { say("nmsg", "err", permissionHint(err)); }
  finally { $("nsave").disabled = false; }
});

// ---------- Sign-ups ----------
let signFor = null;
function watchSignups() {
  if (signFor === NEXT.id) return;
  signFor = NEXT.id;
  if (unsubSign) unsubSign();
  const { fs, db } = fb;
  unsubSign = fs.onSnapshot(fs.query(fs.collection(db, "signups"), fs.where("hikeId", "==", NEXT.id)), snap => {
    signups = snap.docs.map(d => ({ docId: d.id, ...d.data() })).sort((a, b) => (a.at?.seconds || 0) - (b.at?.seconds || 0));
    const n = signups.length;
    $("scount").textContent = NEXT.sample ? "Save the next hike to start taking sign-ups." : n ? `${n} signed up for ${NEXT.title}` : `No sign-ups yet for ${NEXT.title}.`;
    $("slist").innerHTML = signups.map((s, i) => `<li><strong>${esc(s.name)}</strong><span>${esc(s.contact || "")}</span>
      <button class="btn ghost mini" type="button" data-rm="${i}" aria-label="Remove ${esc(s.name)}">Remove</button></li>`).join("");
  }, err => say("lmsg", "err", permissionHint(err)));
}
$("slist").addEventListener("click", async e => {
  const i = e.target.dataset.rm; if (i == null) return;
  const s = signups[i]; if (!s) return;
  try { const { fs, db } = fb; await fs.deleteDoc(fs.doc(db, "signups", s.docId)); say("lmsg", "ok", `Removed ${s.name}.`); }
  catch (err) { say("lmsg", "err", "Couldn't remove that sign-up."); }
});
$("copylist").addEventListener("click", async () => {
  const text = `${NEXT.title} — ${niceDate(NEXT.date)}${NEXT.time ? " " + NEXT.time : ""}\n`
    + signups.map((s, i) => `${i + 1}. ${s.name}${s.contact ? " (" + s.contact + ")" : ""}`).join("\n");
  try { await navigator.clipboard.writeText(text); say("lmsg", "ok", "List copied — paste it into WhatsApp!"); }
  catch (e) { say("lmsg", "err", "Couldn't copy here — long-press the list to copy instead."); }
});
$("archive").addEventListener("click", async () => {
  if (NEXT.sample) { say("amsg", "err", "Save the real next hike first."); return; }
  if (HIKES.some(h => h.id === NEXT.id)) { selHike = NEXT.id; renderHostGalleries(); say("amsg", "info", "There's already a gallery for this hike — it's open below."); return; }
  const when = NEXT.date ? new Date(NEXT.date + "T12:00").toLocaleDateString("en-IE", { month: "long", year: "numeric" }) : "";
  try {
    const { fs, db } = fb;
    await fs.setDoc(fs.doc(db, "hikes", NEXT.id), { name: NEXT.title, date: when, order: Date.now() });
    selHike = NEXT.id; say("amsg", "ok", "Gallery created — add photos below.");
  } catch (err) { say("amsg", "err", permissionHint(err)); }
});

// ---------- Galleries ----------
let photosFor = null;
function renderHostGalleries() {
  $("hnone").hidden = HIKES.length > 0;
  if (!HIKES.some(h => h.id === selHike)) selHike = HIKES[0]?.id || null;
  $("htabs").innerHTML = HIKES.map(h => `<button class="tab" type="button" data-id="${esc(h.id)}" aria-selected="${h.id === selHike}">${esc(h.name)}</button>`).join("");
  const h = HIKES.find(x => x.id === selHike);
  $("hedit").hidden = !h;
  if (!h) return;
  if (document.activeElement !== $("e_name")) $("e_name").value = h.name || "";
  if (document.activeElement !== $("e_date")) $("e_date").value = h.date || "";
  if (photosFor !== h.id) {
    photosFor = h.id;
    if (unsubPhotos) unsubPhotos();
    $("hphotos").innerHTML = `<p class="note">Loading photos…</p>`;
    const { fs, db } = fb;
    unsubPhotos = fs.onSnapshot(fs.query(fs.collection(db, "photos"), fs.where("hikeId", "==", h.id)), snap => {
      photos = snap.docs.map(d => ({ docId: d.id, ...d.data() })).filter(p => safeImg(p.src)).sort((a, b) => (a.order || 0) - (b.order || 0));
      renderPhotos();
    }, err => say("hmsg", "err", permissionHint(err)));
  }
}
function renderPhotos() {
  $("hphotos").innerHTML = photos.map((p, i) => `<div class="ph"><img src="${esc(p.src)}" alt="" loading="lazy">
    <input data-cap="${i}" value="${esc(p.caption || "")}" placeholder="Caption" maxlength="80" aria-label="Caption">
    <div class="row"><button class="btn ghost mini" type="button" data-up="${i}" aria-label="Move earlier" ${i ? "" : "disabled"}>◀</button><button class="btn ghost mini" type="button" data-rm="${i}">Remove</button></div></div>`).join("")
    || `<p class="note">No photos yet — add some above.</p>`;
}
const curHike = () => HIKES.find(h => h.id === selHike);
$("htabs").addEventListener("click", e => {
  const t = e.target.closest(".tab"); if (!t) return;
  selHike = t.dataset.id; $("e_confirm").hidden = true; quiet("hmsg"); renderHostGalleries();
});
$("newhike").addEventListener("click", () => { $("newbox").hidden = false; $("g_name").focus(); });
$("g_cancel").addEventListener("click", () => { $("newbox").hidden = true; });
$("g_create").addEventListener("click", async () => {
  const name = $("g_name").value.trim(); if (!name) { $("g_name").focus(); return; }
  const id = slug(name) + "-" + Date.now().toString(36);
  try {
    const { fs, db } = fb;
    await fs.setDoc(fs.doc(db, "hikes", id), { name: name.slice(0, 80), date: $("g_date").value.trim().slice(0, 40), order: Date.now() });
    selHike = id; $("newbox").hidden = true; $("g_name").value = ""; $("g_date").value = "";
  } catch (err) { say("hmsg", "err", permissionHint(err)); }
});
$("e_save").addEventListener("click", async () => {
  const h = curHike(); if (!h) return;
  try {
    const { fs, db } = fb;
    await fs.updateDoc(fs.doc(db, "hikes", h.id), { name: $("e_name").value.trim().slice(0, 80) || h.name, date: $("e_date").value.trim().slice(0, 40) });
    say("hmsg", "ok", "Saved.");
  } catch (err) { say("hmsg", "err", permissionHint(err)); }
});
$("e_del").addEventListener("click", () => { $("e_confirm").hidden = false; });
$("e_no").addEventListener("click", () => { $("e_confirm").hidden = true; });
$("e_yes").addEventListener("click", async () => {
  const h = curHike(); if (!h) return;
  try {
    const { fs, db } = fb;
    const snap = await fs.getDocs(fs.query(fs.collection(db, "photos"), fs.where("hikeId", "==", h.id)));
    const batch = fs.writeBatch(db);
    snap.docs.forEach(d => batch.delete(d.ref));
    batch.delete(fs.doc(db, "hikes", h.id));
    await batch.commit();
    $("e_confirm").hidden = true; selHike = null; photosFor = null;
    say("hmsg", "ok", "Gallery deleted.");
  } catch (err) { say("hmsg", "err", permissionHint(err)); }
});
dropzone($("hdrop"), $("hfiles"), async files => {
  const h = curHike(); if (!h) return;
  const imgs = files.filter(f => /^image\//.test(f.type)); if (!imgs.length) return;
  const { fs, db } = fb;
  let ok = 0, order = (photos.at(-1)?.order || 0) + 1;
  for (const [i, f] of imgs.entries()) {
    say("hmsg", "info", `Uploading ${i + 1} of ${imgs.length}…`);
    try {
      const src = await shrink(f);
      await fs.addDoc(fs.collection(db, "photos"), { hikeId: h.id, src, caption: "", order: order++, by: "" });
      ok++;
    } catch (e) { console.error(e); }
  }
  say("hmsg", ok ? "ok" : "err", ok ? `Added ${ok} photo${ok === 1 ? "" : "s"} to ${h.name} 🎉` + (ok < imgs.length ? ` (${imgs.length - ok} didn't work — try JPEG or PNG)` : "") : "Those photos couldn't be uploaded — try JPEG or PNG.");
});
$("hphotos").addEventListener("change", async e => {
  const i = e.target.dataset.cap; if (i == null || !photos[i]) return;
  try { const { fs, db } = fb; await fs.updateDoc(fs.doc(db, "photos", photos[i].docId), { caption: e.target.value.trim().slice(0, 80) }); say("hmsg", "ok", "Caption saved."); }
  catch (err) { say("hmsg", "err", "Couldn't save the caption."); }
});
$("hphotos").addEventListener("click", async e => {
  const { fs, db } = fb;
  const rm = e.target.dataset.rm, up = e.target.dataset.up;
  if (rm != null && photos[rm]) {
    try { await fs.deleteDoc(fs.doc(db, "photos", photos[rm].docId)); say("hmsg", "ok", "Photo removed."); }
    catch (err) { say("hmsg", "err", "Couldn't remove it."); }
  }
  if (up != null && +up > 0) {
    // Swap with the photo before it
    const a = photos[up - 1], b = photos[up];
    const oa = a.order ?? (+up - 1), ob = b.order ?? +up;
    const batch = fs.writeBatch(db);
    batch.update(fs.doc(db, "photos", a.docId), { order: ob === oa ? oa + 1 : ob });
    batch.update(fs.doc(db, "photos", b.docId), { order: oa });
    try { await batch.commit(); } catch (err) { say("hmsg", "err", "Couldn't move it."); }
  }
});

// ---------- Shared-photo inbox ----------
function renderInbox() {
  const opts = sel => HIKES.map(x => `<option value="${esc(x.id)}" ${x.id === sel ? "selected" : ""}>${esc(x.name)}</option>`).join("");
  $("inbox").innerHTML = inbox.length ? inbox.map((p, k) => `<div class="ph"><img src="${esc(p.src)}" alt="" loading="lazy">
      <small>${esc(p.by || "Someone")} · ${esc(p.hikeName || "a hike")}</small>
      ${HIKES.length ? `<select data-dest="${k}" aria-label="Gallery to add to">${opts(p.hikeId)}</select>` : `<small>Create a gallery first to add this.</small>`}
      <div class="row">${HIKES.length ? `<button class="btn mini" type="button" data-add="${k}">Add</button>` : ""}<button class="btn ghost mini" type="button" data-del="${k}">Remove</button></div></div>`).join("")
    : `<p class="note">Nothing yet — photos hikers share will show up here.</p>`;
}
$("inbox").addEventListener("click", async e => {
  const { fs, db } = fb;
  const add = e.target.dataset.add, del = e.target.dataset.del;
  if (add != null) {
    const p = inbox[add];
    const destId = $("inbox").querySelector(`[data-dest="${add}"]`)?.value;
    const dest = HIKES.find(h => h.id === destId);
    if (!p || !dest) return;
    try {
      const batch = fs.writeBatch(db);
      batch.set(fs.doc(fs.collection(db, "photos")), { hikeId: dest.id, src: p.src, caption: p.by ? "📸 " + p.by : "", order: Date.now(), by: p.by || "" });
      batch.delete(fs.doc(db, "shared", p.docId));
      await batch.commit();
      say("imsg", "ok", `Added to ${dest.name}!`);
    } catch (err) { say("imsg", "err", "Couldn't add that photo."); }
  }
  if (del != null && inbox[del]) {
    try { await fs.deleteDoc(fs.doc(db, "shared", inbox[del].docId)); say("imsg", "ok", "Photo removed."); }
    catch (err) { say("imsg", "err", "Couldn't remove it."); }
  }
});
