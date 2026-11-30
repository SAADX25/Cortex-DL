const { suite } = require('./register-ts.cjs')

suite('Pinterest URL, preview, analysis, and UI integration', test => {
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
    isPinterestUrl,
    isPinterestShortUrl,
    pinterestPinId,
    pinterestBoardRef,
    normalizeAnalysisUrl,
  } = require('../Shared/analysisUrl.ts')
  const {
    PINTEREST_NO_MEDIA_CODE,
    PINTEREST_UNAVAILABLE_CODE,
    PINTEREST_INVALID_URL_CODE,
    PINTEREST_NETWORK_ERROR_CODE,
    classifyPinterestError,
  } = require('../Shared/pinterestErrors.ts')
  const {
    resolvePinterestUrl,
    clearPinterestShortUrlCache,
    selectPinterestPreviewStreams,
  } = require('../Back-End/electron/platforms/pinterest/service.ts')
  const {
    isYtdlpUrl,
    pinterestErrorMessage,
    normalizeIpcError,
  } = require('../Front-End/src/lib/downloadHelpers.ts')
  const { translations } = require('../Front-End/src/translations.ts')

  test('detects and canonicalizes Pinterest pin, board, country TLD, and pin.it URLs', () => {
    const standard = 'https://www.pinterest.com/pin/664281013778109217/'
    assert.equal(isPinterestUrl(standard), true)
    assert.equal(isPinterestShortUrl(standard), false)
    assert.equal(pinterestPinId(standard), '664281013778109217')
    assert.equal(normalizeAnalysisUrl(standard), standard)

    const sentShare =
      'https://ar.pinterest.com/pin/664281013778109217/sent/?invite_code=abc123&sender=999&sfo=1'
    assert.equal(isPinterestUrl(sentShare), true)
    assert.equal(pinterestPinId(sentShare), '664281013778109217')
    assert.equal(normalizeAnalysisUrl(sentShare), standard)

    const unicodeSlug =
      'https://www.pinterest.com.br/pin/%D9%81%D9%8A%D8%AF%D9%8A%D9%88--2885187256207927/?utm_source=share'
    assert.equal(isPinterestUrl(unicodeSlug), true)
    assert.equal(pinterestPinId(unicodeSlug), '2885187256207927')
    assert.equal(
      normalizeAnalysisUrl(unicodeSlug),
      'https://www.pinterest.com/pin/2885187256207927/',
    )

    const saPin = 'https://www.pinterest.sa/pin/664281013778109217/'
    assert.equal(isPinterestUrl(saPin), true)
    assert.equal(normalizeAnalysisUrl(saPin), standard)

    const board = 'https://www.pinterest.co.uk/mashal0407/cool-diys/?invite_code=1'
    assert.equal(isPinterestUrl(board), true)
    assert.deepEqual(pinterestBoardRef(board), { username: 'mashal0407', slug: 'cool-diys' })
    assert.equal(normalizeAnalysisUrl(board), 'https://www.pinterest.com/mashal0407/cool-diys/')

    const shortLink = 'https://pin.it/5AbCdEf/?sfo=1'
    assert.equal(isPinterestUrl(shortLink), true)
    assert.equal(isPinterestShortUrl(shortLink), true)
    assert.equal(normalizeAnalysisUrl(shortLink), 'https://pin.it/5AbCdEf')

    // Reject non-board reserved routes and private tabs.
    assert.equal(pinterestBoardRef('https://www.pinterest.com/search/pins/?q=cats'), null)
    assert.equal(pinterestBoardRef('https://www.pinterest.com/ideas/nature/123'), null)
    assert.equal(pinterestBoardRef('https://www.pinterest.com/creator/_saved/'), null)
    assert.equal(pinterestPinId('https://www.pinterest.com/'), null)

    // Reject lookalike domains and leave pinimg CDN streams as direct/HLS media.
    assert.equal(isPinterestUrl('https://notpinterest.com/pin/664281013778109217/'), false)
    assert.equal(isPinterestUrl('https://pinterest.com.evil.com/pin/664281013778109217/'), false)
    assert.equal(isPinterestUrl('https://v1.pinimg.com/videos/mc/720p/12/83/f0/sample.mp4'), false)

    assert.equal(isYtdlpUrl(standard), true)
    assert.equal(isYtdlpUrl(shortLink), true)
    assert.equal(isYtdlpUrl(saPin), true)
    assert.equal(isYtdlpUrl('https://v1.pinimg.com/videos/mc/720p/12/83/f0/sample.mp4'), false)
  })

  test('resolves pin.it redirects manually without requesting /sent/ HTML and blocks unsafe redirects', async () => {
    clearPinterestShortUrlCache()
    const seen = []
    const mockFetch = async url => {
      seen.push(String(url))
      if (url === 'https://pin.it/AbCd123') {
        return new Response(null, {
          status: 308,
          headers: { location: 'https://api.pinterest.com/url_shortener/AbCd123/redirect/' },
        })
      }
      if (url === 'https://api.pinterest.com/url_shortener/AbCd123/redirect/') {
        return new Response(null, {
          status: 302,
          headers: {
            location:
              'https://www.pinterest.com/pin/664281013778109217/sent/?invite_code=test&sfo=1',
          },
        })
      }
      throw new Error(`Unexpected fetch to ${url}`)
    }

    const first = await resolvePinterestUrl('https://pin.it/AbCd123?utm=1', undefined, mockFetch)
    assert.equal(first, 'https://www.pinterest.com/pin/664281013778109217/')
    assert.deepEqual(seen, [
      'https://pin.it/AbCd123',
      'https://api.pinterest.com/url_shortener/AbCd123/redirect/',
    ])

    // Second call uses the short-link cache with zero network traffic.
    const second = await resolvePinterestUrl('https://pin.it/AbCd123', undefined, async () => {
      throw new Error('should use cache')
    })
    assert.equal(second, first)

    // Reject expired short links redirecting to Pinterest homepage.
    await assert.rejects(
      resolvePinterestUrl(
        'https://pin.it/Expired1',
        undefined,
        async () =>
          new Response(null, { status: 302, headers: { location: 'https://www.pinterest.com/' } }),
      ),
      new RegExp(PINTEREST_INVALID_URL_CODE),
    )

    // Reject redirects to non-Pinterest hosts (SSRF protection).
    await assert.rejects(
      resolvePinterestUrl(
        'https://pin.it/EvilHop',
        undefined,
        async () =>
          new Response(null, {
            status: 302,
            headers: { location: 'http://127.0.0.1:8080/pin/123/' },
          }),
      ),
      new RegExp(PINTEREST_INVALID_URL_CODE),
    )

    // Reject non-media Pinterest pages before spawning yt-dlp.
    await assert.rejects(
      resolvePinterestUrl('https://www.pinterest.com/'),
      new RegExp(PINTEREST_INVALID_URL_CODE),
    )
    await assert.rejects(
      resolvePinterestUrl('https://www.pinterest.com/search/pins/?q=origami'),
      new RegExp(PINTEREST_INVALID_URL_CODE),
    )
  })

  test('selects Chromium-playable Pinterest preview streams for split-HLS and HEVC pins', () => {
    const splitHlsWithV720 = {
      duration: 7.967,
      formats: [
        {
          format_id: 'V_HLSV4-audio1-1',
          url: 'https://v1.pinimg.com/videos/iht/hls/a_audio.m3u8',
          ext: 'mp4',
          protocol: 'm3u8_native',
          vcodec: 'none',
        },
        {
          format_id: 'V_HLSV4-1014',
          url: 'https://v1.pinimg.com/videos/iht/hls/a_720w.m3u8',
          ext: 'mp4',
          protocol: 'm3u8_native',
          width: 720,
          height: 1280,
          vcodec: 'avc1.64001F',
          acodec: 'none',
        },
        {
          format_id: 'V_720P',
          url: 'https://v1.pinimg.com/videos/iht/720p/a.mp4',
          ext: 'mp4',
          protocol: 'https',
          width: 1080,
          height: 1920,
        },
      ],
    }
    assert.deepEqual(selectPinterestPreviewStreams(splitHlsWithV720), {
      videoUrl: 'https://v1.pinimg.com/videos/iht/720p/a.mp4',
      streamType: 'progressive',
      duration: 7.967,
    })

    const hevcAndMuxedHls = {
      duration: 21,
      formats: [
        {
          format_id: 'V_HEVC_MP4_T5_V2',
          url: 'https://v1.pinimg.com/videos/mc/hevcMp4V2/clip_t5.mp4',
          ext: 'mp4',
          protocol: 'https',
          width: 720,
          height: 1280,
        },
        {
          format_id: 'V_HLSV4-781',
          url: 'https://v1.pinimg.com/videos/mc/hls/clip_360w.m3u8',
          ext: 'mp4',
          protocol: 'm3u8_native',
          width: 360,
          height: 640,
          vcodec: 'avc1.4d4020',
          acodec: 'mp4a.40.2',
        },
        {
          format_id: 'V_HLSV4-2460',
          url: 'https://v1.pinimg.com/videos/mc/hls/clip_720w.m3u8',
          ext: 'mp4',
          protocol: 'm3u8_native',
          width: 720,
          height: 1280,
          vcodec: 'avc1.64001f',
          acodec: 'mp4a.40.2',
        },
      ],
    }
    assert.deepEqual(selectPinterestPreviewStreams(hevcAndMuxedHls), {
      videoUrl: 'https://v1.pinimg.com/videos/mc/hls/clip_360w.m3u8',
      streamType: 'hls',
      duration: 21,
    })

    assert.throws(
      () => selectPinterestPreviewStreams({ formats: [] }),
      new RegExp(PINTEREST_NO_MEDIA_CODE),
    )
  })

  test('preserves Pinterest V_720P and HLS audio formats in analyzeWithYtdlp and classifies Pinterest errors', async () => {
    const ytdlpServicePath = require.resolve('../Back-End/electron/engines/ytdlpService.ts')
    delete require.cache[ytdlpServicePath]

    const prevLoad = Module._load
    let mockExtract = async () => ''
    Module._load = function (request, parent, ...rest) {
      if (request === 'electron-log') return { info() {}, warn() {}, error() {} }
      if (request === 'node:fs') return { ...fs, existsSync: () => true }
      if (request === '../paths')
        return { getBinaryPath: () => 'yt-dlp', getBinDirectory: () => '.' }
      if (request === './engineManager') {
        return {
          ensureEnginesReady: async () => {},
          engineReceipts: {
            inspect: async () => ({ available: true, version: '2026.11.23', message: 'ok' }),
          },
          downloadEngine: async () => {},
          promoteEngine: async () => {},
          verifyEngine: async () => ({ available: true, version: '2026.11.23', message: 'ok' }),
        }
      }
      if (request === '../services/analysisService') {
        const real = prevLoad.call(this, request, parent, ...rest)
        return { ...real, extractAnalysis: (...args) => mockExtract(...args) }
      }
      return prevLoad.call(this, request, parent, ...rest)
    }

    try {
      const { analyzeWithYtdlp } = require(ytdlpServicePath)

      mockExtract = async () =>
        JSON.stringify({
          id: '2885187256207927',
          title: 'Pinterest Clip',
          duration: 8,
          thumbnail: 'https://i.pinimg.com/originals/test.jpg',
          formats: [
            {
              format_id: 'sb0',
              ext: 'mhtml',
              vcodec: 'none',
              acodec: 'none',
              video_ext: 'none',
              audio_ext: 'none',
            },
            {
              format_id: 'V_HLSV4-audio1-1',
              ext: 'mp4',
              protocol: 'm3u8_native',
              vcodec: 'none',
              video_ext: 'none',
              audio_ext: 'mp4',
              url: 'https://v1.pinimg.com/videos/iht/hls/audio.m3u8',
            },
            {
              format_id: 'V_720P',
              ext: 'mp4',
              protocol: 'https',
              width: 1080,
              height: 1920,
              video_ext: 'mp4',
              audio_ext: 'none',
              url: 'https://v1.pinimg.com/videos/iht/720p/video.mp4',
            },
          ],
        })

      const analyzed = await analyzeWithYtdlp('https://www.pinterest.com/pin/2885187256207927/')
      assert.equal(analyzed.kind, 'ytdlp')
      assert.equal(analyzed.title, 'Pinterest Clip')
      assert.deepEqual(
        analyzed.formats.map(f => f.formatId),
        ['V_720P', 'V_HLSV4-audio1-1'],
      )
      assert.equal(analyzed.formats[0].height, 1920)
      assert.equal(analyzed.formats[1].resolution, 'audio only')

      mockExtract = async () => {
        throw new Error(
          'ERROR: [Pinterest] 424605071146444013: No video formats found!; please report this issue',
        )
      }
      await assert.rejects(
        analyzeWithYtdlp('https://www.pinterest.com/pin/424605071146444013/'),
        new RegExp(PINTEREST_NO_MEDIA_CODE),
      )

      mockExtract = async () => {
        throw new Error(
          'ERROR: [Pinterest] 999: Unable to download JSON metadata: HTTP Error 404: Not Found',
        )
      }
      await assert.rejects(
        analyzeWithYtdlp('https://www.pinterest.com/pin/999/'),
        new RegExp(PINTEREST_UNAVAILABLE_CODE),
      )
    } finally {
      Module._load = prevLoad
      delete require.cache[ytdlpServicePath]
    }
  })

  test('maps Pinterest errors to Arabic and English messages without misclassifying them as YouTube', () => {
    assert.equal(
      classifyPinterestError('ERROR: [Pinterest] 123: No video formats found!'),
      PINTEREST_NO_MEDIA_CODE,
    )
    assert.equal(
      classifyPinterestError('ERROR: [Pinterest] 123: HTTP Error 404: Not Found'),
      PINTEREST_UNAVAILABLE_CODE,
    )
    assert.equal(classifyPinterestError('Connection timed out'), PINTEREST_NETWORK_ERROR_CODE)

    for (const lang of ['en', 'ar']) {
      const msg = translations[lang]
      assert.equal(pinterestErrorMessage(PINTEREST_NO_MEDIA_CODE, msg), msg.pinterest_no_media)
      assert.equal(
        normalizeIpcError(
          new Error(
            `Error invoking remote method 'cortexdl:analyze-url': Error: ${PINTEREST_NO_MEDIA_CODE}`,
          ),
          msg.analyze_failed,
          msg,
        ),
        msg.pinterest_no_media,
      )
      assert.equal(
        normalizeIpcError(new Error(PINTEREST_UNAVAILABLE_CODE), msg.analyze_failed, msg),
        msg.pinterest_unavailable,
      )
      assert.equal(
        normalizeIpcError(new Error(PINTEREST_INVALID_URL_CODE), msg.analyze_failed, msg),
        msg.pinterest_invalid_url,
      )
      assert.equal(
        normalizeIpcError(new Error(PINTEREST_NETWORK_ERROR_CODE), msg.analyze_failed, msg),
        msg.pinterest_network_error,
      )
      assert.equal(msg.subtitles.studio.errors[PINTEREST_NO_MEDIA_CODE], msg.pinterest_no_media)
    }
  })

  test('exposes Pinterest quick-access icon via QuickAccessBar and whitelists pinimg.com CORS', () => {
    const addTab = fs.readFileSync(
      path.join(__dirname, '../Front-End/src/components/AddDownloadTab.tsx'),
      'utf8',
    )
    assert.match(addTab, /<QuickAccessBar\s+onOpenExternal=\{onOpenExternal\}\s*\/>/)

    const registry = fs.readFileSync(
      path.join(__dirname, '../Front-End/src/platforms/registry.ts'),
      'utf8',
    )
    assert.match(registry, /pinterest:\s*PinterestIcon/)

    const quickCss = fs.readFileSync(
      path.join(__dirname, '../Front-End/src/platforms/QuickAccessBar.css'),
      'utf8',
    )
    assert.match(quickCss, /\.brand-icon-btn\.pinterest\s*\{/)

    const { isAllowedMediaCorsHost } = require('../Shared/platforms/index.ts')
    assert.equal(isAllowedMediaCorsHost('v1.pinimg.com'), true)
    assert.equal(isAllowedMediaCorsHost('i.pinimg.com'), true)
  })

  test('YoutubeEngine omits --http-chunk-size on Pinterest CMAF/HLS downloads while keeping it for YouTube', () => {
    const enginePath = require.resolve('../Back-End/electron/engines/YoutubeEngine.ts')
    delete require.cache[enginePath]
    const prevLoad = Module._load
    Module._load = function (request, parent, ...rest) {
      if (request === 'electron-log') return { info() {}, warn() {}, error() {} }
      if (request === '../paths')
        return { getBinaryPath: name => `C:\\bin\\${name}.exe`, getBinDirectory: () => 'C:\\bin' }
      return prevLoad.call(this, request, parent, ...rest)
    }
    try {
      const { YoutubeEngine } = require(enginePath)
      const engine = new YoutubeEngine()
      const baseTask = {
        id: 'pin-args-test',
        directory: 'C:\\tmp',
        filename: 'out.mp4',
        filePath: 'C:\\tmp\\out.mp4',
        engine: 'ytdlp',
        targetFormat: 'mp4',
        status: 'downloading',
        totalBytes: null,
        downloadedBytes: 0,
        speedBytesPerSec: null,
        errorMessage: null,
        createdAtMs: 1,
        updatedAtMs: 1,
      }
      const runtime = {
        abortController: null,
        child: null,
        lastSpeedSampleAtMs: null,
        lastSpeedSampleBytes: null,
        lastIpcAtMs: 0,
        retries: 0,
      }

      for (const pinterestUrl of [
        'https://www.pinterest.com/pin/2885187256207927/',
        'https://v1.pinimg.com/videos/iht/hls/ec/e1/c5/ece1c59e8cc370b60000396c5952a72d_720w.m3u8',
      ]) {
        const args = engine.buildYtdlpArgs(
          { ...baseTask, url: pinterestUrl },
          'bestVideo',
          { ffmpegDir: 'C:\\bin' },
          runtime,
        )
        assert.equal(args.includes('--http-chunk-size'), false)
        assert.equal(args.includes('--throttled-rate'), false)
        assert.equal(args[args.indexOf('--fragment-retries') + 1], '5')
      }

      const ytArgs = engine.buildYtdlpArgs(
        { ...baseTask, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
        'bestVideo',
        { ffmpegDir: 'C:\\bin' },
        runtime,
      )
      assert.equal(ytArgs.includes('--http-chunk-size'), true)
      assert.equal(ytArgs.includes('--throttled-rate'), true)
    } finally {
      Module._load = prevLoad
      delete require.cache[enginePath]
    }
  })

  Module._load = originalLoad
})
