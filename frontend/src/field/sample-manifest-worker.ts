import { parseManifest } from './sample-manifest'

self.onmessage = async (event: MessageEvent<File>) => {
  const file = event.data
  try {
    self.postMessage({ sourceName: file.name, ...parseManifest(await file.text()) })
  } catch {
    self.postMessage({ sourceName: file.name, lines: [], issues: ['清单无法读取'] })
  }
}
