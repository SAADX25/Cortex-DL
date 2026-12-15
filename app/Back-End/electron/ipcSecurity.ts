// IPC security gate restricting channels to the main window's main frame and validating arguments.
import { ipcMain, type BrowserWindow } from 'electron'
import path from 'node:path'
import {
  validateRetranslateRequest,
  validateSmartSubtitleRequest,
  validateSubtitleRequest,
} from '../../Shared/localSubtitles'
import { isValidCookieVaultPlatformId } from '../../Shared/cookieVault'

const SESSION_ID_RE = /^[a-zA-Z0-9-]{1,80}$/
const TRIM_SESSION_ID_RE = /^trim-[a-zA-Z0-9-]{1,75}$/

function isUnsafePath(value: unknown): boolean {
  return (
    typeof value !== 'string' ||
    value.length > 32767 ||
    value.includes('\0') ||
    !path.isAbsolute(value) ||
    /^\\\\/.test(value) ||
    /^\/\//.test(value)
  )
}

export function validateIpcArguments(channel: string, args: unknown[]): void {
  const first = args[0]
  if (channel.startsWith('cortexdl:library:')) {
    const operation = channel.slice('cortexdl:library:'.length)
    if (['list', 'select'].includes(operation)) {
      if (args.length) throw new Error('Invalid library operation')
    } else if (operation === 'check') {
      if (
        args.length !== 1 ||
        !Array.isArray(first) ||
        first.length > 32 ||
        first.some(value => typeof value !== 'string' || !/^[\w-]{1,128}$/.test(value))
      )
        throw new Error('Invalid library items')
    } else if (operation === 'add') {
      if (
        args.length !== 1 ||
        !Array.isArray(first) ||
        first.length > 10000 ||
        first.some(value => isUnsafePath(value))
      )
        throw new Error('Invalid library paths')
    } else if (['artwork-select', 'artwork-remove', 'artwork-embed'].includes(operation)) {
      if (
        args.length < 1 ||
        args.length > 2 ||
        typeof first !== 'string' ||
        !/^[\w-]{1,128}$/.test(first) ||
        (args.length === 2 && typeof args[1] !== 'boolean')
      )
        throw new Error('Invalid library item')
    } else if (
      !['remove', 'play', 'relocate', 'thumbnail', 'artwork-info'].includes(operation) ||
      args.length !== 1 ||
      typeof first !== 'string' ||
      !/^[\w-]{1,128}$/.test(first)
    )
      throw new Error('Invalid library item')
  }
  if (channel.startsWith('cortexdl:subtitle-files:')) {
    if (typeof first !== 'string' || !/^[\w-]{1,128}$/.test(first))
      throw new Error('Invalid download ID')
    if (channel.endsWith(':merge')) {
      if (
        args.length !== 3 ||
        typeof args[1] !== 'string' ||
        args[1].length > 255 ||
        /[/\\\0]/.test(args[1]) ||
        !/\.(srt|vtt)$/i.test(args[1]) ||
        !['mp4', 'mkv'].includes(String(args[2]))
      )
        throw new Error('Invalid subtitle merge')
    } else if (args.length !== 1) throw new Error('Invalid subtitle operation')
  }
  if (channel === 'cortexdl:subtitles:start') validateSubtitleRequest(first)
  if (channel === 'cortexdl:subtitles:start-smart') validateSmartSubtitleRequest(first)
  if (channel === 'cortexdl:subtitles:retranslate') validateRetranslateRequest(first)
  if (
    channel === 'cortexdl:subtitles:clear' &&
    (typeof first !== 'string' || !/^[\w-]{0,128}$/.test(first) || args.length !== 1)
  )
    throw new Error('Invalid subtitle session ID')
  if (
    channel === 'cortexdl:subtitles:install' &&
    (!['accurate', 'fast', 'lite', 'mini'].includes(String(first)) ||
      (args[1] !== null && !['standard', 'quality'].includes(String(args[1]))) ||
      (args[2] !== undefined && !['auto', 'cpu'].includes(String(args[2]))))
  )
    throw new Error('Invalid subtitle models')
  if (
    ['cortexdl:subtitles:cancel', 'cortexdl:subtitles:export', 'cortexdl:subtitles:embed'].includes(
      channel,
    ) &&
    (typeof first !== 'string' || !/^[\w-]{1,128}$/.test(first))
  )
    throw new Error('Invalid subtitle operation ID')
  if (
    channel === 'cortexdl:subtitles:embed' &&
    (!Array.isArray(args[1]) ||
      args[1].length > 50000 ||
      args.length > 4 ||
      (args[2] !== undefined && !['mp4', 'mkv'].includes(String(args[2]))) ||
      (args[3] !== undefined && typeof args[3] !== 'boolean'))
  )
    throw new Error('Invalid subtitle embedding')
  if (
    channel === 'cortexdl:subtitles:export' &&
    (!Array.isArray(args[1]) ||
      args[1].length > 50000 ||
      !['srt', 'vtt', 'lrc'].includes(String(args[2])) ||
      args.length > 4 ||
      (args[3] !== undefined && typeof args[3] !== 'boolean'))
  )
    throw new Error('Invalid subtitle export')
  if (
    channel === 'cortexdl:analyze-url' &&
    (args.length > 2 ||
      (args[1] !== undefined && (typeof args[1] !== 'string' || args[1].length > 128)))
  )
    throw new Error('Invalid analysis arguments')
  if (
    channel === 'cortexdl:cancel-analysis' &&
    (args.length !== 1 || typeof first !== 'string' || first.length > 128)
  )
    throw new Error('Invalid analysis arguments')
  const paths = ['open-folder', 'open-file', 'get-media-fps', 'get-subtitles', 'probe-player-media']
  if (paths.some(name => channel === `cortexdl:${name}`)) {
    if (isUnsafePath(first)) throw new Error('Invalid file path')
    // Allowlist media/text extensions so open-file can never launch executables or scripts.
    if (
      channel.endsWith('open-file') &&
      !/\.(?:mp4|mkv|webm|avi|mov|ogv|m4v|flv|ts|m2ts|mts|wmv|3gp|mpg|mpeg|vob|mxf|gif|mp3|m4a|aac|opus|flac|wav|ogg|wma|aiff|aif|alac|ape|wv|mka|ac3|dts|amr|srt|vtt|ass|ssa|lrc|txt|png)$/i.test(
        first as string,
      )
    )
      throw new Error('Only media and text files can be opened')
    if (
      (channel === 'cortexdl:get-media-fps' || channel === 'cortexdl:get-subtitles') &&
      (args.length !== 2 || typeof args[1] !== 'string' || !SESSION_ID_RE.test(args[1]))
    )
      throw new Error('Invalid media session')
    if (channel === 'cortexdl:probe-player-media') {
      if (
        args.length < 2 ||
        args.length > 3 ||
        typeof args[1] !== 'string' ||
        !SESSION_ID_RE.test(args[1]) ||
        (args[2] !== undefined && (typeof args[2] !== 'object' || args[2] === null))
      )
        throw new Error('Invalid media probe arguments')
    }
  }
  if (
    channel === 'cortexdl:select-external-subtitle' &&
    (args.length !== 1 || typeof first !== 'string' || !SESSION_ID_RE.test(first))
  )
    throw new Error('Invalid media session')
  if (channel === 'cortexdl:save-player-screenshot') {
    if (
      args.length !== 2 ||
      typeof first !== 'string' ||
      !first.startsWith('data:image/png;base64,') ||
      first.length > 28 * 1024 * 1024 ||
      typeof args[1] !== 'string' ||
      args[1].length > 200
    )
      throw new Error('Invalid screenshot payload')
  }
  if (
    channel === 'cortexdl:close-media-session' &&
    (args.length !== 1 || typeof first !== 'string' || !SESSION_ID_RE.test(first))
  )
    throw new Error('Invalid media session')
  if (
    channel === 'cortexdl:get-trim-preview-streams' &&
    (args.length !== 2 || typeof args[1] !== 'string' || !TRIM_SESSION_ID_RE.test(args[1]))
  )
    throw new Error('Invalid trim session')
  if (
    channel === 'cortexdl:get-direct-stream-url' &&
    (args.length > 2 ||
      (args[1] !== undefined && (typeof args[1] !== 'string' || !SESSION_ID_RE.test(args[1]))))
  )
    throw new Error('Invalid media session')
  if (
    channel === 'cortexdl:set-concurrency' &&
    (!Number.isInteger(first) || Number(first) < 1 || Number(first) > 20)
  )
    throw new Error('Invalid concurrency')
  if (
    (channel === 'cortexdl:cookies:summary' ||
      channel === 'cortexdl:cookies:import' ||
      channel === 'cortexdl:cookies:clear') &&
    args.length > 0
  )
    throw new Error('Invalid cookie vault operation')
  if (
    channel === 'cortexdl:cookies:remove-platform' &&
    (args.length !== 1 || !isValidCookieVaultPlatformId(first))
  )
    throw new Error('Invalid cookie vault platform')
  if (
    [
      'cortexdl:update:state',
      'cortexdl:update:download',
      'cortexdl:update:cancel',
      'cortexdl:check-for-updates',
      'cortexdl:restart-app',
    ].includes(channel) &&
    args.length > 0
  )
    throw new Error('Invalid update operation')
  if (
    /^cortexdl:downloads:(pause|resume|cancel|delete)$/.test(channel) &&
    (typeof first !== 'string' || !/^[\w-]{1,128}$/.test(first))
  )
    throw new Error('Invalid task ID')
  if (channel === 'cortexdl:downloads:delete' && typeof args[1] !== 'boolean')
    throw new Error('Invalid delete flag')
  if (
    channel === 'cortexdl:secure-save' &&
    (args.length !== 2 || args.some(arg => typeof arg !== 'string' || arg.length > 65536))
  )
    throw new Error('Invalid secure data')
  if (
    channel === 'cortexdl:secure-get' &&
    (args.length !== 1 || typeof first !== 'string' || first.length > 65536)
  )
    throw new Error('Invalid secure data')
  if (
    [
      'cortexdl:analyze-url',
      'cortexdl:open-external',
      'cortexdl:get-direct-stream-url',
      'cortexdl:get-trim-preview-streams',
      'cortexdl:download-comments',
      'cortexdl:fetch-thumbnail',
    ].includes(channel)
  ) {
    if (typeof first !== 'string' || first.length > 16384) throw new Error('Invalid URL')
    const url = new URL(first)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('URL must be HTTP or HTTPS')
  }
}

export function installIpcBoundary(getWin: () => BrowserWindow | null): void {
  // Wrap ipcMain.handle/on before handlers register so every channel inherits sender and schema checks.
  const handle = ipcMain.handle.bind(ipcMain)
  ipcMain.handle = (channel, listener) =>
    handle(channel, (event, ...args) => {
      const win = getWin()
      if (
        !win ||
        event.sender !== win.webContents ||
        event.senderFrame !== win.webContents.mainFrame
      )
        throw new Error('Unauthorized IPC sender')
      validateIpcArguments(channel, args)
      return listener(event, ...args)
    })
  const on = ipcMain.on.bind(ipcMain)
  ipcMain.on = (channel, listener) =>
    on(channel, (...args: any[]) => {
      if (channel.startsWith('cortexdl:') || channel === 'log-message') {
        const event = args[0]
        const win = getWin()
        if (
          !win ||
          event?.sender !== win.webContents ||
          event?.senderFrame !== win.webContents.mainFrame
        )
          return
      }
      listener(args[0], ...args.slice(1))
    })
}
