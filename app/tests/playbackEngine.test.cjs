const { suite } = require('./register-ts.cjs')

suite('Universal playback engine', test => {
  const assert = require('node:assert/strict')
  const fs = require('node:fs/promises')
  const path = require('node:path')
  const os = require('node:os')
  const { execFileSync, spawnSync } = require('node:child_process')

  const {
    buildMediaInfoFromProbe,
    buildLivePlaybackFfmpegArgs,
    isFastDirectAudioExt,
    isFastDirectVideoExt,
  } = require('../Back-End/electron/services/playbackEngine.ts')
  const { MediaRequestRegistry } = require('../Back-End/electron/services/mediaService.ts')
  const { validateIpcArguments } = require('../Back-End/electron/ipcSecurity.ts')
  const { formatPlayerTime } = require('../Front-End/src/components/MediaPlayer/playerUtils.ts')
  const {
    EQ_BANDS,
    EQ_PRESETS,
    clampEqDb,
    dbToLinearGain,
  } = require('../Front-End/src/components/MediaPlayer/audioEqualizer.ts')

  test('planner picks direct play for native MP4/WebM/MP3 and lossless remux or transcode for MKV/AVI/WMA/HDR', () => {
    assert.equal(isFastDirectAudioExt('song.mp3'), true)
    assert.equal(isFastDirectAudioExt('song.flac'), true)
    assert.equal(isFastDirectAudioExt('song.wma'), false)
    assert.equal(isFastDirectVideoExt('clip.mp4'), true)
    assert.equal(isFastDirectVideoExt('movie.mkv'), false)
    assert.equal(isFastDirectVideoExt('old.avi'), false)

    // Standard MP4 (H.264 8-bit + AAC) -> direct play
    const mp4 = buildMediaInfoFromProbe(
      {
        format: {
          format_name: 'mov,mp4',
          duration: '125.4',
          size: '50000000',
          bit_rate: '3200000',
        },
        streams: [
          {
            index: 0,
            codec_type: 'video',
            codec_name: 'h264',
            profile: 'High',
            width: 1920,
            height: 1080,
            pix_fmt: 'yuv420p',
            avg_frame_rate: '30000/1001',
          },
          {
            index: 1,
            codec_type: 'audio',
            codec_name: 'aac',
            channels: 2,
            sample_rate: '48000',
            tags: { language: 'eng' },
            disposition: { default: 1 },
          },
        ],
      },
      'C:\\Videos\\sample.mp4',
      { hevc: false, av1: true, vp9: true },
    )
    assert.equal(mp4.recommendedMode, 'direct')
    assert.equal(mp4.isHdr, false)
    assert.equal(mp4.audioTracks.length, 1)

    // MKV (H.264 8-bit + AC-3 5.1 + 2 audio tracks + chapters) -> instant lossless video remux
    const mkv = buildMediaInfoFromProbe(
      {
        format: { format_name: 'matroska,webm', duration: '7200', size: '8000000000' },
        streams: [
          {
            index: 0,
            codec_type: 'video',
            codec_name: 'h264',
            profile: 'High',
            width: 3840,
            height: 2160,
            pix_fmt: 'yuv420p',
            avg_frame_rate: '24000/1001',
          },
          {
            index: 1,
            codec_type: 'audio',
            codec_name: 'ac3',
            channels: 6,
            tags: { language: 'ara', title: 'Arabic Dub' },
            disposition: { default: 1 },
          },
          {
            index: 2,
            codec_type: 'audio',
            codec_name: 'dts',
            channels: 6,
            tags: { language: 'eng', title: 'English Original' },
          },
        ],
        chapters: [
          { id: 0, start_time: '0', end_time: '600', tags: { title: 'Intro' } },
          { id: 1, start_time: '600', end_time: '7200', tags: { title: 'Main Feature' } },
        ],
      },
      'C:\\Movies\\film.mkv',
      { hevc: false, av1: true, vp9: true },
    )
    assert.equal(mkv.recommendedMode, 'remux')
    assert.equal(mkv.needsVideoTranscode, false)
    assert.equal(mkv.needsAudioTranscode, true)
    assert.equal(mkv.audioTracks.length, 2)
    assert.equal(mkv.audioTracks[0].audioIndex, 0)
    assert.equal(mkv.audioTracks[1].audioIndex, 1)
    assert.equal(mkv.chapters.length, 2)
    assert.equal(mkv.chapters[0].title, 'Intro')

    // 8-bit HEVC MKV with client HEVC support -> remux; 10-bit HDR HEVC -> transcode + isHdr=true
    const hevc8 = buildMediaInfoFromProbe(
      {
        streams: [
          {
            codec_type: 'video',
            codec_name: 'hevc',
            width: 1920,
            height: 1080,
            pix_fmt: 'yuv420p',
          },
          { codec_type: 'audio', codec_name: 'aac', channels: 2 },
        ],
      },
      'C:\\Movies\\hevc8.mkv',
      { hevc: true },
    )
    assert.equal(hevc8.recommendedMode, 'remux')

    const hevc10Hdr = buildMediaInfoFromProbe(
      {
        streams: [
          {
            codec_type: 'video',
            codec_name: 'hevc',
            width: 3840,
            height: 2160,
            pix_fmt: 'yuv420p10le',
            color_transfer: 'smpte2084',
            color_primaries: 'bt2020',
          },
          { codec_type: 'audio', codec_name: 'eac3', channels: 6 },
        ],
      },
      'C:\\Movies\\hdr.mkv',
      { hevc: true },
      'h264_nvenc',
    )
    assert.equal(hevc10Hdr.recommendedMode, 'transcode')
    assert.equal(hevc10Hdr.isHdr, true)
    assert.equal(hevc10Hdr.hwEncoder, 'h264_nvenc')

    // AVI MPEG-4 -> transcode
    const avi = buildMediaInfoFromProbe(
      {
        streams: [
          { codec_type: 'video', codec_name: 'mpeg4', width: 720, height: 480, pix_fmt: 'yuv420p' },
          { codec_type: 'audio', codec_name: 'mp3', channels: 2 },
        ],
      },
      'C:\\Videos\\classic.avi',
    )
    assert.equal(avi.recommendedMode, 'transcode')
    assert.equal(avi.needsVideoTranscode, true)

    // WMA audio -> transcode; MP3 -> direct
    const wma = buildMediaInfoFromProbe(
      { streams: [{ codec_type: 'audio', codec_name: 'wmav2', channels: 2 }] },
      'C:\\Music\\track.wma',
    )
    assert.equal(wma.recommendedMode, 'transcode')
    assert.equal(wma.needsAudioTranscode, true)

    const mp3 = buildMediaInfoFromProbe(
      { streams: [{ codec_type: 'audio', codec_name: 'mp3', channels: 2 }] },
      'C:\\Music\\song.mp3',
    )
    assert.equal(mp3.recommendedMode, 'direct')
  })

  test('buildLivePlaybackFfmpegArgs generates fast input-seek remux, GPU/8K-safe transcode, and MP3 audio args', () => {
    const remux = buildLivePlaybackFfmpegArgs({
      filePath: 'C:\\Movies\\film.mkv',
      kind: 'video',
      mode: 'remux',
      startSeconds: 42.5,
      audioTrackIndex: 1,
      copyAudio: false,
      hwEncoder: 'h264_nvenc',
    })
    assert.equal(remux.contentType, 'video/mp4')
    assert.ok(
      remux.args.indexOf('-ss') < remux.args.indexOf('-i'),
      '-ss must precede -i for fast seek',
    )
    assert.ok(remux.args.includes('-c:v') && remux.args[remux.args.indexOf('-c:v') + 1] === 'copy')
    assert.ok(remux.args.includes('0:a:1?'))
    assert.ok(remux.args.includes('frag_keyframe+empty_moov+default_base_moof'))

    const gpu4k = buildLivePlaybackFfmpegArgs({
      filePath: 'C:\\Movies\\4k.avi',
      kind: 'video',
      mode: 'transcode',
      startSeconds: 0,
      audioTrackIndex: 0,
      copyAudio: false,
      hwEncoder: 'h264_nvenc',
      videoWidth: 3840,
      videoHeight: 2160,
    })
    assert.ok(gpu4k.args.includes('h264_nvenc'))

    // 8K exceeds H.264 NVENC 4096px limit and must fall back cleanly to libx264.
    const cpu8k = buildLivePlaybackFfmpegArgs({
      filePath: 'C:\\Movies\\8k.mkv',
      kind: 'video',
      mode: 'transcode',
      startSeconds: 0,
      audioTrackIndex: 0,
      copyAudio: false,
      hwEncoder: 'h264_nvenc',
      videoWidth: 7680,
      videoHeight: 4320,
    })
    assert.ok(cpu8k.args.includes('libx264'))
    assert.equal(cpu8k.args.includes('h264_nvenc'), false)

    const audio = buildLivePlaybackFfmpegArgs({
      filePath: 'C:\\Music\\track.wma',
      kind: 'audio',
      mode: 'transcode',
      startSeconds: 12,
      audioTrackIndex: 0,
      copyAudio: false,
      hwEncoder: null,
    })
    assert.equal(audio.contentType, 'audio/mpeg')
    assert.ok(audio.args.includes('-vn'))
    assert.ok(audio.args.includes('libmp3lame'))
  })

  test(
    'real FFmpeg streams MKV (AC-3 5.1 multi-track), AVI (MPEG-4), and WMA into playable fragmented MP4 and MP3',
    { timeout: 30000 },
    async () => {
      const ffmpegPath = path.resolve(__dirname, '../engine-baseline/ffmpeg.exe')
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-universal-playback-'))
      try {
        const mkvPath = path.join(dir, 'multi.mkv')
        const aviPath = path.join(dir, 'classic.avi')
        const wmaPath = path.join(dir, 'song.wma')

        // Generate real MKV with H.264 + 2 AC-3 audio tracks
        execFileSync(
          ffmpegPath,
          [
            '-y',
            '-v',
            'error',
            '-f',
            'lavfi',
            '-i',
            'testsrc2=size=320x180:rate=24:duration=3',
            '-f',
            'lavfi',
            '-i',
            'sine=frequency=440:duration=3',
            '-f',
            'lavfi',
            '-i',
            'sine=frequency=880:duration=3',
            '-map',
            '0:v:0',
            '-map',
            '1:a:0',
            '-map',
            '2:a:0',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-c:a',
            'ac3',
            mkvPath,
          ],
          { windowsHide: true, timeout: 15000 },
        )

        // Generate real AVI with MPEG-4 video + MP3 audio
        execFileSync(
          ffmpegPath,
          [
            '-y',
            '-v',
            'error',
            '-f',
            'lavfi',
            '-i',
            'testsrc2=size=320x180:rate=24:duration=2',
            '-f',
            'lavfi',
            '-i',
            'sine=frequency=440:duration=2',
            '-c:v',
            'mpeg4',
            '-c:a',
            'libmp3lame',
            aviPath,
          ],
          { windowsHide: true, timeout: 15000 },
        )

        // Generate real WMA audio
        execFileSync(
          ffmpegPath,
          [
            '-y',
            '-v',
            'error',
            '-f',
            'lavfi',
            '-i',
            'sine=frequency=523:duration=2',
            '-c:a',
            'wmav2',
            wmaPath,
          ],
          { windowsHide: true, timeout: 15000 },
        )

        // Stream MKV remux at seek offset 1.0s on audio track #1 -> valid fragmented MP4
        const mkvPlan = buildLivePlaybackFfmpegArgs({
          filePath: mkvPath,
          kind: 'video',
          mode: 'remux',
          startSeconds: 1.0,
          audioTrackIndex: 1,
          copyAudio: false,
          hwEncoder: null,
        })
        const mkvRun = spawnSync(ffmpegPath, mkvPlan.args, {
          windowsHide: true,
          timeout: 15000,
          maxBuffer: 16 * 1024 * 1024,
        })
        assert.equal(mkvRun.status, 0, mkvRun.stderr?.toString())
        assert.ok(mkvRun.stdout.length > 2000)
        assert.ok(mkvRun.stdout.includes(Buffer.from('ftyp')), 'remux output must contain ftyp box')
        assert.ok(
          mkvRun.stdout.includes(Buffer.from('moof')),
          'remux output must contain fragmented moof box',
        )

        // Stream AVI transcode -> valid fragmented MP4
        const aviPlan = buildLivePlaybackFfmpegArgs({
          filePath: aviPath,
          kind: 'video',
          mode: 'transcode',
          startSeconds: 0,
          audioTrackIndex: 0,
          copyAudio: false,
          hwEncoder: null,
        })
        const aviRun = spawnSync(ffmpegPath, aviPlan.args, {
          windowsHide: true,
          timeout: 15000,
          maxBuffer: 16 * 1024 * 1024,
        })
        assert.equal(aviRun.status, 0, aviRun.stderr?.toString())
        assert.ok(aviRun.stdout.includes(Buffer.from('ftyp')))
        assert.ok(aviRun.stdout.includes(Buffer.from('moof')))

        // Stream WMA audio transcode -> valid MP3 stream
        const wmaPlan = buildLivePlaybackFfmpegArgs({
          filePath: wmaPath,
          kind: 'audio',
          mode: 'transcode',
          startSeconds: 0.5,
          audioTrackIndex: 0,
          copyAudio: false,
          hwEncoder: null,
        })
        const wmaRun = spawnSync(ffmpegPath, wmaPlan.args, {
          windowsHide: true,
          timeout: 15000,
          maxBuffer: 8 * 1024 * 1024,
        })
        assert.equal(wmaRun.status, 0, wmaRun.stderr?.toString())
        assert.ok(wmaRun.stdout.length > 4000, 'WMA stream must produce playable MP3 frames')
      } finally {
        await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
      }
    },
  )

  test('MediaRequestRegistry tracks transcode processes and cancels only the targeted session kind', () => {
    const registry = new MediaRequestRegistry()
    let stoppedTranscode = 0
    let stoppedStream = 0
    const untrackStream = registry.track('sess-a', 'stream', () => {
      stoppedStream++
      untrackStream()
    })
    const untrackTranscode = registry.track('sess-a', 'transcode', () => {
      stoppedTranscode++
      untrackTranscode()
    })
    assert.equal(registry.snapshot().streams, 1)
    assert.equal(registry.snapshot().ffmpegProcesses, 1)

    registry.cancelSessionKind('sess-a', 'transcode')
    assert.equal(stoppedTranscode, 1)
    assert.equal(stoppedStream, 0)
    assert.equal(registry.snapshot().ffmpegProcesses, 0)
    assert.equal(registry.snapshot().streams, 1)
    untrackStream()
  })

  test('formatPlayerTime handles hours properly and equalizer helpers clamp cleanly', () => {
    assert.equal(formatPlayerTime(0), '0:00')
    assert.equal(formatPlayerTime(-5), '0:00')
    assert.equal(formatPlayerTime(NaN), '0:00')
    assert.equal(formatPlayerTime(65), '1:05')
    assert.equal(formatPlayerTime(3599), '59:59')
    assert.equal(formatPlayerTime(3600), '1:00:00')
    assert.equal(formatPlayerTime(7509), '2:05:09')

    assert.equal(EQ_BANDS.length, 10)
    for (const gains of Object.values(EQ_PRESETS)) {
      assert.equal(gains.length, 10)
    }
    assert.equal(clampEqDb(25), 12)
    assert.equal(clampEqDb(-25), -12)
    assert.equal(clampEqDb(3.26), 3.5)
    assert.equal(Math.round(dbToLinearGain(0) * 100), 100)
    assert.ok(dbToLinearGain(6) > 1.9 && dbToLinearGain(6) < 2.1)
  })

  test('IPC security validates probe-player-media, select-external-subtitle, save-player-screenshot, and expanded media extensions', () => {
    assert.doesNotThrow(() =>
      validateIpcArguments('cortexdl:probe-player-media', ['C:\\Videos\\movie.mkv', 'sess-123']),
    )
    assert.doesNotThrow(() =>
      validateIpcArguments('cortexdl:probe-player-media', [
        'C:\\Videos\\movie.mkv',
        'sess-123',
        { hevc: true },
      ]),
    )
    assert.throws(() =>
      validateIpcArguments('cortexdl:probe-player-media', ['\\\\evil\\share\\a.mkv', 'sess-123']),
    )
    assert.throws(() =>
      validateIpcArguments('cortexdl:probe-player-media', ['C:\\a.mkv', '../bad']),
    )

    assert.doesNotThrow(() =>
      validateIpcArguments('cortexdl:select-external-subtitle', ['sess-123']),
    )
    assert.throws(() => validateIpcArguments('cortexdl:select-external-subtitle', ['bad/id']))

    assert.doesNotThrow(() =>
      validateIpcArguments('cortexdl:save-player-screenshot', [
        'data:image/png;base64,iVBORw0KGgo=',
        'frame-1',
      ]),
    )
    assert.throws(() =>
      validateIpcArguments('cortexdl:save-player-screenshot', [
        'data:text/html;base64,abc',
        'frame-1',
      ]),
    )

    assert.doesNotThrow(() => validateIpcArguments('cortexdl:open-file', ['C:\\Videos\\clip.flv']))
    assert.doesNotThrow(() => validateIpcArguments('cortexdl:open-file', ['C:\\Videos\\sub.ass']))
    assert.throws(() => validateIpcArguments('cortexdl:open-file', ['C:\\Windows\\cmd.exe']))
  })
})
