// Shared contracts for platform URL matching, canonicalization, CORS, and quick-access metadata.
export type PlatformId =
  | 'youtube'
  | 'ytmusic'
  | 'facebook'
  | 'instagram'
  | 'threads'
  | 'pinterest'
  | 'reddit'
  | 'x'
  | 'tiktok'
  | 'kick'

export interface PlatformMediaHeaderRule {
  hosts: RegExp[]
  headers: Record<string, string>
}

export interface PlatformConfig {
  id: PlatformId
  name: string
  homeUrl: string
  buttonClass: string
  iconSize?: number
  matchesUrl: (input: string) => boolean
  normalizeUrl?: (input: string) => string | null
  corsHostPatterns: RegExp[]
  mediaRequestHeaders?: PlatformMediaHeaderRule
  thumbnailProxyHostPatterns?: RegExp[]
}
