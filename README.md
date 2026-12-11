<p align="center">
  <img src="assets/logo.png" alt="Cortex DL" width="92" />
</p>

<h1 align="center">Cortex DL</h1>

<p align="center">
  Fast, security-hardened Windows desktop downloader for video, audio, local media, and offline AI subtitles.
</p>

<p align="center">
  <a href="https://github.com/SAADX25/Cortex-DL/actions/workflows/validation.yml">
    <img src="https://github.com/SAADX25/Cortex-DL/actions/workflows/validation.yml/badge.svg?branch=master" alt="Build & Validation" />
  </a>
  <a href="https://github.com/SAADX25/Cortex-DL/releases/latest">
    <img src="https://img.shields.io/github/v/release/SAADX25/Cortex-DL" alt="Latest Release" />
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%20x64-0078D6" alt="Windows x64" />
  <img src="https://img.shields.io/badge/TypeScript-5.5-3178C6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Electron-44-47848F" alt="Electron" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/SAADX25/Cortex-DL/releases/latest">
    <img src="assets/download-btn.svg" alt="Download Cortex DL for Windows" width="320" />
  </a>
</p>

<p align="center">
  <img src="assets/preview.jpg" alt="Cortex DL Interface Preview" width="860" />
</p>

---

## Highlights

- **10+ Platforms & Direct Streams:** Dedicated handlers for **YouTube**, **YouTube Music**, **Facebook**, **Instagram**, **Threads**, **Pinterest**, **Reddit**, **X (Twitter)**, **TikTok**, and **Kick**, plus **HLS** playlists and HTTP range downloads.
- **Precision Quality, Format & Visual Trimming:** Resolution/FPS picker, `MP4`/`MKV`/`MP3` and lossless conversions, frame-accurate visual **Advanced Trimmer**, and concurrent batch/playlist queueing with pause & crash-safe resume.
- **Encrypted Cookies Vault (Windows DPAPI):** Import `cookies.txt` once to download private or age-restricted links safely—encrypted at rest with OS-level DPAPI and injected via domain-scoped, owner-only ephemeral temp files.
- **Built-In Media Player & Local Library:** Docked and floating playback over an authenticated local media server, library browsing, and atomic embedded cover-artwork editing with rollback.
- **Offline AI Subtitle Studio:** Local speech-to-text (`whisper.cpp`) with automatic GPU/CPU selection, offline translation (`llama.cpp`), inline cue editor, `SRT`/`VTT` export, and lossless subtitle muxing.
- **Bilingual Dark Interface:** Native **English** and **Arabic (`RTL`)** UI engineered for zero-freeze navigation during active downloads.

---

## Clean Architecture

Cortex DL enforces strict process isolation and layered boundaries across three top-level code layers inside [`app/`](app):

<p align="center">
  <img src="app/docs/diagrams/01-system.svg" alt="Cortex DL System Architecture" width="860" />
</p>

| Layer | Location | Responsibility |
| --- | --- | --- |
| **Presentation (Renderer)** | [`app/Front-End/src/`](app/Front-End/src) | React 18 + Zustand feature stores, modular CSS partials (`styles/`), direct-DOM high-frequency progress updates, and zero direct Node/OS access. |
| **IPC Security Boundary** | [`preload.ts`](app/Back-End/electron/preload.ts) · [`ipcSecurity.ts`](app/Back-End/electron/ipcSecurity.ts) | Strict `contextIsolation`, sender-frame verification, per-channel argument validation, and typed `window.cortexDl` bridge. |
| **Application & Infrastructure** | [`app/Back-End/electron/`](app/Back-End/electron) | `DownloadManager` queue orchestration, `DownloadTaskStore` SQLite repository with write-behind batching, atomic `finalizer.ts`, `YoutubeEngine` / `DirectEngine` / `FfmpegEngine`, DPAPI `cookieVaultService.ts`, authenticated `mediaServer.ts`, and local subtitle pipeline. |
| **Shared Domain Contracts** | [`app/Shared/`](app/Shared) | Pure TypeScript types, progress model, Netscape cookie parser/scoper, and unified platform registry shared by renderer and main process. |
| **Platform Plugin Pattern** | `platforms/` across all 3 layers | Parallel 10-platform modules (`Shared/platforms/`, `Back-End/electron/platforms/`, `Front-End/src/platforms/`) behind a single `BackendPlatformHandler` contract. |

```text
Cortex-DL/
├── app/
│   ├── Front-End/src/        # React views, feature stores, hooks, modular styles/ & platform icons
│   ├── Back-End/electron/    # Main process, IPC security, download/ repository & finalizer, engines/, services/, subtitles/
│   ├── Shared/               # Process-agnostic contracts, progress model, cookie vault & platform rules
│   ├── scripts/              # SHA-256 engine staging, provenance manifests, license gate & release guards
│   ├── tests/                # 17 automated test suites (300+ tests) & isolated Electron/UI fixtures
│   ├── build/                # Windows NSIS installer & data-preserving upgrade script
│   └── docs/                 # Full source atlas, 8 SVG architecture diagrams, platforms & dev guides
├── .github/workflows/        # Windows CI: typecheck, lint, full tests, installer upgrade & guarded release
└── package.json              # Root command forwarders to app/
```

> Looking for every file, module description, and all 8 architecture SVG diagrams? See the complete [**Project Map & Architecture Atlas**](app/docs/project-map.md) and [**Platforms Guide**](app/docs/platforms-guide.md).

---

## Security, Reliability & Quality Engineering

- **Zero-Trust IPC & OS-Level Secret Protection:** Every IPC channel enforces sender validation and strict argument schemas ([`ipcSecurity.ts`](app/Back-End/electron/ipcSecurity.ts)); credentials and cookies are encrypted via Windows DPAPI and scrubbed from diagnostic logs.
- **Supply-Chain Verified Engines:** Native binaries (`yt-dlp`, `FFmpeg`, `ffprobe`, `Deno`) are pinned by exact version and SHA-256 checksum in [`app/engines.lock.json`](app/engines.lock.json), verified during staging, and checked by an automated license compliance gate ([`license-gate.cjs`](app/scripts/license-gate.cjs)).
- **Crash-Safe Storage & Atomic Promotion:** Downloads write inside isolated attempt scratch directories and promote atomically after media validation; SQLite history uses write-behind batching and automatic corruption recovery.
- **Comprehensive Automated Testing & CI:** **17 test suites (300+ tests)** covering download engines, crash recovery, DPAPI cookie scoping, IPC security hardening, SQLite recovery, embedded artwork rollback, offline subtitles, UI layout, and installer upgrades—enforced in [GitHub Actions](.github/workflows/validation.yml).

---

## Quick Start (Development)

**Requirements:** Windows 10/11 (x64) and **Node.js 24.x**.

Building from source also requires **CMake 3.21+**, **MSVC C++ Build Tools**, and the **Windows 10 SDK** for the small process supervisor. `npm run engines:stage`, `npm test`, and the app build compile it when needed. The installer bundles the resulting executable; end users need no compiler, PowerShell, or additional runtime for it.

```bash
# 1. Install dependencies and local release-tag Git hooks
npm run setup

# 2. Stage SHA-256 verified native engines and start Vite + Electron
npm run dev

# 3. Run strict quality gates (TypeScript, ESLint --max-warnings 0, full test suite)
npm run check

# 4. Build a verified Windows NSIS installer candidate
npm run build
```

> On Windows you can also double-click [`Cortex_Dev.bat`](Cortex_Dev.bat) after running `npm run setup`.

---

## Documentation & Governance

- [**Project Map & 8 SVG Diagrams**](app/docs/project-map.md) — Complete file-by-file source tree and visual flow diagrams
- [**Platforms Guide**](app/docs/platforms-guide.md) — How to add or customize platform rules and engines
- [**Development Guide**](app/docs/development.md) — Runtime invariants, engine provisioning, and architecture rules
- [**Changelog**](CHANGELOG.md) · [**Contributing**](CONTRIBUTING.md) · [**Security Policy**](SECURITY.md) · [**License (MIT)**](LICENSE)
