# Platforms Architecture Guide / دليل تنظيم المواقع المدعومة

All supported platforms in **Cortex DL** are organized into three matching `platforms/` folders so you can inspect, customize, or add any website from one clear place:

```text
app/
├── Shared/platforms/                 # URL rules, domains, normalization, CORS, and error codes (1 file per site)
├── Back-End/electron/platforms/      # Backend extractors, preview selectors, download policies & custom engines
└── Front-End/src/platforms/          # Quick-access bar, brand CSS colors, icons (1 file per site) & error messages
```

---

## Platform-by-Platform Map / خريطة كل موقع

| Platform | Shared Rules (URL / CORS / Errors) | Back-End Folder | Front-End Icon |
| --- | --- | --- | --- |
| **YouTube** | `app/Shared/platforms/youtube.ts` | `app/Back-End/electron/platforms/youtube/index.ts` | `app/Front-End/src/platforms/icons/YouTubeIcon.tsx` |
| **YouTube Music** | `app/Shared/platforms/youtubeMusic.ts` | `app/Back-End/electron/platforms/youtubeMusic/index.ts` | `app/Front-End/src/platforms/icons/YouTubeMusicIcon.tsx` |
| **Facebook** | `app/Shared/platforms/facebook.ts` | `app/Back-End/electron/platforms/facebook/index.ts` | `app/Front-End/src/platforms/icons/FacebookIcon.tsx` |
| **Instagram** | `app/Shared/platforms/instagram.ts` | `app/Back-End/electron/platforms/instagram/index.ts` | `app/Front-End/src/platforms/icons/InstagramIcon.tsx` |
| **Threads** | `app/Shared/platforms/threads.ts` | `app/Back-End/electron/platforms/threads/` (`index.ts`, `service.ts`, `manifest.ts`, `engine.ts`) | `app/Front-End/src/platforms/icons/ThreadsIcon.tsx` |
| **Pinterest** | `app/Shared/platforms/pinterest.ts` | `app/Back-End/electron/platforms/pinterest/` (`index.ts`, `service.ts`) | `app/Front-End/src/platforms/icons/PinterestIcon.tsx` |
| **Reddit** | `app/Shared/platforms/reddit.ts` | `app/Back-End/electron/platforms/reddit/index.ts` | `app/Front-End/src/platforms/icons/RedditIcon.tsx` |
| **X (Twitter)** | `app/Shared/platforms/x.ts` | `app/Back-End/electron/platforms/x/index.ts` | `app/Front-End/src/platforms/icons/XIcon.tsx` |
| **TikTok** | `app/Shared/platforms/tiktok.ts` | `app/Back-End/electron/platforms/tiktok/index.ts` | `app/Front-End/src/platforms/icons/TikTokIcon.tsx` |
| **Kick** | `app/Shared/platforms/kick.ts` | `app/Back-End/electron/platforms/kick/index.ts` | `app/Front-End/src/platforms/icons/KickIcon.tsx` |

---

## Central Files / الملفات المركزية

- **Platform Order & URL/CORS Registry:** `app/Shared/platforms/index.ts` (`PLATFORMS` array controls button order in the UI).
- **Quick-Access Buttons & Colors:**
  - `app/Front-End/src/platforms/registry.ts` (connects each platform ID to its icon)
  - `app/Front-End/src/platforms/QuickAccessBar.tsx` (renders the bar inside `AddDownloadTab.tsx`)
  - `app/Front-End/src/platforms/QuickAccessBar.css` (all `.brand-icon-btn.<name>` colors & hover animations)
- **Localized Provider Error Mapping:** `app/Front-End/src/platforms/errors.ts` + `app/Front-End/src/locales/ar.ts` & `en.ts`.
- **Back-End Platform Dispatcher:** `app/Back-End/electron/platforms/index.ts` (routes analysis, previews, download preparation, `yt-dlp` policies, and error classification).

---

## Quick Recipes / طرق التعديل السريع

### 1. Edit a platform's button color, icon, or link
- **Link or title:** Edit `homeUrl` / `name` in `app/Shared/platforms/<site>.ts`.
- **Icon SVG:** Edit `app/Front-End/src/platforms/icons/<Site>Icon.tsx`.
- **Button color / hover style:** Edit `.brand-icon-btn.<site>` in `app/Front-End/src/platforms/QuickAccessBar.css`.
- **Button order:** Reorder the `PLATFORMS` array in `app/Shared/platforms/index.ts`.

### 2. Edit a platform's URL parsing, CORS, or download rules
- **Domains, URL canonicalization, CORS hosts, or error codes:** Edit `app/Shared/platforms/<site>.ts`.
- **Custom extraction, preview streams, or `yt-dlp` flags:** Edit `app/Back-End/electron/platforms/<site>/` and wire it in `app/Back-End/electron/platforms/index.ts`.

### 3. Add a brand-new platform
1. Add `app/Shared/platforms/<site>.ts` and register it in `app/Shared/platforms/index.ts`.
2. Add `app/Front-End/src/platforms/icons/<Site>Icon.tsx`, register it in `app/Front-End/src/platforms/registry.ts`, and add its color in `app/Front-End/src/platforms/QuickAccessBar.css`.
3. *(Optional)* If `yt-dlp` needs custom URL resolution, preview selection, or flags, add `app/Back-End/electron/platforms/<site>/` and hook it into `app/Back-End/electron/platforms/index.ts`.
