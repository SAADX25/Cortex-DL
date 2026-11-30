const { suite } = require('./register-ts.cjs')

suite('Platforms modular registry', test => {
  const assert = require('node:assert/strict')
  const fs = require('node:fs')
  const path = require('node:path')
  const Module = require('node:module')
  const originalLoad = Module._load
  Module._load = function (request, parent, ...rest) {
    if (request === 'electron-log') return { info() {}, warn() {}, error() {} }
    return originalLoad.call(this, request, parent, ...rest)
  }

  const {
    PLATFORMS,
    PLATFORM_BY_ID,
    detectPlatform,
    isYtdlpPlatformUrl,
    isAllowedMediaCorsHost,
    getPlatformMediaHeaders,
    needsThumbnailProxy,
  } = require('../Shared/platforms/index.ts')

  test('registers all 10 quick-access platforms with matching URL detection, icons, and CSS styles', () => {
    assert.deepEqual(
      PLATFORMS.map(p => p.id),
      [
        'youtube',
        'ytmusic',
        'facebook',
        'instagram',
        'threads',
        'pinterest',
        'reddit',
        'x',
        'tiktok',
        'kick',
      ],
    )

    const samples = [
      ['youtube', 'https://www.youtube.com/watch?v=Dbflul1trNc'],
      ['ytmusic', 'https://music.youtube.com/watch?v=Dbflul1trNc'],
      ['facebook', 'https://www.facebook.com/watch/?v=123456'],
      ['instagram', 'https://www.instagram.com/reel/ABC123/'],
      ['threads', 'https://www.threads.com/@user/post/ABC123'],
      ['pinterest', 'https://www.pinterest.com/pin/664281013778109217/'],
      ['pinterest', 'https://pin.it/AbCdEf'],
      ['reddit', 'https://www.reddit.com/r/videos/comments/abc/test/'],
      ['x', 'https://x.com/user/status/123456789'],
      ['tiktok', 'https://www.tiktok.com/@user/video/123456789'],
      ['kick', 'https://kick.com/streamer/videos/123'],
    ]

    for (const [expectedId, url] of samples) {
      const detected = detectPlatform(url)
      assert.equal(detected?.id, expectedId, `Expected ${url} to detect as ${expectedId}`)
      assert.equal(isYtdlpPlatformUrl(url), true)
    }

    assert.equal(isYtdlpPlatformUrl('https://www.twitch.tv/videos/123'), true)
    assert.equal(isYtdlpPlatformUrl('https://vimeo.com/123456'), true)
    assert.equal(isYtdlpPlatformUrl('https://example.com/file.mp4'), false)

    const quickCss = fs.readFileSync(
      path.join(__dirname, '../Front-End/src/platforms/QuickAccessBar.css'),
      'utf8',
    )
    const registrySource = fs.readFileSync(
      path.join(__dirname, '../Front-End/src/platforms/registry.ts'),
      'utf8',
    )
    for (const platform of PLATFORMS) {
      assert.equal(PLATFORM_BY_ID[platform.id], platform)
      assert.match(
        quickCss,
        new RegExp(`\\.brand-icon-btn\\.${platform.buttonClass}\\s*\\{`),
        `Missing CSS rule for .brand-icon-btn.${platform.buttonClass}`,
      )
      assert.match(
        registrySource,
        new RegExp(`\\b${platform.id}:\\s*\\w+Icon`),
        `Missing icon registration for ${platform.id}`,
      )
    }
  })

  test('provides centralized CORS whitelist, Kick media headers, and Meta thumbnail proxy matching', () => {
    for (const host of [
      'rr1.googlevideo.com',
      'v1.pinimg.com',
      'scontent.cdninstagram.com',
      'video.twimg.com',
      'v16.tiktokcdn.com',
      'stream.live-video.net',
      'd123.cloudfront.net',
    ]) {
      assert.equal(isAllowedMediaCorsHost(host), true, `Expected CORS whitelist to allow ${host}`)
    }
    assert.equal(isAllowedMediaCorsHost('example.com'), false)

    assert.deepEqual(getPlatformMediaHeaders('stream.kick.com'), {
      Referer: 'https://kick.com/',
      Origin: 'https://kick.com',
    })
    assert.deepEqual(getPlatformMediaHeaders('edge.live-video.net'), {
      Referer: 'https://kick.com/',
      Origin: 'https://kick.com',
    })
    assert.equal(getPlatformMediaHeaders('v1.pinimg.com'), null)

    assert.equal(needsThumbnailProxy('https://scontent.cdninstagram.com/pic.jpg'), true)
    assert.equal(needsThumbnailProxy('https://scontent.xx.fbcdn.net/pic.jpg'), true)
    assert.equal(needsThumbnailProxy('https://i.pinimg.com/originals/pic.jpg'), false)
  })

  test('registers all 10 dedicated backend platform folders and derives yt-dlp policies per platform', () => {
    const {
      BACKEND_PLATFORMS,
      BACKEND_PLATFORM_BY_ID,
      getYtdlpDownloadPolicy,
      resolveBackendPlatform,
    } = require('../Back-End/electron/platforms/index.ts')

    assert.equal(BACKEND_PLATFORMS.length, 10)
    for (const platform of PLATFORMS) {
      assert.equal(BACKEND_PLATFORM_BY_ID[platform.id]?.id, platform.id)
    }

    assert.equal(resolveBackendPlatform('https://www.instagram.com/reel/ABC/')?.id, 'instagram')
    assert.equal(resolveBackendPlatform('https://www.facebook.com/watch/?v=1')?.id, 'facebook')
    assert.equal(resolveBackendPlatform('https://www.tiktok.com/@u/video/1')?.id, 'tiktok')
    assert.equal(resolveBackendPlatform('https://x.com/u/status/1')?.id, 'x')
    assert.equal(resolveBackendPlatform('https://www.reddit.com/r/a/comments/1/b/')?.id, 'reddit')
    assert.equal(
      resolveBackendPlatform('https://music.youtube.com/watch?v=Dbflul1trNc')?.id,
      'ytmusic',
    )

    const yt = getYtdlpDownloadPolicy('https://www.youtube.com/watch?v=Dbflul1trNc', {
      trimming: false,
      isLive: false,
    })
    assert.equal(yt.useHttpChunkSize, true)
    assert.equal(yt.throttledRate, '512K')
    assert.equal(yt.logYoutubeDiagnostics, true)

    const pin = getYtdlpDownloadPolicy('https://www.pinterest.com/pin/2885187256207927/', {
      trimming: false,
      isLive: false,
    })
    assert.equal(pin.useHttpChunkSize, false)
    assert.equal(pin.throttledRate, null)
    assert.equal(pin.fragmentRetries, '5')
    assert.equal(pin.logYoutubeDiagnostics, false)

    const kick = getYtdlpDownloadPolicy('https://kick.com/channel/videos/123', {
      trimming: true,
      isLive: false,
      sectionStart: 0,
    })
    assert.equal(kick.stallLimitMs, 180_000)
    assert.equal(kick.disableExactCut, true)
    assert.equal(kick.fragmentRetries, '5')
  })

  Module._load = originalLoad
})
