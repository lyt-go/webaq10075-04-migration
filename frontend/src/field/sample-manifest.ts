export type SampleLine = {
  plot: string
  label: string
  method: string
  collectedAt: string
}

export type SampleManifest = {
  sourceName: string
  lines: SampleLine[]
  issues: string[]
}

export type LabDelivery = {
  id: string
  plot: string
  sourceName: string
  labels: string[]
  receivedBy?: string
}

const KEY = 'patrol-recorder-webaq10075:lab-deliveries'
const HEADER = '样方编号\t样本签号\t采集方法\t采集日期'

export function parseManifest(text: string): Omit<SampleManifest, 'sourceName'> {
  const [header, ...rows] = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const lines: SampleLine[] = []
  const issues: string[] = []
  if (header !== HEADER) return { lines, issues: ['表头须为样方编号、样本签号、采集方法、采集日期（制表符分隔）'] }
  const seen = new Set<string>()
  rows.forEach((row, index) => {
    if (row.trim() === '') return
    const fields = row.split('\t').map(field => field.trim())
    const [plot, label, method, collectedAt] = fields
    if (
      fields.length !== 4 || !plot || !label || !method ||
      !/^\d{4}-\d{2}-\d{2}$/.test(collectedAt)
    ) {
      issues.push(`第 ${index + 2} 行缺少有效列`)
      return
    }
    const key = `${plot}\u0000${label}`
    if (seen.has(key)) {
      issues.push(`第 ${index + 2} 行的样本签号 ${label} 已出现`)
      return
    }
    seen.add(key)
    lines.push({ plot, label, method, collectedAt })
  })
  if (!rows.some(row => row.trim())) issues.push('清单没有样本')
  return { lines, issues }
}

export function listDeliveries(): LabDelivery[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}

export function sealPlot(manifest: SampleManifest, plot: string): LabDelivery | null {
  const lines = manifest.lines.filter(line => line.plot === plot)
  if (manifest.issues.length || lines.length < 3) return null
  const deliveries = listDeliveries()
  const labels = lines.map(line => line.label).sort()
  const id = JSON.stringify([plot, ...labels])
  const existing = deliveries.find(delivery => delivery.id === id)
  if (existing) return existing
  const created = { id, labels, plot, sourceName: manifest.sourceName }
  localStorage.setItem(KEY, JSON.stringify([...deliveries, created]))
  return created
}

export function receivePlot(id: string, receiver: string): LabDelivery | null {
  const deliveries = listDeliveries()
  const delivery = deliveries.find(item => item.id === id)
  if (!delivery || delivery.receivedBy || !receiver.trim()) return null
  const receipt = { ...delivery, receivedBy: receiver.trim() }
  localStorage.setItem(KEY, JSON.stringify(deliveries.map(item => item.id === id ? receipt : item)))
  return receipt
}
