// End-to-end local subtitle pipeline: media ingest, Whisper transcription with GPU fallback, LLM translation, and export/embed.
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import {
  type SubtitleCue,
  type SubtitleDocument,
  type SubtitleExportFormat,
  type SubtitleLanguage,
  type SubtitleRequest,
  type SubtitleRetranslateRequest,
  type SmartSubtitleRequest,
  type SubtitleState,
  type SpeechModel,
  type TranslationModel,
  isSubtitleLanguage,
  validateRetranslateRequest,
  validateSmartSubtitleRequest,
  validateSubtitleRequest,
} from '../../../Shared/localSubtitles'
import { getBinaryPath } from '../paths'
import { ensureEnginesReady } from '../engines/engineManager'
import { getJsRuntimeArgs, checkJsRuntime } from '../engines/ytdlpService'
import {
  probeMediaFile,
  validateSubtitleMedia,
  subtitleLanguageTag,
} from '../services/mediaService'
import { SubtitleAssets } from './assets'
import { SubtitleProcesses } from './process'
import {
  parseSpeechRecognition,
  serializeLrc,
  serializeSubtitles,
  validateCues,
} from '../../../Shared/subtitleCues'
import { startTranslator } from './translator'
import {
  extractEmbeddedSubtitles,
  fetchPlatformCaptions,
  fetchSyncedLyrics,
  translateCuesFast,
  type InstantSubtitleResult,
} from './instantEngine'
import {
  isYouTubeAuthRequiredError,
  isYouTubeUrl,
  YOUTUBE_AUTH_REQUIRED_CODE,
  youtubeErrorCode,
} from '../../../Shared/platforms/youtube'
import { pinterestErrorCode } from '../../../Shared/platforms/pinterest'
import {
  isAuthRequiredError,
  PLATFORM_AUTH_REQUIRED_CODE,
  platformAuthErrorCode,
} from '../../../Shared/cookieVault'
import { withVaultCookieFile } from '../services/cookieVaultService'
import { isPinterestUrl, isThreadsUrl } from '../../../Shared/platforms'
import { resolvePinterestUrl, resolveThreadsMedia, selectThreadsDownloadPlan } from '../platforms'
import { detectNvidiaGpu, selectVulkanDevice, translationGpuLayers } from './gpu'

export class LocalSubtitleService {
  state: SubtitleState = { id: '', stage: 'idle', progress: null }
  private operation: { controller: AbortController; settled: Promise<void> } | null = null
  private speechCache: {
    key: string
    language: string
    cues: SubtitleCue[]
    duration: number
    name: string
    acceleration: NonNullable<SubtitleState['acceleration']>
  } | null = null
  constructor(readonly assets: SubtitleAssets) {}
  get busy(): boolean {
    return !!this.operation
  }
  private begin(
    stage: SubtitleState['stage'],
    work: (signal: AbortSignal) => Promise<void>,
    mode?: 'smart' | 'local',
  ): string {
    if (this.busy) throw new Error('LOCAL_SUBTITLES_BUSY')
    const id = randomUUID(),
      controller = new AbortController()
    this.state = { id, mode, stage, progress: null }
    const settled = Promise.resolve()
      .then(() => work(controller.signal))
      .catch(error => {
        this.state = {
          ...this.state,
          stage: controller.signal.aborted ? 'canceled' : 'error',
          error: controller.signal.aborted
            ? undefined
            : (pinterestErrorCode(error) ??
              platformAuthErrorCode(error) ??
              youtubeErrorCode(error) ??
              (error instanceof Error ? error.message : 'Local subtitles failed')),
          progress: null,
        }
      })
      .finally(() => {
        this.operation = null
      })
    this.operation = { controller, settled }
    return id
  }
  install(
    speech: SpeechModel,
    translation: TranslationModel | null,
    compute: 'auto' | 'cpu' = 'auto',
  ): string {
    if (
      !['accurate', 'fast', 'lite', 'mini'].includes(speech) ||
      (translation !== null && !['standard', 'quality'].includes(translation)) ||
      !['auto', 'cpu'].includes(compute)
    )
      throw new Error('Invalid local subtitle model')
    return this.begin('installing', async signal => {
      await this.assets.install(
        speech,
        translation,
        signal,
        (progress, detail) => {
          this.state = { ...this.state, progress, detail }
        },
        compute,
      )
      signal.throwIfAborted()
      this.state = { ...this.state, stage: 'idle', progress: null, detail: 'installed' }
    })
  }
  start(request: SubtitleRequest): string {
    validateSubtitleRequest(request)
    return this.begin('preparing', signal => this.generate(request, signal), 'local')
  }
  startSmart(request: SmartSubtitleRequest): string {
    validateSmartSubtitleRequest(request)
    return this.begin('preparing', signal => this.generateSmart(request, signal), 'smart')
  }
  retranslateDocument(request: SubtitleRetranslateRequest): string {
    validateRetranslateRequest(request)
    if (this.busy || this.state.document?.id !== request.id)
      throw new Error('Subtitle document is not ready')
    const snapshot: SubtitleDocument = {
      ...this.state.document,
      cues: this.state.document.cues.map(cue => ({ ...cue })),
    }
    const mode = this.state.mode ?? (request.mode === 'fast' ? 'smart' : 'local')
    return this.begin(
      'translating',
      async signal => {
        const doc: SubtitleDocument = {
          ...snapshot,
          id: this.state.id,
          cues: snapshot.cues.map(cue => ({ ...cue })),
        }
        this.state = { ...this.state, document: doc, detail: 'fast-translate' }
        if (
          request.targetLanguage === 'original' ||
          (doc.sourceLanguage && request.targetLanguage === doc.sourceLanguage)
        ) {
          doc.cues = doc.cues.map(cue => ({ ...cue, text: cue.original }))
          doc.targetLanguage = doc.sourceLanguage || 'original'
          validateCues(doc.cues, doc.duration)
          this.state = {
            ...this.state,
            stage: 'ready',
            progress: 100,
            detail: undefined,
            document: doc,
          }
          return
        }
        if (request.mode === 'fast') {
          const translated = await translateCuesFast(
            doc.cues,
            doc.sourceLanguage || 'auto',
            request.targetLanguage,
            signal,
            progress => {
              this.state = { ...this.state, progress }
            },
          )
          doc.cues = translated.cues
          if (
            (!doc.sourceLanguage || doc.sourceLanguage === 'auto') &&
            translated.detectedSourceLanguage
          ) {
            doc.sourceLanguage = translated.detectedSourceLanguage
          }
          doc.targetLanguage = request.targetLanguage
          validateCues(doc.cues, doc.duration)
          signal.throwIfAborted()
          this.state = {
            ...this.state,
            stage: 'ready',
            progress: 100,
            detail: undefined,
            document: doc,
          }
          return
        }
        // Local LLM retranslation using TranslateGemma.
        const translationModel = request.translationModel ?? 'standard'
        const ready = await this.assets.readiness()
        if (!ready.translation[translationModel]) throw new Error('LOCAL_SUBTITLES_NOT_INSTALLED')
        if (translationModel === 'quality' && ready.ramGB < 24)
          throw new Error('LOCAL_SUBTITLES_MEMORY')
        if (!isSubtitleLanguage(doc.sourceLanguage))
          throw new Error(
            'Select the spoken language; automatic language detection could not identify a supported translation language',
          )
        const processes = new SubtitleProcesses(signal)
        try {
          await this.runLocalTranslation(
            doc,
            doc.sourceLanguage,
            request.targetLanguage,
            translationModel,
            request.compute ?? 'auto',
            processes,
            signal,
          )
          validateCues(doc.cues, doc.duration)
          signal.throwIfAborted()
          this.state = {
            ...this.state,
            stage: 'ready',
            progress: 100,
            detail: undefined,
            document: doc,
          }
        } finally {
          await processes.stop()
        }
      },
      mode,
    )
  }
  async cancel(id: string): Promise<void> {
    if (this.operation && this.state.id === id) {
      this.operation.controller.abort()
      await this.operation.settled
    }
  }
  clear(id: string): SubtitleState {
    if (this.busy) throw new Error('LOCAL_SUBTITLES_BUSY')
    if (id !== this.state.id) throw new Error('Subtitle session has changed')
    this.speechCache = null
    this.state = { id: '', stage: 'idle', progress: null }
    return this.state
  }
  async dispose(): Promise<void> {
    if (this.operation) await this.cancel(this.state.id)
    this.clear(this.state.id)
  }
  private async runLocalTranslation(
    document: SubtitleDocument,
    sourceLanguage: SubtitleLanguage,
    targetLanguage: SubtitleLanguage,
    modelName: TranslationModel,
    compute: 'auto' | 'cpu',
    processes: SubtitleProcesses,
    signal: AbortSignal,
  ): Promise<void> {
    this.state = {
      ...this.state,
      stage: 'translating',
      progress: null,
      detail: undefined,
      acceleration: {
        speech: this.state.acceleration?.speech ?? 'cpu',
        translation: 'cpu',
        device: this.state.acceleration?.device,
        compact: this.state.acceleration?.compact,
      },
    }
    const translationModel = (await this.assets.locate(modelName))!
    const translationGpu = compute !== 'cpu' ? await detectNvidiaGpu(signal) : null
    const gpuTranslator = translationGpu ? await this.assets.locate('llamaGpu') : null
    let translator: Awaited<ReturnType<typeof startTranslator>> | undefined
    // Try Vulkan GPU offloading for llama-server first, falling back to CPU on any startup failure.
    if (gpuTranslator && translationGpu) {
      try {
        let output = ''
        await processes.run(gpuTranslator, ['--list-devices'], text => {
          output += text
        })
        const device = selectVulkanDevice(output, translationGpu.name),
          layers = translationGpuLayers(modelName, translationGpu.freeMB)
        if (device && layers) {
          translator = await startTranslator(gpuTranslator, translationModel, processes, {
            device,
            layers,
          })
          this.state = {
            ...this.state,
            acceleration: { ...this.state.acceleration!, translation: 'gpu' },
          }
        }
      } catch {
        signal.throwIfAborted()
        await processes.stop()
        this.state = { ...this.state, detail: 'gpu-fallback' }
      }
    }
    translator ??= await startTranslator(
      (await this.assets.locate('llama'))!,
      translationModel,
      processes,
    )

    const translated: SubtitleCue[] = []
    // Memoize repeated cue text (choruses, recurring lines) to cut redundant LLM calls.
    const memo = new Map<string, string>()
    for (const cue of document.cues) {
      signal.throwIfAborted()
      const text =
        memo.get(cue.original) ?? (await translator(cue.original, sourceLanguage, targetLanguage))
      memo.set(cue.original, text)
      translated.push({
        ...cue,
        text,
        review: cue.review || text.length > 84 || text.length / (cue.end - cue.start) > 25,
      })
      this.state = { ...this.state, progress: (translated.length / document.cues.length) * 100 }
    }
    document.cues = translated
    document.targetLanguage = targetLanguage
  }
  private async findInstalledSpeechFallback(): Promise<SpeechModel | null> {
    const ready = await this.assets.readiness()
    for (const model of ['fast', 'lite', 'mini', 'accurate'] as const) {
      if (ready.speech[model]) return model
    }
    return null
  }
  private async generateSmart(request: SmartSubtitleRequest, signal: AbortSignal): Promise<void> {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-subtitles-'))
    const processes = new SubtitleProcesses(signal)
    const input = request.source.trim()
    const recognitionMode = request.recognitionMode ?? 'speech'
    const preference = request.sourcePreference ?? 'auto'
    const songQuery = request.songQuery?.trim() || undefined
    let localFile: string | undefined
    let found: InstantSubtitleResult | null = null

    try {
      if (/^https?:\/\//i.test(input)) {
        const url = new URL(input)
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
          throw new Error('Invalid media URL')

        let resolvedUrl = input
        if (isPinterestUrl(resolvedUrl)) {
          resolvedUrl = await resolvePinterestUrl(resolvedUrl, signal)
        }

        if (preference === 'lyrics' && songQuery) {
          this.state = {
            ...this.state,
            stage: 'preparing',
            detail: 'searching-lyrics',
            progress: 25,
          }
          found = await fetchSyncedLyrics({ query: songQuery }, signal)
        } else {
          this.state = {
            ...this.state,
            stage: 'preparing',
            detail: 'fetching-captions',
            progress: 20,
          }
          const outcome = await fetchPlatformCaptions(
            resolvedUrl,
            {
              sourceLanguage: request.sourceLanguage,
              targetLanguage: request.targetLanguage,
              tempDir: directory,
            },
            processes,
            signal,
          )
          signal.throwIfAborted()
          const preferLyrics =
            preference === 'lyrics' || (recognitionMode === 'music' && Boolean(songQuery))
          if (preferLyrics) {
            this.state = {
              ...this.state,
              stage: 'preparing',
              detail: 'searching-lyrics',
              progress: 45,
            }
            found =
              (await fetchSyncedLyrics(
                {
                  query: songQuery ?? outcome.meta.title,
                  artist: songQuery ? undefined : outcome.meta.artist,
                  track: songQuery ? undefined : outcome.meta.track,
                  durationSec: outcome.meta.duration,
                },
                signal,
              )) ?? outcome.result
          } else {
            found = outcome.result
            if (!found) {
              this.state = {
                ...this.state,
                stage: 'preparing',
                detail: 'searching-lyrics',
                progress: 45,
              }
              found = await fetchSyncedLyrics(
                {
                  query: songQuery ?? outcome.meta.title,
                  artist: songQuery ? undefined : outcome.meta.artist,
                  track: songQuery ? undefined : outcome.meta.track,
                  durationSec: outcome.meta.duration,
                },
                signal,
              )
            }
          }
        }
        if (!found) {
          const fallbackModel = await this.findInstalledSpeechFallback()
          if (fallbackModel) {
            await this.generate(
              {
                source: request.source,
                sourceLanguage: request.sourceLanguage,
                targetLanguage: request.targetLanguage,
                speechModel: fallbackModel,
                translationModel: 'standard',
                recognitionMode,
                compute: ['accurate', 'fast'].includes(fallbackModel) ? 'auto' : 'cpu',
                fastTranslate: true,
              },
              signal,
            )
            return
          }
          throw new Error('SMART_SUBTITLES_NO_CAPTIONS')
        }
      } else {
        if (
          !path.isAbsolute(input) ||
          !/\.(mp4|mkv|webm|mov|avi|m4v|ogv|mp3|wav|m4a|aac|opus|flac|ogg|wma)$/i.test(input)
        )
          throw new Error('Select a supported local media file')
        const stat = await fs.lstat(input)
        if (!stat.isFile() || stat.isSymbolicLink() || !stat.size)
          throw new Error('Media file is not readable')
        localFile = input
        await ensureEnginesReady(['ffmpeg', 'ffprobe'])
        signal.throwIfAborted()
        this.state = { ...this.state, stage: 'preparing', detail: 'probing-media', progress: 15 }
        const probe = await probeMediaFile(input, undefined, signal)
        const duration = Number(probe.format?.duration)
        const hasVideo = Boolean(
          probe.streams?.some(s => s.codec_type === 'video' && !s.disposition?.attached_pic),
        )
        const tags = probe.format?.tags ?? {}
        const tagTitle = tags.title || tags.TITLE
        const tagArtist = tags.artist || tags.ARTIST || tags.album_artist || tags.ALBUM_ARTIST

        // Try embedded subtitle tracks first for local videos unless the user explicitly requested song lyrics.
        if (preference !== 'lyrics' && !songQuery) {
          this.state = {
            ...this.state,
            stage: 'preparing',
            detail: 'extracting-embedded',
            progress: 35,
          }
          found = await extractEmbeddedSubtitles(
            input,
            probe,
            {
              sourceLanguage: request.sourceLanguage,
              targetLanguage: request.targetLanguage,
              tempDir: directory,
            },
            processes,
            signal,
          )
        }

        // For audio files, music mode, explicit song queries, or videos without embedded subtitles, check LRCLIB synced lyrics!
        if (
          !found &&
          preference !== 'embedded' &&
          (!hasVideo || recognitionMode === 'music' || songQuery || preference === 'lyrics')
        ) {
          this.state = {
            ...this.state,
            stage: 'preparing',
            detail: 'searching-lyrics',
            progress: 50,
          }
          found = await fetchSyncedLyrics(
            {
              query: songQuery ?? (tagTitle ? undefined : path.parse(input).name),
              artist: songQuery ? undefined : tagArtist,
              track: songQuery ? undefined : tagTitle,
              durationSec: Number.isFinite(duration) && duration > 0 ? duration : undefined,
            },
            signal,
          )
        }

        if (!found) {
          const fallbackModel = await this.findInstalledSpeechFallback()
          if (fallbackModel) {
            await this.generate(
              {
                source: request.source,
                sourceLanguage: request.sourceLanguage,
                targetLanguage: request.targetLanguage,
                speechModel: fallbackModel,
                translationModel: 'standard',
                recognitionMode: !hasVideo ? 'music' : recognitionMode,
                compute: ['accurate', 'fast'].includes(fallbackModel) ? 'auto' : 'cpu',
                fastTranslate: true,
              },
              signal,
            )
            return
          }
          throw new Error(hasVideo ? 'SMART_SUBTITLES_NO_EMBEDDED' : 'SMART_SUBTITLES_NO_LYRICS')
        }
      }

      signal.throwIfAborted()
      const initialSourceLang =
        request.sourceLanguage !== 'auto'
          ? request.sourceLanguage
          : found.language && found.language !== 'auto'
            ? found.language
            : 'auto'
      const document: SubtitleDocument = {
        id: this.state.id,
        name: localFile ? path.parse(localFile).name : found.name,
        sourceLanguage: initialSourceLang,
        targetLanguage: initialSourceLang,
        duration: found.duration,
        cues: found.cues.map(cue => ({ ...cue })),
        localFile,
        origin: found.origin,
        originDetail: found.originDetail,
      }
      this.state = { ...this.state, document }

      const needsTranslation =
        request.targetLanguage !== 'original' &&
        !found.alreadyTargetLanguage &&
        request.targetLanguage !== document.sourceLanguage

      if (needsTranslation && isSubtitleLanguage(request.targetLanguage)) {
        this.state = {
          ...this.state,
          stage: 'translating',
          progress: 0,
          detail: 'fast-translate',
          document,
        }
        const translated = await translateCuesFast(
          document.cues,
          document.sourceLanguage || 'auto',
          request.targetLanguage,
          signal,
          progress => {
            this.state = { ...this.state, progress }
          },
        )
        document.cues = translated.cues
        if (
          (!document.sourceLanguage || document.sourceLanguage === 'auto') &&
          translated.detectedSourceLanguage
        ) {
          document.sourceLanguage = translated.detectedSourceLanguage
        }
        document.targetLanguage = request.targetLanguage
      } else if (document.sourceLanguage === 'auto') {
        document.sourceLanguage =
          found.language && found.language !== 'auto' ? found.language : 'en'
        document.targetLanguage = document.sourceLanguage
      }

      validateCues(document.cues, document.duration)
      signal.throwIfAborted()
      this.state = { ...this.state, stage: 'ready', progress: 100, detail: undefined, document }
    } finally {
      await processes.stop()
      if (
        path.dirname(directory) === path.resolve(os.tmpdir()) &&
        path.basename(directory).startsWith('cortex-subtitles-')
      )
        await fs.rm(directory, { recursive: true, force: true })
    }
  }
  private async generate(request: SubtitleRequest, signal: AbortSignal): Promise<void> {
    const ready = await this.assets.readiness()
    const translate =
      request.targetLanguage !== 'original' && request.targetLanguage !== request.sourceLanguage
    const useFastTranslate = Boolean(request.fastTranslate)
    if (
      !ready.speech[request.speechModel] ||
      (translate && !useFastTranslate && !ready.translation[request.translationModel])
    )
      throw new Error('LOCAL_SUBTITLES_NOT_INSTALLED')
    if (
      translate &&
      !useFastTranslate &&
      request.translationModel === 'quality' &&
      ready.ramGB < 24
    )
      throw new Error('LOCAL_SUBTITLES_MEMORY')
    await ensureEnginesReady(['ffmpeg', 'ffprobe'])
    signal.throwIfAborted()
    const gpu = request.compute !== 'cpu' ? await detectNvidiaGpu(signal) : null
    const speechBackend =
      gpu && gpu.freeMB >= 2048 && ready.gpu?.speech[request.speechModel] ? 'gpu' : 'cpu'
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-subtitles-'))
    const processes = new SubtitleProcesses(signal)
    this.state = {
      ...this.state,
      acceleration: { speech: 'cpu', translation: 'cpu', device: gpu?.name },
    }
    let input = request.source.trim(),
      localFile: string | undefined
    const recognitionMode = request.recognitionMode ?? 'speech'
    let cacheKey: string
    try {
      if (/^https?:\/\//i.test(input)) {
        const url = new URL(input)
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
          throw new Error('Invalid media URL')
        // Cache the last transcription so switching target language skips re-downloading and re-running Whisper.
        cacheKey = JSON.stringify([
          input,
          request.sourceLanguage,
          request.speechModel,
          recognitionMode,
          request.compute ?? 'auto',
          speechBackend,
        ])
        if (this.speechCache?.key !== cacheKey) {
          if (isThreadsUrl(input)) {
            let extracted = await resolveThreadsMedia(input, signal)
            if (extracted.kind === 'playlist' && extracted.items[0]) {
              extracted = await resolveThreadsMedia(extracted.items[0].url, signal)
            }
            if (extracted.kind !== 'media') throw new Error('THREADS_NO_MEDIA')
            const plan = selectThreadsDownloadPlan(extracted.media, 'wav')
            const streamUrl = plan.mode === 'single' ? plan.stream.url : plan.audio.url
            const wavTarget = path.join(directory, 'input.wav')
            await processes.run(getBinaryPath('ffmpeg'), [
              '-y',
              '-v',
              'error',
              '-i',
              streamUrl,
              '-vn',
              '-c:a',
              'pcm_s16le',
              wavTarget,
            ])
            input = wavTarget
          } else {
            if (isPinterestUrl(input)) {
              input = await resolvePinterestUrl(input, signal)
            }
            await ensureEnginesReady(['yt-dlp', 'deno'])
            await checkJsRuntime()
            signal.throwIfAborted()
            const ytdlpBaseArgs = [
              '--ignore-config',
              '--no-playlist',
              '--no-progress',
              '--retries',
              '0',
              '--extractor-retries',
              '0',
              '--socket-timeout',
              '20',
              ...getJsRuntimeArgs(),
              '--ffmpeg-location',
              path.dirname(getBinaryPath('ffmpeg')),
              '-f',
              'bestaudio/best',
              '-x',
              '--audio-format',
              'wav',
              '-o',
              path.join(directory, 'input.%(ext)s'),
            ]
            try {
              await processes.run(getBinaryPath('yt-dlp'), [...ytdlpBaseArgs, input])
            } catch (error) {
              if (signal.aborted) throw error
              const needsAuth = isYouTubeUrl(input)
                ? isYouTubeAuthRequiredError(error)
                : isAuthRequiredError(error)
              if (!needsAuth) throw error
              let fetched = false
              try {
                const vaultAttempt = await withVaultCookieFile(input, signal, cookieArgs =>
                  processes.run(getBinaryPath('yt-dlp'), [...ytdlpBaseArgs, ...cookieArgs, input]),
                )
                if (vaultAttempt.matched) fetched = true
              } catch (vaultError) {
                if (signal.aborted) throw vaultError
                const vaultAuth = isYouTubeUrl(input)
                  ? isYouTubeAuthRequiredError(vaultError)
                  : isAuthRequiredError(vaultError)
                if (!vaultAuth) throw vaultError
              }
              if (!fetched) {
                throw new Error(
                  isYouTubeUrl(input) ? YOUTUBE_AUTH_REQUIRED_CODE : PLATFORM_AUTH_REQUIRED_CODE,
                )
              }
            }
            input = path.join(directory, 'input.wav')
          }
        }
      } else {
        if (
          !path.isAbsolute(input) ||
          !/\.(mp4|mkv|webm|mov|avi|m4v|ogv|mp3|wav|m4a|aac|opus|flac|ogg|wma)$/i.test(input)
        )
          throw new Error('Select a supported local media file')
        const stat = await fs.lstat(input)
        if (!stat.isFile() || stat.isSymbolicLink() || !stat.size)
          throw new Error('Media file is not readable')
        localFile = input
        cacheKey = JSON.stringify([
          input,
          stat.size,
          stat.mtimeMs,
          request.sourceLanguage,
          request.speechModel,
          recognitionMode,
          request.compute ?? 'auto',
          speechBackend,
        ])
      }
      if (this.speechCache?.key !== cacheKey) {
        const probe = await probeMediaFile(input, undefined, signal)
        const duration = Number(probe.format?.duration)
        if (
          !probe.streams?.some(s => s.codec_type === 'audio') ||
          !Number.isFinite(duration) ||
          duration <= 0
        )
          throw new Error('This media has no readable audio')
        if (duration > 8 * 3600)
          throw new Error('Split media longer than eight hours before transcription')
        const space = await fs.statfs(directory)
        if (Number(space.bavail) * Number(space.bsize) < duration * 32000 + 50 * 1024 * 1024)
          throw new Error('LOCAL_SUBTITLES_DISK_SPACE')
        // Whisper expects mono 16 kHz 16-bit PCM WAV.
        const wav = path.join(directory, 'speech.wav')
        await processes.run(getBinaryPath('ffmpeg'), [
          '-y',
          '-v',
          'error',
          '-i',
          input,
          '-map',
          '0:a:0',
          '-vn',
          '-ar',
          '16000',
          '-ac',
          '1',
          '-c:a',
          'pcm_s16le',
          wav,
        ])
        this.state = { ...this.state, stage: 'transcribing', progress: null }
        const output = path.join(directory, 'speech')
        const executable = (await this.assets.locate('whisper'))!,
          model = (await this.assets.locate(request.speechModel))!,
          vad = (await this.assets.locate('vad'))!
        const gpuExecutable =
          gpu && gpu.freeMB >= 2048 ? await this.assets.locate('whisperGpu') : null
        const gpuLibraries = gpuExecutable ? await this.assets.locate('cudaLibraries') : null
        const gpuModel = gpuLibraries
          ? await this.assets.locate(
              request.speechModel === 'accurate' ? 'accurateGpu' : request.speechModel,
            )
          : null
        let useGpu = !!(gpuExecutable && gpuLibraries && gpuModel)
        const recognize = async (
          useVad: boolean,
        ): Promise<ReturnType<typeof parseSpeechRecognition>> => {
          signal.throwIfAborted()
          this.state = {
            ...this.state,
            acceleration: {
              ...this.state.acceleration!,
              speech: 'cpu',
              compact: useGpu && request.speechModel === 'accurate',
            },
          }
          let backendOutput = '',
            gpuConfirmed = false
          try {
            await processes.run(
              useGpu ? gpuExecutable! : executable,
              [
                '-m',
                useGpu ? gpuModel! : model,
                '-f',
                wav,
                '-l',
                request.sourceLanguage,
                '-ojf',
                '-of',
                output,
                '-bs',
                request.speechModel === 'accurate'
                  ? '5'
                  : request.speechModel === 'fast'
                    ? '3'
                    : '2',
                '-bo',
                request.speechModel === 'accurate'
                  ? '5'
                  : request.speechModel === 'fast'
                    ? '3'
                    : '2',
                '-mc',
                '0',
                ...(useGpu ? ['--device', String(gpu!.index)] : []),
                ...(useVad
                  ? [
                      '--vad',
                      '--vad-model',
                      vad,
                      '--vad-speech-pad-ms',
                      '120',
                      '--vad-min-silence-duration-ms',
                      '300',
                    ]
                  : []),
                '-pp',
                '-t',
                String(Math.max(1, Math.min(8, os.availableParallelism() - 2))),
              ],
              text => {
                backendOutput = (backendOutput + text).slice(-12000)
                // Confirm CUDA allocation from whisper-cli logs; fall back to CPU automatically if CUDA init fails.
                if (useGpu && /CUDA\d*\s+total size|CUDA\d*\s+model buffer/i.test(backendOutput)) {
                  gpuConfirmed = true
                  this.state = {
                    ...this.state,
                    acceleration: { ...this.state.acceleration!, speech: 'gpu' },
                  }
                }

                if (useGpu && !gpuConfirmed && /no GPU found/.test(text))
                  this.state = {
                    ...this.state,
                    acceleration: { ...this.state.acceleration!, speech: 'cpu', compact: false },
                    detail: 'gpu-fallback',
                  }
                const match = /progress\s*=\s*(\d+)%/.exec(text)
                if (match) this.state = { ...this.state, progress: Math.min(99, Number(match[1])) }
              },
              useGpu ? path.dirname(gpuLibraries!) : undefined,
            )
          } catch (error) {
            signal.throwIfAborted()
            if (!useGpu) throw error
            useGpu = false
            this.state = { ...this.state, progress: null, detail: 'gpu-fallback' }
            return recognize(useVad)
          }
          if (useGpu && !gpuConfirmed) {
            this.state = {
              ...this.state,
              acceleration: { ...this.state.acceleration!, speech: 'cpu', compact: true },
              detail: 'gpu-fallback',
            }
          }
          signal.throwIfAborted()
          return parseSpeechRecognition(
            JSON.parse(await fs.readFile(output + '.json', 'utf8')),
            duration,
          )
        }
        let recognized: ReturnType<typeof parseSpeechRecognition>
        // If VAD strips all speech or yields bad offsets, retry once against the full unsegmented audio.
        try {
          recognized = await recognize(recognitionMode === 'speech')
        } catch (error) {
          signal.throwIfAborted()
          if (
            recognitionMode !== 'speech' ||
            !(error instanceof Error) ||
            error.message !== 'Speech engine returned invalid timing'
          )
            throw error
          this.state = { ...this.state, progress: null, detail: 'retrying-speech-timing' }
          recognized = await recognize(false)
          if (!recognized) throw new Error('LOCAL_SUBTITLES_NO_SPEECH')
        }
        if (!recognized && recognitionMode === 'speech') {
          this.state = { ...this.state, progress: null, detail: 'retrying-full-audio' }
          recognized = await recognize(false)
        }
        if (!recognized) throw new Error('LOCAL_SUBTITLES_NO_SPEECH')
        this.state = { ...this.state, detail: undefined }
        const language =
          request.sourceLanguage === 'auto' ? recognized.language : request.sourceLanguage
        this.speechCache = {
          key: cacheKey,
          language,
          cues: recognized.cues,
          duration,
          name: localFile ? path.parse(localFile).name : 'Video subtitles',
          acceleration: { ...this.state.acceleration! },
        }
      }
      signal.throwIfAborted()
      const speech = this.speechCache!
      this.state = { ...this.state, acceleration: { ...speech.acceleration, translation: 'cpu' } }
      const document: SubtitleDocument = {
        id: this.state.id,
        name: speech.name,
        sourceLanguage: speech.language,
        targetLanguage: speech.language,
        duration: speech.duration,
        cues: speech.cues.map(cue => ({ ...cue })),
        localFile,
        origin: 'whisper-ai',
        originDetail:
          request.speechModel === 'accurate'
            ? 'Whisper Large v3'
            : request.speechModel === 'fast'
              ? 'Whisper Turbo'
              : request.speechModel === 'lite'
                ? 'Whisper Small Lite'
                : 'Whisper Base Mini',
      }
      this.state = { ...this.state, document }
      if (request.targetLanguage !== 'original' && request.targetLanguage !== speech.language) {
        if (useFastTranslate && isSubtitleLanguage(request.targetLanguage)) {
          this.state = {
            ...this.state,
            stage: 'translating',
            progress: 0,
            detail: 'fast-translate',
          }
          const translated = await translateCuesFast(
            document.cues,
            speech.language || 'auto',
            request.targetLanguage,
            signal,
            progress => {
              this.state = { ...this.state, progress }
            },
          )
          document.cues = translated.cues
          document.targetLanguage = request.targetLanguage
        } else {
          if (!isSubtitleLanguage(speech.language))
            throw new Error(
              'Select the spoken language; automatic language detection could not identify a supported translation language',
            )
          await this.runLocalTranslation(
            document,
            speech.language,
            request.targetLanguage,
            request.translationModel,
            request.compute ?? 'auto',
            processes,
            signal,
          )
        }
      }
      validateCues(document.cues, document.duration)
      signal.throwIfAborted()
      this.state = { ...this.state, stage: 'ready', progress: 100, document }
    } finally {
      await processes.stop()

      if (
        path.dirname(directory) === path.resolve(os.tmpdir()) &&
        path.basename(directory).startsWith('cortex-subtitles-')
      )
        await fs.rm(directory, { recursive: true, force: true })
    }
  }
  async exportDocument(
    id: string,
    cues: SubtitleCue[],
    format: SubtitleExportFormat,
    file: string,
    options?: { bilingual?: boolean },
  ): Promise<void> {
    if (this.busy || this.state.document?.id !== id || !['srt', 'vtt', 'lrc'].includes(format))
      throw new Error('Subtitle document is not ready')
    const document = this.state.document
    const content =
      format === 'lrc'
        ? serializeLrc(cues, document.duration, options)
        : serializeSubtitles(cues, document.duration, format, options)
    const temp = path.join(path.dirname(file), `.cortex-subtitles-${randomUUID()}.tmp`)
    try {
      await fs.writeFile(temp, content, { flag: 'wx' })
      await fs.rename(temp, file)
    } finally {
      await fs.rm(temp, { force: true })
    }

    if (this.state.document?.id === id)
      this.state = { ...this.state, document: { ...document, cues: cues.map(c => ({ ...c })) } }
  }
  embedDocument(
    id: string,
    cues: SubtitleCue[],
    file: string,
    options?: { bilingual?: boolean },
  ): string {
    if (this.busy || this.state.document?.id !== id || !this.state.document.localFile)
      throw new Error('Subtitle video is not ready')
    const document = { ...this.state.document, cues: cues.map(c => ({ ...c })) }
    const media = document.localFile!
    const ext = path.extname(file).toLowerCase()
    if (
      path.resolve(media).toLowerCase() === path.resolve(file).toLowerCase() ||
      !['.mkv', '.mp4'].includes(ext)
    )
      throw new Error('Choose a new MKV or MP4 output file')
    const isMp4 = ext === '.mp4'
    const content = serializeSubtitles(cues, document.duration, 'vtt', options)
    const mode = this.state.mode
    return this.begin(
      'exporting',
      async signal => {
        this.state = { ...this.state, document }
        const subtitle = path.join(path.dirname(file), `.cortex-subtitles-${randomUUID()}.vtt`)
        const output = path.join(path.dirname(file), `.cortex-subtitles-${randomUUID()}${ext}`)
        const processes = new SubtitleProcesses(signal)
        try {
          await ensureEnginesReady(['ffmpeg', 'ffprobe'])
          signal.throwIfAborted()
          const before = await probeMediaFile(media, undefined, signal)
          if (!before.streams?.some(s => s.codec_type === 'video' && !s.disposition?.attached_pic))
            throw new Error('Select a video to embed captions')
          await fs.writeFile(subtitle, content, { flag: 'wx' })
          await processes.run(getBinaryPath('ffmpeg'), [
            '-v',
            'error',
            '-i',
            media,
            '-i',
            subtitle,
            '-map',
            '0:v?',
            '-map',
            '0:a?',
            '-map',
            '1:0',
            '-c:v',
            'copy',
            '-c:a',
            'copy',
            '-c:s',
            isMp4 ? 'mov_text' : 'srt',
            '-metadata:s:s:0',
            `language=${subtitleLanguageTag(document.targetLanguage)}`,
            '-metadata:s:s:0',
            `title=${document.targetLanguage}`,
            ...(isMp4
              ? [
                  '-metadata:s:s:0',
                  `handler_name=${document.targetLanguage}`,
                  '-movflags',
                  '+faststart',
                ]
              : []),
            '-map_metadata',
            '0',
            output,
          ])
          const after = await probeMediaFile(output, undefined, signal)
          validateSubtitleMedia(before, after, document.targetLanguage)
          signal.throwIfAborted()
          await fs.rename(output, file)
          this.state = {
            ...this.state,
            stage: 'ready',
            progress: 100,
            detail: 'video-saved',
            document,
          }
        } finally {
          await processes.stop()
          await Promise.all([fs.rm(subtitle, { force: true }), fs.rm(output, { force: true })])
        }
      },
      mode,
    )
  }
}
