// QA-only bridge from the actual street canvas clock. No guessed signal phase,
// no independent wall-clock progression, no frame history outside a fixture.
let sample = null

export function sampleRoadClock(seconds) {
  if (sample && Number.isFinite(seconds) && seconds >= 0) sample.seconds = seconds
}

export function observeRoadClock() {
  if (sample) throw new Error('已有路口布景在等待时钟')
  const reading = { seconds: null }
  sample = reading
  return {
    read: () => reading.seconds,
    dispose() { if (sample === reading) sample = null },
  }
}
