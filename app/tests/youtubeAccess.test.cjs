const { suite } = require('./register-ts.cjs')

suite('YouTube access', test => {
  const assert = require('node:assert/strict')
  const Module = require('node:module')
  const os = require('node:os')
  const originalLoad = Module._load
  const calls = []
  let fixtureWarnings = ''
  let extract = async () => info(1080)
  function info(height) {
    return JSON.stringify({
      title: 'Fixture',
      formats: [{ format_id: String(height), height, vcodec: 'avc1', acodec: 'none' }],
      automatic_captions: { ar: [{ name: 'Arabic' }] },
    })
  }
  Module._load = function (request, parent, ...rest) {
    if (request.endsWith('/engineManager'))
      return {
        ensureEnginesReady: async () => {},
        engineExecutionFailed() {},
        engineReceipts: {
          inspect: async name => ({
            name,
            available: true,
            version: '2.9.4',
            state: 'cached-ready',
          }),
        },
      }
    if (request === 'electron-log') return { info() {}, warn() {}, error() {} }
    if (request === 'electron') return { app: { isPackaged: false, getPath: () => os.tmpdir() } }
    if (request === './paths' || request === '../paths')
      return { getBinaryPath: () => process.execPath, getBinDirectory: () => os.tmpdir() }
    if (request.endsWith('/analysisService'))
      return {
        ...originalLoad.call(this, request, parent, ...rest),
        extractAnalysis: async (_binary, args, signal, _bytes, _timeout, diagnostics) => {
          signal.throwIfAborted()
          calls.push(args)
          const output = await extract(args)
          diagnostics?.(fixtureWarnings)
          return output
        },
      }
    if (request.endsWith('/thumbnailService'))
      return {
        PREVIEW_FORMAT: 'best',
        TRIM_PREVIEW_FORMAT: 'bestvideo+bestaudio',
        extractPreview: async (_binary, args) => {
          calls.push(args)
          return extract(args)
        },
        extractPreviewStreams: async (_binary, args) => {
          calls.push(args)
          return extract(args)
        },
      }
    if (request.endsWith('/mediaService') && parent.filename.endsWith('YoutubeEngine.ts'))
      return {
        ...originalLoad.call(this, request, parent, ...rest),
        findTaskMediaFile: async () => 'fixture.mp4',
      }
    return originalLoad.call(this, request, parent, ...rest)
  }
  const {
    youtubeErrorCode,
    isYouTubeAuthRequiredError,
    isYouTubeUrl,
  } = require('../Shared/youtubeErrors.ts')
  const {
    analyzeWithYtdlp,
    assertAnalysisAllowed,
    getDirectStreamUrl,
    getTrimPreviewStreams,
  } = require('../Back-End/electron/engines/ytdlpService.ts')
  const { YoutubeEngine } = require('../Back-End/electron/engines/YoutubeEngine.ts')
  const {
    normalizeIpcError,
    youtubeErrorMessage,
  } = require('../Front-End/src/lib/downloadHelpers.ts')
  const { translations } = require('../Front-End/src/translations.ts')

  test('YouTube 429 is never reported as authentication, including generic login advice', () => {
    const subtitle =
      'ERROR: HTTP Error 429: Too Many Requests. Sign in to confirm you are not a bot'
    for (const error of [
      subtitle,
      new Error(subtitle),
      { stderr: subtitle },
      new Error('Failed', { cause: new Error(subtitle) }),
    ]) {
      assert.equal(youtubeErrorCode(error), 'YOUTUBE_RATE_LIMITED')
      assert.equal(isYouTubeAuthRequiredError(error), false)
    }
    assert.equal(
      youtubeErrorCode('HTTP Error 429. Use --cookies-from-browser or --cookies'),
      'YOUTUBE_RATE_LIMITED',
    )
    assert.equal(
      youtubeErrorCode('Sign in to confirm you are not a bot'),
      'YOUTUBE_BOT_VERIFICATION',
    )
    assert.equal(youtubeErrorCode('HTTP Error 403: Forbidden'), null)
  })

  test('YouTube public policy validates exact hostnames', () => {
    assert.equal(isYouTubeUrl('https://www.youtube.com/watch?v=abcdefghijk'), true)
    assert.equal(isYouTubeUrl('https://youtube.com.evil.invalid/watch?v=abcdefghijk'), false)
    assert.equal(isYouTubeUrl('https://example.invalid/?url=youtube.com'), false)
  })

  test('YouTube analysis preserves 1080p when configured cookies would expose only 360p', async () => {
    calls.length = 0
    extract = async args => info(args.includes('--cookies') ? 360 : 1080)
    const result = await analyzeWithYtdlp('https://youtu.be/publicfix01')
    assert.equal(result.formats[0].height, 1080)
    assert.equal(Object.hasOwn(result, 'subtitles'), false)
    assert.equal(Object.hasOwn(result, 'captionDiscovery'), false)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].includes('--cookies'), false)
  })

  test('YouTube first analysis initializes Deno and retains warnings with no client overrides', async () => {
    calls.length = 0
    extract = async () => info(1440)
    const result = await analyzeWithYtdlp('https://youtu.be/runtimefix1')
    assert.equal(result.formats[0].height, 1440)
    assert.equal(calls[0].includes('--js-runtimes'), true)
    assert.equal(calls[0].includes('--no-warnings'), false)
    assert.equal(calls[0].includes('--ignore-config'), true)
    assert.equal(calls[0].includes('--extractor-args'), false)
  })

  test('YouTube classifier requires actual PO token diagnostics and never treats generic cookie advice as authentication', () => {
    for (const [message, code] of [
      [
        'ERROR: Failed to resolve host; use --cookies-from-browser or --cookies',
        'YOUTUBE_NETWORK_ERROR',
      ],
      [
        'WARNING: GVS PO Token not provided; formats require a PO Token',
        'YOUTUBE_PO_TOKEN_REQUIRED',
      ],
      [
        'WARNING: formats have been skipped as they are missing a url',
        'YOUTUBE_FORMATS_RESTRICTED',
      ],
      ['HTTP Error 403', null],
      ['Use --cookies-from-browser or --cookies', null],
    ])
      assert.equal(youtubeErrorCode(message), code)
  })

  test('YouTube analysis reports private content without retrying an account', async () => {
    calls.length = 0
    extract = async () => {
      throw new Error('Sign in to confirm your age')
    }
    await assert.rejects(analyzeWithYtdlp('https://youtu.be/privatefix1'), /YOUTUBE_AUTH_REQUIRED/)
    assert.equal(calls.length, 1)
    assert.ok(!calls[0].includes('--cookies'))
  })

  test('YouTube analysis 429 makes one request and does not switch to cookies', async () => {
    calls.length = 0
    extract = async () => {
      throw new Error('HTTP Error 429: Too Many Requests; use --cookies-from-browser or --cookies')
    }
    await assert.rejects(analyzeWithYtdlp('https://youtu.be/limitedfix1'), /YOUTUBE_RATE_LIMITED/)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].includes('--cookies'), false)
  })

  test('YouTube previews propagate sign-in without account retries', async () => {
    for (const preview of [getDirectStreamUrl, getTrimPreviewStreams]) {
      calls.length = 0
      extract = async () => 'https://fixture.invalid/video'
      await preview('https://youtu.be/previewfix1')
      assert.equal(calls.length, 1)
      calls.length = 0
      extract = async () => {
        throw new Error('LOGIN_REQUIRED')
      }
      await assert.rejects(preview('https://youtu.be/previewfix1'), /YOUTUBE_AUTH_REQUIRED/)
      assert.equal(calls.length, 1)
    }
  })

  test('YouTube public analysis honors pre-canceled requests', async () => {
    calls.length = 0
    const controller = new AbortController()
    controller.abort()
    await assert.rejects(
      analyzeWithYtdlp('https://youtu.be/cancelfix01', controller.signal),
      /abort/i,
    )
    assert.equal(calls.length, 0)
  })

  function task() {
    return {
      id: 'fixture',
      url: 'https://youtu.be/abcdefghijk',
      directory: os.tmpdir(),
      filename: 'fixture.mp4',
      filePath: 'fixture.mp4',
      title: 'Fixture',
      thumbnail: 'https://fixture.invalid/thumb',
      targetFormat: 'mp4',
      status: 'downloading',
      ytdlpFormatId: '1080p',
    }
  }
  function context() {
    return {
      runtime: { abortController: null, child: null, retries: 0 },
      sendUpdate() {},
      saveState() {},
    }
  }

  test('YouTube download keeps selected quality without sending cookies on public success', async () => {
    const engine = new YoutubeEngine(),
      seen = []
    engine.runYtdlpAttempt = async (_task, _context, _runtime, args) => {
      seen.push(args)
      return { exitCode: 0, detectedFinalPath: 'fixture.mp4', stderr: '' }
    }
    assert.equal((await engine.download(task(), context())).kind, 'success')
    assert.equal(seen.length, 1)
    assert.equal(seen[0].includes('--cookies'), false)
    assert.match(seen[0][seen[0].indexOf('-f') + 1], /height<=1080/)
  })

  test('YouTube public media omits generic provider credentials while other providers retain explicit login', () => {
    const engine = new YoutubeEngine(),
      login = { ...task(), username: 'fixture-user', password: 'fixture-password' }
    const publicArgs = engine.buildYtdlpArgs(
      login,
      'bestVideo',
      { ffmpegDir: os.tmpdir() },
      context().runtime,
    )
    assert.equal(publicArgs.includes('--username'), false)
    assert.equal(publicArgs.includes('--password'), false)
    const providerArgs = engine.buildYtdlpArgs(
      { ...login, url: 'https://vimeo.com/123' },
      'bestVideo',
      { ffmpegDir: os.tmpdir() },
      context().runtime,
    )
    assert.equal(providerArgs.includes('--username'), true)
    assert.equal(providerArgs.includes('--password'), true)
    assert.equal(providerArgs.includes('--cookies'), false)
  })

  test('YouTube download fails once for authentication and request throttling', async () => {
    for (const failure of ['LOGIN_REQUIRED', 'HTTP Error 429: Too Many Requests']) {
      const engine = new YoutubeEngine(),
        seen = []
      engine.runYtdlpAttempt = async (_task, _context, _runtime, args) => {
        seen.push(args)
        return { exitCode: 1, detectedFinalPath: null, stderr: failure }
      }
      const result = await engine.download(task(), context())
      assert.deepEqual(result, {
        kind: 'fatal-error',
        message: failure === 'LOGIN_REQUIRED' ? 'YOUTUBE_AUTH_REQUIRED' : 'YOUTUBE_RATE_LIMITED',
      })
      assert.equal(seen.length, 1)
      assert.equal(seen[0].includes('--cookies'), false)
    }
  })

  test('Arabic and English errors distinguish bot verification, request throttling and viewing permission', () => {
    for (const messages of Object.values(translations)) {
      for (const [code, message] of [
        ['YOUTUBE_AUTH_REQUIRED', messages.youtube_auth_required],
        ['YOUTUBE_RATE_LIMITED', messages.youtube_rate_limited],
        ['YOUTUBE_BOT_VERIFICATION', messages.youtube_bot_verification],
      ]) {
        assert.equal(youtubeErrorMessage(code, messages), message)
        assert.equal(
          normalizeIpcError(
            new Error(`Error invoking remote method 'analyze': Error: ${code}`),
            'fallback',
            messages,
          ),
          message,
        )
      }
      assert.equal(
        normalizeIpcError('HTTP Error 429: Too Many Requests', 'fallback', messages),
        messages.youtube_rate_limited,
      )
      assert.equal(normalizeIpcError('', 'fallback', messages), 'fallback')
    }
  })

  test('YouTube bot verification is reported separately, without caption advice or repeated analysis requests', async () => {
    calls.length = 0
    extract = async () => {
      throw new Error("Sign in to confirm you're not a bot. Use --cookies")
    }
    const url = 'https://youtu.be/botfixture1'
    await assert.rejects(analyzeWithYtdlp(url), /YOUTUBE_BOT_VERIFICATION/)
    await assert.rejects(
      analyzeWithYtdlp('https://www.youtube.com/watch?v=botfixture1&si=shared&t=10'),
      /YOUTUBE_BOT_VERIFICATION/,
    )
    assert.throws(
      () => assertAnalysisAllowed('https://www.youtube.com/shorts/botfixture1'),
      /YOUTUBE_BOT_VERIFICATION/,
    )
    await assert.rejects(analyzeWithYtdlp(url), /YOUTUBE_BOT_VERIFICATION/)
    assert.equal(calls.length, 1)
    for (const messages of Object.values(translations)) {
      assert.equal(
        normalizeIpcError(new Error('YOUTUBE_BOT_VERIFICATION'), 'fallback', messages),
        messages.youtube_bot_verification,
      )
      assert.equal(
        normalizeIpcError('DOWNLOAD_RETRY_REQUIRED', 'fallback', messages),
        messages.download_retry_required,
      )
      assert.doesNotMatch(messages.youtube_bot_verification, /Subtitles|ترجمات|ترجمة|cookies/i)
    }
  })

  test('YouTube video engine ignores obsolete subtitle selections even when passed by legacy callers', async () => {
    const engine = new YoutubeEngine(),
      seen = []
    engine.runYtdlpAttempt = async (_task, _context, _runtime, args) => {
      seen.push(args)
      return { exitCode: 0, detectedFinalPath: 'fixture.mp4', stderr: '' }
    }
    assert.deepEqual(
      await engine.download(
        { ...task(), subtitleLanguage: 'ar', subtitleIsAutomatic: true },
        context(),
      ),
      { kind: 'success', candidate: 'fixture.mp4' },
    )
    assert.equal(seen.length, 1)
    for (const flag of [
      '--write-auto-subs',
      '--write-subs',
      '--sub-langs',
      '--embed-subs',
      '--cookies',
    ])
      assert.equal(seen[0].includes(flag), false)
  })

  test('YouTube media 403 tries public HLS once with the same quality', async () => {
    const engine = new YoutubeEngine(),
      seen = []
    engine.runYtdlpAttempt = async (_task, _context, _runtime, args) => {
      seen.push(args)
      return seen.length === 1
        ? {
            exitCode: 1,
            detectedFinalPath: null,
            stderr: 'unable to download video data: HTTP Error 403: Forbidden',
          }
        : { exitCode: 0, detectedFinalPath: 'fixture.mp4', stderr: '' }
    }
    assert.equal((await engine.download(task(), context())).kind, 'success')
    assert.equal(seen.length, 2)
    const selector = seen[1][seen[1].indexOf('-f') + 1]
    assert.equal(
      selector,
      'bestvideo[protocol^=m3u8][height<=1080]+bestaudio[protocol^=m3u8]/best[protocol^=m3u8][height<=1080]',
    )
    assert.equal(seen[1].includes('--cookies'), false)
  })

  test('YouTube and Kick long/live trimming defaults to low-CPU fast copy and supports exact capped-thread mode & format preferences', async () => {
    const engine = new YoutubeEngine(),
      seen = []
    engine.runYtdlpAttempt = async (_task, _context, _runtime, args) => {
      seen.push(args)
      return { exitCode: 0, detectedFinalPath: 'fixture.mp4', stderr: '' }
    }
    const vodFastRes = await engine.download(
      { ...task(), startTime: '03:15:00', endTime: '03:16:30' },
      context(),
    )
    assert.deepEqual(vodFastRes, {
      kind: 'success',
      candidate: 'fixture.mp4',
      sectionTrimmed: true,
    })
    assert.equal(seen[0][seen[0].indexOf('--download-sections') + 1], '*11700-11790')
    assert.equal(seen[0].includes('--force-keyframes-at-cuts'), false)
    assert.equal(seen[0].includes('--continue'), false)
    assert.equal(seen[0][seen[0].indexOf('--merge-output-format') + 1], 'mkv')
    assert.equal(seen[0].includes('ffmpeg_i2:-ss 11688 -t 102'), true)
    assert.equal(seen[0].includes('ffmpeg_o:-copyts'), true)

    const vodExactRes = await engine.download(
      { ...task(), startTime: '03:15:00', endTime: '03:16:30', trimMode: 'exact' },
      context(),
    )
    assert.deepEqual(vodExactRes, {
      kind: 'success',
      candidate: 'fixture.mp4',
      sectionTrimmed: true,
    })
    assert.equal(seen[1][seen[1].indexOf('--download-sections') + 1], '*11700-11790')
    assert.equal(seen[1].includes('--force-keyframes-at-cuts'), true)
    assert.match(seen[1][seen[1].indexOf('--downloader-args') + 1], /-threads \d+.*libx264.*aac/)

    const webmExactRes = await engine.download(
      {
        ...task(),
        targetFormat: 'webm',
        startTime: '00:01:00',
        endTime: '00:02:00',
        trimMode: 'exact',
      },
      context(),
    )
    assert.deepEqual(webmExactRes, {
      kind: 'success',
      candidate: 'fixture.mp4',
      sectionTrimmed: true,
    })
    assert.equal(seen[2][seen[2].indexOf('-S') + 1], 'res,fps,vcodec:vp9,acodec:opus')
    assert.equal(seen[2][seen[2].indexOf('--merge-output-format') + 1], 'mkv')
    assert.match(
      seen[2][seen[2].indexOf('--downloader-args') + 1],
      /-threads \d+.*libvpx-vp9.*libopus/,
    )

    await engine.download({ ...task(), targetFormat: 'mov' }, context())
    assert.equal(seen[3][seen[3].indexOf('-S') + 1], 'res,fps,vcodec:h264,acodec:aac')
    assert.equal(seen[3][seen[3].indexOf('--merge-output-format') + 1], 'mkv')

    await engine.download(
      {
        ...task(),
        targetFormat: 'avi',
        startTime: '00:00:10',
        endTime: '00:00:25',
        trimMode: 'exact',
      },
      context(),
    )
    assert.equal(seen[4][seen[4].indexOf('-S') + 1], 'res,fps,vcodec:h264')
    assert.match(
      seen[4][seen[4].indexOf('--downloader-args') + 1],
      /-threads \d+.*libx264.*libmp3lame/,
    )

    const kickLiveRes = await engine.download(
      {
        ...task(),
        url: 'https://kick.com/xqc',
        isLive: true,
        startTime: '00:00:00',
        endTime: '00:02:00',
        trimMode: 'exact',
      },
      context(),
    )
    assert.deepEqual(kickLiveRes, {
      kind: 'success',
      candidate: 'fixture.mp4',
      sectionTrimmed: true,
    })
    assert.equal(seen[5][seen[5].indexOf('--download-sections') + 1], '*0-120')
    assert.equal(seen[5].includes('--force-keyframes-at-cuts'), false)
  })

  test('AVI mediaOutputArgs adds h264_mp4toannexb bitstream filter when stream-copying H.264 video', () => {
    const { mediaOutputArgs } = require('../Back-End/electron/services/mediaService.ts')
    const h264AacProbe = {
      format: { format_name: 'matroska,webm' },
      streams: [
        { codec_type: 'video', codec_name: 'h264' },
        { codec_type: 'audio', codec_name: 'aac' },
      ],
    }
    const h264Mp3Probe = {
      format: { format_name: 'matroska,webm' },
      streams: [
        { codec_type: 'video', codec_name: 'h264' },
        { codec_type: 'audio', codec_name: 'mp3' },
      ],
    }
    const vp9OpusProbe = {
      format: { format_name: 'matroska,webm' },
      streams: [
        { codec_type: 'video', codec_name: 'vp9' },
        { codec_type: 'audio', codec_name: 'opus' },
      ],
    }

    const audioEncodeArgs = mediaOutputArgs('avi', 'out.avi', h264AacProbe, false)
    assert.equal(audioEncodeArgs[audioEncodeArgs.indexOf('-c:v') + 1], 'copy')
    assert.equal(audioEncodeArgs[audioEncodeArgs.indexOf('-bsf:v') + 1], 'h264_mp4toannexb')

    const remuxArgs = mediaOutputArgs('avi', 'out.avi', h264Mp3Probe, false)
    assert.equal(remuxArgs[remuxArgs.indexOf('-c') + 1], 'copy')
    assert.equal(remuxArgs[remuxArgs.indexOf('-bsf:v') + 1], 'h264_mp4toannexb')

    const vp9Args = mediaOutputArgs('avi', 'out.avi', vp9OpusProbe, false)
    assert.equal(vp9Args.includes('-bsf:v'), false)
  })

  test('YouTube HLS fallback is bounded and honors cancellation', async () => {
    for (const mode of ['media', 'cancel']) {
      const engine = new YoutubeEngine(),
        seen = [],
        ctx = context()
      engine.runYtdlpAttempt = async (_task, _context, runtime, args) => {
        seen.push(args)
        if (mode === 'cancel') runtime.abortController.abort()
        return {
          exitCode: 1,
          detectedFinalPath: null,
          stderr: 'unable to download video data: HTTP Error 403: Forbidden',
        }
      }
      if (mode === 'cancel') await assert.rejects(engine.download(task(), ctx), /abort/i)
      else assert.equal((await engine.download(task(), ctx)).kind, 'fatal-error')
      assert.equal(seen.length, mode === 'media' ? 2 : 1)
    }
  })
})

suite('Analysis errors', test => {
  const assert = require('node:assert/strict'),
    fs = require('node:fs/promises'),
    path = require('node:path'),
    os = require('node:os')
  const { spawn } = require('node:child_process')
  test(
    'analysis failure shows a localized bot-verification alert without legacy caption controls or empty batch button',
    { timeout: 35000 },
    async () => {
      const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-analysis-failure-'))
      try {
        require('esbuild').buildSync({
          entryPoints: [path.join(__dirname, 'fixtures/youtubeAnalysisFailure.jsx')],
          bundle: true,
          outfile: path.join(directory, 'renderer.js'),
          define: {
            'process.env.NODE_ENV': '"production"',
            __APP_VERSION__: '"2.2.0"',
            __BUILD_SHA__: '"fixture"',
          },
        })
        await fs.writeFile(
          path.join(directory, 'index.html'),
          '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="renderer.css"><style>body{margin:0;padding:20px;background:#0d1829;color:#e4edf8;font-family:Arial}*{box-sizing:border-box}</style></head><body><div id="root"></div><script src="renderer.js"></script></body></html>',
        )
        await fs.writeFile(
          path.join(directory, 'electron.cjs'),
          `
        const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
        app.disableHardwareAcceleration();app.setPath('userData',path.join(__dirname,'profile'));
        const delay=ms=>new Promise(r=>setTimeout(r,ms));
        app.whenReady().then(async()=>{
          const win=new BrowserWindow({show:false,width:830,height:760,useContentSize:true,webPreferences:{offscreen:true,backgroundThrottling:false}}),js=async s=>{try{return await win.webContents.executeJavaScript(s)}catch(e){throw Error(s+': '+e.message)}};
          win.webContents.on('console-message', (_event, ...args) => console.log(...args));
          const wait=async s=>{for(let n=0;n<60;n++){if(await js(s))return;await delay(50)}throw Error('UI did not settle: '+s)};
          const capture=async name=>{if(process.env.CORTEX_ANALYSIS_FAILURE_CAPTURE){await delay(180);fs.writeFileSync(path.join(process.env.CORTEX_ANALYSIS_FAILURE_CAPTURE,name+'.png'),(await win.webContents.capturePage()).toPNG())}};
          await win.loadFile(path.join(__dirname,'index.html'));await wait('!!document.querySelector(".hero-input-wrapper button:last-child")');
          const analyze='document.querySelector(".hero-input-wrapper button:last-child").click()';
          await js(analyze);await wait('!!document.querySelector(".global-error-banner")');
          assert.match(await js('document.querySelector(".global-error-banner").textContent'),/bot verification/);
          assert.equal(await js('document.querySelector(".global-error-banner").getAttribute("role")'),'alert');
          assert.equal(await js('!!document.querySelector(".download-main-btn-large")'),false);
          assert.equal(await js('!!document.querySelector(".youtube-status,.subtitle-language-control")'),false);
          assert.doesNotMatch(await js('document.body.innerText'),/select a local file in Subtitles|Subtitles off|Captions available|cookies/);
          await capture('analysis-failure-en');
          await js('window.fixture.language("ar")');await js(analyze);await wait('document.querySelector(".global-error-banner")?.getAttribute("dir")==="rtl"');
          assert.match(await js('document.querySelector(".global-error-banner").textContent'),/رفض YouTube/);
          await capture('analysis-failure-ar');
          await js('window.fixture.batch()');await wait('!!document.querySelector(".download-main-btn-large")');
          assert.equal(await js('document.querySelector(".download-main-btn-large").disabled'),false,'Nonempty batch should remain usable');
          win.destroy();app.quit();
        }).catch(e=>{console.error(e);app.exit(1)});
      `,
        )
        const env = { ...process.env }
        delete env.ELECTRON_RUN_AS_NODE
        const result = await new Promise((resolve, reject) => {
          const child = spawn(require('electron'), [path.join(directory, 'electron.cjs')], {
            windowsHide: true,
            env,
            stdio: ['ignore', 'pipe', 'pipe'],
          })
          let output = ''
          child.stdout.on('data', c => {
            output += c
          })
          child.stderr.on('data', c => {
            output += c
          })
          const timer = setTimeout(() => {
            child.kill()
            reject(new Error('Analysis failure UI timed out: ' + output))
          }, 30000)
          child.once('error', error => {
            clearTimeout(timer)
            reject(error)
          })
          child.once('close', code => {
            clearTimeout(timer)
            resolve({ code, output })
          })
        })
        assert.equal(result.code, 0, result.output)
      } finally {
        if (
          path.dirname(directory) === path.resolve(os.tmpdir()) &&
          path.basename(directory).startsWith('cortex-analysis-failure-')
        )
          await fs.rm(directory, { recursive: true, force: true })
      }
    },
  )
})
