import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'patrol_route'
export const ENTITY = '巡护路线'
export const NAME = '巡护路线'
export const OPERATION_TERM = "发布路线"
export const FIELDS = ["起点位置", "终点位置", "路线长度", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["起点位置", "终点位置", "路线长度"]
export const STATUS_ORDER = ["待发布", "已发布", "已回撤", "已归档"]
export const ACTION_RULES: Record<string, string> = {"发布路线": "已发布", "排定顺序": "已发布", "回撤路线": "已回撤"}

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const length = parseFloat((values['路线长度'] || '').trim())
  if (isNaN(length) || length <= 0) {
    warnings.push('路线长度必须为大于0的数字')
  }
  if (length > 100) {
    warnings.push('路线长度超过100公里，请确认数据')
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const start = (values['起点位置'] || '').trim()
  const end = (values['终点位置'] || '').trim()
  if (start || end) {
    const points = listRows('patrol_point')
    const startMatched = points.filter(row =>
      String(row['所属区域'] || '').includes(start) || String(row['点位编号'] || '').includes(start)
    )
    const endMatched = points.filter(row =>
      String(row['所属区域'] || '').includes(end) || String(row['点位编号'] || '').includes(end)
    )
    if (points.length > 0 && (!startMatched.length || !endMatched.length)) {
      issues.push('路线起终点未在已登记的巡护点位中找到对应区域')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const published = rows.filter(row => row.status === '已发布').length
  const archived = rows.filter(row => row.status === '已归档').length
  const totalLength = rows.reduce((sum, row) => {
    const l = parseFloat(String(row['路线长度'] || '0'))
    return sum + (isNaN(l) ? 0 : l)
  }, 0)
  const relatedPoints = listRows('patrol_point').filter(point =>
    rows.some(route =>
      String(point['路线名称'] || '').includes(String(route['起点位置'] || '')) ||
      String(point['路线名称'] || '').includes(String(route['终点位置'] || ''))
    )
  ).length
  return {
    publishedRoutes: published,
    archivedRoutes: archived,
    totalLengthKm: Math.round(totalLength * 100) / 100,
    avgLengthPerRoute: rows.length ? Math.round(totalLength / rows.length * 100) / 100 : 0,
    relatedPoints,
    publishRate: rows.length ? Math.round(published / rows.length * 10000) / 100 : 0,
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
    const length = parseFloat(String(row['路线长度'] || '0'))
    if (length === 0 || isNaN(length)) {
      anomalies.push({ rowId: Number(row.id), message: `路线长度异常为0` })
    }
    const start = String(row['起点位置'] || '')
    const end = String(row['终点位置'] || '')
    if (start && end && start === end) {
      anomalies.push({ rowId: Number(row.id), message: `路线起终点相同：${start}` })
    }
    if (!start || !end) {
      anomalies.push({ rowId: Number(row.id), message: '路线起终点信息不完整' })
    }
  }
  return anomalies
}