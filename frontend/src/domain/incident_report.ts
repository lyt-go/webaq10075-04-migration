import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'incident_report'
export const ENTITY = '事件报告'
export const NAME = '事件报告'
export const OPERATION_TERM = "上报事件"
export const FIELDS = ["事件类型", "发生地点", "牵涉人员", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["事件类型", "发生地点", "牵涉人员"]
export const STATUS_ORDER = ["待上报", "已上报", "已处置", "已结案"]
export const ACTION_RULES: Record<string, string> = {"上报事件": "已上报", "登记处置": "已处置", "结案归档": "已结案"}

const VALID_INCIDENT_TYPES = ['盗伐', '入侵', '火灾', '水灾', '动物袭人', '非法狩猎', '违建', '道路堵塞', '其他']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const incidentType = (values['事件类型'] || '').trim()
  if (incidentType && !VALID_INCIDENT_TYPES.includes(incidentType)) {
    warnings.push(`事件类型应为${VALID_INCIDENT_TYPES.join('、')}之一`)
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const location = (values['发生地点'] || '').trim()
  if (location) {
    const hazards = listRows('hazard_alert')
    const relatedHazards = hazards.filter(row =>
      String(row['发现位置'] || '').includes(location) || location.includes(String(row['发现位置'] || ''))
    )
    if (relatedHazards.length) {
      issues.push(`同一地点已有${relatedHazards.length}条隐患预警记录`)
    }
    const crossings = listRows('crossing_log')
    if (crossings.length > 0 && !crossings.some(row =>
      String(row['出发位置'] || '').includes(location) || String(row['抵达位置'] || '').includes(location))) {
      issues.push('事件地点未在任何穿越记录中出现')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const reported = rows.filter(row => row.status === '已上报').length
  const handled = rows.filter(row => row.status === '已处置').length
  const closed = rows.filter(row => row.status === '已结案').length
  const typeDist: Record<string, number> = {}
  for (const row of rows) {
    const t = String(row['事件类型'] || '未知')
    typeDist[t] = (typeDist[t] || 0) + 1
  }
  const relatedHazards = listRows('hazard_alert').filter(row => row.status === '已启动').length
  return {
    reportedIncidents: reported,
    handledIncidents: handled,
    closedIncidents: closed,
    closureRate: rows.length ? Math.round(closed / rows.length * 10000) / 100 : 0,
    incidentTypeDistribution: typeDist,
    activeHazards: relatedHazards,
  }
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE,
    entity: ENTITY,
    artifact: `${ENTITY}聚合快照`,
    count: rows.length,
    abnormal: rows.filter((row) => row.abnormal).length,
    byStatus: Object.fromEntries(
      STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]),
    ),
    aggregations: aggregations(rows),
  }
}

export function actionTarget(action: string): string | undefined {
  return ACTION_RULES[action]
}

export function detectAnomalies(rows: EntryRow[]): { rowId: number; message: string }[] {
  const anomalies: { rowId: number; message: string }[] = []
  for (const row of rows) {
    const incidentType = String(row['事件类型'] || '')
    const location = String(row['发生地点'] || '')
    if (incidentType && !VALID_INCIDENT_TYPES.includes(incidentType)) {
      anomalies.push({ rowId: Number(row.id), message: `事件类型"${incidentType}"未识别` })
    }
    if (!location) {
      anomalies.push({ rowId: Number(row.id), message: '事件发生地点为空' })
    }
    if (row.status === '已上报' && !row.pending) {
      anomalies.push({ rowId: Number(row.id), message: '已上报事件缺少后续处置' })
    }
  }
  return anomalies
}