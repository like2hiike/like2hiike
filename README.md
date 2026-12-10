# Like2Hiike website

The club site: next hike, one-person sign-up form, past-hike galleries and photo sharing, plus a private **Host area** (`host.html`) you sign in to with Google.

- **Hosting:** GitHub Pages (free)
- **Data:** Firebase Firestore on the free Spark plan (no card needed)
- **Photos:** compressed in the browser and stored in Firestore, so you don't need Firebase Storage. (Storage now needs the paid Blaze plan.)

```
index.html        public site
host.html         host area (Google sign-in, only your account gets in)
css/style.css     all the styling
js/config.js      ← the only file you edit: Firebase config + your host email
js/shared.js      helpers used by both pages
js/site.js        public site logic
js/host.js        host area logic
firestore.rules   security rules to paste into Firebase
img/              logo
```

The site works before Firebase is connected: it shows sample content, and the forms ask people to DM you on Instagram instead.

---

## Setup (about 15 minutes, one time)

### 1. Put the site on GitHub Pages
1. Create a new **public** repository on GitHub (e.g. `like2hiike`).
2. Upload everything in this folder: **Add file → Upload files**, drag the files and folders in, then **Commit**.
3. Open **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After a minute your site is live at `https://YOURNAME.github.io/like2hiike/`.

### 2. Create the Firebase project
1. Go to <https://console.firebase.google.com> → **Add project** (Google Analytics is optional). Stay on the free **Spark** plan.
2. **Build → Firestore Database → Create database.** Pick a location near you (e.g. `eur3` or `europe-west`) and start in **production mode**.
3. **Build → Authentication → Get started → Sign-in method → Google → Enable → Save.**
4. **Authentication → Settings → Authorised domains → Add domain:** add `YOURNAME.github.io` (and your own domain later, e.g. `like2hiike.com`).

### 3. Connect the site
1. **Project settings (⚙️) → General → Your apps → Web (</>)**. Register an app (any nickname; leave Firebase Hosting unticked).
2. Copy the `firebaseConfig` values into **`js/config.js`**.
3. In the same file, set **`HOST_EMAILS`** to your Gmail address.
4. Commit the change on GitHub.

### 4. Lock it down with the security rules
1. Open **`firestore.rules`** and replace `your.email@gmail.com` with your Gmail (lower case).
2. In Firebase: **Firestore Database → Rules**, paste the whole file in and click **Publish**.

The rules mean:
- anyone can **read** the next hike and galleries
- anyone can **add** a sign-up (one person, name required) or **send** a photo, but can't read anyone else's
- only your Google account can see sign-ups, change the next hike, or manage galleries and shared photos

### 5. Try it
1. Go to `…/host.html` (or click **Host login** in the footer) → **Sign in with Google**.
2. Fill in **Next hike** and save, and the homepage updates.
3. Sign up on the homepage, and your name appears under **Who's coming**.

---

## Using the host area
- **Next hike:** change any detail. Tick **brand-new hike** when you move on to a different hike, so the sign-up list starts fresh.
- **Links:** one per line, written as `Label | https://…`, e.g. `Directions | https://maps.app.goo.gl/abc` or `Route on AllTrails | https://www.alltrails.com/…`. Only `https://` links are shown.
- **Who's coming:** a live list. **Copy list** gets it ready to paste into WhatsApp, and **Remove** deletes a duplicate or a joke entry.
- **Make a gallery for this hike:** use it after the hike to start its photo gallery.
- **Galleries:** click a hike, then add photos, write captions, reorder (◀), remove photos, rename or delete the gallery.
- **Photos shared by hikers:** pick a gallery and tap **Add**, or tap **Remove**. Nothing a hiker sends goes public until you add it.

## Adding a second host
Add their Gmail to **both** `HOST_EMAILS` in `js/config.js` **and** the list in `firestore.rules`, then publish the rules.

## Using your own domain later
1. Buy the domain (e.g. on Cloudflare or Porkbun).
2. GitHub repo → **Settings → Pages → Custom domain** → enter it, then follow GitHub's DNS instructions and tick **Enforce HTTPS**.
3. Add the domain under Firebase **Authentication → Settings → Authorised domains**.

## Free-plan limits (plenty for a club)
Firestore free tier: 1 GiB stored (about 3,000–5,000 photos at around 250 KB each), 50k reads and 20k writes a day, and 10 GiB a month of downloads. Each photo is shrunk to about 1600px before upload.
