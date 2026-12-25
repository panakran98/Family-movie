# Family movie shelf

A private catalogue for a family's DVDs, Blu-rays and VHS tapes. It answers two questions: **do we own this film, and where in the house is it?**

It runs in the browser on phones and computers, can be installed like an app, and works offline. There is no server to maintain and no build step: just HTML, CSS and JavaScript.

## Why I built it

My father has a passion for films. Over the years he bought countless DVDs, until they filled shelves, cabinets and stacks all over the house. It was chaos: nobody knew exactly what we had, or where to find it.

We wanted to put the collection in order, so I built this app. The goal is for every film to have its place, so that anyone in the family can find it in seconds.

## What it does

- **Find a film** by title, actor, director, place or borrower. Greek works with or without accents.
- **Three views:** coloured spines on shelves, a filterable list, and a map of the house.
- **Exact locations:** every film has a place (a piece of furniture) and a spot (shelf 2, stack 1).
- **Map:** put a floor plan in the app, then add, move and resize places on it.
- **Add many at once:** paste a list of titles, or read them from a photo of a shelf.
- **Photo waiting list:** anyone in the family can send shelf photos from a phone, to be read later on a computer.
- **Film details:** year, genre, director, cast and translated title from TMDB.
- **Lending:** note who has borrowed a film.
- **Backup:** export and import the list as CSV.
- **Greek and English**, light and dark. Each device remembers its own choice.

## Architecture

```mermaid
flowchart LR
  subgraph Devices
    P[Phone]
    C[Computer]
  end
  G[GitHub Pages<br>app files]
  A[Firebase Authentication<br>Google sign-in]
  F[(Cloud Firestore<br>films, places, photos)]
  T[TMDB<br>film details]
  O[Ollama on the same computer<br>Qwen3-VL model]

  G -->|loads the app| P
  G -->|loads the app| C
  P --> A
  C --> A
  P <-->|live sync| F
  C <-->|live sync| F
  P -->|title| T
  C -->|title| T
  C -->|shelf photo| O
  O -->|titles| C
```

| Part | Role |
|---|---|
| **GitHub Pages** | Serves the app files. It holds no family data |
| **Firebase Authentication** | Signs people in with Google |
| **Cloud Firestore** | Stores the collection and syncs it between devices |
| **Ollama + Qwen3-VL** | Reads film titles from photos, on a computer at home |
| **TMDB** | Supplies the year, genre, director and cast |

The app talks to these services directly from the browser, so it needs no backend of its own.

### From a photo to the shelf

1. Someone chooses a place, spot and format on their phone, and sends photos of that shelf.
2. The photos are made smaller and wait in Firestore.
3. On a computer that runs Ollama, someone opens the app and presses **Read**.
4. The model lists the titles, and a person corrects them. Nothing is added without this check.
5. The films are saved, the photos are deleted, and TMDB fills in the details. If several films could match, the app asks.

### Data in Firestore

| Path | Contents |
|---|---|
| `movies/{id}` | `title`, `alt`, `year`, `format`, `genre`, `people`, `place`, `spot`, `lent`, `club`, `notes`, `added` |
| `places/{id}` | `name`, and the position on the map: `x`, `y`, `w`, `h`, as fractions from 0 to 1 |
| `places/_plan` | The floor plan picture |
| `photos/{id}` | A waiting photo: `place`, `spot`, `format`, `by`, `at` |
| `photos/{id}/image/jpg` | The picture itself |
| `photos/_settings/keys/tmdb` | The TMDB key |

A film stores the id of its place, not the name, so renaming a place updates every film in it.

## Files

| File | What it does |
|---|---|
| `index.html`, `style.css` | The page and its look |
| `app.js` | The app: views, search, forms, map, photos, film details |
| `store.js` | Saving and sign-in, in Firebase or only in the browser |
| `i18n.js` | Greek translation and the light/dark switch |
| `config.js` | Which Firebase project to use |
| `firestore.rules` | Template for who may open the collection |
| `sw.js`, `manifest.webmanifest` | Offline use and installing |
| `icons/`, `vendor/` | App icons, the Firebase library and the Sofia Sans font |

## Privacy and security

- **This repository is public, but the collection is not.** Only the Google accounts named in the Firestore rules can read or change it, and Google's servers enforce this.
- The values in `config.js` only identify the Firebase project. They are not a password.
- Real email addresses belong in the Firebase console, never in this repository.
- The TMDB key and the floor plan are stored in Firestore, not here.
- The model runs at home, so photos are not sent to an AI company. Photos on the waiting list are kept in Firestore until they are read or deleted.
- `.gitignore` keeps CSV exports and floor plans out of the repository.

## Set-up

### 1. The app

1. Put these files in a public GitHub repository.
2. In **Settings > Pages**, deploy from the `main` branch, folder `/ (root)`.

Without Firebase, the app already works, but saves in that one browser only.

### 2. Firebase

1. Create a project at <https://console.firebase.google.com>. The free Spark plan is enough.
2. In **Authentication**, enable **Google**, and add `YOUR-NAME.github.io` under **Settings > Authorized domains**.
3. Create a **Firestore** database in production mode.
4. Paste `firestore.rules` into Firestore's **Rules** tab, put in your family's real addresses, and publish.
5. Add a web app in **Project settings**, and copy `apiKey`, `authDomain`, `projectId` and `appId` into `config.js`.

### 3. Film details (optional)

Request a free key at <https://www.themoviedb.org>, under **Settings > API**. In the app, press **Fill in missing details** and save it there.

### 4. Reading photos (optional, on a computer)

1. Install [Ollama](https://ollama.com) and download the model:

   ```
   ollama pull qwen3-vl:8b-instruct
   ```

   On a weaker computer, use `qwen3-vl:4b-instruct`.

2. Allow the site to use it. On Windows, in PowerShell:

   ```
   setx OLLAMA_ORIGINS "https://YOUR-NAME.github.io"
   ```

3. Quit Ollama and start it again. Use Chrome or Edge, and allow access to the local network when asked.

### 5. Install it

- **iPhone (Safari):** Share > Add to Home Screen
- **Android (Chrome):** menu > Add to Home screen
- **Computer (Chrome or Edge):** the install icon in the address bar

## Limits

- Photo reading needs a computer with Ollama switched on. The model makes mistakes, so always check the titles.
- Undo is available for a few seconds only, and the free Firebase plan has no automatic backups. Download the CSV regularly.
- The CSV does not include the map.

## Future work

- **More collections:** expand beyond films to video games, vinyl records, CDs, books and other collections, each with its own details, such as platform for games or artist and label for records. They would share the same places, map and search.
- **Automatic lookup for each type:** fill in details from a suitable online database, as TMDB does for films.
- **Trash bin:** keep deleted items recoverable for 30 days.
- **What shall we watch tonight?** Suggest a random film by genre or actor.
- **Lending dates:** record when something was lent, not only to whom.

## Development

```
python3 -m http.server 8000
```

Open <http://localhost:8000>. Opening `index.html` directly does not work, because browsers block modules there.

When you add a file, list it in `sw.js` and raise the number in `CACHE`. New texts are written in English in `app.js`, with their Greek translation in `i18n.js`.

## Credits

- Film data from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.
- [Firebase JavaScript SDK](https://github.com/firebase/firebase-js-sdk), Apache License 2.0
- [Sofia Sans](https://fonts.google.com/specimen/Sofia+Sans), SIL Open Font License
- [Qwen3-VL](https://github.com/QwenLM/Qwen3-VL), run with [Ollama](https://ollama.com)
