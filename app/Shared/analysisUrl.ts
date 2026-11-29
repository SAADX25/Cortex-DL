// URL matching and canonicalization for Kick, Threads, Pinterest, and YouTube before analysis.
const KICK_HOSTS = new Set(['kick.com', 'www.kick.com', 'm.kick.com', 'player.kick.com'])

export function isKickUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    return ['https:', 'http:'].includes(url.protocol) && KICK_HOSTS.has(url.hostname.toLowerCase())
  } catch {
    return false
  }
}

const PINTEREST_HOST_RE =
  /^(?:(?:[a-z0-9-]+\.)*pinterest\.(?:com|info|co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2})|(?:www\.)?pin\.it)$/i

const PINTEREST_RESERVED_ROOTS = new Set([
  'pin',
  'ideas',
  'search',
  'today',
  'explore',
  'videos',
  'watch',
  'topics',
  'categories',
  'business',
  'settings',
  'login',
  'signup',
  'logout',
  'password',
  'resource',
  'ads',
  'analytics',
  'about',
  'help',
  'legal',
  'privacy',
  'terms',
  'pin-creation-tool',
  'idea-pin-builder',
  'url_shortener',
  'conversions',
  'notifications',
  'messages',
  'shopping',
  'shop',
  'homefeed',
])

export function isPinterestHost(hostname: string): boolean {
  return PINTEREST_HOST_RE.test(hostname.toLowerCase())
}

export function isPinterestUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    return ['https:', 'http:'].includes(url.protocol) && isPinterestHost(url.hostname)
  } catch {
    return false
  }
}

export function isPinterestShortUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    if (!['https:', 'http:'].includes(url.protocol)) return false
    const host = url.hostname.toLowerCase()
    if (host === 'pin.it' || host === 'www.pin.it') {
      return /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)
    }
    if (host === 'api.pinterest.com') {
      return /^\/url_shortener\/[A-Za-z0-9_-]+\/redirect\/?$/i.test(url.pathname)
    }
    return false
  } catch {
    return false
  }
}

export function pinterestPinId(input: string): string | null {
  try {
    const url = new URL(input.trim())
    if (!['https:', 'http:'].includes(url.protocol)) return null
    const host = url.hostname.toLowerCase()
    if (!isPinterestHost(host) || host === 'pin.it' || host === 'www.pin.it') return null
    const path = url.pathname.replace(/\/+$/, '')
    const match = /^\/pin\/(?:[^/]+--)?(\d+)(?:\/.*)?$/i.exec(path)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

export function pinterestBoardRef(input: string): { username: string; slug: string } | null {
  try {
    const url = new URL(input.trim())
    if (!['https:', 'http:'].includes(url.protocol)) return null
    const host = url.hostname.toLowerCase()
    if (
      !isPinterestHost(host) ||
      host === 'pin.it' ||
      host === 'www.pin.it' ||
      host === 'api.pinterest.com'
    )
      return null
    const segments = url.pathname.split('/').filter(Boolean)
    if (segments.length !== 2) return null
    const [username, slug] = segments
    if (
      !username ||
      !slug ||
      username.startsWith('_') ||
      slug.startsWith('_') ||
      PINTEREST_RESERVED_ROOTS.has(username.toLowerCase())
    )
      return null
    return { username, slug }
  } catch {
    return null
  }
}

const THREADS_HOSTS = new Set([
  'threads.com',
  'www.threads.com',
  'm.threads.com',
  'threads.net',
  'www.threads.net',
  'm.threads.net',
])

export function isThreadsUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    return (
      ['https:', 'http:'].includes(url.protocol) && THREADS_HOSTS.has(url.hostname.toLowerCase())
    )
  } catch {
    return false
  }
}

export function threadsPostCode(input: string): string | null {
  try {
    const url = new URL(input.trim())
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      !THREADS_HOSTS.has(url.hostname.toLowerCase())
    )
      return null
    const path = url.pathname.replace(/\/+$/, '')
    // Threads posts use /@user/post/<code>, /t/<code>, or /post/<code>.
    const match =
      /^\/@[^/]+\/post\/([A-Za-z0-9_-]+)(?:\/media)?$/i.exec(path) ??
      /^\/t\/([A-Za-z0-9_-]+)$/i.exec(path) ??
      /^\/post\/([A-Za-z0-9_-]+)(?:\/media)?$/i.exec(path)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

export function threadsCarouselIndex(input: string): number | null {
  try {
    const url = new URL(input.trim())
    if (!isThreadsUrl(input)) return null
    const raw = url.searchParams.get('carousel')
    if (raw === null || !/^\d+$/.test(raw)) return null
    const index = Number(raw)
    return Number.isSafeInteger(index) && index >= 0 && index < 100 ? index : null
  } catch {
    return null
  }
}

export function youtubeVideoId(input: string): string | null {
  try {
    const url = new URL(input.trim())
    if (!['https:', 'http:'].includes(url.protocol)) return null
    let id: string | null = null
    if (url.hostname === 'youtu.be') id = url.pathname.slice(1).split('/')[0]
    else if (
      ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(
        url.hostname,
      )
    ) {
      if (url.pathname === '/watch') id = url.searchParams.get('v')
      else id = /^\/(?:shorts|embed|live)\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
  } catch {
    return null
  }
}

export function normalizeAnalysisUrl(input: string): string {
  const url = new URL(input.trim())
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid URL protocol')
  const id = youtubeVideoId(input)

  // Only strip tracking params on single-video URLs; keep playlist/radio queries intact.
  const safe = ['v', 'si', 't', 'start', 'feature', 'app']
  if (id && Array.from(url.searchParams.keys()).every(key => safe.includes(key))) {
    return `https://www.youtube.com/watch?v=${id}`
  }

  // Canonicalize threads.net and /media variants to threads.com so cache keys match.
  if (THREADS_HOSTS.has(url.hostname.toLowerCase())) {
    const code = threadsPostCode(input)
    if (code) {
      const userMatch = /^\/(@[^/]+)\/post\/[A-Za-z0-9_-]+(?:\/media)?\/?$/i.exec(url.pathname)
      const canonicalPath = userMatch ? `/${userMatch[1]}/post/${code}` : `/t/${code}`
      const carousel = threadsCarouselIndex(input)
      return carousel !== null
        ? `https://www.threads.com${canonicalPath}?carousel=${carousel}`
        : `https://www.threads.com${canonicalPath}`
    }
  }

  // Canonicalize Pinterest country domains, /sent/ share paths, and tracking params so cache keys and yt-dlp match.
  if (isPinterestHost(url.hostname)) {
    const pinId = pinterestPinId(input)
    if (pinId) return `https://www.pinterest.com/pin/${pinId}/`
    const board = pinterestBoardRef(input)
    if (board) return `https://www.pinterest.com/${board.username}/${board.slug}/`
    if (isPinterestShortUrl(input)) {
      const host = url.hostname.toLowerCase()
      const cleanPath = url.pathname.replace(/\/+$/, '')
      if (host === 'pin.it' || host === 'www.pin.it') return `https://pin.it${cleanPath}`
      return `https://api.pinterest.com${cleanPath}/`
    }
  }

  return url.toString()
}
