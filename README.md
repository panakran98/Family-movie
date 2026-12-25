# Family movie shelf

A small web app that remembers every movie in the house and where it is stored.
It runs on phones and laptops, works offline, and has no build step: just HTML, CSS and JavaScript.

- Search by title (Greek with or without accents), actor, director, place or person who borrowed it
- Shelves view and list view, with filters for place, format, genre and lent out
- Add one movie, or paste a whole shelf of titles at once
- Warnings for movies you already own, undo after deleting, moving many movies together
- Export and import as CSV, for backups and Excel

**Where the data lives.** The app files sit in this repository. Your movie list does not: it is kept in
your own free Firebase (Google) database. Until you connect one, the app saves in the current browser only.

## Set-up (about 20 minutes, once)

Button names in GitHub and Firebase may change slightly over time.

### 1. Put the app online with GitHub Pages

1. On GitHub, create a new **public** repository, for example `movie-shelf`. (Pages needs a public repository on the free plan.)
2. Choose **uploading an existing file**, drag in everything inside this folder, including the `icons` and `vendor` folders, and commit.
3. Open **Settings > Pages**. Under **Branch** choose `main` and `/ (root)`, then **Save**.
4. After a minute or two the app is at `https://YOUR-NAME.github.io/movie-shelf/`. It already works, but saves on that one device only.

### 2. Connect a database, so phone and laptop share one list

1. Go to <https://console.firebase.google.com> and create a project. Google Analytics is not needed. Stay on the free **Spark** plan.
2. **Authentication > Get started > Sign-in method**: enable **Google**.
3. **Authentication > Settings > Authorized domains**: add `YOUR-NAME.github.io`.
4. **Firestore Database > Create database**: Standard edition, a location in Europe, **production mode**.
5. In Firestore, open **Rules**. Replace everything with the text of `firestore.rules`, put in the real Gmail addresses of your family, and press **Publish**. Do this in the console only, so that the addresses stay out of the public repository.
6. **Project settings > General > Your apps**: add a **Web app** (the `</>` icon). Firebase shows a block with `apiKey`, `authDomain`, `projectId` and `appId`.
7. On GitHub, open `config.js`, press the pencil, paste those four values between the quotes, and commit.
8. Reload the app after a minute and sign in with Google.

If you already added movies in step 1, press **Download list (CSV)** before step 7, and **Import list (CSV)** after signing in.

### 3. Install it like an app

- **Android (Chrome):** menu > **Add to Home screen** or **Install app**
- **iPhone (Safari):** Share > **Add to Home Screen**
- **Laptop (Chrome or Edge):** the install icon in the address bar

## Is it safe that the repository is public?

Anyone can see the code and the values in `config.js`. Those values only say *which* Firebase project to talk to;
they are not a password, although GitHub may email you a warning about the `apiKey`. What protects the list is
`firestore.rules`: only the accounts you name there can read or change it. Never leave Firestore in "test mode".

## Backups

The free plan has no automatic backups. Press **Download list (CSV)** now and then. Importing a file adds what is missing and never overwrites.

## Try it on your own computer

    python3 -m http.server 8000

Then open <http://localhost:8000>. Opening `index.html` by double-click does not work, because browsers block modules there.

## Files

| File | What it does |
|---|---|
| `index.html`, `style.css` | The page and its look |
| `app.js` | Everything the app does |
| `store.js` | Saving, either in the browser or in Firebase |
| `config.js` | Your Firebase values |
| `firestore.rules` | Who may open the collection |
| `sw.js`, `manifest.webmanifest` | Offline use and installing |
| `vendor/` | Firebase 13.5.0 (Apache 2.0) and the Sofia Sans font (Open Font License), included so nothing loads from elsewhere |

If you add a file to the app, list it in `sw.js` and raise the number in `CACHE`.
