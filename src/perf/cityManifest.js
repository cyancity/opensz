// Only live consumers keep a parsed manifest. Re-entering the scene revalidates
// the same URL, even if the new deployment uses the same manifest filename.
const requests = new Map()

export function cityManifestUrl() {
  return new URL((import.meta.env?.BASE_URL ?? './') + 'chunks/manifest.json', document.baseURI)
}

export function activeManifestVersion(url) {
  return requests.get(url.href)?.version
}

function start(url) {
  const key = url.href
  const controller = new AbortController()
  const readers = new Set()
  // undefined while pending, null on failure. The token identifies a request,
  // independently of the version field in the JSON schema.
  const entry = { version: Symbol(), readers, data: undefined, cancel }
  requests.set(key, entry)
  const timer = setTimeout(cancel, 15000)

  function finish(data) {
    if (requests.get(key) !== entry) return
    clearTimeout(timer)
    entry.data = data ?? null
    if (!entry.data) requests.delete(key)
    for (const resolve of readers) resolve(entry.data)
  }

  function cancel() {
    finish(null)
    controller.abort()
  }

  async function read() {
    try {
      const response = await fetch(url, {signal: controller.signal, cache: 'no-cache'})
      if (controller.signal.aborted) return
      finish(response.ok ? await response.json() : null)
    } catch {
      finish(null)
    }
  }
  void read()
  return entry
}

export function subscribeManifest(url) {
  const key = url.href
  const entry = requests.get(key) ?? start(url)
  let resolve
  const promise = new Promise(done => { resolve = done })
  entry.readers.add(resolve)
  if (entry.data !== undefined) resolve(entry.data)

  function release() {
    if (!entry.readers.delete(resolve)) return
    if (entry.data === undefined) resolve(null)
    if (entry.readers.size || requests.get(key) !== entry) return
    if (entry.data) requests.delete(key)
    else {
      // StrictMode can subscribe again synchronously after cleanup.
      queueMicrotask(() => {
        if (!entry.readers.size && requests.get(key) === entry) entry.cancel()
      })
    }
  }
  return { promise, release, version: entry.version }
}
