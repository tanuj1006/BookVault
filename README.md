# BookVault

An Instagram-style catalogue of your home library. Your PC is the server: the
library and covers are stored in the `data` folder on it, and your phone, tablet
and PC all open the same library in the browser.

| Phone | Tablet | PC |
|---|---|---|
| Bottom tab bar, 3–4 covers per row | Side rail, 5–6 covers per row | Full sidebar, 7+ covers per row, two-column book and add pages |

## What you need

1. **Node.js LTS**: https://nodejs.org (choose the Windows ARM64 installer on an ARM PC).
   Check with `node -v` in a new terminal.
2. **Internet** on the PC (book search, covers and the first build's fonts).
3. **Optional: a Google Books API key** (free). Without it, search uses Open Library and Apple Books only.
   - https://console.cloud.google.com → create a project → *APIs & Services* → *Library* → enable **Books API**
   - *Credentials* → *Create credentials* → *API key*
   - Copy `.env.example` to `.env.local` and paste the key after `GOOGLE_BOOKS_API_KEY=`
4. **Phone/tablet on the same Wi-Fi** as the PC.

## First run

```powershell
cd "E:\0. Apps\1. My Apps\BookVault"
npm install
npm run dev
```

Open http://localhost:3000 on the PC. When Windows Firewall asks about Node.js,
allow it on **Private networks**, or your phone can't connect.

On your phone or tablet open `http://<your PC's IP>:3000`, for example
`http://192.168.0.161:3000`. Find the IP with `ipconfig` (IPv4 Address).
Then use the browser's *Add to Home screen* to get an app icon.

For everyday use, double-click **start-bookvault.bat**. It installs and builds
on the first run, then starts the faster production server.

## Accounts and sharing

- Everyone creates their own account with a **@username**, and each account has its own shelf.
- Share your @username or profile link (Profile → Share). Friends search for it under **Friends**.
- **Who can see your shelf:** *Public* (anyone signed in), *Approved followers* (the default; you approve each request) or *Only me*.
- **Never shown to anyone else:** room and shelf locations, and who you lent books to. Ratings are shown and notes are hidden by default; change both under Profile.
- The first account created takes over any books added before accounts existed.
- To stop strangers signing up, add `BOOKVAULT_SIGNUP=closed` to `.env.local`.
- **Forgotten password:** stop BookVault, run `npm run reset-password -- <username>`, start it again and give the person the temporary password it prints.

## Scanning barcodes

Phones only allow the live camera on secure (https) pages.

- **Plain http over Wi-Fi** (default): tap *Take a photo of the barcode*. The photo is decoded in the browser.
- **Live scanning on the phone**: run `npm run dev:https` and open `https://<PC IP>:3000`.
  The certificate is self-made, so the phone shows a warning once: choose *Advanced → Proceed*.
- On the PC itself, `localhost` counts as secure, so a webcam scans live.

## Where your data is

- `data/library.json`: every book and your notes
- `data/covers/`: cover images (downloaded once, then served from your PC)

Back up the `data` folder, or use **Library → Backup** (JSON) / **CSV** (opens in Excel).
To keep data elsewhere, set `BOOKVAULT_DATA_DIR` in `.env.local`.

The PC must be on, with the server running, for other devices to use the app.

## How book search works

`/api/search` asks all three sources at the same time and merges the answers
(same ISBN, or same title and author = one book):

| Source | Key | Used for |
|---|---|---|
| Open Library (`openlibrary.org/search.json`) | none | ISBN lookups, older/printed editions |
| Google Books (`googleapis.com/books/v1/volumes`) | `GOOGLE_BOOKS_API_KEY`, server only | descriptions, genres, page counts |
| Apple iTunes Search (`itunes.apple.com/search`, `/lookup?isbn=`) | none | sharp 600px covers (e-book editions) |

Cover order when you add a book: the one you picked → `covers.openlibrary.org/b/isbn/{ISBN}-L.jpg`
→ the search result's own Open Library cover → Google → Apple → a drawn cover.
The server downloads the chosen cover into `data/covers`, so each cover is fetched once.

## Project layout

```
app/
  page.tsx               Shelf (profile, places, tabs, cover grid)
  add/page.tsx           Scan or search, pick a cover, choose room and shelf
  book/[id]/page.tsx     Book page: status, progress, rating, place, lent to, notes
  library/page.tsx       Search, collections, tidy-up suggestions, export
  api/search             Merged search across the three APIs
  api/books              List / add books
  api/books/[id]         Get / edit / delete a book
  api/books/[id]/cover   Serve, replace (photo upload) or remove a cover
  api/export             CSV or JSON download
components/              Nav, Cover, Scanner, Icons
lib/                     Types, ISBN helpers, client hooks; lib/server = storage, search, covers
```
