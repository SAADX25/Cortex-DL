// VLC-style keyboard shortcut listener for MediaPlayerModal (main window and floating pop-out window).
import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'

interface UsePlayerHotkeysOptions {
  isOpen: boolean
  floatingWindow: Window | null
  mediaSuspended: boolean
  isFullscreen: boolean
  mediaType: 'video' | 'audio' | 'gif' | 'unknown'
  volumeRef: MutableRefObject<number>
  lastNonZeroVolumeRef: MutableRefObject<number>
  maxVolume: number
  setVolume: Dispatch<SetStateAction<number>>
  setIsMuted: Dispatch<SetStateAction<boolean>>
  handleClose: () => void
  togglePlay: () => void
  toggleMute: () => void
  toggleFullscreen: () => void
  seekBy: (deltaSeconds: number) => void
  stepFrame?: (direction: 1 | -1) => void
  changeSpeedBy?: (direction: 1 | -1 | 0) => void
  cycleAspectRatio?: () => void
  adjustSubtitleDelay?: (deltaSeconds: number) => void
  captureScreenshot?: () => void
  onNextTrack?: () => void
  onPrevTrack?: () => void
  onCycleRepeat?: () => void
  onVolumeFeedback?: (vol: number) => void
}

export function usePlayerHotkeys({
  isOpen,
  floatingWindow,
  mediaSuspended,
  isFullscreen,
  mediaType,
  volumeRef,
  lastNonZeroVolumeRef,
  maxVolume,
  setVolume,
  setIsMuted,
  handleClose,
  togglePlay,
  toggleMute,
  toggleFullscreen,
  seekBy,
  stepFrame,
  changeSpeedBy,
  cycleAspectRatio,
  adjustSubtitleDelay,
  captureScreenshot,
  onNextTrack,
  onPrevTrack,
  onCycleRepeat,
  onVolumeFeedback,
}: UsePlayerHotkeysOptions): void {
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (floatingWindow && e.currentTarget === window) return
      if (e.key === 'Escape') {
        if (isFullscreen) {
          void document.exitFullscreen?.().catch(() => {})
        } else {
          handleClose()
        }
        return
      }
      if (mediaSuspended || mediaType === 'gif' || mediaType === 'unknown') return
      const target = e.target as HTMLElement | null
      if (
        target?.closest('input, select, textarea, button, [role="menu"], [contenteditable="true"]')
      ) {
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return

      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      switch (key) {
        case ' ':
        case 'k':
          e.preventDefault()
          togglePlay()
          break
        case 'ArrowLeft':
          e.preventDefault()
          seekBy(e.shiftKey ? -15 : -5)
          break
        case 'ArrowRight':
          e.preventDefault()
          seekBy(e.shiftKey ? 15 : 5)
          break
        case 'j':
          e.preventDefault()
          seekBy(-10)
          break
        case 'l':
          e.preventDefault()
          seekBy(10)
          break
        case 'ArrowUp': {
          e.preventDefault()
          const next = Math.min(maxVolume, Number((volumeRef.current + 0.1).toFixed(2)))
          if (next > 0) lastNonZeroVolumeRef.current = next
          setVolume(next)
          if (next > 0) setIsMuted(false)
          onVolumeFeedback?.(next)
          break
        }
        case 'ArrowDown': {
          e.preventDefault()
          const next = Math.max(0, Number((volumeRef.current - 0.1).toFixed(2)))
          if (next > 0) lastNonZeroVolumeRef.current = next
          setVolume(next)
          if (next === 0) setIsMuted(true)
          onVolumeFeedback?.(next)
          break
        }
        case 'm':
          toggleMute()
          break
        case 'f':
          if (mediaType === 'video' && !floatingWindow) toggleFullscreen()
          break
        case '[':
          changeSpeedBy?.(-1)
          break
        case ']':
          changeSpeedBy?.(1)
          break
        case 'Backspace':
          changeSpeedBy?.(0)
          break
        case '.':
        case 'e':
          if (mediaType === 'video') stepFrame?.(1)
          break
        case ',':
          if (mediaType === 'video') stepFrame?.(-1)
          break
        case 'a':
          if (mediaType === 'video') cycleAspectRatio?.()
          break
        case 'g':
          if (mediaType === 'video') adjustSubtitleDelay?.(-0.1)
          break
        case 'h':
          if (mediaType === 'video') adjustSubtitleDelay?.(0.1)
          break
        case 's':
          if (mediaType === 'video') captureScreenshot?.()
          break
        case 'n':
          onNextTrack?.()
          break
        case 'p':
          onPrevTrack?.()
          break
        case 'r':
          onCycleRepeat?.()
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    floatingWindow?.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      floatingWindow?.removeEventListener('keydown', handleKeyDown)
    }
  }, [
    adjustSubtitleDelay,
    captureScreenshot,
    changeSpeedBy,
    cycleAspectRatio,
    floatingWindow,
    handleClose,
    isFullscreen,
    isOpen,
    lastNonZeroVolumeRef,
    maxVolume,
    mediaSuspended,
    mediaType,
    onCycleRepeat,
    onNextTrack,
    onPrevTrack,
    onVolumeFeedback,
    seekBy,
    setIsMuted,
    setVolume,
    stepFrame,
    toggleFullscreen,
    toggleMute,
    togglePlay,
    volumeRef,
  ])
}
