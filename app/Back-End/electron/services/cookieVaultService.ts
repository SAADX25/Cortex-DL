// DPAPI-encrypted local cookie vault with domain-scoped ephemeral owner-only temp files for yt-dlp.
import { app, safeStorage } from 'electron'
import log from 'electron-log'
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import {
  COOKIE_FILE_TOO_LARGE_CODE,
  COOKIE_VAULT_ENCRYPTION_UNAVAILABLE_CODE,
  COOKIE_VAULT_READ_ERROR_CODE,
  MAX_COOKIE_FILE_BYTES,
  classifyCookieDomain,
  filterCookiesForUrl,
  isValidCookieVaultPlatformId,
  mergeCookieRows,
  parseNetscapeCookies,
  removePlatformCookies,
  serializeNetscapeCookies,
  summarizeCookieRows,
  type CookieImportResult,
  type CookieVaultPlatformId,
  type CookieVaultSummary,
  type ParsedCookieRow,
} from '../../../Shared/cookieVault'

const execFileAsync = promisify(execFile)

interface VaultEnvelope {
  version: 1
  updatedAtMs: number
  ciphertextBase64: string
}

export interface CookieVaultCryptoAdapter {
  isEncryptionAvailable: () => boolean
  encryptString: (plaintext: string) => Buffer
  decryptString: (ciphertext: Buffer) => string
}

const defaultCrypto: CookieVaultCryptoAdapter = {
  isEncryptionAvailable: () => {
    try {
      return Boolean(safeStorage?.isEncryptionAvailable?.())
    } catch {
      return false
    }
  },
  encryptString: plaintext => safeStorage.encryptString(plaintext),
  decryptString: ciphertext => safeStorage.decryptString(ciphertext),
}

let cryptoAdapter: CookieVaultCryptoAdapter = defaultCrypto
let customVaultRoot: string | null = null
let skipWindowsAclForTests = false

let cachedRows: ParsedCookieRow[] | null = null
let cachedUpdatedAtMs: number | null = null
let cachedWindowsSid: string | null = null

function vaultDirectory(): string {
  return customVaultRoot ?? path.join(app.getPath('userData'), 'vault')
}

function vaultFilePath(): string {
  return path.join(vaultDirectory(), 'cookies.enc')
}

export function configureCookieVaultForTesting(
  opts: {
    vaultRoot?: string | null
    crypto?: CookieVaultCryptoAdapter | null
    skipWindowsAcl?: boolean
  } | null,
): void {
  if (!opts) {
    customVaultRoot = null
    cryptoAdapter = defaultCrypto
    skipWindowsAclForTests = false
  } else {
    if ('vaultRoot' in opts) customVaultRoot = opts.vaultRoot ?? null
    if ('crypto' in opts) cryptoAdapter = opts.crypto ?? defaultCrypto
    if ('skipWindowsAcl' in opts) skipWindowsAclForTests = Boolean(opts.skipWindowsAcl)
  }
  cachedRows = null
  cachedUpdatedAtMs = null
}

async function getCurrentWindowsSid(): Promise<string> {
  if (cachedWindowsSid) return cachedWindowsSid
  const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')
  const identity = await execFileAsync(
    path.join(system, 'whoami.exe'),
    ['/user', '/fo', 'csv', '/nh'],
    {
      windowsHide: true,
    },
  )
  const sid = identity.stdout.match(/S-1-5-(?:\d+-)*\d+/)?.[0]
  if (!sid) throw new Error('Could not resolve current Windows user SID')
  cachedWindowsSid = sid
  return sid
}

async function lockDirectoryToCurrentUser(directory: string): Promise<void> {
  await fs.chmod(directory, 0o700).catch(() => {})
  if (process.platform !== 'win32' || skipWindowsAclForTests) return
  const sid = await getCurrentWindowsSid()
  const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')
  await execFileAsync(
    path.join(system, 'icacls.exe'),
    [directory, '/inheritance:r', '/grant:r', `*${sid}:(OI)(CI)F`],
    { windowsHide: true },
  )
}

async function loadVaultRows(): Promise<{ rows: ParsedCookieRow[]; updatedAtMs: number | null }> {
  if (cachedRows !== null) {
    return { rows: cachedRows, updatedAtMs: cachedUpdatedAtMs }
  }
  const target = vaultFilePath()
  try {
    const raw = await fs.readFile(target, 'utf8')
    const envelope = JSON.parse(raw) as Partial<VaultEnvelope>
    if (
      envelope?.version !== 1 ||
      typeof envelope.ciphertextBase64 !== 'string' ||
      !cryptoAdapter.isEncryptionAvailable()
    ) {
      cachedRows = []
      cachedUpdatedAtMs = null
      return { rows: [], updatedAtMs: null }
    }
    const decrypted = cryptoAdapter.decryptString(Buffer.from(envelope.ciphertextBase64, 'base64'))
    const parsed = parseNetscapeCookies(decrypted)
    if (!parsed.ok) {
      cachedRows = []
      cachedUpdatedAtMs = null
      return { rows: [], updatedAtMs: null }
    }
    cachedRows = parsed.rows
    cachedUpdatedAtMs =
      typeof envelope.updatedAtMs === 'number' && Number.isFinite(envelope.updatedAtMs)
        ? envelope.updatedAtMs
        : null
    return { rows: cachedRows, updatedAtMs: cachedUpdatedAtMs }
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      log.warn('[cookieVault] Failed to read encrypted vault; starting empty.')
    }
    cachedRows = []
    cachedUpdatedAtMs = null
    return { rows: [], updatedAtMs: null }
  }
}

async function persistVaultRows(rows: ParsedCookieRow[]): Promise<number | null> {
  const dir = vaultDirectory()
  const target = vaultFilePath()
  if (rows.length === 0) {
    await fs.rm(target, { force: true }).catch(() => {})
    cachedRows = []
    cachedUpdatedAtMs = null
    return null
  }
  if (!cryptoAdapter.isEncryptionAvailable()) {
    throw new Error(COOKIE_VAULT_ENCRYPTION_UNAVAILABLE_CODE)
  }
  await fs.mkdir(dir, { recursive: true })
  await lockDirectoryToCurrentUser(dir)
  const serialized = serializeNetscapeCookies(rows)
  const encrypted = cryptoAdapter.encryptString(serialized)
  const updatedAtMs = Date.now()
  const envelope: VaultEnvelope = {
    version: 1,
    updatedAtMs,
    ciphertextBase64: encrypted.toString('base64'),
  }
  const tmpFile = `${target}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(tmpFile, JSON.stringify(envelope), { mode: 0o600 })
  try {
    await fs.rename(tmpFile, target)
  } catch (err) {
    await fs.rm(tmpFile, { force: true }).catch(() => {})
    throw err
  }
  cachedRows = rows
  cachedUpdatedAtMs = updatedAtMs
  return updatedAtMs
}

export async function getCookieVaultSummary(): Promise<CookieVaultSummary> {
  const { rows, updatedAtMs } = await loadVaultRows()
  return summarizeCookieRows(rows, {
    updatedAtMs,
    encryptionAvailable: cryptoAdapter.isEncryptionAvailable(),
  })
}

export async function importCookiesFromFile(filePath: string): Promise<CookieImportResult> {
  const encryptionAvailable = cryptoAdapter.isEncryptionAvailable()
  if (!encryptionAvailable) {
    return {
      success: false,
      errorCode: COOKIE_VAULT_ENCRYPTION_UNAVAILABLE_CODE,
      summary: await getCookieVaultSummary(),
    }
  }

  let rawText: string
  try {
    const stat = await fs.lstat(filePath)
    if (!stat.isFile() || stat.isSymbolicLink()) {
      return {
        success: false,
        errorCode: COOKIE_VAULT_READ_ERROR_CODE,
        summary: await getCookieVaultSummary(),
      }
    }
    if (stat.size > MAX_COOKIE_FILE_BYTES) {
      return {
        success: false,
        errorCode: COOKIE_FILE_TOO_LARGE_CODE,
        summary: await getCookieVaultSummary(),
      }
    }
    rawText = await fs.readFile(filePath, 'utf8')
  } catch {
    return {
      success: false,
      errorCode: COOKIE_VAULT_READ_ERROR_CODE,
      summary: await getCookieVaultSummary(),
    }
  }

  const parsed = parseNetscapeCookies(rawText)
  if (!parsed.ok) {
    return {
      success: false,
      errorCode: parsed.errorCode,
      summary: await getCookieVaultSummary(),
    }
  }

  const { rows: existing } = await loadVaultRows()
  const merged = mergeCookieRows(existing, parsed.rows)
  const updatedAtMs = await persistVaultRows(merged)
  const addedPlatforms = Array.from(
    new Set<CookieVaultPlatformId>(parsed.rows.map(row => classifyCookieDomain(row.domain))),
  )
  const summary = summarizeCookieRows(merged, { updatedAtMs, encryptionAvailable: true })
  log.info(
    `[cookieVault] Imported ${parsed.rows.length} cookies across ${addedPlatforms.join(', ')} (total=${summary.cookieCount})`,
  )
  return {
    success: true,
    importedCount: parsed.rows.length,
    addedPlatforms,
    summary,
  }
}

export async function removeCookieVaultPlatform(
  platformId: CookieVaultPlatformId,
): Promise<CookieVaultSummary> {
  if (!isValidCookieVaultPlatformId(platformId)) {
    throw new Error('Invalid cookie vault platform')
  }
  const { rows } = await loadVaultRows()
  const next = removePlatformCookies(rows, platformId)
  const updatedAtMs = await persistVaultRows(next)
  return summarizeCookieRows(next, {
    updatedAtMs,
    encryptionAvailable: cryptoAdapter.isEncryptionAvailable(),
  })
}

export async function clearCookieVault(): Promise<CookieVaultSummary> {
  await persistVaultRows([])
  return summarizeCookieRows([], {
    updatedAtMs: null,
    encryptionAvailable: cryptoAdapter.isEncryptionAvailable(),
  })
}

// Writes ONLY domain-scoped active cookies to an owner-only temp file for the exact duration of `run`, then deletes it.
export async function withVaultCookieFile<T>(
  url: string,
  signal: AbortSignal | undefined,
  run: (cookieArgs: string[]) => Promise<T>,
): Promise<{ matched: false } | { matched: true; value: T }> {
  signal?.throwIfAborted()
  const { rows } = await loadVaultRows()
  if (rows.length === 0) return { matched: false }
  const scoped = filterCookiesForUrl(rows, url)
  if (scoped.length === 0) return { matched: false }

  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-vault-'))
  const tempCookiePath = path.join(directory, 'cookies.txt')
  try {
    await lockDirectoryToCurrentUser(directory)
    await fs.writeFile(tempCookiePath, serializeNetscapeCookies(scoped), {
      mode: 0o600,
      flag: 'wx',
    })
    signal?.throwIfAborted()
    const value = await run(['--cookies', tempCookiePath])
    return { matched: true, value }
  } finally {
    await fs.rm(directory, { recursive: true, force: true }).catch(() => {})
  }
}

export async function cleanupOrphanedVaultTempDirs(): Promise<void> {
  try {
    const entries = await fs.readdir(os.tmpdir(), { withFileTypes: true })
    await Promise.all(
      entries
        .filter(entry => entry.isDirectory() && entry.name.startsWith('cortex-vault-'))
        .map(entry =>
          fs
            .rm(path.join(os.tmpdir(), entry.name), { recursive: true, force: true })
            .catch(() => {}),
        ),
    )
  } catch {
    // Ignore cleanup errors on startup.
  }
}
