const { suite } = require('./register-ts.cjs')

suite('Smart Subtitles 2.0', test => {
  const assert = require('node:assert/strict')
  const fs = require('node:fs/promises')
  const path = require('node:path')
  const os = require('node:os')
  const http = require('node:http')
  const { spawnSync } = require('node:child_process')
  const electronBinary = require('electron')
  const Module = require('node:module')
  const originalLoad = Module._load
  const mockElectron = {
    app: {
      isPackaged: false,
      getAppPath: () => path.resolve(__dirname, '..'),
      getPath: () => os.tmpdir(),
    },
    ipcMain: { handle() {}, on() {} },
    safeStorage: { isEncryptionAvailable: () => false },
  }
  Module._load = function (request, parent, ...rest) {
    if (request === 'electron-log') return { info() {}, warn() {}, error() {} }
    if (request === 'electron') return mockElectron
    return originalLoad.call(this, request, parent, ...rest)
  }

  const {
    validateSubtitleRequest,
    validateSmartSubtitleRequest,
    validateRetranslateRequest,
  } = require('../Shared/localSubtitles.ts')
  const {
    parseVttOrSrtToCues,
    parseLrcToCues,
    serializeSubtitles,
    serializeLrc,
  } = require('../Shared/subtitleCues.ts')
  const {
    cleanMediaSearchTitle,
    normalizeSubtitleLanguageCode,
    detectScriptLanguage,
    fetchSyncedLyrics,
    translateCuesFast,
    extractEmbeddedSubtitles,
  } = require('../Back-End/electron/subtitles/instantEngine.ts')
  const { validateIpcArguments } = require('../Back-End/electron/ipcSecurity.ts')
  const { SubtitleProcesses } = require('../Back-End/electron/subtitles/process.ts')
  const { SubtitleAssets } = require('../Back-End/electron/subtitles/assets.ts')
  const { LocalSubtitleService } = require('../Back-End/electron/subtitles/service.ts')
  const { probeMediaFile } = require('../Back-End/electron/services/mediaService.ts')
  const { getBinaryPath } = require('../Back-End/electron/paths.ts')

  async function withServer(handler, run) {
    const srv = http.createServer(handler)
    await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve))
    try {
      await run(`http://127.0.0.1:${srv.address().port}`)
    } finally {
      srv.closeAllConnections()
      await new Promise(resolve => srv.close(resolve))
    }
  }

  test('smart, retranslate, and IPC validators enforce strict schemas while keeping local schema intact', () => {
    // Local schema still rejects cloud translationModel, accepts lite/mini models and optional fastTranslate boolean.
    for (const speechModel of ['mini', 'lite', 'fast', 'accurate']) {
      assert.doesNotThrow(() =>
        validateSubtitleRequest({
          source: 'C:/video.mp4',
          sourceLanguage: 'auto',
          targetLanguage: 'ar',
          speechModel,
          translationModel: 'standard',
          fastTranslate: true,
        }),
      )
      assert.doesNotThrow(() =>
        validateIpcArguments('cortexdl:subtitles:install', [speechModel, null, 'cpu']),
      )
    }
    assert.throws(
      () =>
        validateSubtitleRequest({
          source: 'C:/video.mp4',
          sourceLanguage: 'auto',
          targetLanguage: 'ar',
          speechModel: 'fast',
          translationModel: 'cloud',
        }),
      /Invalid/,
    )

    // Smart request validation.
    assert.doesNotThrow(() =>
      validateSmartSubtitleRequest({
        source: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        sourceLanguage: 'auto',
        targetLanguage: 'ar',
        recognitionMode: 'music',
        songQuery: 'Rick Astley - Never Gonna Give You Up',
        sourcePreference: 'lyrics',
      }),
    )
    assert.throws(
      () =>
        validateSmartSubtitleRequest({
          source: 'https://example.com',
          sourceLanguage: 'auto',
          targetLanguage: 'ar',
          sourcePreference: 'magic',
        }),
      /Invalid/,
    )
    assert.throws(
      () =>
        validateSmartSubtitleRequest({
          source: 'https://example.com',
          sourceLanguage: 'auto',
          targetLanguage: 'ar',
          songQuery: 'a'.repeat(201),
        }),
      /Invalid/,
    )

    // Retranslate validation.
    assert.doesNotThrow(() =>
      validateRetranslateRequest({
        id: 'session-123',
        targetLanguage: 'fr',
        mode: 'fast',
      }),
    )
    assert.throws(
      () =>
        validateRetranslateRequest({
          id: '../bad',
          targetLanguage: 'fr',
          mode: 'fast',
        }),
      /Invalid/,
    )

    // IPC boundary validation for new and extended channels.
    assert.doesNotThrow(() =>
      validateIpcArguments('cortexdl:subtitles:start-smart', [
        { source: 'C:/song.mp3', sourceLanguage: 'auto', targetLanguage: 'ar' },
      ]),
    )
    assert.doesNotThrow(() =>
      validateIpcArguments('cortexdl:subtitles:retranslate', [
        { id: 'doc-1', targetLanguage: 'es', mode: 'fast' },
      ]),
    )
    assert.doesNotThrow(() =>
      validateIpcArguments('cortexdl:subtitles:export', ['doc-1', [], 'lrc', true]),
    )
    assert.throws(
      () => validateIpcArguments('cortexdl:subtitles:export', ['doc-1', [], 'ass', false]),
      /Invalid subtitle export/,
    )
    assert.doesNotThrow(() =>
      validateIpcArguments('cortexdl:subtitles:embed', ['doc-1', [], 'mp4', true]),
    )
    assert.throws(
      () => validateIpcArguments('cortexdl:subtitles:embed', ['doc-1', [], 'avi', false]),
      /Invalid subtitle embedding/,
    )
    assert.doesNotThrow(() => validateIpcArguments('cortexdl:open-file', ['C:/Lyrics/song.lrc']))
  })

  test('parseVttOrSrtToCues deduplicates YouTube rolling auto-captions and strips karaoke tags', () => {
    const rollingVtt = `WEBVTT
Kind: captions
Language: en

NOTE auto-generated captions

00:00:00.500 --> 00:00:02.400 align:start position:0%
Hello <00:00:01.000><c>world</c> &amp; friends

00:00:02.400 --> 00:00:02.410
Hello world &amp; friends

00:00:02.410 --> 00:00:05.000
Hello world &amp; friends
We&#39;re testing instant captions

00:00:05.000 --> 00:00:05.010
We&#39;re testing instant captions

00:00:05.010 --> 00:00:07.800
We&#39;re testing instant captions
Zero downloads required!
`
    const parsed = parseVttOrSrtToCues(rollingVtt, 10)
    assert.equal(parsed.cues.length, 3)
    assert.deepEqual(
      parsed.cues.map(c => c.text),
      ['Hello world & friends', "We're testing instant captions", 'Zero downloads required!'],
    )
    assert.ok(parsed.cues[0].end <= parsed.cues[1].start)
    assert.ok(parsed.cues[1].end <= parsed.cues[2].start)
    assert.equal(parsed.duration, 10)
  })

  test('parseLrcToCues and serializeLrc handle multi-timestamp lines, offset, blank breaks, and bilingual mode', () => {
    const lrc = `[ar:Linkin Park]
[ti:Numb]
[offset:0]
[00:10.00][01:00.00]I'm tired of being what you want me to be
[00:14.50]Feeling so faithless
[00:18.00]
[00:25.250]Lost under the surface
`
    const parsed = parseLrcToCues(lrc, 90)
    assert.equal(parsed.cues.length, 4)
    assert.equal(parsed.cues[0].start, 10)
    assert.equal(parsed.cues[1].end, 18) // bounded by blank instrumental line [00:18.00]
    assert.equal(parsed.cues[2].start, 25.25)
    assert.equal(parsed.cues[3].start, 60) // repeated chorus timestamp expanded chronologically!

    const translatedCues = parsed.cues.map((c, idx) => ({
      ...c,
      text: idx === 0 || idx === 3 ? 'سئمت من أن أكون ما تريد' : c.text,
    }))
    const dualLrc = serializeLrc(translatedCues, parsed.duration, { bilingual: true })
    assert.match(
      dualLrc,
      /\[00:10\.00\]I'm tired of being what you want me to be\n\[00:10\.00\]سئمت من أن أكون ما تريد/,
    )
    const dualSrt = serializeSubtitles(translatedCues, parsed.duration, 'srt', { bilingual: true })
    assert.match(dualSrt, /سئمت من أن أكون ما تريد\nI'm tired of being what you want me to be/)
    const plainSrt = serializeSubtitles(translatedCues, parsed.duration, 'srt')
    assert.doesNotMatch(plainSrt, /I'm tired of being what you want me to be/)
  })

  test('cleanMediaSearchTitle, normalizeSubtitleLanguageCode, and detectScriptLanguage work accurately', () => {
    const cleaned = cleanMediaSearchTitle('Linkin_Park_—_Numb_(Official Music Video)_[4K].mp4')
    assert.equal(cleaned.artist, 'Linkin Park')
    assert.equal(cleaned.title, 'Numb')

    assert.equal(normalizeSubtitleLanguageCode('en-orig'), 'en')
    assert.equal(normalizeSubtitleLanguageCode('ara'), 'ar')
    assert.equal(normalizeSubtitleLanguageCode('zh-Hans'), 'zh')
    assert.equal(normalizeSubtitleLanguageCode('und'), '')

    const makeCue = text => [{ id: 1, start: 0, end: 2, text, original: text, review: false }]
    assert.equal(detectScriptLanguage(makeCue('مرحبا بكم في عالم الموسيقى')), 'ar')
    assert.equal(detectScriptLanguage(makeCue('こんにちは世界ありがとう')), 'ja')
    assert.equal(detectScriptLanguage(makeCue('안녕하세요 반갑습니다')), 'ko')
    assert.equal(detectScriptLanguage(makeCue('Привіт друже як справи сьогодні')), 'uk')
  })

  test('fetchSyncedLyrics selects the duration-matched synced lyrics candidate via mock LRCLIB server', async () => {
    await withServer(
      (req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1')
        if (u.pathname === '/api/get') {
          res.writeHead(404)
          res.end('Not found')
          return
        }
        if (u.pathname === '/api/search') {
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(
            JSON.stringify([
              {
                id: 1,
                artistName: 'Linkin Park',
                trackName: 'Numb (Live Extended)',
                duration: 280,
                instrumental: false,
                syncedLyrics: '[00:05.00]Live intro line\n[00:10.00]Second line',
              },
              {
                id: 2,
                artistName: 'Linkin Park',
                trackName: 'Numb',
                duration: 186,
                instrumental: false,
                syncedLyrics:
                  "[00:10.00]I'm tired of being what you want me to be\n[00:15.00]Feeling so faithless",
              },
            ]),
          )
          return
        }
        res.writeHead(404)
        res.end()
      },
      async baseUrl => {
        const ac = new AbortController()
        const result = await fetchSyncedLyrics(
          { query: 'Linkin Park - Numb (Official Video)', durationSec: 185, baseUrl },
          ac.signal,
        )
        assert.ok(result)
        assert.equal(result.origin, 'lrclib-lyrics')
        assert.equal(result.originDetail, 'Linkin Park — Numb')
        assert.equal(result.cues.length, 2)
        assert.match(result.cues[0].text, /tired of being/)
      },
    )
  })

  test('fetchSyncedLyrics strictly rejects wrong artists, duration mismatches, and generic filenames', async () => {
    let requests = 0
    await withServer(
      (req, res) => {
        requests++
        const u = new URL(req.url, 'http://127.0.0.1')
        if (u.pathname === '/api/get') {
          res.writeHead(404)
          res.end('Not found')
          return
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify([
            {
              id: 10,
              artistName: 'Within Destruction',
              trackName: 'Void',
              duration: 222,
              instrumental: false,
              syncedLyrics: '[00:11.95]With blackened eyes, staring at our fragile creation',
            },
            {
              id: 11,
              artistName: 'Pyrra Sounds',
              trackName: 'Beautiful Damage',
              duration: 274,
              instrumental: false,
              syncedLyrics: '[00:10.00]Wrong song with different duration',
            },
          ]),
        )
      },
      async baseUrl => {
        const ac = new AbortController()
        // 1. Generic filename like watch_5.mp3 must never even query LRCLIB.
        const generic = await fetchSyncedLyrics(
          { query: 'watch_5.mp3', durationSec: 180, baseUrl },
          ac.signal,
        )
        assert.equal(generic, null)
        assert.equal(requests, 0)

        // 2. Underground/AI track VØID — Beautiful Damage (176s) must NOT falsely match Within Destruction — Void (222s) or Pyrra Sounds (274s).
        const wrong = await fetchSyncedLyrics(
          {
            query: 'VØID_—_Beautiful_Damage_Dark_Alternative_Rock.mp4',
            durationSec: 176,
            baseUrl,
          },
          ac.signal,
        )
        assert.equal(wrong, null)
        assert.ok(requests > 0)
      },
    )
  })

  test('narrow viewport review header stacks cleanly without overlapping or crushing stats', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-smart-layout-'))
    const { spawn } = require('node:child_process')
    try {
      const entry = path.join(dir, 'entry.jsx')
      await fs.writeFile(
        entry,
        `
        import React from 'react'
        import { createRoot } from 'react-dom/client'
        import SubtitleStudio from ${JSON.stringify(path.resolve(__dirname, '../Front-End/src/components/Subtitles/SubtitleStudio.tsx'))}
        window.cortexDl = {
          getLocalSubtitleState: async () => ({
            id: 'narrow-1',
            mode: 'smart',
            stage: 'ready',
            progress: 100,
            document: {
              id: 'narrow-1',
              name: 'VØID_—_Beautiful_Damage_Dark_Alternative_Rock',
              localFile: 'C:/Music/sample.mp3',
              duration: 222,
              sourceLanguage: 'en',
              targetLanguage: 'ar',
              origin: 'whisper-ai',
              originDetail: 'Whisper Small Lite',
              cues: [
                { id: 1, start: 1, end: 5, original: 'Hello world line one', text: 'مرحبا بالعالم السطر الأول', review: false },
              ],
            },
          }),
          getLocalSubtitleReadiness: async () => ({
            speech: { accurate: false, fast: false, lite: true, mini: false },
            translation: { standard: false, quality: false },
            ramGB: 16,
          }),
          startLocalSubtitles: async () => 'x',
          startSmartSubtitles: async () => 'x',
          retranslateSubtitles: async () => 'x',
          installSubtitleModels: async () => 'x',
          clearLocalSubtitles: async () => ({ id: '', stage: 'idle', progress: null }),
          cancelLocalSubtitles: async () => {},
          selectSubtitleMedia: async () => null,
          exportLocalSubtitles: async () => null,
          embedLocalSubtitles: async () => null,
        }
        createRoot(document.getElementById('root')).render(<SubtitleStudio />)
      `,
      )
      require('esbuild').buildSync({
        entryPoints: [entry],
        bundle: true,
        outfile: path.join(dir, 'renderer.js'),
        nodePaths: [path.resolve(__dirname, '../node_modules')],
        define: { 'process.env.NODE_ENV': '"production"' },
      })
      await fs.writeFile(
        path.join(dir, 'index.html'),
        '<!doctype html><html><head><link rel="stylesheet" href="renderer.css"></head><body style="margin:0;background:#09101d"><div id="root"></div><script src="renderer.js"></script></body></html>',
      )
      await fs.writeFile(
        path.join(dir, 'electron.cjs'),
        `
        const { app, BrowserWindow } = require('electron'), assert = require('node:assert/strict'), path = require('node:path');
        app.setPath('userData', path.join(__dirname, 'profile'));
        const delay = ms => new Promise(r => setTimeout(r, ms));
        app.whenReady().then(async () => {
          const win = new BrowserWindow({ width: 620, height: 820, show: false, webPreferences: { offscreen: true } });
          const js = s => win.webContents.executeJavaScript(s);
          await win.loadFile(path.join(__dirname, 'index.html'));
          for (let i = 0; i < 60; i++) {
            if (await js('!!document.querySelector(".ss-review-header")')) break;
            await delay(50);
          }
          const metrics = await js(\`(() => {
            const title = document.querySelector('.ss-review-title-block').getBoundingClientRect();
            const actions = document.querySelector('.ss-export').getBoundingClientRect();
            const pill = document.querySelector('.ss-stat-pill').getBoundingClientRect();
            const modeSwitcher = document.querySelector('.ss-mode-grid');
            const sessionCard = document.querySelector('.ss-session');
            return {
              titleWidth: title.width,
              titleBottom: title.bottom,
              actionsTop: actions.top,
              pillHeight: pill.height,
              hasModeSwitcher: !!modeSwitcher,
              hasSessionCard: !!sessionCard,
            };
          })()\`);
          assert.equal(metrics.hasModeSwitcher, false, 'Top Instant Smart switcher must be removed');
          assert.equal(metrics.hasSessionCard, false, 'Session only card must be removed');
          assert.ok(metrics.titleWidth >= 420, 'Title block was squished: ' + JSON.stringify(metrics));
          assert.ok(metrics.actionsTop >= metrics.titleBottom - 1, 'Action buttons overlapped title block: ' + JSON.stringify(metrics));
          assert.ok(metrics.pillHeight < 34, 'Stat pill wrapped vertically: ' + JSON.stringify(metrics));
          win.destroy();
          app.quit();
        }).catch(e => { console.error(e); app.exit(1); });
      `,
      )
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      const result = await new Promise((resolve, reject) => {
        const child = spawn(electronBinary, [path.join(dir, 'electron.cjs')], {
          windowsHide: true,
          env,
          stdio: ['ignore', 'pipe', 'pipe'],
        })
        let output = ''
        child.stdout.on('data', c => (output += c))
        child.stderr.on('data', c => (output += c))
        const timer = setTimeout(() => {
          child.kill()
          reject(new Error('Layout test timed out: ' + output))
        }, 25000)
        child.once('error', err => {
          clearTimeout(timer)
          reject(err)
        })
        child.once('close', code => {
          clearTimeout(timer)
          resolve({ code, output })
        })
      })
      assert.equal(result.code, 0, result.output)
    } finally {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
    }
  })

  test('AudioPlayerView synced lyrics split long cues cleanly and never clip vinyl or overlap visualizer', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-audio-lyrics-layout-'))
    const { spawn } = require('node:child_process')
    try {
      const entry = path.join(dir, 'entry.jsx')
      await fs.writeFile(
        entry,
        `
        import React, { useRef } from 'react'
        import { createRoot } from 'react-dom/client'
        import ${JSON.stringify(path.resolve(__dirname, '../Front-End/src/components/MediaPlayer/MediaPlayer.css'))}
        import { AudioPlayerView } from ${JSON.stringify(path.resolve(__dirname, '../Front-End/src/components/MediaPlayer/AudioPlayerView.tsx'))}
        function Fixture() {
          const audioRef = useRef(null)
          const mediaRef = useRef(null)
          const canvasRef = useRef(null)
          return (
            <div className="media-player-container audio" style={{ width: '100vw', height: '100vh' }}>
              <AudioPlayerView
                sessionId="s1"
                filePath="C:/Music/watch_5.mp3"
                fileUrl=""
                title="watch_5"
                playbackMode="direct"
                streamStartOffset={0}
                isPlaying={false}
                duration={222}
                volume={0.8}
                maxVolume={2}
                isMuted={false}
                playbackSpeed={1}
                showSettings={false}
                showControls={true}
                equalizer={{ enabled: false, preamp: 0, gains: [0,0,0,0,0,0,0,0,0,0], preset: 'flat' }}
                onEqualizerChange={() => {}}
                equalizerDisabled={false}
                abLoop={{ start: null, end: null }}
                onSetLoopA={() => {}}
                onSetLoopB={() => {}}
                onClearLoop={() => {}}
                repeatMode="off"
                onCycleRepeat={() => {}}
                hasPrevTrack={false}
                hasNextTrack={false}
                onPrevTrack={() => {}}
                onNextTrack={() => {}}
                onSkipBy={() => {}}
                onWheelVolume={() => {}}
                onPlaybackError={() => false}
                onRetryTranscode={() => {}}
                onOpenExternal={() => {}}
                osdMessage={null}
                audioRef={audioRef}
                mediaRef={mediaRef}
                canvasRef={canvasRef}
                togglePlay={() => {}}
                onSeek={() => {}}
                onVolumeChange={() => {}}
                toggleMute={() => {}}
                onSpeedChange={() => {}}
                toggleSettings={() => {}}
                onCloseSettings={() => {}}
                onTimeUpdate={() => {}}
                onLoadedMetadata={() => {}}
                onEnded={() => {}}
                onPlay={() => {}}
                onPause={() => {}}
                onClose={() => {}}
                subtitlePreview={{
                  language: 'ar',
                  vtt: '',
                  bilingual: false,
                  cues: [
                    {
                      start: 10,
                      end: 24,
                      original: 'Spending the night on the phone, you got a way to pull me in, quiet smile, wide grin, telling myself to take it slow',
                      text: 'وقضاء الليل على الهاتف، لديك طريقة لجذبي، ابتسامة هادئة، ابتسامة عريضة، أقول لنفسي أن أتعامل مع الأمر ببطء، لكن يمكنك أن تقول أنني لن أقول لا.',
                    },
                  ],
                }}
              />
            </div>
          )
        }
        createRoot(document.getElementById('root')).render(<Fixture />)
      `,
      )
      require('esbuild').buildSync({
        entryPoints: [entry],
        bundle: true,
        outfile: path.join(dir, 'renderer.js'),
        nodePaths: [path.resolve(__dirname, '../node_modules')],
        define: { 'process.env.NODE_ENV': '"production"' },
      })
      await fs.writeFile(
        path.join(dir, 'index.html'),
        '<!doctype html><html><head><link rel="stylesheet" href="renderer.css"></head><body style="margin:0;background:#020617"><div id="root"></div><script src="renderer.js"></script></body></html>',
      )
      await fs.writeFile(
        path.join(dir, 'electron.cjs'),
        `
        const { app, BrowserWindow } = require('electron'), assert = require('node:assert/strict'), path = require('node:path');
        app.setPath('userData', path.join(__dirname, 'profile'));
        const delay = ms => new Promise(r => setTimeout(r, ms));
        app.whenReady().then(async () => {
          const win = new BrowserWindow({ width: 980, height: 660, show: false, webPreferences: { offscreen: true } });
          const js = s => win.webContents.executeJavaScript(s);
          await win.loadFile(path.join(__dirname, 'index.html'));
          for (let i = 0; i < 60; i++) {
            if (await js('!!document.querySelector(".audio-live-lyrics")')) break;
            await delay(50);
          }
          const metrics = await js(\`(() => {
            const vinyl = document.querySelector('.vinyl-record').getBoundingClientRect();
            const lyrics = document.querySelector('.audio-live-lyrics').getBoundingClientRect();
            const viz = document.querySelector('.audio-visualizer-strip').getBoundingClientRect();
            const slots = document.querySelectorAll('.audio-lyric-slot').length;
            const subs = document.querySelectorAll('.audio-lyric-sub').length;
            return {
              vinylTop: vinyl.top,
              lyricsBottom: lyrics.bottom,
              vizTop: viz.top,
              slots,
              subs,
            };
          })()\`);
          assert.ok(metrics.vinylTop >= 56, 'Vinyl record clipped at top: ' + JSON.stringify(metrics));
          assert.ok(metrics.lyricsBottom <= metrics.vizTop + 2, 'Lyrics overlapped visualizer: ' + JSON.stringify(metrics));
          assert.ok(metrics.slots >= 2, 'Long paragraph cue should split into readable phrases: ' + JSON.stringify(metrics));
          assert.equal(metrics.subs, 0, 'Non-bilingual mode must not render secondary blue lines');
          win.destroy();
          app.quit();
        }).catch(e => { console.error(e); app.exit(1); });
      `,
      )
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      const result = await new Promise((resolve, reject) => {
        const child = spawn(electronBinary, [path.join(dir, 'electron.cjs')], {
          windowsHide: true,
          env,
          stdio: ['ignore', 'pipe', 'pipe'],
        })
        let output = ''
        child.stdout.on('data', c => (output += c))
        child.stderr.on('data', c => (output += c))
        const timer = setTimeout(() => {
          child.kill()
          reject(new Error('Audio lyrics layout test timed out: ' + output))
        }, 25000)
        child.once('error', err => {
          clearTimeout(timer)
          reject(err)
        })
        child.once('close', code => {
          clearTimeout(timer)
          resolve({ code, output })
        })
      })
      assert.equal(result.code, 0, result.output)
    } finally {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
    }
  })

  test('audio sidecar discovery finds watch_5.ar.lrc and watch_5.ar.srt outside Downloads and mediaServer converts .lrc to WebVTT', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-audio-sidecar-'))
    const audioFile = path.join(dir, 'watch_5.mp3')
    const lrcFile = path.join(dir, 'watch_5.ar.lrc')
    const srtFile = path.join(dir, 'watch_5.ar.srt')
    const { registerMediaIpcHandlers } = require('../Back-End/electron/ipc/mediaHandlers.ts')
    const { createMediaStreamingServer } = require('../Back-End/electron/mediaServer.ts')
    try {
      await fs.writeFile(audioFile, Buffer.from('ID3fake'))
      await fs.writeFile(
        lrcFile,
        '[00:05.00]مرحبا بكم في الأغنية\n[00:10.50]السطر الثاني المتزامن\n',
      )
      await fs.writeFile(srtFile, '1\n00:00:05,000 --> 00:00:10,000\nمرحبا بكم في الأغنية\n')

      const server = createMediaStreamingServer({
        getDownloads: () => null,
        isQuitting: () => false,
      })
      server.start()
      await server.readyPromise
      try {
        // Capture the registered cortexdl:get-subtitles handler directly.
        const handlers = new Map()
        const electronMod = require('electron')
        const origHandle = electronMod.ipcMain.handle
        electronMod.ipcMain.handle = (ch, fn) => handlers.set(ch, fn)
        try {
          registerMediaIpcHandlers({
            getWin: () => null,
            getMediaPort: () => server.getPort(),
            getMediaToken: () => server.token,
            closeMediaSession: () => {},
            allowExternalSubtitle: (s, p) => server.allowExternalSubtitle(s, p),
            getMediaRequestStats: () => ({}),
            trackMediaProcess: () => () => {},
            isMediaSessionClosed: () => false,
            mediaReadyPromise: server.readyPromise,
          })
        } finally {
          electronMod.ipcMain.handle = origHandle
        }

        const getSubtitles = handlers.get('cortexdl:get-subtitles')
        assert.ok(getSubtitles)
        const session = 'audio-sidecar-session-1'
        const tracks = await getSubtitles({}, audioFile, session)
        assert.equal(tracks.length, 2)
        assert.equal(tracks[0].format, 'lrc')
        assert.equal(tracks[1].format, 'srt')
        assert.equal(tracks[0].language, 'ar')

        // Verify mediaServer serves the discovered .lrc file outside Downloads as valid WebVTT!
        const url =
          `http://127.0.0.1:${server.getPort()}/media?path=${encodeURIComponent(tracks[0].filePath)}` +
          `&subtitle=true&session=${encodeURIComponent(session)}&token=${encodeURIComponent(server.token)}`
        const res = await fetch(url, { headers: { Connection: 'close' } })
        assert.equal(res.status, 200)
        assert.match(res.headers.get('content-type') || '', /text\/vtt/)
        const vtt = await res.text()
        assert.match(vtt, /^WEBVTT/)
        assert.match(vtt, /مرحبا بكم في الأغنية/)
        assert.match(vtt, /السطر الثاني المتزامن/)
      } finally {
        await server.stop()
      }
    } finally {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
    }
  })

  test('translateCuesFast batches, deduplicates choruses, detects language, and falls back safely on line mismatch', async () => {
    let requestCount = 0
    let mismatchMode = false
    await withServer(
      (req, res) => {
        requestCount++
        const u = new URL(req.url, 'http://127.0.0.1')
        const q = u.searchParams.get('q') || ''
        const lines = q.split('\n')
        const out =
          mismatchMode && lines.length > 1
            ? 'MERGED_SINGLE_LINE'
            : lines.map(l => `AR:${l}`).join('\n')
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify([[[out, q, null, null, 1]], null, 'en']))
      },
      async endpointUrl => {
        const cues = [
          { id: 1, start: 0, end: 2, text: 'Chorus line', original: 'Chorus line', review: false },
          { id: 2, start: 2, end: 4, text: 'Verse one', original: 'Verse one', review: false },
          { id: 3, start: 4, end: 6, text: 'Chorus line', original: 'Chorus line', review: false },
          { id: 4, start: 6, end: 8, text: 'Verse two', original: 'Verse two', review: false },
        ]
        const ac = new AbortController()
        const res1 = await translateCuesFast(cues, 'auto', 'ar', ac.signal, undefined, {
          endpointUrl,
        })
        assert.equal(requestCount, 1) // 3 unique lines fit in 1 batch!
        assert.equal(res1.detectedSourceLanguage, 'en')
        assert.deepEqual(
          res1.cues.map(c => c.text),
          ['AR:Chorus line', 'AR:Verse one', 'AR:Chorus line', 'AR:Verse two'],
        )

        // Now force batch mismatch to verify 1:1 per-line alignment fallback.
        requestCount = 0
        mismatchMode = true
        const res2 = await translateCuesFast(cues, 'en', 'ar', ac.signal, undefined, {
          endpointUrl,
        })
        assert.equal(requestCount, 4) // 1 failed batch + 3 individual unique lines
        assert.deepEqual(
          res2.cues.map(c => c.text),
          ['AR:Chorus line', 'AR:Verse one', 'AR:Chorus line', 'AR:Verse two'],
        )
      },
    )
  })

  test('extractEmbeddedSubtitles, MP4 lossless embedDocument, and LRC exportDocument work with real FFmpeg', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-smart-sub-'))
    const ffmpeg = getBinaryPath('ffmpeg')
    try {
      const baseVideo = path.join(dir, 'sample.mp4')
      const gen = spawnSync(
        ffmpeg,
        [
          '-y',
          '-v',
          'error',
          '-f',
          'lavfi',
          '-i',
          'testsrc=duration=2:size=320x240:rate=30',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=440:duration=2',
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          baseVideo,
        ],
        { encoding: 'utf8', windowsHide: true, timeout: 20000 },
      )
      assert.equal(gen.status, 0, gen.stderr)

      const service = new LocalSubtitleService(new SubtitleAssets(path.join(dir, 'models')))
      const cues = [
        {
          id: 1,
          start: 0.1,
          end: 1.6,
          text: 'مرحبا بالعالم',
          original: 'Hello world',
          review: false,
        },
      ]
      service.state = {
        id: 'mp4-fixture',
        mode: 'smart',
        stage: 'ready',
        progress: 100,
        document: {
          id: 'mp4-fixture',
          name: 'sample',
          localFile: baseVideo,
          duration: 2,
          sourceLanguage: 'en',
          targetLanguage: 'ar',
          origin: 'youtube-captions',
          originDetail: 'EN · CC',
          cues,
        },
      }

      // 1. Export bilingual LRC.
      const lrcFile = path.join(dir, 'sample.ar.dual.lrc')
      await service.exportDocument('mp4-fixture', cues, 'lrc', lrcFile, { bilingual: true })
      const lrcDisk = await fs.readFile(lrcFile, 'utf8')
      assert.match(lrcDisk, /\[00:00\.10\]Hello world\n\[00:00\.10\]مرحبا بالعالم/)

      // 2. Embed bilingual captions losslessly into MP4 (mov_text + faststart).
      const mp4Out = path.join(dir, 'sample.subtitled.mp4')
      service.embedDocument('mp4-fixture', cues, mp4Out, { bilingual: true })
      for (let n = 0; service.busy; n++) {
        if (n > 2000) throw new Error('MP4 embedding stalled')
        await new Promise(r => setTimeout(r, 10))
      }
      assert.equal(service.state.stage, 'ready', service.state.error)

      // 3. Extract the embedded subtitle track back instantly via extractEmbeddedSubtitles!
      const ac = new AbortController()
      const probe = await probeMediaFile(mp4Out, undefined, ac.signal)
      assert.ok(probe.streams.some(s => s.codec_type === 'subtitle' && s.tags?.language === 'ara'))
      const processes = new SubtitleProcesses(ac.signal)
      try {
        const extracted = await extractEmbeddedSubtitles(
          mp4Out,
          probe,
          { sourceLanguage: 'auto', targetLanguage: 'ar', tempDir: dir },
          processes,
          ac.signal,
        )
        assert.ok(extracted)
        assert.equal(extracted.origin, 'embedded-track')
        assert.equal(extracted.alreadyTargetLanguage, true)
        assert.match(extracted.cues[0].text, /مرحبا بالعالم/)
      } finally {
        await processes.stop()
      }
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })
})
