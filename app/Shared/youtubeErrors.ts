// Facade re-exporting YouTube error codes and matchers from Shared/platforms/youtube.ts.
export {
  getErrorText,
  isYouTubeAuthRequiredError,
  isYouTubeUrl,
  YOUTUBE_AUTH_REQUIRED_CODE,
  YOUTUBE_BOT_VERIFICATION_CODE,
  YOUTUBE_FORMATS_RESTRICTED_CODE,
  YOUTUBE_NETWORK_ERROR_CODE,
  YOUTUBE_PO_TOKEN_REQUIRED_CODE,
  YOUTUBE_RATE_LIMITED_CODE,
  youtubeErrorCode,
} from './platforms/youtube'
