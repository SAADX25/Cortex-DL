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

## ✨ About Cortex DL

**Cortex DL** is a free, open-source desktop application for **Windows (x64)** built for fast, reliable video and audio downloads, local media library management, built-in playback, and offline AI subtitle generation and translation.

### Key Features

- **10+ Supported Platforms & Direct Streams:** Download from **YouTube**, **YouTube Music**, **Facebook**, **Instagram**, **Threads**, **Pinterest**, **Reddit**, **X (Twitter)**, **TikTok**, and **Kick**, plus **HLS** streams and direct media links.
- **Full Quality, Format & Visual Trim Control:** Pick resolutions and frame rates, convert video/audio formats (`MP4`, `MKV`, `MP3`, and more), clip visually with the built-in **Advanced Trimmer**, and queue playlists or batches with pause/resume.
- **Built-In Media Player & Local Library:** Play video and audio inside the app or in a floating window, browse and organize local media, and edit embedded cover artwork.
- **Offline AI Subtitle Studio:** Transcribe speech locally with `whisper.cpp`, translate offline, review and edit cues inline, export `SRT` / `VTT`, or merge subtitles directly into video files.
- **Bilingual Dark UI:** Native **English** and **Arabic (`RTL`)** interface with a sleek modern design.

## 📁 Full Project Tree

> Click any folder or file below to open its source code directly in the repository.

<pre><code><b>Cortex DL/</b>
│
├── 📄 <a href="package.json">package.json</a>                                      # Root commands forwarded to app/
├── 📄 <a href="Cortex_Dev.bat">Cortex_Dev.bat</a>                                    # Windows development launcher
├── 📄 <a href="README.md">README.md</a>                                         # Product overview and quick start
├── 📄 <a href="CHANGELOG.md">CHANGELOG.md</a>                                      # Release history and pending changes
├── 📄 <a href="CONTRIBUTING.md">CONTRIBUTING.md</a>                                   # Setup, checks and release-tag workflow
├── 📄 <a href="SECURITY.md">SECURITY.md</a>                                       # Private vulnerability reporting
├── 📄 <a href="CODE_OF_CONDUCT.md">CODE_OF_CONDUCT.md</a>                                # Community expectations and contact
├── 📄 <a href="LICENSE">LICENSE</a>                                           # Application source license
├── 📄 <a href=".gitignore">.gitignore</a>                                        # Generated files and local data exclusions
├── 📄 <a href="package-lock.json">package-lock.json</a>                                 # Root dependency lock
│
├── 📁 <a href="app"><b>app/</b></a>                                              # Main Electron + React desktop application
│   ├── 📄 <a href="app/package.json">package.json</a>                                  # Application version, dependencies and npm commands
│   ├── 📄 <a href="app/vite.config.ts">vite.config.ts</a>                                # Renderer, bootstrap and preload build entries
│   ├── 📄 <a href="app/tsconfig.json">tsconfig.json</a>                                 # Application TypeScript settings
│   ├── 📄 <a href="app/tsconfig.node.json">tsconfig.node.json</a>                            # Build-tool TypeScript settings
│   ├── 📄 <a href="app/electron-builder.json5">electron-builder.json5</a>                        # Windows packaging and update configuration
│   ├── 📄 <a href="app/engines.lock.json">engines.lock.json</a>                             # Pinned media engines, URLs and SHA-256 hashes
│   ├── 📄 <a href="app/license-compliance.json">license-compliance.json</a>                       # Distribution compliance record
│   ├── 📄 <a href="app/.eslintrc.cjs">.eslintrc.cjs</a>                                 # TypeScript and React lint rules
│   ├── 📄 <a href="app/.prettierrc.json">.prettierrc.json</a>                              # Prettier formatting rules
│   ├── 📄 <a href="app/.prettierignore">.prettierignore</a>                               # Files excluded from Prettier formatting
│   ├── 📄 <a href="app/.env.example">.env.example</a>                                  # Example development environment values
│   ├── 📄 <a href="app/package-lock.json">package-lock.json</a>                             # Locked application dependencies
│   │
│   ├── 📁 <a href="app/Front-End"><b>Front-End/</b></a>                                    # React interface, platform icons &amp; app icon
│   │   ├── 📄 <a href="app/Front-End/index.html">index.html</a>                                # Renderer HTML entry and CSP policy
│   │   ├── 📁 <a href="app/Front-End/public"><b>public/</b></a>                                   # Static public assets
│   │   │   └── 📄 <a href="app/Front-End/public/CortexDL.ico">CortexDL.ico</a>                          # Application icon
│   │   └── 📁 <a href="app/Front-End/src"><b>src/</b></a>                                      # Renderer source code
│   │       ├── 📄 <a href="app/Front-End/src/main.tsx">main.tsx</a>                              # Mount the React application
│   │       ├── 📄 <a href="app/Front-End/src/App.tsx">App.tsx</a>                               # Navigation, dialogs and player host
│   │       ├── 📄 <a href="app/Front-End/src/App.css">App.css</a>                               # Shared layout, theme and base styles
│   │       ├── 📄 <a href="app/Front-End/src/translations.ts">translations.ts</a>                       # Locale registry and message formatter
│   │       ├── 📄 <a href="app/Front-End/src/vite-env.d.ts">vite-env.d.ts</a>                         # Renderer build-time declarations
│   │       │
│   │       ├── 📁 <a href="app/Front-End/src/platforms"><b>platforms/</b></a>                            # Quick-access bar, brand CSS, icons &amp; error map
│   │       │   ├── 📄 <a href="app/Front-End/src/platforms/errors.ts">errors.ts</a>                         # Localized provider error message mapping
│   │       │   ├── 📄 <a href="app/Front-End/src/platforms/QuickAccessBar.css">QuickAccessBar.css</a>                # Brand button colors and hover styles
│   │       │   ├── 📄 <a href="app/Front-End/src/platforms/QuickAccessBar.tsx">QuickAccessBar.tsx</a>                # Platform quick-access shortcut bar
│   │       │   ├── 📄 <a href="app/Front-End/src/platforms/registry.ts">registry.ts</a>                       # Connects Shared platforms to UI icons
│   │       │   └── 📁 <a href="app/Front-End/src/platforms/icons"><b>icons/</b></a>                            # Dedicated SVG icon per supported platform (10)
│   │       │       ├── 📄 <a href="app/Front-End/src/platforms/icons/FacebookIcon.tsx">FacebookIcon.tsx</a>              # Facebook icon
│   │       │       ├── 📄 <a href="app/Front-End/src/platforms/icons/InstagramIcon.tsx">InstagramIcon.tsx</a>             # Instagram icon
│   │       │       ├── 📄 <a href="app/Front-End/src/platforms/icons/KickIcon.tsx">KickIcon.tsx</a>                  # Kick icon
│   │       │       ├── 📄 <a href="app/Front-End/src/platforms/icons/PinterestIcon.tsx">PinterestIcon.tsx</a>             # Pinterest icon
│   │       │       ├── 📄 <a href="app/Front-End/src/platforms/icons/RedditIcon.tsx">RedditIcon.tsx</a>                # Reddit icon
│   │       │       ├── 📄 <a href="app/Front-End/src/platforms/icons/ThreadsIcon.tsx">ThreadsIcon.tsx</a>               # Threads icon
│   │       │       ├── 📄 <a href="app/Front-End/src/platforms/icons/TikTokIcon.tsx">TikTokIcon.tsx</a>                # TikTok icon
│   │       │       ├── 📄 <a href="app/Front-End/src/platforms/icons/XIcon.tsx">XIcon.tsx</a>                     # X icon
│   │       │       ├── 📄 <a href="app/Front-End/src/platforms/icons/YouTubeIcon.tsx">YouTubeIcon.tsx</a>               # YouTube icon
│   │       │       └── 📄 <a href="app/Front-End/src/platforms/icons/YouTubeMusicIcon.tsx">YouTubeMusicIcon.tsx</a>          # YouTube Music icon
│   │       │
│   │       ├── 📁 <a href="app/Front-End/src/components"><b>components/</b></a>                           # Feature views, modals &amp; shared UI controls
│   │       │   ├── 📄 <a href="app/Front-End/src/components/AddDownloadTab.tsx">AddDownloadTab.tsx</a>                # Download form and analysis workspace
│   │       │   ├── 📄 <a href="app/Front-End/src/components/AnimatedSegmentedControl.tsx">AnimatedSegmentedControl.tsx</a>      # Animated option selector
│   │       │   ├── 📄 <a href="app/Front-End/src/components/ArtworkProgress.css">ArtworkProgress.css</a>               # Styles for ArtworkProgress
│   │       │   ├── 📄 <a href="app/Front-End/src/components/ArtworkProgress.tsx">ArtworkProgress.tsx</a>               # Cover-editing progress feedback
│   │       │   ├── 📄 <a href="app/Front-End/src/components/ConfirmModal.tsx">ConfirmModal.tsx</a>                  # Reusable confirmation dialog
│   │       │   ├── 📄 <a href="app/Front-End/src/components/CustomDropdown.tsx">CustomDropdown.tsx</a>                # Reusable dropdown control
│   │       │   ├── 📄 <a href="app/Front-End/src/components/DownloadCard.css">DownloadCard.css</a>                  # Styles for DownloadCard
│   │       │   ├── 📄 <a href="app/Front-End/src/components/DownloadCard.tsx">DownloadCard.tsx</a>                  # One task, progress and task actions
│   │       │   ├── 📄 <a href="app/Front-End/src/components/DownloadList.css">DownloadList.css</a>                  # Styles for DownloadList
│   │       │   ├── 📄 <a href="app/Front-End/src/components/DownloadList.tsx">DownloadList.tsx</a>                  # Queue and history view
│   │       │   ├── 📄 <a href="app/Front-End/src/components/LibraryThumbnail.tsx">LibraryThumbnail.tsx</a>              # Library artwork display
│   │       │   ├── 📄 <a href="app/Front-End/src/components/MediaLibrary.css">MediaLibrary.css</a>                  # Styles for MediaLibrary
│   │       │   ├── 📄 <a href="app/Front-End/src/components/MediaLibrary.tsx">MediaLibrary.tsx</a>                  # Local media browser and import actions
│   │       │   ├── 📄 <a href="app/Front-End/src/components/SettingsTab.tsx">SettingsTab.tsx</a>                   # Preferences, diagnostics and engine repair
│   │       │   ├── 📄 <a href="app/Front-End/src/components/SetupOverlay.css">SetupOverlay.css</a>                  # Styles for SetupOverlay
│   │       │   ├── 📄 <a href="app/Front-End/src/components/SetupOverlay.tsx">SetupOverlay.tsx</a>                  # First-run engine setup and retry view
│   │       │   ├── 📄 <a href="app/Front-End/src/components/Sidebar.tsx">Sidebar.tsx</a>                       # Main navigation and external links
│   │       │   ├── 📄 <a href="app/Front-End/src/components/SmartImage.tsx">SmartImage.tsx</a>                    # Image loading, CDN proxy retry and fallback
│   │       │   ├── 📄 <a href="app/Front-End/src/components/UpdateModal.css">UpdateModal.css</a>                   # Styles for UpdateModal
│   │       │   ├── 📄 <a href="app/Front-End/src/components/UpdateModal.tsx">UpdateModal.tsx</a>                   # App update dialog, progress and release notes
│   │       │   ├── 📄 <a href="app/Front-End/src/components/UrlInputBar.tsx">UrlInputBar.tsx</a>                   # URL entry, clear and analyze controls
│   │       │   ├── 📁 <a href="app/Front-End/src/components/AddDownloadTab"><b>AddDownloadTab/</b></a>                   # URL analysis, batch &amp; playlist views
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AddDownloadTab/AnalysisActivity.css">AnalysisActivity.css</a>          # Styles for AnalysisActivity
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AddDownloadTab/AnalysisActivity.tsx">AnalysisActivity.tsx</a>          # Analysis stages, elapsed time and loading feedback
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AddDownloadTab/BatchListView.tsx">BatchListView.tsx</a>             # Pending batch entries
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AddDownloadTab/PlaylistView.css">PlaylistView.css</a>              # Styles for PlaylistView
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AddDownloadTab/PlaylistView.tsx">PlaylistView.tsx</a>              # Playlist selection and queue actions
│   │       │   │   └── 📄 <a href="app/Front-End/src/components/AddDownloadTab/UrlAnalysisView.tsx">UrlAnalysisView.tsx</a>           # Metadata preview, formats and comment actions
│   │       │   ├── 📁 <a href="app/Front-End/src/components/AdvancedTrimmer"><b>AdvancedTrimmer/</b></a>                  # Visual video/audio timeline trimmer
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/AdvancedTrimmer.css">AdvancedTrimmer.css</a>           # Styles for AdvancedTrimmer
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/AdvancedTrimmer.tsx">AdvancedTrimmer.tsx</a>           # Visual start/end selection
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/trimAudio.ts">trimAudio.ts</a>                  # Synchronize preview audio and video
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/TrimmerControls.tsx">TrimmerControls.tsx</a>           # Transport, zoom, speed and volume controls
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/TrimmerLivePanel.tsx">TrimmerLivePanel.tsx</a>          # Live-stream clip duration selector
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/TrimmerPrecisionPanel.tsx">TrimmerPrecisionPanel.tsx</a>     # Exact start/end timecode inputs and mode toggle
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/TrimmerTimeline.tsx">TrimmerTimeline.tsx</a>           # Zoomable ruler and draggable trim handles
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/trimPreview.ts">trimPreview.ts</a>                # Preview lifecycle, fallback and seeking
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/trimSource.ts">trimSource.ts</a>                 # Choose a browser-compatible preview stream
│   │       │   │   └── 📄 <a href="app/Front-End/src/components/AdvancedTrimmer/trimTime.ts">trimTime.ts</a>                   # Timecode parsing, formatting and zoom helpers
│   │       │   ├── 📁 <a href="app/Front-End/src/components/MediaPlayer"><b>MediaPlayer/</b></a>                      # Built-in audio/video player &amp; floating window
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/AudioPlayerView.tsx">AudioPlayerView.tsx</a>           # Audio playback view
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/mediaDiagnostics.ts">mediaDiagnostics.ts</a>           # Track renderer media resource counts
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/MediaInfoOverlay.tsx">MediaInfoOverlay.tsx</a>          # Media properties overlay
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/MediaPlayer.css">MediaPlayer.css</a>               # Styles for MediaPlayer
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/MediaPlayerModal.tsx">MediaPlayerModal.tsx</a>          # Player session and view coordinator
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/mediaSession.ts">mediaSession.ts</a>               # Release media, canvas and audio resources
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/PlayerArtworkMenu.tsx">PlayerArtworkMenu.tsx</a>         # Cover selection and editing actions
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/PlayerControls.tsx">PlayerControls.tsx</a>            # Seek, volume and playback controls
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/PlayerHeader.tsx">PlayerHeader.tsx</a>              # Player title and window actions
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/SubtitleMenu.tsx">SubtitleMenu.tsx</a>              # Subtitle tracks and display settings
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/useFloatingPlayer.ts">useFloatingPlayer.ts</a>          # Floating player coordination
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/usePlayerHotkeys.ts">usePlayerHotkeys.ts</a>           # Keyboard shortcuts for playback and seek
│   │       │   │   ├── 📄 <a href="app/Front-End/src/components/MediaPlayer/usePlayerVisuals.ts">usePlayerVisuals.ts</a>           # Visualizer and ambilight canvas effects
│   │       │   │   └── 📄 <a href="app/Front-End/src/components/MediaPlayer/VideoPlayerView.tsx">VideoPlayerView.tsx</a>           # Video playback view
│   │       │   └── 📁 <a href="app/Front-End/src/components/Subtitles"><b>Subtitles/</b></a>                        # Offline AI subtitle studio &amp; merger UI
│   │       │       ├── 📄 <a href="app/Front-End/src/components/Subtitles/DownloadSubtitleMerge.css">DownloadSubtitleMerge.css</a>     # Styles for DownloadSubtitleMerge
│   │       │       ├── 📄 <a href="app/Front-End/src/components/Subtitles/DownloadSubtitleMerge.tsx">DownloadSubtitleMerge.tsx</a>     # Merge subtitles into downloaded media
│   │       │       ├── 📄 <a href="app/Front-End/src/components/Subtitles/SubtitleComputeSelector.tsx">SubtitleComputeSelector.tsx</a>   # Auto GPU vs CPU compute preference
│   │       │       ├── 📄 <a href="app/Front-End/src/components/Subtitles/SubtitleLanguageSelect.css">SubtitleLanguageSelect.css</a>    # Styles for SubtitleLanguageSelect
│   │       │       ├── 📄 <a href="app/Front-End/src/components/Subtitles/SubtitleLanguageSelect.tsx">SubtitleLanguageSelect.tsx</a>    # Subtitle language picker
│   │       │       ├── 📄 <a href="app/Front-End/src/components/Subtitles/SubtitleReviewPanel.tsx">SubtitleReviewPanel.tsx</a>       # Paginated cue review and inline editing
│   │       │       ├── 📄 <a href="app/Front-End/src/components/Subtitles/SubtitleStudio.css">SubtitleStudio.css</a>            # Styles for SubtitleStudio
│   │       │       └── 📄 <a href="app/Front-End/src/components/Subtitles/SubtitleStudio.tsx">SubtitleStudio.tsx</a>            # Generate, review, translate and export subtitles
│   │       │
│   │       ├── 📁 <a href="app/Front-End/src/stores"><b>stores/</b></a>                               # Zustand feature state stores
│   │       │   ├── 📄 <a href="app/Front-End/src/stores/downloadStore.ts">downloadStore.ts</a>                  # Download tasks and updates
│   │       │   ├── 📄 <a href="app/Front-End/src/stores/useCommentsStore.ts">useCommentsStore.ts</a>               # Comment export state
│   │       │   ├── 📄 <a href="app/Front-End/src/stores/useFormStore.ts">useFormStore.ts</a>                   # URL, formats and form choices
│   │       │   ├── 📄 <a href="app/Front-End/src/stores/useMediaLibraryStore.ts">useMediaLibraryStore.ts</a>           # Library items and import state
│   │       │   ├── 📄 <a href="app/Front-End/src/stores/useSettingsStore.ts">useSettingsStore.ts</a>               # Preferences and language state
│   │       │   ├── 📄 <a href="app/Front-End/src/stores/useSubtitleStudioStore.ts">useSubtitleStudioStore.ts</a>         # Subtitle jobs, cues and readiness
│   │       │   └── 📄 <a href="app/Front-End/src/stores/useUIStore.ts">useUIStore.ts</a>                     # Navigation and shared interface state
│   │       ├── 📁 <a href="app/Front-End/src/actions"><b>actions/</b></a>                              # User action dispatchers
│   │       │   └── 📄 <a href="app/Front-End/src/actions/downloadActions.ts">downloadActions.ts</a>                # Analyze links and dispatch download actions
│   │       ├── 📁 <a href="app/Front-End/src/hooks"><b>hooks/</b></a>                                # IPC subscriptions, view-models &amp; init hooks
│   │       │   ├── 📄 <a href="app/Front-End/src/hooks/types.ts">types.ts</a>                          # Shared modal configuration type
│   │       │   ├── 📄 <a href="app/Front-End/src/hooks/useDebounce.ts">useDebounce.ts</a>                    # Delay rapidly changing values
│   │       │   ├── 📄 <a href="app/Front-End/src/hooks/useDownloadCardVM.ts">useDownloadCardVM.ts</a>              # Format task data for download cards
│   │       │   ├── 📄 <a href="app/Front-End/src/hooks/useDownloadInit.ts">useDownloadInit.ts</a>                # Initial task load and event subscriptions
│   │       │   ├── 📄 <a href="app/Front-End/src/hooks/useHighFrequencyIPC.ts">useHighFrequencyIPC.ts</a>            # Efficient progress updates and store throttling
│   │       │   └── 📄 <a href="app/Front-End/src/hooks/useSettingsInit.ts">useSettingsInit.ts</a>                # Load saved preferences
│   │       ├── 📁 <a href="app/Front-End/src/lib"><b>lib/</b></a>                                  # Analysis sessions, routing &amp; media URLs
│   │       │   ├── 📄 <a href="app/Front-End/src/lib/analysisSession.ts">analysisSession.ts</a>                # Current analysis stages and stale-result protection
│   │       │   ├── 📄 <a href="app/Front-End/src/lib/downloadHelpers.ts">downloadHelpers.ts</a>                # Engine routing and readable IPC errors
│   │       │   ├── 📄 <a href="app/Front-End/src/lib/mediaEndpoint.ts">mediaEndpoint.ts</a>                  # Load and build local media URLs
│   │       │   └── 📄 <a href="app/Front-End/src/lib/variantLabel.ts">variantLabel.ts</a>                   # Localized HLS quality labels
│   │       ├── 📁 <a href="app/Front-End/src/locales"><b>locales/</b></a>                              # English &amp; Arabic (RTL) translation catalogs
│   │       │   ├── 📄 <a href="app/Front-End/src/locales/ar.ts">ar.ts</a>                             # Arabic interface catalog
│   │       │   ├── 📄 <a href="app/Front-End/src/locales/en.ts">en.ts</a>                             # English interface catalog
│   │       │   └── 📄 <a href="app/Front-End/src/locales/types.ts">types.ts</a>                          # Shared Translations contract
│   │       └── 📁 <a href="app/Front-End/src/constants"><b>constants/</b></a>                            # Format lists &amp; UI limits
│   │           ├── 📄 <a href="app/Front-End/src/constants/formats.ts">formats.ts</a>                        # Renderer format choices
│   │           └── 📄 <a href="app/Front-End/src/constants/limits.ts">limits.ts</a>                         # Interface limits
│   │
│   ├── 📁 <a href="app/Back-End"><b>Back-End/</b></a>                                     # Electron native backend
│   │   └── 📁 <a href="app/Back-End/electron"><b>electron/</b></a>                                 # Main process, IPC, engines &amp; platform handlers
│   │       ├── 📄 <a href="app/Back-End/electron/bootstrap.ts">bootstrap.ts</a>                          # Early diagnostics and application bootstrap
│   │       ├── 📄 <a href="app/Back-End/electron/main.ts">main.ts</a>                               # Runtime lifecycle, windows and service wiring
│   │       ├── 📄 <a href="app/Back-End/electron/preload.ts">preload.ts</a>                            # Expose the window.cortexDl bridge
│   │       ├── 📄 <a href="app/Back-End/electron/ipcSecurity.ts">ipcSecurity.ts</a>                        # Validate IPC sender and request access
│   │       ├── 📄 <a href="app/Back-End/electron/downloadManager.ts">downloadManager.ts</a>                    # Queue, attempts, retries and final completion
│   │       ├── 📄 <a href="app/Back-End/electron/db.ts">db.ts</a>                                 # SQLite history, preferences and recovery
│   │       ├── 📄 <a href="app/Back-End/electron/mediaLibrary.ts">mediaLibrary.ts</a>                       # Persistent JSON catalog of local media
│   │       ├── 📄 <a href="app/Back-End/electron/mediaServer.ts">mediaServer.ts</a>                        # Authenticated local HTTP media streaming server
│   │       ├── 📄 <a href="app/Back-End/electron/mediaCors.ts">mediaCors.ts</a>                          # Session webRequest CORS and platform header hooks
│   │       ├── 📄 <a href="app/Back-End/electron/paths.ts">paths.ts</a>                              # Resolve engine and user-data paths
│   │       ├── 📄 <a href="app/Back-End/electron/progressParser.ts">progressParser.ts</a>                     # Parse engine output and phase changes
│   │       ├── 📄 <a href="app/Back-End/electron/hls.ts">hls.ts</a>                                # HLS playlist and quality analysis
│   │       ├── 📄 <a href="app/Back-End/electron/commentsExtractor.ts">commentsExtractor.ts</a>                  # Video comment export
│   │       ├── 📄 <a href="app/Back-End/electron/floatingPlayer.ts">floatingPlayer.ts</a>                     # Floating player window lifecycle
│   │       ├── 📄 <a href="app/Back-End/electron/tray.ts">tray.ts</a>                               # Tray menu and actions
│   │       ├── 📄 <a href="app/Back-End/electron/windowChrome.ts">windowChrome.ts</a>                       # Window-control IPC
│   │       ├── 📄 <a href="app/Back-End/electron/diagnostics.ts">diagnostics.ts</a>                        # Logging, redaction and diagnostic export
│   │       ├── 📄 <a href="app/Back-End/electron/types.ts">types.ts</a>                              # Backend attempt and engine context types
│   │       ├── 📄 <a href="app/Back-End/electron/utils.ts">utils.ts</a>                              # Backend utilities and process cleanup
│   │       ├── 📄 <a href="app/Back-End/electron/electron-env.d.ts">electron-env.d.ts</a>                     # Electron environment declarations
│   │       │
│   │       ├── 📁 <a href="app/Back-End/electron/platforms"><b>platforms/</b></a>                            # Per-platform handlers, resolvers &amp; policies (10)
│   │       │   ├── 📄 <a href="app/Back-End/electron/platforms/index.ts">index.ts</a>                          # Central platform dispatcher registering all 10 platforms
│   │       │   ├── 📄 <a href="app/Back-End/electron/platforms/types.ts">types.ts</a>                          # Shared BackendPlatformHandler contract
│   │       │   ├── 📁 <a href="app/Back-End/electron/platforms/facebook"><b>facebook/</b></a>                         # Facebook handler &amp; thumbnail headers
│   │       │   │   └── 📄 <a href="app/Back-End/electron/platforms/facebook/index.ts">index.ts</a>                      # Facebook backend handler and thumbnail headers
│   │       │   ├── 📁 <a href="app/Back-End/electron/platforms/instagram"><b>instagram/</b></a>                        # Instagram handler &amp; thumbnail headers
│   │       │   │   └── 📄 <a href="app/Back-End/electron/platforms/instagram/index.ts">index.ts</a>                      # Instagram backend handler and thumbnail headers
│   │       │   ├── 📁 <a href="app/Back-End/electron/platforms/kick"><b>kick/</b></a>                             # Kick timeouts, retries &amp; fast-cut rules
│   │       │   │   └── 📄 <a href="app/Back-End/electron/platforms/kick/index.ts">index.ts</a>                      # Kick stall timeouts, fragment retries and fast-cut rules
│   │       │   ├── 📁 <a href="app/Back-End/electron/platforms/pinterest"><b>pinterest/</b></a>                        # Pinterest/pin.it resolver &amp; CMAF/HLS policy
│   │       │   │   ├── 📄 <a href="app/Back-End/electron/platforms/pinterest/index.ts">index.ts</a>                      # Pinterest backend handler and CMAF/HLS policy
│   │       │   │   └── 📄 <a href="app/Back-End/electron/platforms/pinterest/service.ts">service.ts</a>                    # pin.it redirect resolver and Chromium preview selector
│   │       │   ├── 📁 <a href="app/Back-End/electron/platforms/reddit"><b>reddit/</b></a>                           # Reddit backend handler
│   │       │   │   └── 📄 <a href="app/Back-End/electron/platforms/reddit/index.ts">index.ts</a>                      # Reddit backend handler
│   │       │   ├── 📁 <a href="app/Back-End/electron/platforms/threads"><b>threads/</b></a>                          # Native Threads SSR/DASH scraper &amp; engine
│   │       │   │   ├── 📄 <a href="app/Back-End/electron/platforms/threads/engine.ts">engine.ts</a>                     # Native Threads progressive/DASH download engine
│   │       │   │   ├── 📄 <a href="app/Back-End/electron/platforms/threads/index.ts">index.ts</a>                      # Threads backend handler
│   │       │   │   ├── 📄 <a href="app/Back-End/electron/platforms/threads/manifest.ts">manifest.ts</a>                   # MPEG-DASH MPD XML parser and format metadata helpers
│   │       │   │   └── 📄 <a href="app/Back-End/electron/platforms/threads/service.ts">service.ts</a>                    # Threads SSR scraper, carousel resolver and previews
│   │       │   ├── 📁 <a href="app/Back-End/electron/platforms/tiktok"><b>tiktok/</b></a>                           # TikTok backend handler
│   │       │   │   └── 📄 <a href="app/Back-End/electron/platforms/tiktok/index.ts">index.ts</a>                      # TikTok backend handler
│   │       │   ├── 📁 <a href="app/Back-End/electron/platforms/x"><b>x/</b></a>                                # X (Twitter) backend handler
│   │       │   │   └── 📄 <a href="app/Back-End/electron/platforms/x/index.ts">index.ts</a>                      # X (Twitter) backend handler
│   │       │   ├── 📁 <a href="app/Back-End/electron/platforms/youtube"><b>youtube/</b></a>                          # YouTube oEmbed preview, dislikes &amp; throttling
│   │       │   │   └── 📄 <a href="app/Back-End/electron/platforms/youtube/index.ts">index.ts</a>                      # YouTube oEmbed preview, dislike enrichment and throttle policy
│   │       │   └── 📁 <a href="app/Back-End/electron/platforms/youtubeMusic"><b>youtubeMusic/</b></a>                     # YouTube Music backend handler
│   │       │       └── 📄 <a href="app/Back-End/electron/platforms/youtubeMusic/index.ts">index.ts</a>                      # YouTube Music backend handler
│   │       │
│   │       ├── 📁 <a href="app/Back-End/electron/engines"><b>engines/</b></a>                              # Download engines, yt-dlp &amp; binary manager
│   │       │   ├── 📄 <a href="app/Back-End/electron/engines/DirectEngine.ts">DirectEngine.ts</a>                   # HTTP range downloads
│   │       │   ├── 📄 <a href="app/Back-End/electron/engines/engineManager.ts">engineManager.ts</a>                  # Provision, verify and repair native engines
│   │       │   ├── 📄 <a href="app/Back-End/electron/engines/FfmpegEngine.ts">FfmpegEngine.ts</a>                   # FFmpeg-driven source downloads
│   │       │   ├── 📄 <a href="app/Back-End/electron/engines/IEngine.ts">IEngine.ts</a>                        # Download engine interface
│   │       │   ├── 📄 <a href="app/Back-End/electron/engines/MediaProcessor.ts">MediaProcessor.ts</a>                 # Frame-rate probes
│   │       │   ├── 📄 <a href="app/Back-End/electron/engines/YoutubeEngine.ts">YoutubeEngine.ts</a>                  # yt-dlp execution with per-platform delegation and policies
│   │       │   └── 📄 <a href="app/Back-End/electron/engines/ytdlpService.ts">ytdlpService.ts</a>                   # Metadata, formats, Deno runtime and preview extraction
│   │       ├── 📁 <a href="app/Back-End/electron/download"><b>download/</b></a>                             # Output finalization (remux/validate) &amp; cleanup
│   │       │   ├── 📄 <a href="app/Back-End/electron/download/finalizer.ts">finalizer.ts</a>                      # Probe, align, remux/transcode, validate and promote outputs
│   │       │   └── 📄 <a href="app/Back-End/electron/download/tempCleanup.ts">tempCleanup.ts</a>                    # Safe cleanup of attempt temp trees and stale fragments
│   │       │
│   │       ├── 📁 <a href="app/Back-End/electron/ipc"><b>ipc/</b></a>                                  # Validated IPC route handlers &amp; health checks
│   │       │   ├── 📄 <a href="app/Back-End/electron/ipc/analysisHandlers.ts">analysisHandlers.ts</a>               # URL analysis, preview streams, thumbnails and comments IPC
│   │       │   ├── 📄 <a href="app/Back-End/electron/ipc/handlers.ts">handlers.ts</a>                       # Download, update, settings, file and external-link IPC
│   │       │   ├── 📄 <a href="app/Back-End/electron/ipc/healthCheck.ts">healthCheck.ts</a>                    # Engine, database and media-server readiness report
│   │       │   ├── 📄 <a href="app/Back-End/electron/ipc/mediaHandlers.ts">mediaHandlers.ts</a>                  # FPS, subtitle probe and media session teardown IPC
│   │       │   └── 📄 <a href="app/Back-End/electron/ipc/mediaLibraryIpc.ts">mediaLibraryIpc.ts</a>                # Library and cover-artwork request handlers
│   │       │
│   │       ├── 📁 <a href="app/Back-End/electron/services"><b>services/</b></a>                             # Analysis, artwork, media, thumbnails &amp; updates
│   │       │   ├── 📄 <a href="app/Back-End/electron/services/analysisService.ts">analysisService.ts</a>                # Analysis coordination, cancellation and caching
│   │       │   ├── 📄 <a href="app/Back-End/electron/services/artworkService.ts">artworkService.ts</a>                 # Embedded covers, rollback and cache refresh
│   │       │   ├── 📄 <a href="app/Back-End/electron/services/mediaService.ts">mediaService.ts</a>                   # Probe, convert, validate and serve media operations
│   │       │   ├── 📄 <a href="app/Back-End/electron/services/thumbnailService.ts">thumbnailService.ts</a>               # Thumbnails, image probes and preview extraction
│   │       │   └── 📄 <a href="app/Back-End/electron/services/updateService.ts">updateService.ts</a>                  # App update check, download, cancel and install controller
│   │       │
│   │       └── 📁 <a href="app/Back-End/electron/subtitles"><b>subtitles/</b></a>                            # Local whisper.cpp, llama.cpp, GPU &amp; merge
│   │           ├── 📄 <a href="app/Back-End/electron/subtitles/assets.ts">assets.ts</a>                         # Install and locate subtitle tools and models
│   │           ├── 📄 <a href="app/Back-End/electron/subtitles/downloadMerge.ts">downloadMerge.ts</a>                  # Find sidecar subtitles and merge media
│   │           ├── 📄 <a href="app/Back-End/electron/subtitles/downloadMergeIpc.ts">downloadMergeIpc.ts</a>               # Subtitle-merge jobs and cancellation
│   │           ├── 📄 <a href="app/Back-End/electron/subtitles/gpu.ts">gpu.ts</a>                            # Detect acceleration and select devices
│   │           ├── 📄 <a href="app/Back-End/electron/subtitles/ipc.ts">ipc.ts</a>                            # Subtitle workspace request handlers
│   │           ├── 📄 <a href="app/Back-End/electron/subtitles/manifest.ts">manifest.ts</a>                       # Pinned subtitle tools, models and hashes
│   │           ├── 📄 <a href="app/Back-End/electron/subtitles/process.ts">process.ts</a>                        # Own native processes and cancel their trees
│   │           ├── 📄 <a href="app/Back-End/electron/subtitles/service.ts">service.ts</a>                        # Local transcription job orchestration
│   │           └── 📄 <a href="app/Back-End/electron/subtitles/translator.ts">translator.ts</a>                     # Local translation server and cue translation
│   │
│   ├── 📁 <a href="app/Shared"><b>Shared/</b></a>                                       # Contracts &amp; rules shared by Front-End &amp; Back-End
│   │   ├── 📄 <a href="app/Shared/types.ts">types.ts</a>                                  # Tasks, formats, analysis results and IPC channels
│   │   ├── 📄 <a href="app/Shared/progressModel.ts">progressModel.ts</a>                          # Phase and overall progress presentation
│   │   ├── 📄 <a href="app/Shared/appUpdate.ts">appUpdate.ts</a>                              # App update state, progress and release-notes sanitization
│   │   ├── 📄 <a href="app/Shared/analysisUrl.ts">analysisUrl.ts</a>                            # Facade re-exporting platform URL helpers from Shared/platforms/
│   │   ├── 📄 <a href="app/Shared/mediaLibrary.ts">mediaLibrary.ts</a>                           # Library items, extensions and cover capabilities
│   │   ├── 📄 <a href="app/Shared/frameRate.ts">frameRate.ts</a>                              # Parse frame rates and select video streams
│   │   ├── 📄 <a href="app/Shared/localSubtitles.ts">localSubtitles.ts</a>                         # Subtitle jobs, models, languages and validation
│   │   ├── 📄 <a href="app/Shared/subtitleCues.ts">subtitleCues.ts</a>                           # Cue validation, parsing and SRT/VTT serialization
│   │   ├── 📄 <a href="app/Shared/downloadSubtitles.ts">downloadSubtitles.ts</a>                      # Subtitle file and merge format contracts
│   │   ├── 📄 <a href="app/Shared/youtubeErrors.ts">youtubeErrors.ts</a>                          # Facade re-exporting YouTube error codes
│   │   ├── 📄 <a href="app/Shared/threadsErrors.ts">threadsErrors.ts</a>                          # Facade re-exporting Threads error codes
│   │   ├── 📄 <a href="app/Shared/pinterestErrors.ts">pinterestErrors.ts</a>                        # Facade re-exporting Pinterest error codes
│   │   │
│   │   └── 📁 <a href="app/Shared/platforms"><b>platforms/</b></a>                                # Per-platform URL rules, CORS &amp; error codes (10)
│   │       ├── 📄 <a href="app/Shared/platforms/facebook.ts">facebook.ts</a>                           # Facebook URL matching, CORS and Meta thumbnail proxy rules
│   │       ├── 📄 <a href="app/Shared/platforms/index.ts">index.ts</a>                              # Ordered platform registry, URL normalization and CORS lookup
│   │       ├── 📄 <a href="app/Shared/platforms/instagram.ts">instagram.ts</a>                          # Instagram URL matching, CORS and Meta thumbnail proxy rules
│   │       ├── 📄 <a href="app/Shared/platforms/kick.ts">kick.ts</a>                               # Kick URL matching, CORS and required Referer/Origin headers
│   │       ├── 📄 <a href="app/Shared/platforms/pinterest.ts">pinterest.ts</a>                          # Pinterest/pin.it parsing, canonicalization, CORS and errors
│   │       ├── 📄 <a href="app/Shared/platforms/reddit.ts">reddit.ts</a>                             # Reddit URL matching and quick-access metadata
│   │       ├── 📄 <a href="app/Shared/platforms/threads.ts">threads.ts</a>                            # Threads post/carousel parsing, canonicalization and errors
│   │       ├── 📄 <a href="app/Shared/platforms/tiktok.ts">tiktok.ts</a>                             # TikTok URL matching and CDN CORS rules
│   │       ├── 📄 <a href="app/Shared/platforms/types.ts">types.ts</a>                              # PlatformId and PlatformConfig contracts
│   │       ├── 📄 <a href="app/Shared/platforms/x.ts">x.ts</a>                                  # X/Twitter URL matching and twimg CORS rules
│   │       ├── 📄 <a href="app/Shared/platforms/youtube.ts">youtube.ts</a>                            # YouTube IDs, canonicalization, CORS and error classification
│   │       └── 📄 <a href="app/Shared/platforms/youtubeMusic.ts">youtubeMusic.ts</a>                       # YouTube Music URL matching and metadata
│   │
│   ├── 📁 <a href="app/scripts"><b>scripts/</b></a>                                      # Dev setup, packaging, compliance &amp; release scripts
│   │   ├── 📄 <a href="app/scripts/build-manifest.cjs">build-manifest.cjs</a>                        # Record commit, version and engine provenance
│   │   ├── 📄 <a href="app/scripts/clean.cjs">clean.cjs</a>                                 # Preview or remove generated project output
│   │   ├── 📄 <a href="app/scripts/ensure-electron.cjs">ensure-electron.cjs</a>                       # Verify and restore the Electron executable
│   │   ├── 📄 <a href="app/scripts/installer-upgrade.cjs">installer-upgrade.cjs</a>                     # Installer, upgrade and data-preservation checks
│   │   ├── 📄 <a href="app/scripts/license-gate.cjs">license-gate.cjs</a>                          # Validate packaged distribution compliance
│   │   ├── 📄 <a href="app/scripts/release-tags.cjs">release-tags.cjs</a>                          # Immutable tag checks, creation, push and Git hooks
│   │   ├── 📄 <a href="app/scripts/stage-engines.cjs">stage-engines.cjs</a>                         # Stage verified development engines
│   │   ├── 📄 <a href="app/scripts/third-party-notices.cjs">third-party-notices.cjs</a>                   # Generate production dependency notices
│   │   └── 📄 <a href="app/scripts/verify-release.cjs">verify-release.cjs</a>                        # Check versions and installer metadata
│   │
│   ├── 📁 <a href="app/tests"><b>tests/</b></a>                                        # 13 automated test suites &amp; isolated fixtures
│   │   ├── 📄 <a href="app/tests/register-ts.cjs">register-ts.cjs</a>                           # Load TypeScript modules in Node tests
│   │   ├── 📄 <a href="app/tests/analysisActivity.test.cjs">analysisActivity.test.cjs</a>                 # Analysis stages, pending UI and stale results
│   │   ├── 📄 <a href="app/tests/appUpdate.test.cjs">appUpdate.test.cjs</a>                        # App updater state, IPC guards and UI layout
│   │   ├── 📄 <a href="app/tests/artwork.test.cjs">artwork.test.cjs</a>                          # Covers, rollback and external-player caches
│   │   ├── 📄 <a href="app/tests/auditHardening.test.cjs">auditHardening.test.cjs</a>                   # Security boundaries, DirectEngine resume and store invariants
│   │   ├── 📄 <a href="app/tests/downloader.test.cjs">downloader.test.cjs</a>                       # Attempts, recovery, quality and provider errors
│   │   ├── 📄 <a href="app/tests/engines.test.cjs">engines.test.cjs</a>                          # Provisioning, receipts and network failures
│   │   ├── 📄 <a href="app/tests/mediaLibrary.test.cjs">mediaLibrary.test.cjs</a>                     # Catalog, import, thumbnails and library IPC
│   │   ├── 📄 <a href="app/tests/pinterest.test.cjs">pinterest.test.cjs</a>                        # Pinterest/pin.it resolution, previews, formats and CMAF flags
│   │   ├── 📄 <a href="app/tests/platforms.test.cjs">platforms.test.cjs</a>                        # 10-platform registry, CORS, headers and backend policies
│   │   ├── 📄 <a href="app/tests/playerAndUi.test.cjs">playerAndUi.test.cjs</a>                      # Playback, windows, controls and trim previews
│   │   ├── 📄 <a href="app/tests/releaseTags.test.cjs">releaseTags.test.cjs</a>                      # Tag immutability, versions and local Git hooks
│   │   ├── 📄 <a href="app/tests/subtitles.test.cjs">subtitles.test.cjs</a>                        # Models, timing, translation, export and merge
│   │   ├── 📄 <a href="app/tests/threads.test.cjs">threads.test.cjs</a>                          # Threads SSR/DASH extraction and download integration
│   │   └── 📁 <a href="app/tests/fixtures"><b>fixtures/</b></a>                                 # Isolated UI, Electron &amp; SQLite test fixtures
│   │       ├── 📄 <a href="app/tests/fixtures/downloadSubtitleMerge.jsx">downloadSubtitleMerge.jsx</a>             # Subtitle merge view fixture
│   │       ├── 📄 <a href="app/tests/fixtures/floatingPlayer.jsx">floatingPlayer.jsx</a>                    # Floating player fixture
│   │       ├── 📄 <a href="app/tests/fixtures/mediaLibrary.jsx">mediaLibrary.jsx</a>                      # Library view fixture
│   │       ├── 📄 <a href="app/tests/fixtures/sqliteRecovery.cjs">sqliteRecovery.cjs</a>                    # SQLite recovery fixture
│   │       ├── 📄 <a href="app/tests/fixtures/subtitleMenu.jsx">subtitleMenu.jsx</a>                      # Player subtitle menu fixture
│   │       ├── 📄 <a href="app/tests/fixtures/subtitleReadiness.jsx">subtitleReadiness.jsx</a>                 # Model readiness fixture
│   │       ├── 📄 <a href="app/tests/fixtures/trimPreviewElectron.cjs">trimPreviewElectron.cjs</a>               # Electron trim-preview fixture
│   │       └── 📄 <a href="app/tests/fixtures/youtubeAnalysisFailure.jsx">youtubeAnalysisFailure.jsx</a>            # Provider failure view fixture
│   │
│   ├── 📁 <a href="app/build"><b>build/</b></a>                                        # Tracked Windows NSIS installer script
│   │   └── 📄 <a href="app/build/installer.nsh">installer.nsh</a>                             # Installer, upgrade and uninstall behavior
│   │
│   └── 📁 <a href="app/docs"><b>docs/</b></a>                                         # Architecture maps, guides &amp; SVG diagrams
│       ├── 📄 <a href="app/docs/project-map.md">project-map.md</a>                            # Complete source tree and visual architecture
│       ├── 📄 <a href="app/docs/platforms-guide.md">platforms-guide.md</a>                        # Per-platform file map and customization recipes
│       ├── 📄 <a href="app/docs/development.md">development.md</a>                            # Development rules and runtime invariants
│       └── 📁 <a href="app/docs/diagrams"><b>diagrams/</b></a>                                 # 8 dark-theme architecture SVG diagrams
│           ├── 📄 <a href="app/docs/diagrams/01-system.svg">01-system.svg</a>                         # System layers and request boundary
│           ├── 📄 <a href="app/docs/diagrams/02-renderer.svg">02-renderer.svg</a>                       # Renderer views, stores and coordination
│           ├── 📄 <a href="app/docs/diagrams/03-backend.svg">03-backend.svg</a>                        # Electron lifecycle, IPC and services
│           ├── 📄 <a href="app/docs/diagrams/04-downloads.svg">04-downloads.svg</a>                      # Link analysis and download lifecycle
│           ├── 📄 <a href="app/docs/diagrams/05-subtitles.svg">05-subtitles.svg</a>                      # Local transcription, translation and merge
│           ├── 📄 <a href="app/docs/diagrams/06-shared.svg">06-shared.svg</a>                         # Shared TypeScript contracts
│           ├── 📄 <a href="app/docs/diagrams/07-tooling.svg">07-tooling.svg</a>                        # Build, packaging and release safeguards
│           └── 📄 <a href="app/docs/diagrams/08-tests.svg">08-tests.svg</a>                          # Test suites and supporting fixtures
│
├── 📁 <a href=".github"><b>.github/</b></a>                                          # CI workflow, sponsor links &amp; templates
│   ├── 📄 <a href=".github/FUNDING.yml">FUNDING.yml</a>                                   # Sponsor links
│   ├── 📄 <a href=".github/PULL_REQUEST_TEMPLATE.md">PULL_REQUEST_TEMPLATE.md</a>                      # Pull request checklist
│   ├── 📁 <a href=".github/ISSUE_TEMPLATE"><b>ISSUE_TEMPLATE/</b></a>                               # GitHub issue report templates
│   │   ├── 📄 <a href=".github/ISSUE_TEMPLATE/bug_report.md">bug_report.md</a>                             # Bug report form
│   │   └── 📄 <a href=".github/ISSUE_TEMPLATE/feature-request.md">feature-request.md</a>                        # Feature request form
│   └── 📁 <a href=".github/workflows"><b>workflows/</b></a>                                    # Automated Windows CI &amp; release workflow
│       └── 📄 <a href=".github/workflows/validation.yml">validation.yml</a>                            # Windows checks, installer validation and guarded releases
│
└── 📁 <a href="assets"><b>assets/</b></a>                                           # Repository logo &amp; branding
    ├── 📄 <a href="assets/download-btn.svg">download-btn.svg</a>                              # README download button graphic
    ├── 📄 <a href="assets/logo.png">logo.png</a>                                      # Repository logo
    └── 📄 <a href="assets/preview.jpg">preview.jpg</a>                                   # Application interface preview screenshot
</code></pre>
