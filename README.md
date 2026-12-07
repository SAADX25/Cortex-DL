<p align="center">
  <img src="assets/logo.png" alt="Cortex DL" width="92" />
</p>

<h1 align="center">Cortex DL</h1>

<p align="center">
  Fast, modern Windows desktop downloader for video, audio, local media, and offline AI subtitles.
</p>

<p align="center">
  <a href="https://github.com/SAADX25/Cortex-DL/actions/workflows/validation.yml">
    <img src="https://github.com/SAADX25/Cortex-DL/actions/workflows/validation.yml/badge.svg?branch=master" alt="Build" />
  </a>
  <a href="https://github.com/SAADX25/Cortex-DL/releases/latest">
    <img src="https://img.shields.io/github/v/release/SAADX25/Cortex-DL" alt="Latest Release" />
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%20x64-0078D6" alt="Windows x64" />
  <a href="https://github.com/SAADX25/Cortex-DL/blob/master/LICENSE">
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

## ✨ About Cortex DL

**Cortex DL** is a free, open-source desktop application for **Windows (x64)** built for fast, reliable video and audio downloads, local media library management, built-in playback, and offline AI subtitle generation and translation.

### Key Features

- **10+ Supported Platforms & Direct Streams:** Download from **YouTube**, **YouTube Music**, **Facebook**, **Instagram**, **Threads**, **Pinterest**, **Reddit**, **X (Twitter)**, **TikTok**, and **Kick**, plus **HLS** streams and direct media links.
- **Full Quality, Format & Visual Trim Control:** Pick resolutions and frame rates, convert video/audio formats (`MP4`, `MKV`, `MP3`, and more), clip visually with the built-in **Advanced Trimmer**, and queue playlists or batches with pause/resume.
- **Built-In Media Player & Local Library:** Play video and audio inside the app or in a floating window, browse and organize local media, and edit embedded cover artwork.
- **Offline AI Subtitle Studio:** Transcribe speech locally with `whisper.cpp`, translate offline, review and edit cues inline, export `SRT` / `VTT`, or merge subtitles directly into video files.
- **Bilingual Dark UI:** Native **English** and **Arabic (`RTL`)** interface with a sleek modern design.

## 📁 Full Project Tree

> Click any folder or file below to open its source code directly on GitHub.

<pre><code><a href="https://github.com/SAADX25/Cortex-DL"><b>Cortex DL/</b></a>
│
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/package.json">package.json</a>                         # Root commands forwarded to app/
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/Cortex_Dev.bat">Cortex_Dev.bat</a>                       # Windows development launcher
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/README.md">README.md</a>                            # Product overview and quick start
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/CHANGELOG.md">CHANGELOG.md</a>                         # Release history and pending changes
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/CONTRIBUTING.md">CONTRIBUTING.md</a>                      # Setup, checks and release-tag workflow
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/SECURITY.md">SECURITY.md</a>                          # Private vulnerability reporting
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/CODE_OF_CONDUCT.md">CODE_OF_CONDUCT.md</a>                   # Community expectations and contact
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/LICENSE">LICENSE</a>                              # Application source license
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/.gitignore">.gitignore</a>                           # Generated files and local data exclusions
├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/package-lock.json">package-lock.json</a>                    # Root dependency lock
│
├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app"><b>app/</b></a>                                 # Main Electron + React application
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/package.json">package.json</a>                     # App version, dependencies &amp; scripts
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/vite.config.ts">vite.config.ts</a>                   # Renderer, bootstrap &amp; preload Vite build
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tsconfig.json">tsconfig.json</a>                    # Application TypeScript settings
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tsconfig.node.json">tsconfig.node.json</a>               # Build-tool TypeScript settings
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/electron-builder.json5">electron-builder.json5</a>           # Windows packaging and update configuration
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/engines.lock.json">engines.lock.json</a>                # Pinned engines, URLs &amp; SHA-256 hashes
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/license-compliance.json">license-compliance.json</a>          # Distribution compliance record
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/.eslintrc.cjs">.eslintrc.cjs</a>                    # TypeScript and React lint rules
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/.prettierrc.json">.prettierrc.json</a>                 # Prettier formatting rules
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/.prettierignore">.prettierignore</a>                  # Files excluded from Prettier formatting
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/.env.example">.env.example</a>                     # Example development environment values
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/package-lock.json">package-lock.json</a>                # Locked application dependencies
│   │
│   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End"><b>Front-End/</b></a>                       # React UI, platform icons &amp; app icon
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/index.html">index.html</a>                   # Renderer HTML entry and CSP policy
│   │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/public"><b>public/</b></a>                      # Static public assets
│   │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/public/CortexDL.ico">CortexDL.ico</a>             # Application icon
│   │   └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src"><b>src/</b></a>                         # Renderer source code
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/main.tsx">main.tsx</a>                 # Mount the React application
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/App.tsx">App.tsx</a>                  # Navigation, dialogs and player host
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/App.css">App.css</a>                  # Shared layout, theme and base styles
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/translations.ts">translations.ts</a>          # Locale registry and message formatter
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/vite-env.d.ts">vite-env.d.ts</a>            # Renderer build-time declarations
│   │       │
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/platforms"><b>platforms/</b></a>               # Quick-access bar, CSS &amp; icons
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/errors.ts">errors.ts</a>            # Localized provider error message mapping
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/QuickAccessBar.css">QuickAccessBar.css</a>   # Brand button colors and hover styles
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/QuickAccessBar.tsx">QuickAccessBar.tsx</a>   # Platform quick-access shortcut bar
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/registry.ts">registry.ts</a>          # Connects Shared platforms to UI icons
│   │       │   └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/platforms/icons"><b>icons/</b></a>               # SVG icon per platform (10)
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/FacebookIcon.tsx">FacebookIcon.tsx</a>             # Facebook icon
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/InstagramIcon.tsx">InstagramIcon.tsx</a>            # Instagram icon
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/KickIcon.tsx">KickIcon.tsx</a>     # Kick icon
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/PinterestIcon.tsx">PinterestIcon.tsx</a>            # Pinterest icon
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/RedditIcon.tsx">RedditIcon.tsx</a>   # Reddit icon
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/ThreadsIcon.tsx">ThreadsIcon.tsx</a>  # Threads icon
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/TikTokIcon.tsx">TikTokIcon.tsx</a>   # TikTok icon
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/XIcon.tsx">XIcon.tsx</a>        # X icon
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/YouTubeIcon.tsx">YouTubeIcon.tsx</a>  # YouTube icon
│   │       │       └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/platforms/icons/YouTubeMusicIcon.tsx">YouTubeMusicIcon.tsx</a>         # YouTube Music icon
│   │       │
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/components"><b>components/</b></a>              # Views, modals &amp; shared UI controls
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AddDownloadTab.tsx">AddDownloadTab.tsx</a>   # Download form and analysis workspace
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AnimatedSegmentedControl.tsx">AnimatedSegmentedControl.tsx</a>     # Animated option selector
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/ArtworkProgress.css">ArtworkProgress.css</a>  # Styles for ArtworkProgress
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/ArtworkProgress.tsx">ArtworkProgress.tsx</a>  # Cover-editing progress feedback
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/ConfirmModal.tsx">ConfirmModal.tsx</a>     # Reusable confirmation dialog
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/CookiesVaultCard.css">CookiesVaultCard.css</a>             # Styles for Encrypted Cookies Vault card &amp; modal
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/CookiesVaultCard.tsx">CookiesVaultCard.tsx</a>             # Encrypted Cookies Vault management &amp; import UI
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/CustomDropdown.tsx">CustomDropdown.tsx</a>   # Reusable dropdown control
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/DownloadCard.css">DownloadCard.css</a>     # Styles for DownloadCard
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/DownloadCard.tsx">DownloadCard.tsx</a>     # One task, progress and task actions
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/DownloadList.css">DownloadList.css</a>     # Styles for DownloadList
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/DownloadList.tsx">DownloadList.tsx</a>     # Queue and history view
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/LibraryThumbnail.tsx">LibraryThumbnail.tsx</a>             # Library artwork display
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaLibrary.css">MediaLibrary.css</a>     # Styles for MediaLibrary
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaLibrary.tsx">MediaLibrary.tsx</a>     # Local media browser and import actions
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/SettingsTab.tsx">SettingsTab.tsx</a>      # Preferences, diagnostics and engine repair
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/SetupOverlay.css">SetupOverlay.css</a>     # Styles for SetupOverlay
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/SetupOverlay.tsx">SetupOverlay.tsx</a>     # First-run engine setup and retry view
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/Sidebar.tsx">Sidebar.tsx</a>          # Main navigation and external links
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/SmartImage.tsx">SmartImage.tsx</a>       # Image loading, CDN proxy retry and fallback
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/UpdateModal.css">UpdateModal.css</a>      # Styles for UpdateModal
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/UpdateModal.tsx">UpdateModal.tsx</a>      # App update dialog, progress and release notes
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/UrlInputBar.tsx">UrlInputBar.tsx</a>      # URL entry, clear and analyze controls
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/components/AddDownloadTab"><b>AddDownloadTab/</b></a>      # Analysis, batch &amp; playlist views
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AddDownloadTab/AnalysisActivity.css">AnalysisActivity.css</a>         # Styles for AnalysisActivity
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AddDownloadTab/AnalysisActivity.tsx">AnalysisActivity.tsx</a>         # Analysis stages &amp; loading feedback
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AddDownloadTab/BatchListView.tsx">BatchListView.tsx</a>            # Pending batch entries
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AddDownloadTab/PlaylistView.css">PlaylistView.css</a>             # Styles for PlaylistView
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AddDownloadTab/PlaylistView.tsx">PlaylistView.tsx</a>             # Playlist selection and queue actions
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AddDownloadTab/UrlAnalysisView.tsx">UrlAnalysisView.tsx</a>          # Metadata, formats &amp; comment actions
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/components/AdvancedTrimmer"><b>AdvancedTrimmer/</b></a>     # Visual video/audio trimmer
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/AdvancedTrimmer.css">AdvancedTrimmer.css</a>          # Styles for AdvancedTrimmer
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/AdvancedTrimmer.tsx">AdvancedTrimmer.tsx</a>          # Visual start/end selection
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/trimAudio.ts">trimAudio.ts</a>     # Synchronize preview audio and video
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/TrimmerControls.tsx">TrimmerControls.tsx</a>          # Transport, zoom, speed and volume controls
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/TrimmerLivePanel.tsx">TrimmerLivePanel.tsx</a>         # Live-stream clip duration selector
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/TrimmerPrecisionPanel.tsx">TrimmerPrecisionPanel.tsx</a>    # Exact start/end timecode inputs
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/TrimmerTimeline.tsx">TrimmerTimeline.tsx</a>          # Zoomable ruler and draggable trim handles
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/trimPreview.ts">trimPreview.ts</a>   # Preview lifecycle, fallback and seeking
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/trimSource.ts">trimSource.ts</a>    # Choose a browser-compatible preview stream
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/AdvancedTrimmer/trimTime.ts">trimTime.ts</a>      # Timecode parsing, formatting and zoom helpers
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/components/MediaPlayer"><b>MediaPlayer/</b></a>         # Built-in player &amp; floating window
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/AudioPlayerView.tsx">AudioPlayerView.tsx</a>          # Audio playback view
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/mediaDiagnostics.ts">mediaDiagnostics.ts</a>          # Track renderer media resource counts
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/MediaInfoOverlay.tsx">MediaInfoOverlay.tsx</a>         # Media properties overlay
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/MediaPlayer.css">MediaPlayer.css</a>  # Styles for MediaPlayer
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/MediaPlayerModal.tsx">MediaPlayerModal.tsx</a>         # Player session and view coordinator
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/mediaSession.ts">mediaSession.ts</a>  # Release media, canvas and audio resources
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/PlayerArtworkMenu.tsx">PlayerArtworkMenu.tsx</a>        # Cover selection and editing actions
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/PlayerControls.tsx">PlayerControls.tsx</a>           # Seek, volume and playback controls
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/PlayerHeader.tsx">PlayerHeader.tsx</a>             # Player title and window actions
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/SubtitleMenu.tsx">SubtitleMenu.tsx</a>             # Subtitle tracks and display settings
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/useFloatingPlayer.ts">useFloatingPlayer.ts</a>         # Floating player coordination
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/usePlayerHotkeys.ts">usePlayerHotkeys.ts</a>          # Keyboard shortcuts for playback and seek
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/usePlayerVisuals.ts">usePlayerVisuals.ts</a>          # Visualizer and ambilight canvas effects
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/MediaPlayer/VideoPlayerView.tsx">VideoPlayerView.tsx</a>          # Video playback view
│   │       │   └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/components/Subtitles"><b>Subtitles/</b></a>           # Offline AI subtitle studio UI
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/Subtitles/DownloadSubtitleMerge.css">DownloadSubtitleMerge.css</a>    # Styles for DownloadSubtitleMerge
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/Subtitles/DownloadSubtitleMerge.tsx">DownloadSubtitleMerge.tsx</a>    # Merge subtitles into downloaded media
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/Subtitles/SubtitleComputeSelector.tsx">SubtitleComputeSelector.tsx</a>  # Auto GPU vs CPU compute preference
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/Subtitles/SubtitleLanguageSelect.css">SubtitleLanguageSelect.css</a>   # Styles for SubtitleLanguageSelect
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/Subtitles/SubtitleLanguageSelect.tsx">SubtitleLanguageSelect.tsx</a>   # Subtitle language picker
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/Subtitles/SubtitleReviewPanel.tsx">SubtitleReviewPanel.tsx</a>      # Paginated cue review and inline editing
│   │       │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/Subtitles/SubtitleStudio.css">SubtitleStudio.css</a>           # Styles for SubtitleStudio
│   │       │       └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/components/Subtitles/SubtitleStudio.tsx">SubtitleStudio.tsx</a>           # Generate, translate &amp; export subtitles
│   │       │
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/stores"><b>stores/</b></a>                  # Zustand feature state stores
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/stores/downloadStore.ts">downloadStore.ts</a>     # Download tasks and updates
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/stores/useCommentsStore.ts">useCommentsStore.ts</a>  # Comment export state
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/stores/useFormStore.ts">useFormStore.ts</a>      # URL, formats and form choices
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/stores/useMediaLibraryStore.ts">useMediaLibraryStore.ts</a>          # Library items and import state
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/stores/useSettingsStore.ts">useSettingsStore.ts</a>  # Preferences and language state
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/stores/useSubtitleStudioStore.ts">useSubtitleStudioStore.ts</a>        # Subtitle jobs, cues and readiness
│   │       │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/stores/useUIStore.ts">useUIStore.ts</a>        # Navigation and shared interface state
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/actions"><b>actions/</b></a>                 # User action dispatchers
│   │       │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/actions/downloadActions.ts">downloadActions.ts</a>   # Analyze links and dispatch download actions
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/hooks"><b>hooks/</b></a>                   # IPC subscriptions &amp; view-models
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/hooks/types.ts">types.ts</a>             # Shared modal configuration type
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/hooks/useDebounce.ts">useDebounce.ts</a>       # Delay rapidly changing values
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/hooks/useDownloadCardVM.ts">useDownloadCardVM.ts</a>             # Format task data for download cards
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/hooks/useDownloadInit.ts">useDownloadInit.ts</a>   # Initial task load and event subscriptions
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/hooks/useHighFrequencyIPC.ts">useHighFrequencyIPC.ts</a>           # Throttled high-frequency IPC updates
│   │       │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/hooks/useSettingsInit.ts">useSettingsInit.ts</a>   # Load saved preferences
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/lib"><b>lib/</b></a>                     # Analysis sessions &amp; media URLs
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/lib/analysisSession.ts">analysisSession.ts</a>   # Analysis stages &amp; stale-result guard
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/lib/downloadHelpers.ts">downloadHelpers.ts</a>   # Engine routing and readable IPC errors
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/lib/mediaEndpoint.ts">mediaEndpoint.ts</a>     # Load and build local media URLs
│   │       │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/lib/variantLabel.ts">variantLabel.ts</a>      # Localized HLS quality labels
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/locales"><b>locales/</b></a>                 # English &amp; Arabic (RTL) catalogs
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/locales/ar.ts">ar.ts</a>                # Arabic interface catalog
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/locales/en.ts">en.ts</a>                # English interface catalog
│   │       │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/locales/types.ts">types.ts</a>             # Shared Translations contract
│   │       └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Front-End/src/constants"><b>constants/</b></a>               # Format lists &amp; UI limits
│   │           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/constants/formats.ts">formats.ts</a>           # Renderer format choices
│   │           └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Front-End/src/constants/limits.ts">limits.ts</a>            # Interface limits
│   │
│   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End"><b>Back-End/</b></a>                        # Electron native backend
│   │   └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron"><b>electron/</b></a>                    # Main process, IPC &amp; services
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/bootstrap.ts">bootstrap.ts</a>             # Early diagnostics and application bootstrap
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/main.ts">main.ts</a>                  # Runtime lifecycle, windows and service wiring
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/preload.ts">preload.ts</a>               # Expose the window.cortexDl bridge
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/ipcSecurity.ts">ipcSecurity.ts</a>           # Validate IPC sender and request access
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/downloadManager.ts">downloadManager.ts</a>       # Queue, attempts, retries and final completion
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/db.ts">db.ts</a>                    # SQLite history, preferences and recovery
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/mediaLibrary.ts">mediaLibrary.ts</a>          # Persistent JSON catalog of local media
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/mediaServer.ts">mediaServer.ts</a>           # Authenticated local HTTP media streaming server
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/mediaCors.ts">mediaCors.ts</a>             # Session webRequest CORS and platform header hooks
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/paths.ts">paths.ts</a>                 # Resolve engine and user-data paths
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/progressParser.ts">progressParser.ts</a>        # Parse engine output and phase changes
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/hls.ts">hls.ts</a>                   # HLS playlist and quality analysis
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/commentsExtractor.ts">commentsExtractor.ts</a>     # Video comment export
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/floatingPlayer.ts">floatingPlayer.ts</a>        # Floating player window lifecycle
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/tray.ts">tray.ts</a>                  # Tray menu and actions
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/windowChrome.ts">windowChrome.ts</a>          # Window-control IPC
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/diagnostics.ts">diagnostics.ts</a>           # Logging, redaction and diagnostic export
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/types.ts">types.ts</a>                 # Backend attempt and engine context types
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/utils.ts">utils.ts</a>                 # Backend utilities and process cleanup
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/electron-env.d.ts">electron-env.d.ts</a>        # Electron environment declarations
│   │       │
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms"><b>platforms/</b></a>               # Per-platform handlers (10)
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/index.ts">index.ts</a>             # Central dispatcher for all 10 platforms
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/types.ts">types.ts</a>             # Shared BackendPlatformHandler contract
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/facebook"><b>facebook/</b></a>            # Facebook handler &amp; headers
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/facebook/index.ts">index.ts</a>         # Facebook backend handler and thumbnail headers
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/instagram"><b>instagram/</b></a>           # Instagram handler &amp; headers
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/instagram/index.ts">index.ts</a>         # Instagram backend handler and thumbnail headers
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/kick"><b>kick/</b></a>                # Kick timeouts &amp; fast-cut rules
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/kick/index.ts">index.ts</a>         # Kick timeouts, retries &amp; fast-cut rules
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/pinterest"><b>pinterest/</b></a>           # Pinterest/pin.it resolver
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/pinterest/index.ts">index.ts</a>         # Pinterest backend handler and CMAF/HLS policy
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/pinterest/service.ts">service.ts</a>       # pin.it resolver &amp; preview selector
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/reddit"><b>reddit/</b></a>              # Reddit backend handler
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/reddit/index.ts">index.ts</a>         # Reddit backend handler
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/threads"><b>threads/</b></a>             # Native Threads SSR/DASH engine
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/threads/engine.ts">engine.ts</a>        # Native Threads progressive/DASH download engine
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/threads/index.ts">index.ts</a>         # Threads backend handler
│   │       │   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/threads/manifest.ts">manifest.ts</a>      # MPEG-DASH MPD parser &amp; format helpers
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/threads/service.ts">service.ts</a>       # Threads SSR scraper &amp; carousel resolver
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/tiktok"><b>tiktok/</b></a>              # TikTok backend handler
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/tiktok/index.ts">index.ts</a>         # TikTok backend handler
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/x"><b>x/</b></a>                   # X (Twitter) backend handler
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/x/index.ts">index.ts</a>         # X (Twitter) backend handler
│   │       │   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/youtube"><b>youtube/</b></a>             # YouTube preview &amp; policies
│   │       │   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/youtube/index.ts">index.ts</a>         # YouTube oEmbed, dislikes &amp; throttle rules
│   │       │   └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/platforms/youtubeMusic"><b>youtubeMusic/</b></a>        # YouTube Music handler
│   │       │       └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/platforms/youtubeMusic/index.ts">index.ts</a>         # YouTube Music backend handler
│   │       │
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/engines"><b>engines/</b></a>                 # Download engines &amp; yt-dlp
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/engines/DirectEngine.ts">DirectEngine.ts</a>      # HTTP range downloads
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/engines/engineManager.ts">engineManager.ts</a>     # Provision, verify and repair native engines
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/engines/FfmpegEngine.ts">FfmpegEngine.ts</a>      # FFmpeg-driven source downloads
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/engines/IEngine.ts">IEngine.ts</a>           # Download engine interface
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/engines/MediaProcessor.ts">MediaProcessor.ts</a>    # Frame-rate probes
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/engines/YoutubeEngine.ts">YoutubeEngine.ts</a>     # yt-dlp runner &amp; platform policies
│   │       │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/engines/ytdlpService.ts">ytdlpService.ts</a>      # Metadata, formats &amp; preview extraction
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/download"><b>download/</b></a>                # Output finalization &amp; cleanup
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/download/finalizer.ts">finalizer.ts</a>         # Probe, remux, validate &amp; promote output
│   │       │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/download/tempCleanup.ts">tempCleanup.ts</a>       # Safe temp tree &amp; fragment cleanup
│   │       │
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/ipc"><b>ipc/</b></a>                     # Validated IPC route handlers
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/ipc/analysisHandlers.ts">analysisHandlers.ts</a>  # Analysis, previews &amp; comments IPC
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/ipc/handlers.ts">handlers.ts</a>          # Downloads, updates, settings &amp; files IPC
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/ipc/healthCheck.ts">healthCheck.ts</a>       # Engine, database and media-server readiness report
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/ipc/mediaHandlers.ts">mediaHandlers.ts</a>     # FPS, subtitle probe &amp; teardown IPC
│   │       │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/ipc/mediaLibraryIpc.ts">mediaLibraryIpc.ts</a>   # Library and cover-artwork request handlers
│   │       │
│   │       ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/services"><b>services/</b></a>                # Analysis, cookies, media &amp; update services
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/services/analysisService.ts">analysisService.ts</a>   # Analysis coordination, cancellation and caching
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/services/artworkService.ts">artworkService.ts</a>    # Embedded covers, rollback and cache refresh
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/services/cookieVaultService.ts">cookieVaultService.ts</a>            # Windows DPAPI-encrypted cookies.txt vault &amp; scoped temp runner
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/services/mediaService.ts">mediaService.ts</a>      # Probe, convert, validate and serve media operations
│   │       │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/services/thumbnailService.ts">thumbnailService.ts</a>  # Thumbnails, image probes and preview extraction
│   │       │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/services/updateService.ts">updateService.ts</a>     # App update check, download &amp; install
│   │       │
│   │       └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Back-End/electron/subtitles"><b>subtitles/</b></a>               # whisper.cpp, llama.cpp &amp; merge
│   │           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/subtitles/assets.ts">assets.ts</a>            # Install and locate subtitle tools and models
│   │           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/subtitles/downloadMerge.ts">downloadMerge.ts</a>     # Find sidecar subtitles and merge media
│   │           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/subtitles/downloadMergeIpc.ts">downloadMergeIpc.ts</a>  # Subtitle-merge jobs and cancellation
│   │           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/subtitles/gpu.ts">gpu.ts</a>               # Detect acceleration and select devices
│   │           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/subtitles/ipc.ts">ipc.ts</a>               # Subtitle workspace request handlers
│   │           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/subtitles/manifest.ts">manifest.ts</a>          # Pinned subtitle tools, models and hashes
│   │           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/subtitles/process.ts">process.ts</a>           # Own native processes and cancel their trees
│   │           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/subtitles/service.ts">service.ts</a>           # Local transcription job orchestration
│   │           └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Back-End/electron/subtitles/translator.ts">translator.ts</a>        # Local translation server and cue translation
│   │
│   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Shared"><b>Shared/</b></a>                          # Contracts shared by both layers
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/types.ts">types.ts</a>                     # Tasks, formats, analysis results and IPC channels
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/progressModel.ts">progressModel.ts</a>             # Phase and overall progress presentation
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/appUpdate.ts">appUpdate.ts</a>                 # App update state &amp; release-notes model
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/cookieVault.ts">cookieVault.ts</a>               # Netscape cookies.txt parser, merger &amp; per-URL scoper
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/analysisUrl.ts">analysisUrl.ts</a>               # Platform URL helper facade
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/mediaLibrary.ts">mediaLibrary.ts</a>              # Library items, extensions and cover capabilities
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/frameRate.ts">frameRate.ts</a>                 # Parse frame rates and select video streams
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/localSubtitles.ts">localSubtitles.ts</a>            # Subtitle jobs, models, languages and validation
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/subtitleCues.ts">subtitleCues.ts</a>              # Cue validation, parsing and SRT/VTT serialization
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/downloadSubtitles.ts">downloadSubtitles.ts</a>         # Subtitle file and merge format contracts
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/youtubeErrors.ts">youtubeErrors.ts</a>             # Facade re-exporting YouTube error codes
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/pinterestErrors.ts">pinterestErrors.ts</a>           # Facade re-exporting Pinterest error codes
│   │   │
│   │   └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/Shared/platforms"><b>platforms/</b></a>                   # Per-platform rules &amp; CORS (10)
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/facebook.ts">facebook.ts</a>              # Facebook URL, CORS &amp; proxy rules
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/index.ts">index.ts</a>                 # Ordered platform registry &amp; CORS lookup
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/instagram.ts">instagram.ts</a>             # Instagram URL, CORS &amp; proxy rules
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/kick.ts">kick.ts</a>                  # Kick URL, CORS &amp; Referer/Origin headers
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/pinterest.ts">pinterest.ts</a>             # Pinterest/pin.it rules, CORS &amp; errors
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/reddit.ts">reddit.ts</a>                # Reddit URL matching and quick-access metadata
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/threads.ts">threads.ts</a>               # Threads post/carousel rules &amp; errors
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/tiktok.ts">tiktok.ts</a>                # TikTok URL matching and CDN CORS rules
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/types.ts">types.ts</a>                 # PlatformId and PlatformConfig contracts
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/x.ts">x.ts</a>                     # X/Twitter URL matching and twimg CORS rules
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/youtube.ts">youtube.ts</a>               # YouTube IDs, CORS &amp; error categories
│   │       └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/Shared/platforms/youtubeMusic.ts">youtubeMusic.ts</a>          # YouTube Music URL matching and metadata
│   │
│   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/scripts"><b>scripts/</b></a>                         # Setup, packaging &amp; release tools
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/scripts/build-manifest.cjs">build-manifest.cjs</a>           # Record commit, version and engine provenance
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/scripts/clean.cjs">clean.cjs</a>                    # Preview or remove generated project output
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/scripts/ensure-electron.cjs">ensure-electron.cjs</a>          # Verify and restore the Electron executable
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/scripts/installer-upgrade.cjs">installer-upgrade.cjs</a>        # Installer, upgrade and data-preservation checks
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/scripts/license-gate.cjs">license-gate.cjs</a>             # Validate packaged distribution compliance
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/scripts/release-tags.cjs">release-tags.cjs</a>             # Immutable tag checks, creation, push and Git hooks
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/scripts/stage-engines.cjs">stage-engines.cjs</a>            # Stage verified development engines
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/scripts/third-party-notices.cjs">third-party-notices.cjs</a>      # Generate production dependency notices
│   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/scripts/verify-release.cjs">verify-release.cjs</a>           # Check versions and installer metadata
│   │
│   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/tests"><b>tests/</b></a>                           # 15 test suites &amp; fixtures
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/register-ts.cjs">register-ts.cjs</a>              # Load TypeScript modules in Node tests
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/analysisActivity.test.cjs">analysisActivity.test.cjs</a>    # Analysis stages, pending UI and stale results
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/appUpdate.test.cjs">appUpdate.test.cjs</a>           # App updater state, IPC guards and UI layout
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/artwork.test.cjs">artwork.test.cjs</a>             # Covers, rollback and external-player caches
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/auditHardening.test.cjs">auditHardening.test.cjs</a>      # Security, DirectEngine resume &amp; stores
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/cookieVault.test.cjs">cookieVault.test.cjs</a>         # DPAPI cookie vault, URL scoping &amp; private links
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/downloader.test.cjs">downloader.test.cjs</a>          # Attempts, recovery, quality and provider errors
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/engines.test.cjs">engines.test.cjs</a>             # Provisioning, receipts and network failures
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/mediaLibrary.test.cjs">mediaLibrary.test.cjs</a>        # Catalog, import, thumbnails and library IPC
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/performance.test.cjs">performance.test.cjs</a>         # Batched hydration, hidden-tab IPC &amp; worker priority
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/pinterest.test.cjs">pinterest.test.cjs</a>           # Pinterest/pin.it, previews &amp; CMAF flags
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/platforms.test.cjs">platforms.test.cjs</a>           # 10-site registry, CORS &amp; backend rules
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/playerAndUi.test.cjs">playerAndUi.test.cjs</a>         # Playback, windows, controls and trim previews
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/releaseTags.test.cjs">releaseTags.test.cjs</a>         # Tag immutability, versions and local Git hooks
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/subtitles.test.cjs">subtitles.test.cjs</a>           # Models, timing, translation, export and merge
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/threads.test.cjs">threads.test.cjs</a>             # Threads SSR/DASH &amp; download tests
│   │   └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/tests/fixtures"><b>fixtures/</b></a>                    # Isolated UI &amp; Electron fixtures
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/fixtures/downloadSubtitleMerge.jsx">downloadSubtitleMerge.jsx</a>            # Subtitle merge view fixture
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/fixtures/floatingPlayer.jsx">floatingPlayer.jsx</a>       # Floating player fixture
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/fixtures/mediaLibrary.jsx">mediaLibrary.jsx</a>         # Library view fixture
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/fixtures/sqliteRecovery.cjs">sqliteRecovery.cjs</a>       # SQLite recovery fixture
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/fixtures/subtitleMenu.jsx">subtitleMenu.jsx</a>         # Player subtitle menu fixture
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/fixtures/subtitleReadiness.jsx">subtitleReadiness.jsx</a>    # Model readiness fixture
│   │       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/fixtures/trimPreviewElectron.cjs">trimPreviewElectron.cjs</a>  # Electron trim-preview fixture
│   │       └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/tests/fixtures/youtubeAnalysisFailure.jsx">youtubeAnalysisFailure.jsx</a>           # Provider failure view fixture
│   │
│   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/build"><b>build/</b></a>                           # Windows NSIS installer script
│   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/build/installer.nsh">installer.nsh</a>                # Installer, upgrade and uninstall behavior
│   │
│   └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/docs"><b>docs/</b></a>                            # Maps, guides &amp; SVG diagrams
│       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/project-map.md">project-map.md</a>               # Complete source tree and visual architecture
│       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/platforms-guide.md">platforms-guide.md</a>           # Per-platform file map and customization recipes
│       ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/development.md">development.md</a>               # Development rules and runtime invariants
│       └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/app/docs/diagrams"><b>diagrams/</b></a>                    # 8 architecture SVG diagrams
│           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/diagrams/01-system.svg">01-system.svg</a>            # System layers and request boundary
│           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/diagrams/02-renderer.svg">02-renderer.svg</a>          # Renderer views, stores and coordination
│           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/diagrams/03-backend.svg">03-backend.svg</a>           # Electron lifecycle, IPC and services
│           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/diagrams/04-downloads.svg">04-downloads.svg</a>         # Link analysis and download lifecycle
│           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/diagrams/05-subtitles.svg">05-subtitles.svg</a>         # Local transcription, translation and merge
│           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/diagrams/06-shared.svg">06-shared.svg</a>            # Shared TypeScript contracts
│           ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/diagrams/07-tooling.svg">07-tooling.svg</a>           # Build, packaging and release safeguards
│           └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/app/docs/diagrams/08-tests.svg">08-tests.svg</a>             # Test suites and supporting fixtures
│
├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/.github"><b>.github/</b></a>                             # CI workflow &amp; repo templates
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/.github/FUNDING.yml">FUNDING.yml</a>                      # Sponsor links
│   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/.github/PULL_REQUEST_TEMPLATE.md">PULL_REQUEST_TEMPLATE.md</a>         # Pull request checklist
│   ├── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/.github/ISSUE_TEMPLATE"><b>ISSUE_TEMPLATE/</b></a>                  # GitHub issue report templates
│   │   ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/.github/ISSUE_TEMPLATE/bug_report.md">bug_report.md</a>                # Bug report form
│   │   └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/.github/ISSUE_TEMPLATE/feature-request.md">feature-request.md</a>           # Feature request form
│   └── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/.github/workflows"><b>workflows/</b></a>                       # Windows CI &amp; release workflow
│       └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/.github/workflows/validation.yml">validation.yml</a>               # Windows CI, installer &amp; release checks
│
└── 📁 <a href="https://github.com/SAADX25/Cortex-DL/tree/master/assets"><b>assets/</b></a>                              # Logo, preview &amp; README graphics
    ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/assets/download-btn.svg">download-btn.svg</a>                 # README download button graphic
    ├── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/assets/logo.png">logo.png</a>                         # Repository logo
    └── 📄 <a href="https://github.com/SAADX25/Cortex-DL/blob/master/assets/preview.jpg">preview.jpg</a>                      # Application interface preview screenshot
</code></pre>
