// Local media library state, file availability checks, and serialized artwork/file mutations.
import { create } from 'zustand'
import { useUIStore } from './useUIStore'
import { useSettingsStore } from './useSettingsStore'
import { type LibraryMediaItem, type LibraryImportResult } from '../../../Shared/mediaLibrary'

type ArtworkTask = { id: string; action: 'change' | 'remove' | 'embed' }

interface LibraryState {
  items: LibraryMediaItem[]
  loaded: boolean
  refreshVersion: number
  loading: boolean
  busy: boolean
  error: string | null
  imported: LibraryImportResult | null
  importCount: number | null
  artworkInfo: Record<string, boolean>
  artworkTask: ArtworkTask | null
  setArtworkInfo: (id: string, embedded: boolean) => void
  refresh: (options?: { revalidateArtwork?: boolean }) => Promise<void>
  checkFiles: (ids: string[]) => Promise<void>
  importFiles: (paths?: string[]) => Promise<void>
  remove: (id: string) => Promise<void>
  play: (id: string) => Promise<void>
  relocate: (id: string) => Promise<void>
  selectArtwork: (id: string, suspend?: () => Promise<() => void>) => Promise<void>
  removeArtwork: (id: string, suspend?: () => Promise<() => void>) => Promise<void>
  embedArtwork: (id: string) => Promise<void>
  dismissNotice: () => void
}

// Monotonic counter discards stale async refresh/check results if a mutation starts mid-flight.
let revision = 0

let refreshPending: Promise<void> | null = null

function itemsUnchanged(prev: LibraryMediaItem[], next: LibraryMediaItem[]): boolean {
  if (prev.length !== next.length) return false
  for (let i = 0; i < prev.length; i++) {
    const a = prev[i],
      b = next[i]
    if (
      a.id !== b.id ||
      a.filePath !== b.filePath ||
      a.name !== b.name ||
      a.kind !== b.kind ||
      a.size !== b.size ||
      a.addedAt !== b.addedAt ||
      a.lastPlayedAt !== b.lastPlayedAt ||
      a.availability !== b.availability ||
      a.artwork !== b.artwork ||
      a.artworkEmbedded !== b.artworkEmbedded
    ) {
      return false
    }
  }
  return true
}

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'MEDIA_LIBRARY_REQUEST_FAILED'

export const useMediaLibraryStore = create<LibraryState>((set, get) => {
  // Refuse artwork edits on the actively playing file unless the caller suspends playback to release the file handle.
  const checkCoverEdit = (id: string) => {
    const file = get().items.find(item => item.id === id)?.filePath,
      player = useUIStore.getState().mediaPlayerFile?.filePath
    const key = (path: string) => path.replace(/\\/g, '/').toLowerCase()
    if (file && player && key(file) === key(player))
      throw new Error('MEDIA_LIBRARY_ARTWORK_PLAYING')
  }
  // Serialize mutations and bump revision so concurrent refreshes cannot clobber newer state.
  const perform = async (action: () => Promise<void>, artworkTask: ArtworkTask | null = null) => {
    if (get().busy) return
    revision++
    set({ busy: true, error: null, imported: null, artworkTask })
    try {
      await action()
    } catch (error) {
      set({ error: errorMessage(error) })
    } finally {
      set({ busy: false, artworkTask: null, importCount: null })
    }
  }
  return {
    items: [],
    loaded: false,
    refreshVersion: 0,
    loading: false,
    busy: false,
    error: null,
    imported: null,
    importCount: null,
    artworkInfo: {},
    artworkTask: null,
    setArtworkInfo: (id, embedded) =>
      set(state =>
        state.artworkInfo[id] === embedded
          ? state
          : { artworkInfo: { ...state.artworkInfo, [id]: embedded } },
      ),
    refresh: options => {
      if (get().busy) return Promise.resolve()
      if (refreshPending) return refreshPending
      const revalidateArtwork = options?.revalidateArtwork ?? true
      const current = revision
      const showLoading = !get().loaded || revalidateArtwork
      if (showLoading) set({ loading: true })
      refreshPending = window.cortexDl
        .listMediaLibrary()
        .then(items => {
          if (current !== revision) return
          set(state => {
            const unchanged = state.loaded && itemsUnchanged(state.items, items)
            if (unchanged && !revalidateArtwork && state.error === null) return state
            return {
              items: unchanged ? state.items : items,
              loaded: true,
              error: null,
              refreshVersion: revalidateArtwork ? state.refreshVersion + 1 : state.refreshVersion,
            }
          })
        })
        .catch(error => {
          if (current === revision) set({ error: errorMessage(error) })
        })
        .finally(() => {
          refreshPending = null
          if (showLoading) set({ loading: false })
        })
      return refreshPending
    },
    checkFiles: async ids => {
      if (get().busy || !ids.length) return
      const current = revision,
        version = get().refreshVersion
      try {
        const checked = await window.cortexDl.checkMediaLibraryFiles(ids)
        if (current !== revision || version !== get().refreshVersion) return
        const statuses = new Map(checked.map(item => [item.id, item]))
        set(state => ({
          items: state.items.map(item => {
            const fresh = statuses.get(item.id)
            return fresh &&
              fresh.filePath === item.filePath &&
              (fresh.availability !== item.availability || fresh.size !== item.size)
              ? { ...item, availability: fresh.availability, size: fresh.size }
              : item
          }),
        }))
      } catch (error) {
        console.warn('[Library availability]', error)
      }
    },
    importFiles: paths =>
      perform(async () => {
        if (!paths || paths.length >= 100) set({ importCount: paths?.length ?? 0 })
        const result = paths
          ? await window.cortexDl.addMediaLibraryFiles(paths)
          : await window.cortexDl.selectMediaLibraryFiles()
        if (result) set({ items: result.items, loaded: true, imported: result })
      }),
    remove: id =>
      perform(async () => {
        set({ items: await window.cortexDl.removeMediaLibraryItem(id) })
      }),
    play: id =>
      perform(async () => {
        const item = await window.cortexDl.playMediaLibraryItem(id)
        set(state => ({ items: state.items.map(entry => (entry.id === id ? item : entry)) }))
        useUIStore
          .getState()
          .setMediaPlayerFile({ filePath: item.filePath, title: item.name.replace(/\.[^.]+$/, '') })
      }),
    relocate: id =>
      perform(async () => {
        const items = await window.cortexDl.relocateMediaLibraryItem(id)
        if (items)
          set(state => ({ items, artworkInfo: {}, refreshVersion: state.refreshVersion + 1 }))
      }),
    // Optionally suspend active playback before rewriting artwork so the file isn't locked on disk.
    selectArtwork: (id, suspend) =>
      perform(
        async () => {
          if (!suspend) checkCoverEdit(id)
          const resume = await suspend?.()
          try {
            const items = await window.cortexDl.selectMediaLibraryArtwork(
              id,
              useSettingsStore.getState().refreshWindowsPlayerArtwork,
            )
            if (items)
              set(state => ({ items, artworkInfo: {}, refreshVersion: state.refreshVersion + 1 }))
          } finally {
            resume?.()
          }
        },
        { id, action: 'change' },
      ),
    removeArtwork: (id, suspend) =>
      perform(
        async () => {
          if (!suspend) checkCoverEdit(id)
          const resume = await suspend?.()
          try {
            const items = await window.cortexDl.removeMediaLibraryArtwork(
              id,
              useSettingsStore.getState().refreshWindowsPlayerArtwork,
            )
            set(state => ({ items, artworkInfo: {}, refreshVersion: state.refreshVersion + 1 }))
          } finally {
            resume?.()
          }
        },
        { id, action: 'remove' },
      ),
    embedArtwork: id =>
      perform(
        async () => {
          checkCoverEdit(id)
          const items = await window.cortexDl.embedMediaLibraryArtwork(
            id,
            useSettingsStore.getState().refreshWindowsPlayerArtwork,
          )
          set(state => ({ items, artworkInfo: {}, refreshVersion: state.refreshVersion + 1 }))
        },
        { id, action: 'embed' },
      ),
    dismissNotice: () => set({ imported: null, error: null }),
  }
})
