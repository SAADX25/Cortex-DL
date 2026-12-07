const { suite } = require('./register-ts.cjs')

suite('Encrypted Cookie Vault: parsing, scoping, DPAPI storage, and yt-dlp integration', test => {
  const assert = require('node:assert/strict')
  const fs = require('node:fs')
  const fsp = require('node:fs/promises')
  const Module = require('node:module')
  const os = require('node:os')
  const path = require('node:path')
  const originalLoad = Module._load

  const calls = []
  let extract = async () =>
    JSON.stringify({
      title: 'Private Reel',
      formats: [{ format_id: 'hd', height: 1080, vcodec: 'avc1', acodec: 'mp4a' }],
    })

  Module._load = function (request, parent, ...rest) {
    if (request.endsWith('/engineManager'))
      return {
        ensureEnginesReady: async () => {},
        engineExecutionFailed() {},
        engineReceipts: {
          inspect: async name => ({
            name,
            available: true,
            version: '2.9.8',
            state: 'cached-ready',
          }),
        },
      }
    if (request === 'electron-log') return { info() {}, warn() {}, error() {} }
    if (request === 'electron')
      return {
        app: { isPackaged: false, getPath: () => os.tmpdir() },
        dialog: {},
        ipcMain: { handle() {}, on() {} },
        shell: { openExternal: async () => {}, openPath: async () => '', showItemInFolder() {} },
        safeStorage: { isEncryptionAvailable: () => false },
      }
    if (request === '../db' || request === './db')
      return {
        db: { prepare: () => ({ get: () => undefined, run: () => {}, all: () => [] }) },
        taskDb: {},
      }
    if (request === './paths' || request === '../paths')
      return { getBinaryPath: () => process.execPath, getBinDirectory: () => os.tmpdir() }
    if (request.endsWith('/analysisService'))
      return {
        ...originalLoad.call(this, request, parent, ...rest),
        extractAnalysis: async (_binary, args, signal) => {
          signal.throwIfAborted()
          calls.push(args)
          return extract(args)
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
        findTaskMediaFile: async () => 'reel.mp4',
      }
    return originalLoad.call(this, request, parent, ...rest)
  }

  const {
    COOKIE_FILE_EMPTY_CODE,
    COOKIE_FILE_EXPIRED_CODE,
    COOKIE_FILE_INVALID_FORMAT_CODE,
    COOKIE_VAULT_ENCRYPTION_UNAVAILABLE_CODE,
    GET_COOKIES_EXTENSION_URL,
    PLATFORM_AUTH_REQUIRED_CODE,
    filterCookiesForUrl,
    isAuthRequiredError,
    mergeCookieRows,
    parseNetscapeCookies,
    platformAuthErrorCode,
    removePlatformCookies,
    summarizeCookieRows,
  } = require('../Shared/cookieVault.ts')
  const {
    clearCookieVault,
    configureCookieVaultForTesting,
    getCookieVaultSummary,
    importCookiesFromFile,
    removeCookieVaultPlatform,
    withVaultCookieFile,
  } = require('../Back-End/electron/services/cookieVaultService.ts')
  const {
    analyzeWithYtdlp,
    clearYtdlpAnalysisState,
  } = require('../Back-End/electron/engines/ytdlpService.ts')
  const { YoutubeEngine } = require('../Back-End/electron/engines/YoutubeEngine.ts')
  const { validateIpcArguments } = require('../Back-End/electron/ipcSecurity.ts')
  const { validateDownloadInput } = require('../Back-End/electron/ipc/handlers.ts')
  const { normalizeIpcError } = require('../Front-End/src/lib/downloadHelpers.ts')
  const { translations } = require('../Front-End/src/translations.ts')

  const FUTURE = Math.floor(Date.now() / 1000) + 86400 * 30
  const PAST = Math.floor(Date.now() / 1000) - 3600

  const FB_COOKIES = [
    '# Netscape HTTP Cookie File',
    `.facebook.com\tTRUE\t/\tTRUE\t${FUTURE}\tc_user\tfb_secret_user_1`,
    `#HttpOnly_.facebook.com\tTRUE\t/\tTRUE\t${FUTURE}\txs\tfb_secret_xs_token`,
    `.facebook.com\tTRUE\t/\tTRUE\t${PAST}\told_expired\tignored`,
  ].join('\n')

  const MULTI_COOKIES = [
    '# Netscape HTTP Cookie File',
    `.instagram.com\tTRUE\t/\tTRUE\t${FUTURE}\tsessionid\tig_secret_session`,
    `.youtube.com\tTRUE\t/\tTRUE\t${FUTURE}\tSID\tyt_secret_sid`,
    `.tiktok.com\tTRUE\t/\tTRUE\t${FUTURE}\tsessionid\ttt_secret_session`,
  ].join('\n')

  const mockCrypto = {
    isEncryptionAvailable: () => true,
    encryptString: plaintext => Buffer.from(Buffer.from(plaintext, 'utf8').map(b => b ^ 0x5a)),
    decryptString: ciphertext => Buffer.from(ciphertext.map(b => b ^ 0x5a)).toString('utf8'),
  }

  async function withTempVault(fn) {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'cortex-vault-test-'))
    configureCookieVaultForTesting({
      vaultRoot: path.join(root, 'vault'),
      crypto: mockCrypto,
      skipWindowsAcl: true,
    })
    clearYtdlpAnalysisState()
    calls.length = 0
    try {
      await fn(root)
    } finally {
      configureCookieVaultForTesting(null)
      clearYtdlpAnalysisState()
      await fsp.rm(root, { recursive: true, force: true })
    }
  }

  test('parseNetscapeCookies validates format, drops expired entries, merges multi-platform exports, and scopes by URL', () => {
    assert.match(
      GET_COOKIES_EXTENSION_URL,
      /^https:\/\/chromewebstore\.google\.com\/detail\/get-cookiestxt-locally\//,
    )

    assert.deepEqual(parseNetscapeCookies(''), { ok: false, errorCode: COOKIE_FILE_EMPTY_CODE })
    assert.deepEqual(parseNetscapeCookies('not a cookie file\njust text'), {
      ok: false,
      errorCode: COOKIE_FILE_INVALID_FORMAT_CODE,
    })
    assert.deepEqual(
      parseNetscapeCookies(
        `# Netscape HTTP Cookie File\n.facebook.com\tTRUE\t/\tTRUE\t${PAST}\txs\tdead`,
      ),
      { ok: false, errorCode: COOKIE_FILE_EXPIRED_CODE },
    )

    const p1 = parseNetscapeCookies(FB_COOKIES)
    assert.equal(p1.ok, true)
    assert.equal(p1.rows.length, 2)
    assert.equal(p1.rows[1].httpOnly, true)

    const p2 = parseNetscapeCookies(MULTI_COOKIES)
    assert.equal(p2.ok, true)
    const merged = mergeCookieRows(p1.rows, p2.rows)
    assert.equal(merged.length, 5)

    const summary = summarizeCookieRows(merged)
    assert.deepEqual(
      summary.platforms.map(p => p.id),
      ['facebook', 'instagram', 'youtube', 'tiktok'],
    )

    // Strict per-platform isolation: Facebook URL only receives Facebook cookies (never YT/IG/TikTok).
    const fbScoped = filterCookiesForUrl(merged, 'https://www.facebook.com/reel/1494104089278015')
    assert.deepEqual(
      fbScoped.map(r => r.name),
      ['c_user', 'xs'],
    )
    const ytScoped = filterCookiesForUrl(merged, 'https://youtu.be/abcdefghijk')
    assert.deepEqual(
      ytScoped.map(r => r.name),
      ['SID'],
    )
    const ttScoped = filterCookiesForUrl(merged, 'https://www.tiktok.com/@u/video/123')
    assert.deepEqual(
      ttScoped.map(r => r.name),
      ['sessionid'],
    )
    assert.equal(ttScoped[0].value, 'tt_secret_session')

    const withoutFb = removePlatformCookies(merged, 'facebook')
    assert.deepEqual(
      summarizeCookieRows(withoutFb).platforms.map(p => p.id),
      ['instagram', 'youtube', 'tiktok'],
    )
  })

  test('cookieVaultService encrypts at rest, merges multiple files, cleans ephemeral temp files, and blocks plaintext fallback', async () =>
    withTempVault(async root => {
      const fbFile = path.join(root, 'facebook.txt')
      const multiFile = path.join(root, 'multi.txt')
      await fsp.writeFile(fbFile, FB_COOKIES, 'utf8')
      await fsp.writeFile(multiFile, MULTI_COOKIES, 'utf8')

      // Refuses to store plaintext if OS encryption is unavailable.
      configureCookieVaultForTesting({
        vaultRoot: path.join(root, 'vault'),
        crypto: { ...mockCrypto, isEncryptionAvailable: () => false },
        skipWindowsAcl: true,
      })
      const denied = await importCookiesFromFile(fbFile)
      assert.equal(denied.success, false)
      assert.equal(denied.errorCode, COOKIE_VAULT_ENCRYPTION_UNAVAILABLE_CODE)
      assert.equal(fs.existsSync(path.join(root, 'vault', 'cookies.enc')), false)

      // Enable encryption and import Facebook + Instagram/YouTube/TikTok sequentially.
      configureCookieVaultForTesting({
        vaultRoot: path.join(root, 'vault'),
        crypto: mockCrypto,
        skipWindowsAcl: true,
      })
      const r1 = await importCookiesFromFile(fbFile)
      assert.equal(r1.success, true)
      assert.equal(r1.importedCount, 2)
      assert.deepEqual(r1.addedPlatforms, ['facebook'])

      const r2 = await importCookiesFromFile(multiFile)
      assert.equal(r2.success, true)
      assert.equal(r2.summary.cookieCount, 5)
      assert.deepEqual(
        r2.summary.platforms.map(p => p.id),
        ['facebook', 'instagram', 'youtube', 'tiktok'],
      )

      // Ciphertext file on disk must never contain raw cookie secrets.
      const diskContent = await fsp.readFile(path.join(root, 'vault', 'cookies.enc'), 'utf8')
      assert.equal(diskContent.includes('fb_secret_xs_token'), false)
      assert.equal(diskContent.includes('yt_secret_sid'), false)
      assert.equal(diskContent.includes('ig_secret_session'), false)

      // Ephemeral temp cookie file contains ONLY scoped Facebook cookies and is deleted after run (even on error).
      let seenTempPath = null
      let seenTempContents = ''
      const runResult = await withVaultCookieFile(
        'https://www.facebook.com/reel/1494104089278015',
        undefined,
        async args => {
          assert.equal(args[0], '--cookies')
          seenTempPath = args[1]
          seenTempContents = await fsp.readFile(seenTempPath, 'utf8')
          return 'ok'
        },
      )
      assert.deepEqual(runResult, { matched: true, value: 'ok' })
      assert.ok(seenTempContents.includes('fb_secret_xs_token'))
      assert.equal(seenTempContents.includes('yt_secret_sid'), false)
      assert.equal(seenTempContents.includes('tt_secret_session'), false)
      assert.equal(fs.existsSync(seenTempPath), false)
      assert.equal(fs.existsSync(path.dirname(seenTempPath)), false)

      let failedTempPath = null
      await assert.rejects(
        withVaultCookieFile('https://www.tiktok.com/@u/video/1', undefined, async args => {
          failedTempPath = args[1]
          throw new Error('boom')
        }),
        /boom/,
      )
      assert.equal(fs.existsSync(failedTempPath), false)

      // Remove a single platform and then clear all.
      const afterRemove = await removeCookieVaultPlatform('instagram')
      assert.deepEqual(
        afterRemove.platforms.map(p => p.id),
        ['facebook', 'youtube', 'tiktok'],
      )
      const afterClear = await clearCookieVault()
      assert.equal(afterClear.hasCookies, false)
      assert.equal((await getCookieVaultSummary()).cookieCount, 0)
    }))

  test('ytdlpService and YoutubeEngine use Encrypted Cookie Vault automatically for Facebook and YouTube private links', async () =>
    withTempVault(async root => {
      const combinedFile = path.join(root, 'all.txt')
      await fsp.writeFile(
        combinedFile,
        `${FB_COOKIES}\n${MULTI_COOKIES.split('\n').slice(1).join('\n')}`,
        'utf8',
      )
      const imported = await importCookiesFromFile(combinedFile)
      assert.equal(imported.success, true)

      const fbUrl = 'https://www.facebook.com/reel/1494104089278015'
      const fbErr =
        'ERROR: [facebook] 1494104089278015: This video is age-restricted and requires authentication.'
      let capturedCookieFile = null
      extract = async args => {
        const idx = args.indexOf('--cookies')
        if (idx === -1) throw new Error(fbErr)
        capturedCookieFile = args[idx + 1]
        assert.equal(fs.existsSync(capturedCookieFile), true)
        return JSON.stringify({
          title: 'Private Facebook Reel',
          formats: [{ format_id: 'hd', height: 1080, vcodec: 'avc1', acodec: 'mp4a' }],
        })
      }

      const analyzed = await analyzeWithYtdlp(fbUrl)
      assert.equal(analyzed.kind, 'ytdlp')
      assert.equal(analyzed.authSource, 'vault')
      assert.equal(calls.length, 2)
      assert.equal(calls[0].includes('--cookies'), false)
      assert.equal(calls[1].includes('--cookies'), true)
      // Temp file deleted immediately after analysis finished.
      assert.equal(fs.existsSync(capturedCookieFile), false)

      // Age-restricted YouTube link also uses vault cookies when YouTube cookies are imported.
      calls.length = 0
      extract = async args => {
        if (!args.includes('--cookies')) throw new Error('Sign in to confirm your age')
        return JSON.stringify({
          title: 'Age-Restricted YT',
          formats: [{ format_id: '137', height: 1080, vcodec: 'avc1', acodec: 'none' }],
        })
      }
      const ytAnalyzed = await analyzeWithYtdlp('https://youtu.be/vaultyt0001')
      assert.equal(ytAnalyzed.authSource, 'vault')
      assert.equal(calls.length, 2)

      // YoutubeEngine uses vault directly when task.authSource === 'vault' (1 attempt, no wasted public fail).
      const engine = new YoutubeEngine()
      const dlSeen = []
      engine.runYtdlpAttempt = async (_task, _ctx, _runtime, args) => {
        dlSeen.push(args)
        const idx = args.indexOf('--cookies')
        assert.notEqual(idx, -1)
        assert.equal(fs.existsSync(args[idx + 1]), true)
        return { exitCode: 0, detectedFinalPath: 'reel.mp4', stderr: '' }
      }
      const dlRes = await engine.download(
        {
          id: 'fb-vault-dl',
          url: fbUrl,
          directory: root,
          filename: 'reel.mp4',
          filePath: path.join(root, 'reel.mp4'),
          title: 'Private Facebook Reel',
          thumbnail: 'https://scontent.xx.fbcdn.net/thumb.jpg',
          targetFormat: 'mp4',
          status: 'downloading',
          authSource: 'vault',
        },
        {
          runtime: { abortController: null, child: null, retries: 0 },
          sendUpdate() {},
          saveState() {},
        },
      )
      assert.equal(dlRes.kind, 'success')
      assert.equal(dlSeen.length, 1)
    }))

  test('IPC security and download validation enforce Cookie Vault channel and authSource rules', () => {
    assert.doesNotThrow(() => validateIpcArguments('cortexdl:cookies:summary', []))
    assert.doesNotThrow(() => validateIpcArguments('cortexdl:cookies:import', []))
    assert.doesNotThrow(() => validateIpcArguments('cortexdl:cookies:clear', []))
    assert.throws(() => validateIpcArguments('cortexdl:cookies:import', ['C:\\evil.txt']))
    assert.doesNotThrow(() =>
      validateIpcArguments('cortexdl:cookies:remove-platform', ['facebook']),
    )
    assert.doesNotThrow(() => validateIpcArguments('cortexdl:cookies:remove-platform', ['tiktok']))
    assert.throws(() => validateIpcArguments('cortexdl:cookies:remove-platform', ['../etc']))
    assert.throws(() => validateIpcArguments('cortexdl:cookies:remove-platform', []))

    const base = {
      url: 'https://www.facebook.com/reel/1494104089278015',
      directory: path.join(os.tmpdir(), 'downloads'),
      targetFormat: 'mp4',
      engine: 'ytdlp',
    }
    assert.doesNotThrow(() => validateDownloadInput({ ...base, authSource: 'vault' }))
    assert.throws(
      () => validateDownloadInput({ ...base, authSource: 'browser' }),
      /Invalid auth source/,
    )
    assert.throws(
      () => validateDownloadInput({ ...base, authSource: 'evil' }),
      /Invalid auth source/,
    )

    // Platform auth errors (e.g. Facebook) map to platform_auth_required and never mislabel as YouTube.
    const fbErr =
      'ERROR: [facebook] 1494104089278015: This video is age-restricted and requires authentication.'
    assert.equal(isAuthRequiredError(fbErr), true)
    assert.equal(isAuthRequiredError('HTTP Error 429: Too Many Requests'), false)
    assert.equal(platformAuthErrorCode(fbErr), PLATFORM_AUTH_REQUIRED_CODE)
    for (const messages of Object.values(translations)) {
      assert.equal(normalizeIpcError(fbErr, 'fallback', messages), messages.platform_auth_required)
      assert.notEqual(
        normalizeIpcError(fbErr, 'fallback', messages),
        messages.youtube_auth_required,
      )
      assert.equal(
        normalizeIpcError('YOUTUBE_AUTH_REQUIRED', 'fallback', messages),
        messages.youtube_auth_required,
      )
    }
  })

  Module._load = originalLoad
})
