// Zustand store for download tasks, using a Map for O(1) lookups and separate list-structure vs progress versions.
import { useShallow } from 'zustand/react/shallow'
import { create } from 'zustand'
import { type DownloadTask } from '../../../Shared/types'
import { startHighFrequencyIPCListeners } from '../hooks/useHighFrequencyIPC'

function isActiveTask(t: DownloadTask | undefined): boolean {
  return Boolean(
    t &&
    (t.status === 'downloading' ||
      t.status === 'queued' ||
      t.status === 'merging' ||
      t.status === 'converting'),
  )
}

function hasListStructuralChange(prev: DownloadTask | undefined, next: DownloadTask): boolean {
  if (!prev) return true
  return (
    prev.status !== next.status ||
    prev.phase !== next.phase ||
    prev.title !== next.title ||
    prev.filename !== next.filename ||
    prev.url !== next.url
  )
}

interface DownloadStoreState {
  tasks: Map<string, DownloadTask>

  taskIds: string[]

  version: number

  structureVersion: number

  activeCount: number

  upsertTask: (task: DownloadTask) => void

  upsertTasksBatch: (tasks: DownloadTask[]) => void

  syncTasks: (tasks: DownloadTask[]) => void

  removeTask: (id: string) => void

  addMultipleTasks: (tasks: DownloadTask[]) => void

  loadTasks: (tasks: DownloadTask[]) => void

  clearCompleted: () => void
}

export const useDownloadStore = create<DownloadStoreState>(set => ({
  tasks: new Map(),
  taskIds: [],
  version: 0,
  structureVersion: 0,
  activeCount: 0,

  upsertTask: task =>
    set(state => {
      const prev = state.tasks.get(task.id)
      const isNew = !prev
      const structural = hasListStructuralChange(prev, task)
      const activeDelta = (isActiveTask(task) ? 1 : 0) - (isActiveTask(prev) ? 1 : 0)

      // Mutate the Map in place to avoid copying on every tick; bump structureVersion only on list-affecting changes.
      state.tasks.set(task.id, task)

      return {
        tasks: state.tasks,
        taskIds: isNew ? [task.id, ...state.taskIds] : state.taskIds,
        version: state.version + 1,
        structureVersion: structural ? state.structureVersion + 1 : state.structureVersion,
        activeCount: Math.max(0, state.activeCount + activeDelta),
      }
    }),

  upsertTasksBatch: tasks => {
    if (tasks.length === 0) return
    set(state => {
      const newIds: string[] = []
      let structural = false
      let activeDelta = 0
      for (const task of tasks) {
        const prev = state.tasks.get(task.id)
        if (!prev) newIds.push(task.id)
        if (hasListStructuralChange(prev, task)) structural = true
        activeDelta += (isActiveTask(task) ? 1 : 0) - (isActiveTask(prev) ? 1 : 0)
        state.tasks.set(task.id, task)
      }
      return {
        tasks: state.tasks,
        taskIds: newIds.length > 0 ? [...newIds.reverse(), ...state.taskIds] : state.taskIds,
        version: state.version + 1,
        structureVersion: structural ? state.structureVersion + 1 : state.structureVersion,
        activeCount: Math.max(0, state.activeCount + activeDelta),
      }
    })
  },

  syncTasks: tasks => {
    if (tasks.length === 0) return
    set(state => {
      const newIds: string[] = []
      let structural = false
      let activeDelta = 0
      for (const task of tasks) {
        const prev = state.tasks.get(task.id)
        if (!prev) newIds.push(task.id)
        if (hasListStructuralChange(prev, task)) structural = true
        activeDelta += (isActiveTask(task) ? 1 : 0) - (isActiveTask(prev) ? 1 : 0)
        state.tasks.set(task.id, task)
      }
      return {
        tasks: state.tasks,
        taskIds:
          newIds.length > 0
            ? state.taskIds.length === 0
              ? newIds
              : [...newIds, ...state.taskIds]
            : state.taskIds,
        version: state.version + 1,
        structureVersion: structural ? state.structureVersion + 1 : state.structureVersion,
        activeCount: Math.max(0, state.activeCount + activeDelta),
      }
    })
  },

  removeTask: id =>
    set(state => {
      const prev = state.tasks.get(id)
      if (!prev) return state
      state.tasks.delete(id)
      return {
        tasks: state.tasks,
        taskIds: state.taskIds.filter(tid => tid !== id),
        version: state.version + 1,
        structureVersion: state.structureVersion + 1,
        activeCount: Math.max(0, state.activeCount - (isActiveTask(prev) ? 1 : 0)),
      }
    }),

  addMultipleTasks: tasks =>
    set(state => {
      const newIds: string[] = []
      let structural = false
      let activeDelta = 0
      for (const t of tasks) {
        const prev = state.tasks.get(t.id)
        if (!prev) newIds.push(t.id)
        if (hasListStructuralChange(prev, t)) structural = true
        activeDelta += (isActiveTask(t) ? 1 : 0) - (isActiveTask(prev) ? 1 : 0)
        state.tasks.set(t.id, t)
      }
      return {
        tasks: state.tasks,
        taskIds: newIds.length > 0 ? [...newIds.reverse(), ...state.taskIds] : state.taskIds,
        version: state.version + 1,
        structureVersion: structural ? state.structureVersion + 1 : state.structureVersion,
        activeCount: Math.max(0, state.activeCount + activeDelta),
      }
    }),

  loadTasks: tasks =>
    set(state => {
      state.tasks.clear()
      const ids: string[] = []
      let activeCount = 0
      for (const t of tasks) {
        state.tasks.set(t.id, t)
        ids.push(t.id)
        if (isActiveTask(t)) activeCount++
      }
      return {
        tasks: state.tasks,
        taskIds: ids,
        version: state.version + 1,
        structureVersion: state.structureVersion + 1,
        activeCount,
      }
    }),

  clearCompleted: () =>
    set(state => {
      const nextIds: string[] = []
      let activeCount = 0
      for (const id of state.taskIds) {
        const t = state.tasks.get(id)
        if (t && t.status !== 'completed' && t.status !== 'canceled') {
          nextIds.push(id)
          if (isActiveTask(t)) activeCount++
        } else {
          state.tasks.delete(id)
        }
      }
      return {
        tasks: state.tasks,
        taskIds: nextIds,
        version: state.version + 1,
        structureVersion: state.structureVersion + 1,
        activeCount,
      }
    }),
}))

export const useTask = (id: string) => useDownloadStore(s => s.tasks.get(id))

export const useActiveDownloadCount = () => useDownloadStore(s => s.activeCount)

export const useTotalDownloadCount = () => useDownloadStore(s => s.taskIds.length)

export const getActiveDownloadCount = () => useDownloadStore.getState().activeCount

export const getTasksSnapshot = () => useDownloadStore.getState().tasks

// Prevent duplicate IPC listeners across React StrictMode remounts.
let ipcInitialized = false

export function initDownloadStore(): () => void {
  if (ipcInitialized) return () => {}
  ipcInitialized = true

  const { upsertTask, upsertTasksBatch, syncTasks } = useDownloadStore.getState()
  let disposed = false
  let pendingRefresh: Promise<void> | null = null

  const disposeIPC = startHighFrequencyIPCListeners({
    upsertTask,
    upsertTasksBatch,
  })

  // Coalesce overlapping history loads into a single batched store update and re-sync once engine setup reaches ready.
  const refreshHistory = (): Promise<void> => {
    if (pendingRefresh) return pendingRefresh
    pendingRefresh = window.cortexDl
      .listDownloads()
      .then(initial => {
        if (!disposed) syncTasks(initial as DownloadTask[])
      })
      .catch(error => {
        if (!disposed) console.error('[Downloads] Failed to load history:', error)
      })
      .finally(() => {
        pendingRefresh = null
      })
    return pendingRefresh
  }
  const disposeSetup = window.cortexDl.onSetupProgress(state => {
    if (state.status === 'ready') {
      void (pendingRefresh ?? Promise.resolve()).then(() => {
        if (!disposed) return refreshHistory()
      })
    }
  })
  void refreshHistory()

  return () => {
    disposed = true
    disposeSetup()
    disposeIPC()
    ipcInitialized = false
  }
}

export const useDownloadListSnapshot = () =>
  useDownloadStore(
    useShallow(state => ({
      tasks: state.tasks,
      ids: state.taskIds,
      structureVersion: state.structureVersion,
    })),
  )
