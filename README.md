# my-monitor

A personal movie-watching web app with a dark "private screening room" look. Browse new releases, search and filter thousands of titles, and keep a watch-later list and viewing history.

**Live demo: https://my-monitor-woad.vercel.app**

![Home](docs/images/home.png)

| Search with filters (desktop) | Mobile |
|---|---|
| ![Search and filter panel](docs/images/search-filters.png) | ![Mobile layout](docs/images/mobile.png) |

## Features

- **Home:** your in-progress films and the newest cinema releases. A big card with a countdown ring (pauses on hover) cycles through them, with upcoming titles stacked above and the one you just saw below. Scroll, swipe or click to jump ahead; an intro spins the list like a reel before the first card flies in.
- **Search and filter:** keyword, genre, country or curated list, movie vs. series, and release year. The Search page shelves are configurable, each with its own filter.
- **Flexible pagination:** choose 5 to 100 titles per page and jump to any page.
- **Mini player:** leave the watch page and the film keeps playing in a small window.
- **My library:** a watch-later list, viewing history and a "continue watching" shortcut, saved in your browser.
- **Motion:** page-to-page transitions with a distinct header animation per page, poster-to-player flights and a sliding nav pill.
- **Phone and desktop:** a floating glass nav and pager on mobile, a glass filter panel on desktop.

Built with React, TypeScript and Vite. Movie data comes from the public [vsmov.com API](https://vsmov.com/api-document); the interface is in Vietnamese.

## Run locally

```bash
npm install
npm run dev     # http://localhost:5173
```

Or with Docker:

```bash
docker build -t my-monitor .
docker run --rm -p 8080:80 my-monitor   # http://localhost:8080
```

## Notes

- Watch progress is an estimate, because the video player is a cross-origin iframe. "Continue watching" reopens the right episode but does not seek to a timestamp.
- The library lives in `localStorage` and does not sync between devices.
- Movie data and posters belong to their owners.
