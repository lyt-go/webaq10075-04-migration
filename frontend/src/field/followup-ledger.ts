export type Notice = {
  id: string
  title: string
  district: string
  revision: string
  detailPath: string
}

export type Inspection = {
  notice: Notice
  checkedBy: string
  decision: '安排复核' | '退回补录'
}

export type Followup = {
  inspection: Inspection
  completedBy?: string
  outcome?: string
}

const noticesKey = 'patrol-recorder-webaq10075:notice-inspections'

export function listFollowups(): Followup[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(noticesKey) ?? '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}

export function saveInspection(inspection: Inspection) {
  const current = listFollowups()
  const { id, revision } = inspection.notice
  if (current.some(record => record.inspection.notice.id === id && record.inspection.notice.revision === revision)) {
    return false
  }
  localStorage.setItem(noticesKey, JSON.stringify([...current, { inspection }]))
  return true
}

export function finishFollowup(id: string, revision: string, operator: string, outcome: string) {
  if (!operator.trim() || !outcome.trim()) return false
  const list = listFollowups()
  const target = list.find(record =>
    record.inspection.notice.id === id && record.inspection.notice.revision === revision)
  if (!target || target.completedBy || target.inspection.decision !== '安排复核') return false
  const completed = { ...target, completedBy: operator.trim(), outcome: outcome.trim() }
  localStorage.setItem(noticesKey, JSON.stringify(list.map(record => record === target ? completed : record)))
  return true
}
