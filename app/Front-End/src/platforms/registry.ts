// Maps each platform in Shared/platforms to its UI icon component for the quick-access bar.
import type React from 'react'
import { PLATFORMS, type PlatformConfig, type PlatformId } from '../../../Shared/platforms'
import { FacebookIcon } from './icons/FacebookIcon'
import { InstagramIcon } from './icons/InstagramIcon'
import { KickIcon } from './icons/KickIcon'
import { PinterestIcon } from './icons/PinterestIcon'
import { RedditIcon } from './icons/RedditIcon'
import { ThreadsIcon } from './icons/ThreadsIcon'
import { TikTokIcon } from './icons/TikTokIcon'
import { XIcon } from './icons/XIcon'
import { YouTubeIcon } from './icons/YouTubeIcon'
import { YouTubeMusicIcon } from './icons/YouTubeMusicIcon'

export interface PlatformQuickAccessItem extends PlatformConfig {
  Icon: React.FC<{ size?: number }>
}

export const PLATFORM_ICONS: Readonly<Record<PlatformId, React.FC<{ size?: number }>>> = {
  youtube: YouTubeIcon,
  ytmusic: YouTubeMusicIcon,
  facebook: FacebookIcon,
  instagram: InstagramIcon,
  threads: ThreadsIcon,
  pinterest: PinterestIcon,
  reddit: RedditIcon,
  x: XIcon,
  tiktok: TikTokIcon,
  kick: KickIcon,
}

export const QUICK_ACCESS_PLATFORMS: readonly PlatformQuickAccessItem[] = PLATFORMS.map(
  platform => ({
    ...platform,
    Icon: PLATFORM_ICONS[platform.id],
  }),
)
