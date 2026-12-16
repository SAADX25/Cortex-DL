// IPC handlers for local media endpoint info, full media probing, subtitle track discovery, external subtitles, screenshots, and diagnostics
import { app, dialog, ipcMain } from 'electron'
import log from 'electron-log'
import { existsSync, lstatSync, promises as fsPromises } from 'node:fs'
import path from 'node:path'
import { LIBRARY_EXTENSIONS, LIBRARY_VIDEO_EXTENSIONS } from '../../../Shared/mediaLibrary'
import type { PlayerClientCapabilities, PlayerSubtitleTrack } from '../../../Shared/types'
import { engineExecutionFailed, ensureEnginesReady } from '../engines/engineManager'
import { getBinaryPath } from '../paths'
import { spawnOwnedProcess } from '../processTree'
import { probePlayerMedia } from '../services/playbackEngine'
import type { IpcDependencies } from './handlers'

const SUBTITLE_SOURCE_EXTENSIONS = new Set<string>(
  LIBRARY_EXTENSIONS.map(ext => `.${ext.toLowerCase()}`),
)
const VIDEO_SUBTITLE_PROBE_EXTENSIONS = new Set<string>(
  LIBRARY_VIDEO_EXTENSIONS.map(ext => `.${ext.toLowerCase()}`),
)
const SIDECAR_SUBTITLE_EXTS = ['.lrc', '.vtt', '.srt', '.ass', '.ssa'] as const
const BITMAP_SUBTITLE_CODECS = new Set([
  'hdmv_pgs_subtitle',
  'pgssub',
  'dvd_subtitle',
  'dvdsub',
  'dvb_subtitle',
  'dvbsub',
  'xsub',
])

export function registerMediaIpcHandlers(deps: IpcDependencies): void {
  const {
    getWin,
    getMediaPort,
    getMediaToken,
    closeMediaSession,
    allowExternalSubtitle,
    getMediaRequestStats,
    trackMediaProcess,
    isMediaSessionClosed,
  } = deps

  ipcMain.handle(
    'cortexdl:probe-player-media',
    async (
      _event,
      filePath: string,
      playerSession: string,
      clientCaps?: PlayerClientCapabilities,
    ) => {
      if (isMediaSessionClosed(playerSession)) return null
      const normalized = filePath ? path.normalize(filePath) : ''
      if (!normalized || !existsSync(normalized)) return null
      const controller = new AbortController()
      const untrack = trackMediaProcess(playerSession, 'probe', () => controller.abort())
      try {
        if (isMediaSessionClosed(playerSession)) return null
        const resolved = await fsPromises.realpath(normalized)
        if (isMediaSessionClosed(playerSession)) return null
        return await probePlayerMedia(resolved, clientCaps, controller.signal)
      } catch (err) {
        if (!isMediaSessionClosed(playerSession) && !controller.signal.aborted) {
          log.warn('[MediaHandlers] Failed to probe player media:', err)
        }
        return null
      } finally {
        untrack()
      }
    },
  )

  ipcMain.handle(
    'cortexdl:select-external-subtitle',
    async (_event, playerSession: string): Promise<PlayerSubtitleTrack | null> => {
      if (isMediaSessionClosed(playerSession)) return null
      const win = getWin()
      if (!win) return null
      const result = await dialog.showOpenDialog(win, {
        title: 'Load Subtitle File',
        properties: ['openFile'],
        filters: [{ name: 'Subtitles & Lyrics', extensions: ['srt', 'vtt', 'lrc', 'ass', 'ssa'] }],
      })
      if (result.canceled || !result.filePaths.length) return null
      const picked = path.normalize(result.filePaths[0])
      const resolved = await fsPromises.realpath(picked)
      const stat = await fsPromises.stat(resolved)
      if (!stat.isFile()) return null
      const ext = path.extname(resolved).toLowerCase()
      if (!SIDECAR_SUBTITLE_EXTS.includes(ext as (typeof SIDECAR_SUBTITLE_EXTS)[number]))
        return null
      allowExternalSubtitle?.(playerSession, resolved)
      const baseName = path.basename(resolved, ext)
      return {
        label: baseName,
        language: 'und',
        filePath: resolved,
        isEmbedded: false,
        isExternal: true,
        format: ext.slice(1) as 'vtt' | 'srt' | 'ass' | 'ssa' | 'lrc',
      }
    },
  )

  ipcMain.handle(
    'cortexdl:save-player-screenshot',
    async (_event, pngDataUrl: string, suggestedName: string): Promise<string> => {
      const prefix = 'data:image/png;base64,'
      if (!pngDataUrl.startsWith(prefix)) throw new Error('Invalid screenshot format')
      const base64 = pngDataUrl.slice(prefix.length)
      const buffer = Buffer.from(base64, 'base64')
      // Verify PNG magic signature.
      if (
        buffer.length < 16 ||
        buffer[0] !== 0x89 ||
        buffer[1] !== 0x50 ||
        buffer[2] !== 0x4e ||
        buffer[3] !== 0x47
      ) {
        throw new Error('Invalid PNG image data')
      }
      const picturesDir = (() => {
        try {
          return app.getPath('pictures')
        } catch {
          return app.getPath('downloads')
        }
      })()
      const outputDir = path.join(picturesDir, 'Cortex DL Screenshots')
      await fsPromises.mkdir(outputDir, { recursive: true })
      const safeStem =
        suggestedName
          .replace(/[/\\:*?"<>|]/g, '')
          .trim()
          .slice(0, 80) || 'screenshot'
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const filePath = path.join(outputDir, `${safeStem}-${stamp}.png`)
      await fsPromises.writeFile(filePath, buffer)
      return filePath
    },
  )

  ipcMain.handle(
    'cortexdl:get-media-fps',
    async (_event, filePath: string, playerSession: string) => {
      if (isMediaSessionClosed(playerSession)) return null
      let untrack = () => {}
      try {
        const { MediaProcessor } = await import('../engines/MediaProcessor')
        if (isMediaSessionClosed(playerSession)) return null
        const processor = new MediaProcessor()
        untrack = trackMediaProcess(playerSession, 'probe', () => processor.killAll())
        if (isMediaSessionClosed(playerSession)) return null
        return await processor.getFps(filePath)
      } catch (err) {
        log.error('Failed to get media FPS:', err)
        return null
      } finally {
        untrack()
      }
    },
  )

  ipcMain.handle('cortexdl:get-media-port', async () => {
    await deps.mediaReadyPromise
    return getMediaPort()
  })

  ipcMain.handle('cortexdl:get-media-endpoint', async () => {
    await deps.mediaReadyPromise
    return { port: getMediaPort(), token: getMediaToken() }
  })

  ipcMain.handle('cortexdl:close-media-session', (_event, session: string) => {
    return closeMediaSession(session)
  })

  ipcMain.handle('cortexdl:get-media-diagnostics', async () => {
    if (app.isPackaged && process.env.CORTEX_DL_MEDIA_DIAGNOSTICS !== '1') return null
    return {
      processMetrics: app.getAppMetrics().map(metric => ({
        pid: metric.pid,
        type: metric.type,
        memory: metric.memory,
      })),
      mainMemory: await process.getProcessMemoryInfo(),
      requests: getMediaRequestStats(),
    }
  })

  ipcMain.handle(
    'cortexdl:get-subtitles',
    async (_event, videoPath: string, playerSession: string) => {
      try {
        if (isMediaSessionClosed(playerSession)) return []
        const normalizedVideoPath = videoPath ? path.normalize(videoPath) : ''
        if (!normalizedVideoPath || !existsSync(normalizedVideoPath)) return []
        const stat = lstatSync(normalizedVideoPath)
        if (stat.isSymbolicLink() || !stat.isFile()) return []

        const ext = path.extname(normalizedVideoPath)
        if (!SUBTITLE_SOURCE_EXTENSIONS.has(ext.toLowerCase())) return []
        const dir = path.dirname(normalizedVideoPath)
        const baseName = path.basename(normalizedVideoPath, ext)
        const files = await fsPromises.readdir(dir)
        const subtitles: PlayerSubtitleTrack[] = []

        const baseLower = baseName.toLowerCase()
        for (const file of files) {
          const lower = file.toLowerCase()
          const matchedExt = SIDECAR_SUBTITLE_EXTS.find(subExt => lower.endsWith(subExt))
          if (!matchedExt) continue
          const isExact = lower === baseLower + matchedExt
          const isSuffixed = lower.startsWith(baseLower + '.')
          if (!isExact && !isSuffixed) continue
          const fullSubPath = path.join(dir, file)
          try {
            const subResolved = await fsPromises.realpath(fullSubPath)
            const subStat = await fsPromises.stat(subResolved)
            if (!subStat.isFile() || subStat.size <= 0 || subStat.size > 5 * 1024 * 1024) continue
            allowExternalSubtitle?.(playerSession, subResolved)
            const namePart = file.slice(baseName.length, -matchedExt.length)
            const rawTag = namePart.replace(/^\./, '')
            const langCode = rawTag.split('.')[0] || 'und'
            const fmt = matchedExt.slice(1) as 'vtt' | 'srt' | 'ass' | 'ssa' | 'lrc'
            const label = rawTag
              ? `${rawTag.toUpperCase()} (${fmt.toUpperCase()})`
              : fmt.toUpperCase()
            subtitles.push({
              label,
              language: langCode,
              filePath: subResolved,
              isEmbedded: false,
              format: fmt,
            })
          } catch {
            continue
          }
        }
        // Prefer synced lyrics (.lrc) first for audio files, and VTT/SRT first for video files.
        const isVideo = VIDEO_SUBTITLE_PROBE_EXTENSIONS.has(ext.toLowerCase())
        const rank = (fmt?: string) =>
          isVideo
            ? ({ vtt: 0, srt: 1, ass: 2, ssa: 3, lrc: 4 }[fmt ?? ''] ?? 5)
            : ({ lrc: 0, vtt: 1, srt: 2, ass: 3, ssa: 4 }[fmt ?? ''] ?? 5)
        subtitles.sort((a, b) => rank(a.format) - rank(b.format))

        try {
          await ensureEnginesReady(['ffprobe'])
          const ffprobePath = getBinaryPath('ffprobe')
          if (existsSync(ffprobePath) && VIDEO_SUBTITLE_PROBE_EXTENSIONS.has(ext.toLowerCase())) {
            if (isMediaSessionClosed(playerSession)) return []
            const probeData = await new Promise<string>((resolve, reject) => {
              let output = ''
              const p = spawnOwnedProcess(
                ffprobePath,
                [
                  '-v',
                  'error',
                  '-show_entries',
                  'stream=index,codec_name:stream_tags=language,title,handler_name',
                  '-select_streams',
                  's',
                  '-of',
                  'json',
                  videoPath,
                ],
                { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
              )
              const untrack = trackMediaProcess(playerSession, 'probe', () => p.kill())
              const timer = setTimeout(() => p.kill(), 15_000)
              timer.unref()

              p.stdout?.on('data', d => {
                output += d.toString()
                if (output.length > 1024 * 1024) p.kill()
              })
              p.on('close', code => {
                clearTimeout(timer)
                untrack()
                if (code === 0) resolve(output)
                else reject(new Error('ffprobe failed'))
              })
              p.on('error', error => engineExecutionFailed('ffprobe', error))
              p.on('error', err => {
                clearTimeout(timer)
                untrack()
                reject(err)
              })
            })

            const parsed = JSON.parse(probeData)
            if (parsed && Array.isArray(parsed.streams)) {
              for (const stream of parsed.streams) {
                if (BITMAP_SUBTITLE_CODECS.has((stream.codec_name ?? '').toLowerCase())) continue
                const langCode = stream.tags?.title || stream.tags?.language || 'Unknown'
                const label =
                  stream.tags?.title ||
                  (stream.tags?.handler_name !== 'SubtitleHandler'
                    ? stream.tags?.handler_name
                    : undefined) ||
                  langCode.toUpperCase()
                subtitles.push({
                  label: `[Embedded] ${label}`,
                  language: langCode,
                  isEmbedded: true,
                  streamIndex: stream.index,
                  format: 'embedded',
                })
              }
            }
          }
        } catch (err) {
          if (!isMediaSessionClosed(playerSession)) {
            log.error('[handlers] Failed to probe embedded subtitles:', err)
          }
        }

        return subtitles
      } catch (err) {
        log.error('Failed to get subtitles:', err)
        return []
      }
    },
  )
}
