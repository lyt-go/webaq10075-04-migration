export type Station = 'north-gate' | 'valley-station'

export type SupplyItem = {
  code: string
  name: string
  stock: number
  maximum: number
}

export type Catalogue = {
  station: string
  listedOn: string
  items: SupplyItem[]
}

export type Pickup = {
  id: string
  station: Station
  stationName: string
  patrol: string
  items: { code: string; name: string; count: number }[]
  issuedTo?: string
}

const KEY = 'patrol-recorder-webaq10075:supply-pickups'

export function listPickups(): Pickup[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

export function requestPickup(station: Station, catalogue: Catalogue, patrol: string, selections: Record<string, number>) {
  const name = patrol.trim()
  if (!name) return { error: '填写巡护班次后再登记' }
  const records = listPickups()
  const items: Pickup['items'] = []
  for (const item of catalogue.items) {
    const count = Number(selections[item.code] ?? 0)
    if (!count) continue
    const allocated = records.filter(record => record.station === station).flatMap(record => record.items)
      .filter(line => line.code === item.code).reduce((total, line) => total + line.count, 0)
    if (!Number.isInteger(count) || count < 1 || count > item.maximum || count > item.stock - allocated) {
      return { error: `${item.name}超过单次限领或剩余可领数量` }
    }
    items.push({ code: item.code, name: item.name, count })
  }
  if (!items.length) return { error: '至少选择一种物资' }
  const record: Pickup = { id: crypto.randomUUID(), station, stationName: catalogue.station, patrol: name, items }
  localStorage.setItem(KEY, JSON.stringify([...records, record]))
  return { record }
}

export function issuePickup(id: string, handler: string) {
  const records = listPickups()
  const target = records.find(record => record.id === id)
  if (!target || target.issuedTo || !handler.trim()) return false
  localStorage.setItem(KEY, JSON.stringify(records.map(record =>
    record.id === id ? { ...record, issuedTo: handler.trim() } : record)))
  return true
}
