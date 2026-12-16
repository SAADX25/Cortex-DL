// Lazy-loaded media library thumbnail that fetches artwork info near the viewport and doubles as the Play trigger.
import { memo, useEffect, useRef, useState } from 'react'
import { Film, Music2, Play } from 'lucide-react'
import type { LibraryMediaItem } from '../../../Shared/mediaLibrary'
import { useMediaLibraryStore } from '../stores/useMediaLibraryStore'

export default memo(function LibraryThumbnail({
  item,
  active,
  disabled,
  playLabel,
  onPlay,
}: {
  item: LibraryMediaItem
  active: boolean
  disabled?: boolean
  playLabel?: string
  onPlay?: () => void
}) {
  const { id, filePath, availability, size, artwork, artworkEmbedded } = item
  const refreshVersion = useMediaLibraryStore(state => state.refreshVersion)
  const root = useRef<HTMLElement>(null)
  const loadedKey = useRef<string | null>(null)
  const [image, setImage] = useState<{ path: string; url: string; embedded: boolean } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => {
    if (!active || availability !== 'available' || !root.current) return
    const requestKey = `${id}|${filePath}|${size}|${artwork ?? ''}|${artworkEmbedded ? 1 : 0}|${refreshVersion}`
    if (loadedKey.current === requestKey) return
    let disposed = false,
      visible = false,
      inFlight = false,
      completed = false
    const load = async (retry = false) => {
      if (disposed || !visible || inFlight || (completed && !retry)) return
      inFlight = true
      try {
        const info = await window.cortexDl.getMediaLibraryArtworkInfo(id)
        if (!disposed) {
          completed = true
          loadedKey.current = requestKey
          setImage(
            info.thumbnail
              ? { path: filePath, url: info.thumbnail, embedded: info.embedded }
              : null,
          )
          setFailed(null)
          useMediaLibraryStore.getState().setArtworkInfo(id, info.embedded)
        }
      } catch {
        completed = false
      } finally {
        inFlight = false
      }
    }
    // Defer artwork IPC until near the viewport, and retry once engine/ffmpeg setup finishes.
    const observer = new IntersectionObserver(
      entries => {
        visible = entries.some(entry => entry.isIntersecting)
        if (visible) void load()
      },
      { rootMargin: '150px' },
    )
    observer.observe(root.current)
    const unsubscribe = window.cortexDl.onSetupProgress?.(state => {
      if (state.status === 'ready') void load(true)
    })
    return () => {
      disposed = true
      observer.disconnect()
      unsubscribe?.()
    }
  }, [id, filePath, availability, size, artwork, artworkEmbedded, active, refreshVersion])
  // Ignore stale thumbnail state if the item was relocated or its image failed to decode.
  const url =
    item.availability === 'available' && image?.path === item.filePath && image.url !== failed
      ? image.url
      : null
  const hasCover = Boolean(item.artwork || image?.embedded)
  const needsAmbientFill = Boolean(url && (hasCover || item.kind === 'audio'))
  const playable = Boolean(onPlay && item.availability === 'available')

  const content = (
    <>
      {needsAmbientFill && url && (
        <span
          className="library-thumb-backdrop"
          aria-hidden="true"
          style={{ backgroundImage: `url("${url.replace(/"/g, '%22')}")` }}
        />
      )}
      {url ? (
        <img src={url} alt="" decoding="async" onError={() => setFailed(url)} />
      ) : (
        <div className="library-media-icon" aria-hidden="true">
          {item.kind === 'video' ? (
            <Film size={29} strokeWidth={1.6} />
          ) : (
            <Music2 size={29} strokeWidth={1.6} />
          )}
        </div>
      )}
      {playable && (
        <span className="library-thumb-play" aria-hidden="true">
          <Play size={18} fill="currentColor" />
        </span>
      )}
    </>
  )

  if (playable) {
    return (
      <button
        ref={root as React.RefObject<HTMLButtonElement>}
        type="button"
        disabled={disabled}
        className={`library-thumbnail library-play is-clickable ${url ? 'has-image' : ''} ${hasCover ? 'has-cover' : ''}`}
        title={playLabel}
        aria-label={playLabel ? `${playLabel}: ${item.name}` : item.name}
        onClick={onPlay}
      >
        {content}
      </button>
    )
  }

  return (
    <div
      ref={root as React.RefObject<HTMLDivElement>}
      className={`library-thumbnail ${url ? 'has-image' : ''} ${hasCover ? 'has-cover' : ''}`}
      aria-hidden="true"
    >
      {content}
    </div>
  )
})
