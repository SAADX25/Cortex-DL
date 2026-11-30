// Session webRequest hooks applying per-platform media headers and CORS overrides from Shared/platforms.
import type { Session } from 'electron'
import { getPlatformMediaHeaders, isAllowedMediaCorsHost } from '../../Shared/platforms'

export function installMediaSessionHeaders(targetSession: Session): void {
  // Apply required Referer/Origin headers for platform media CDNs (e.g. Kick HLS).
  targetSession.webRequest.onBeforeSendHeaders((details, callback) => {
    try {
      if (details.url.startsWith('http')) {
        const { hostname } = new URL(details.url)
        const extraHeaders = getPlatformMediaHeaders(hostname)
        if (extraHeaders) {
          return callback({ requestHeaders: { ...details.requestHeaders, ...extraHeaders } })
        }
      }
    } catch {
      // Keep original headers on malformed URLs.
    }
    callback({ requestHeaders: details.requestHeaders })
  })

  // Rewrite CORS headers for whitelisted media CDNs so renderer previews and HLS.js can load streams.
  targetSession.webRequest.onHeadersReceived((details, callback) => {
    try {
      const rawUrl = details.url
      if (!rawUrl.startsWith('http')) return callback({ responseHeaders: details.responseHeaders })
      const { hostname } = new URL(rawUrl)
      if (isAllowedMediaCorsHost(hostname)) {
        const headers: Record<string, string[]> = {}
        for (const [key, value] of Object.entries(details.responseHeaders ?? {})) {
          if (key.toLowerCase() === 'access-control-allow-origin') continue
          headers[key] = value
        }
        headers['Access-Control-Allow-Origin'] = ['*']
        callback({ responseHeaders: headers })
      } else {
        callback({ responseHeaders: details.responseHeaders })
      }
    } catch {
      callback({ responseHeaders: details.responseHeaders })
    }
  })
}
