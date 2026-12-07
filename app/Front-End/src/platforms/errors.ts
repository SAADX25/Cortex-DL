// Maps structured platform error codes (YouTube, Threads, Pinterest, and platform auth) to localized UI strings.
import { PLATFORM_AUTH_REQUIRED_CODE, platformAuthErrorCode } from '../../../Shared/cookieVault'
import {
  PINTEREST_INVALID_URL_CODE,
  PINTEREST_NETWORK_ERROR_CODE,
  PINTEREST_NO_MEDIA_CODE,
  PINTEREST_UNAVAILABLE_CODE,
  pinterestErrorCode,
} from '../../../Shared/platforms/pinterest'
import {
  THREADS_INVALID_URL_CODE,
  THREADS_NO_MEDIA_CODE,
  THREADS_POST_UNAVAILABLE_CODE,
  threadsErrorCode,
} from '../../../Shared/platforms/threads'
import {
  YOUTUBE_AUTH_REQUIRED_CODE,
  YOUTUBE_BOT_VERIFICATION_CODE,
  YOUTUBE_RATE_LIMITED_CODE,
  youtubeErrorCode,
} from '../../../Shared/platforms/youtube'
import { type Translations } from '../translations'

export type PlatformErrorMessages = Pick<
  Translations,
  | 'youtube_auth_required'
  | 'youtube_rate_limited'
  | 'youtube_bot_verification'
  | 'youtube_formats_restricted'
  | 'youtube_po_token_required'
  | 'youtube_network_error'
  | 'threads_no_media'
  | 'threads_post_unavailable'
  | 'threads_invalid_url'
  | 'pinterest_no_media'
  | 'pinterest_unavailable'
  | 'pinterest_invalid_url'
  | 'pinterest_network_error'
  | 'platform_auth_required'
>

export function youtubeErrorMessage(
  error: unknown,
  messages: Pick<
    PlatformErrorMessages,
    | 'youtube_auth_required'
    | 'youtube_rate_limited'
    | 'youtube_bot_verification'
    | 'youtube_formats_restricted'
    | 'youtube_po_token_required'
    | 'youtube_network_error'
  >,
): string | null {
  switch (youtubeErrorCode(error)) {
    case YOUTUBE_AUTH_REQUIRED_CODE:
      return messages.youtube_auth_required
    case YOUTUBE_RATE_LIMITED_CODE:
      return messages.youtube_rate_limited
    case YOUTUBE_BOT_VERIFICATION_CODE:
      return messages.youtube_bot_verification
    case 'YOUTUBE_FORMATS_RESTRICTED':
      return messages.youtube_formats_restricted
    case 'YOUTUBE_PO_TOKEN_REQUIRED':
      return messages.youtube_po_token_required
    case 'YOUTUBE_NETWORK_ERROR':
      return messages.youtube_network_error
    default:
      return null
  }
}

export function threadsErrorMessage(
  error: unknown,
  messages: Pick<
    PlatformErrorMessages,
    'threads_no_media' | 'threads_post_unavailable' | 'threads_invalid_url'
  >,
): string | null {
  switch (threadsErrorCode(error)) {
    case THREADS_NO_MEDIA_CODE:
      return messages.threads_no_media
    case THREADS_POST_UNAVAILABLE_CODE:
      return messages.threads_post_unavailable
    case THREADS_INVALID_URL_CODE:
      return messages.threads_invalid_url
    default:
      return null
  }
}

export function pinterestErrorMessage(
  error: unknown,
  messages: Pick<
    PlatformErrorMessages,
    | 'pinterest_no_media'
    | 'pinterest_unavailable'
    | 'pinterest_invalid_url'
    | 'pinterest_network_error'
  >,
): string | null {
  switch (pinterestErrorCode(error)) {
    case PINTEREST_NO_MEDIA_CODE:
      return messages.pinterest_no_media
    case PINTEREST_UNAVAILABLE_CODE:
      return messages.pinterest_unavailable
    case PINTEREST_INVALID_URL_CODE:
      return messages.pinterest_invalid_url
    case PINTEREST_NETWORK_ERROR_CODE:
      return messages.pinterest_network_error
    default:
      return null
  }
}

export function platformAuthErrorMessage(
  error: unknown,
  messages: Pick<PlatformErrorMessages, 'platform_auth_required'>,
): string | null {
  return platformAuthErrorCode(error) === PLATFORM_AUTH_REQUIRED_CODE
    ? messages.platform_auth_required
    : null
}

export function platformErrorMessage(
  error: unknown,
  messages: PlatformErrorMessages,
): string | null {
  return (
    pinterestErrorMessage(error, messages) ??
    threadsErrorMessage(error, messages) ??
    platformAuthErrorMessage(error, messages) ??
    youtubeErrorMessage(error, messages)
  )
}
