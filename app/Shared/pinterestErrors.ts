// Maps Pinterest URL, media, and yt-dlp failures into structured error codes for UI localization.
import { getErrorText } from './youtubeErrors'

export const PINTEREST_NO_MEDIA_CODE = 'PINTEREST_NO_MEDIA'
export const PINTEREST_UNAVAILABLE_CODE = 'PINTEREST_UNAVAILABLE'
export const PINTEREST_INVALID_URL_CODE = 'PINTEREST_INVALID_URL'
export const PINTEREST_NETWORK_ERROR_CODE = 'PINTEREST_NETWORK_ERROR'

export function pinterestErrorCode(value: unknown): string | null {
  const text = getErrorText(value)
  if (text.includes(PINTEREST_NO_MEDIA_CODE)) return PINTEREST_NO_MEDIA_CODE
  if (text.includes(PINTEREST_UNAVAILABLE_CODE)) return PINTEREST_UNAVAILABLE_CODE
  if (text.includes(PINTEREST_INVALID_URL_CODE)) return PINTEREST_INVALID_URL_CODE
  if (text.includes(PINTEREST_NETWORK_ERROR_CODE)) return PINTEREST_NETWORK_ERROR_CODE
  return null
}

export function classifyPinterestError(value: unknown): string | null {
  const explicit = pinterestErrorCode(value)
  if (explicit) return explicit
  const text = getErrorText(value)
  if (/No video formats found|only images are available/i.test(text)) return PINTEREST_NO_MEDIA_CODE
  if (/Unsupported URL|no suitable extractor/i.test(text)) return PINTEREST_INVALID_URL_CODE
  if (
    /HTTP (?:Error )?(?:403|404|410)|Unable to download JSON metadata|Private|Login required/i.test(
      text,
    )
  )
    return PINTEREST_UNAVAILABLE_CODE
  if (
    /Failed to resolve|Name or service not known|Temporary failure in name resolution|Connection (?:reset|refused)|network is unreachable|timed out|TLS|SSL:|certificate verify failed|HTTP (?:Error )?429/i.test(
      text,
    )
  )
    return PINTEREST_NETWORK_ERROR_CODE
  return null
}
