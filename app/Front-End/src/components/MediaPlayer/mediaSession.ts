// Explicit teardown helpers for HTML media elements, canvases, Web Audio graphs, and rAF loops.
// Strip src attributes and call load() to force Chromium to drop open range requests and Windows file handles.
export function releaseMediaElement(element: HTMLMediaElement | null): void {
  if (!element) return
  element.pause()
  element.currentTime = 0

  element.removeAttribute('src')
  for (const source of element.querySelectorAll('source, track')) {
    source.removeAttribute('src')
  }
  element.load()
}

export function clearMediaCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return
  canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)

  // Zeroing dimensions releases the backing canvas buffer immediately rather than waiting for GC.
  canvas.width = 0
  canvas.height = 0
}

export async function releaseAudioGraph(
  context: AudioContext,
  source: MediaElementAudioSourceNode,
  analyser: AnalyserNode,
  extraNodes?: AudioNode[],
): Promise<void> {
  if (extraNodes && extraNodes.length > 0) {
    try {
      source.disconnect()
    } catch {
      // Ignore already disconnected source.
    }
    for (const node of extraNodes) {
      try {
        node.disconnect()
      } catch {
        // Ignore already disconnected filter/gain node.
      }
    }
    try {
      analyser.disconnect()
    } catch {
      // Ignore already disconnected analyser.
    }
  } else {
    source.disconnect(analyser)
    analyser.disconnect()
  }
  await context.close().catch(() => {})
}

export function stopPlayerFrame(id: number | null, cancel = cancelAnimationFrame): void {
  if (id !== null) cancel(id)
}
