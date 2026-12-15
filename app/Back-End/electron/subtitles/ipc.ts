// IPC registration for smart & local subtitle generation, retranslation, export, and MP4/MKV embedding.
import { app, dialog, ipcMain, type BrowserWindow } from 'electron'
import path from 'node:path'
import {
  type SpeechModel,
  type TranslationModel,
  type SubtitleRequest,
  type SmartSubtitleRequest,
  type SubtitleRetranslateRequest,
  type SubtitleExportFormat,
  type SubtitleEmbedFormat,
  type SubtitleCue,
} from '../../../Shared/localSubtitles'
import { SubtitleAssets } from './assets'
import { LocalSubtitleService } from './service'

let service: LocalSubtitleService | null = null

export function registerLocalSubtitleIpc(getWin: () => BrowserWindow | null): void {
  // Lazily construct the service on first IPC call so startup doesn't touch subtitle state unless used.
  const get = () =>
    (service ??= new LocalSubtitleService(
      new SubtitleAssets(path.join(app.getPath('userData'), 'local-subtitles')),
    ))
  ipcMain.handle('cortexdl:subtitles:state', () => get().state)
  ipcMain.handle('cortexdl:subtitles:readiness', () => get().assets.readiness())
  ipcMain.handle(
    'cortexdl:subtitles:install',
    (_event, speech: SpeechModel, translation: TranslationModel | null, compute?: 'auto' | 'cpu') =>
      get().install(speech, translation, compute),
  )
  ipcMain.handle('cortexdl:subtitles:start', (_event, request: SubtitleRequest) =>
    get().start(request),
  )
  ipcMain.handle('cortexdl:subtitles:start-smart', (_event, request: SmartSubtitleRequest) =>
    get().startSmart(request),
  )
  ipcMain.handle('cortexdl:subtitles:retranslate', (_event, request: SubtitleRetranslateRequest) =>
    get().retranslateDocument(request),
  )
  ipcMain.handle('cortexdl:subtitles:cancel', (_event, id: string) => get().cancel(id))
  ipcMain.handle('cortexdl:subtitles:clear', (_event, id: string) => get().clear(id))
  ipcMain.handle('cortexdl:subtitles:select', async () => {
    const win = getWin()
    if (!win || get().busy) return null
    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [
        {
          name: 'Video and audio',
          extensions: [
            'mp4',
            'mkv',
            'webm',
            'mov',
            'avi',
            'm4v',
            'ogv',
            'mp3',
            'wav',
            'm4a',
            'aac',
            'opus',
            'flac',
            'ogg',
            'wma',
          ],
        },
      ],
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle(
    'cortexdl:subtitles:export',
    async (
      _event,
      id: string,
      cues: SubtitleCue[],
      format: SubtitleExportFormat,
      bilingual?: boolean,
    ) => {
      const win = getWin(),
        document = get().state.document
      if (!win || !document || document.id !== id || get().busy)
        throw new Error('Subtitle document is not ready')
      if (!['srt', 'vtt', 'lrc'].includes(format)) throw new Error('Invalid subtitle format')
      const safeBase = document.name.replace(/[<>:"/\\|?*]/g, '_')
      const suffix = bilingual ? `${document.targetLanguage}.dual` : document.targetLanguage
      // External music players (VLC, MusicBee, Foobar2000, Poweramp) require exact basename.lrc to auto-load lyrics.
      const name = format === 'lrc' ? `${safeBase}.lrc` : `${safeBase}.${suffix}.${format}`
      const filterName = format === 'lrc' ? 'LRC Synced Lyrics' : format.toUpperCase()
      const result = await dialog.showSaveDialog(win, {
        defaultPath: document.localFile ? path.join(path.dirname(document.localFile), name) : name,
        filters: [{ name: filterName, extensions: [format] }],
      })
      if (result.canceled || !result.filePath) return null
      await get().exportDocument(id, cues, format, result.filePath, {
        bilingual: Boolean(bilingual),
      })
      return result.filePath
    },
  )
  ipcMain.handle(
    'cortexdl:subtitles:embed',
    async (
      _event,
      id: string,
      cues: SubtitleCue[],
      format: SubtitleEmbedFormat = 'mkv',
      bilingual?: boolean,
    ) => {
      const win = getWin(),
        document = get().state.document
      if (!win || !document?.localFile || document.id !== id || get().busy)
        throw new Error('Subtitle video is not ready')
      const ext: SubtitleEmbedFormat = format === 'mp4' ? 'mp4' : 'mkv'
      const result = await dialog.showSaveDialog(win, {
        defaultPath: path.join(
          path.dirname(document.localFile),
          `${document.name}.subtitled.${ext}`,
        ),
        filters:
          ext === 'mp4'
            ? [
                { name: 'MP4 Video with subtitles', extensions: ['mp4'] },
                { name: 'MKV Video with subtitles', extensions: ['mkv'] },
              ]
            : [
                { name: 'MKV Video with subtitles', extensions: ['mkv'] },
                { name: 'MP4 Video with subtitles', extensions: ['mp4'] },
              ],
      })
      if (result.canceled || !result.filePath) return null
      return get().embedDocument(id, cues, result.filePath, { bilingual: Boolean(bilingual) })
    },
  )
}

export async function stopLocalSubtitles(): Promise<void> {
  await service?.dispose()
}
