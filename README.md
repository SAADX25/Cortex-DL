<p align="center">
  <img src="assets/logo.png" alt="Cortex DL" width="84" />
</p>

<h1 align="center">Cortex DL</h1>

<p align="center">
  Fast, modern Windows desktop downloader for video, audio, local media, and AI subtitles.
</p>

<p align="center">
  <a href="https://github.com/SAADX25/Cortex-DL/actions/workflows/validation.yml">
    <img src="https://github.com/SAADX25/Cortex-DL/actions/workflows/validation.yml/badge.svg?branch=master" alt="Build" />
  </a>
  <a href="https://github.com/SAADX25/Cortex-DL/releases/latest">
    <img src="https://img.shields.io/github/v/release/SAADX25/Cortex-DL" alt="Latest Release" />
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%20x64-0078D6" alt="Windows x64" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/SAADX25/Cortex-DL/releases/latest">Download</a> ·
  <a href="app/docs/project-map.md">Project Map</a> ·
  <a href="app/docs/platforms-guide.md">Platforms Guide</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

## Features

- **Multi-Platform Downloads** — YouTube, YouTube Music, Threads, Pinterest, Instagram, Facebook, Reddit, X, TikTok, Kick, HLS streams, and direct links.
- **Full Format & Quality Control** — Select resolutions, convert video/audio formats, trim visually, and queue playlists or batches with pause/resume.
- **Built-In Media Player & Library** — Play files in-app or in a floating window, edit embedded cover artwork, and organize local media.
- **Local Subtitles Studio** — Generate, translate, review, export, and embed subtitles offline.
- **Bilingual UI** — Native English and Arabic (`RTL`) support.

## Project Map

Cortex DL has three code layers inside `app/`: the React interface (`Front-End/`), the Electron backend (`Back-End/electron/`), and shared TypeScript contracts (`Shared/`). Root npm scripts forward to `app/`.

![System overview: React renderer, validated Electron bridge, backend services and shared contracts](app/docs/diagrams/01-system.svg)

```text
Cortex-DL/
├── app/
│   ├── Front-End/          React interface, platform UI/icons and static app icon
│   ├── Back-End/electron/  Electron lifecycle, IPC, platform handlers and native work
│   ├── Shared/             Contracts, platform rules and pure helpers for both processes
│   ├── scripts/            Development, packaging and release checks
│   ├── tests/              Feature suites and isolated fixtures
│   ├── build/              Tracked Windows installer source
│   └── docs/               Source atlas, platforms guide, diagrams and development rules
├── .github/                CI, funding and contributor templates
├── assets/                 Repository branding
├── Cortex_Dev.bat          Windows development launcher
└── package.json            Root command shortcuts
```

<details>
<summary>Platforms Map (YouTube, YouTube Music, Facebook, Instagram, Threads, Pinterest, Reddit, X, TikTok, Kick)</summary>

| Platform | Shared Rules (URL / CORS / Errors) | Back-End Folder | Front-End Icon |
| --- | --- | --- | --- |
| **YouTube** | [youtube.ts](app/Shared/platforms/youtube.ts) | [youtube/](app/Back-End/electron/platforms/youtube) | [YouTubeIcon.tsx](app/Front-End/src/platforms/icons/YouTubeIcon.tsx) |
| **YouTube Music** | [youtubeMusic.ts](app/Shared/platforms/youtubeMusic.ts) | [youtubeMusic/](app/Back-End/electron/platforms/youtubeMusic) | [YouTubeMusicIcon.tsx](app/Front-End/src/platforms/icons/YouTubeMusicIcon.tsx) |
| **Facebook** | [facebook.ts](app/Shared/platforms/facebook.ts) | [facebook/](app/Back-End/electron/platforms/facebook) | [FacebookIcon.tsx](app/Front-End/src/platforms/icons/FacebookIcon.tsx) |
| **Instagram** | [instagram.ts](app/Shared/platforms/instagram.ts) | [instagram/](app/Back-End/electron/platforms/instagram) | [InstagramIcon.tsx](app/Front-End/src/platforms/icons/InstagramIcon.tsx) |
| **Threads** | [threads.ts](app/Shared/platforms/threads.ts) | [threads/](app/Back-End/electron/platforms/threads) | [ThreadsIcon.tsx](app/Front-End/src/platforms/icons/ThreadsIcon.tsx) |
| **Pinterest** | [pinterest.ts](app/Shared/platforms/pinterest.ts) | [pinterest/](app/Back-End/electron/platforms/pinterest) | [PinterestIcon.tsx](app/Front-End/src/platforms/icons/PinterestIcon.tsx) |
| **Reddit** | [reddit.ts](app/Shared/platforms/reddit.ts) | [reddit/](app/Back-End/electron/platforms/reddit) | [RedditIcon.tsx](app/Front-End/src/platforms/icons/RedditIcon.tsx) |
| **X (Twitter)** | [x.ts](app/Shared/platforms/x.ts) | [x/](app/Back-End/electron/platforms/x) | [XIcon.tsx](app/Front-End/src/platforms/icons/XIcon.tsx) |
| **TikTok** | [tiktok.ts](app/Shared/platforms/tiktok.ts) | [tiktok/](app/Back-End/electron/platforms/tiktok) | [TikTokIcon.tsx](app/Front-End/src/platforms/icons/TikTokIcon.tsx) |
| **Kick** | [kick.ts](app/Shared/platforms/kick.ts) | [kick/](app/Back-End/electron/platforms/kick) | [KickIcon.tsx](app/Front-End/src/platforms/icons/KickIcon.tsx) |

Central files: [Shared/platforms/index.ts](app/Shared/platforms/index.ts) · [Back-End/electron/platforms/index.ts](app/Back-End/electron/platforms/index.ts) · [Front-End/src/platforms/QuickAccessBar.tsx](app/Front-End/src/platforms/QuickAccessBar.tsx) · [QuickAccessBar.css](app/Front-End/src/platforms/QuickAccessBar.css)

</details>

<details>
<summary>Layer Overview (Front-End, Back-End, Shared &amp; Tests)</summary>

```text
app/
├── Front-End/src/
│   ├── actions/       URL analysis and download action dispatchers
│   ├── components/    AddDownloadTab, AdvancedTrimmer, MediaPlayer, Subtitles, DownloadList, MediaLibrary, Settings
│   ├── hooks/         Download card view-model, IPC subscriptions and initialization hooks
│   ├── lib/           Analysis session guards, engine routing and media endpoint helpers
│   ├── locales/       Arabic (ar.ts) and English (en.ts) translation catalogs
│   ├── platforms/     QuickAccessBar, brand CSS, per-platform icons, registry and error mapping
│   └── stores/        Zustand stores for downloads, form, UI, library, settings and subtitles
├── Back-End/electron/
│   ├── download/      Finalization (probe/remux/validate/promote) and temp cleanup
│   ├── engines/       DirectEngine, FfmpegEngine, YoutubeEngine, ytdlpService and engineManager
│   ├── ipc/           Validated IPC handlers for downloads, analysis, media, library and health checks
│   ├── platforms/     Central platform dispatcher, Threads native engine, Pinterest resolver, YouTube & Kick rules
│   ├── services/      Analysis coordinator, artwork, media probing/conversion, thumbnails and app updater
│   └── subtitles/     Offline transcription, translation, GPU selection and subtitle merge
├── Shared/
│   ├── platforms/     Per-platform URL matchers, canonicalization, CORS hosts and error codes
│   └── *.ts           Shared IPC types, progress model, media library, subtitle and update contracts
└── tests/             Unit, integration, security, UI, platform and release-tag test suites
```

</details>

> See the complete file-by-file tree and architecture diagrams in [app/docs/project-map.md](app/docs/project-map.md) and the customization guide in [app/docs/platforms-guide.md](app/docs/platforms-guide.md).

## Development

Requires **Windows x64**, **Git**, and **Node.js 24**.

```powershell
git clone https://github.com/SAADX25/Cortex-DL.git
cd Cortex-DL
npm run setup
npm run dev
```

| Command | Description |
| --- | --- |
| `npm run dev` | Run Vite + Electron in development mode |
| `npm run check` | Run TypeScript, ESLint, and full test suite |
| `npm run build` | Build the Windows installer |

## License

Licensed under the [MIT License](LICENSE). Third-party engines and models retain their respective licenses.
