import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'crossing_log'
export const ENTITY = '穿越记录'
export const NAME = '穿越记录'
export const OPERATION_TERM = "开始穿越"
export const FIELDS = ["出发位置", "抵达位置", "穿越时刻", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["出发位置", "抵达位置", "穿越时刻"]
export const STATUS_ORDER = ["待确认", "穿越中", "已返回", "已超时"]
export const ACTION_RULES: Record<string, string> = {"开始穿越": "穿越中", "标记返回": "已返回", "触发搜索": "已超时"}

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const departure = (values['出发位置'] || '').trim()
  const arrival = (values['抵达位置'] || '').trim()
  if (departure && arrival && departure === arrival) {
    warnings.push('出发位置与抵达位置相同，不构成穿越')
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const departure = (values['出发位置'] || '').trim()
  const arrival = (values['抵达位置'] || '').trim()
  if (departure || arrival) {
    const routes = listRows('patrol_route')
    const matchedRoutes = routes.filter(row =>
      (String(row['起点位置'] || '') + String(row['终点位置'] || '')).includes(departure) ||
      (String(row['起点位置'] || '') + String(row['终点位置'] || '')).includes(arrival)
    )
    if (!matchedRoutes.length && routes.length > 0) {
      issues.push('穿越路径不在已发布的巡护路线范围内')
    }
  }
  const remark = (values['备注'] || '').trim()
  if (remark) {
    const incidents = listRows('incident_report')
    if (incidents.some(row => String(row['备注'] || '').includes(remark))) {
      issues.push('已有事件报告引用了该穿越记录')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const crossing = rows.filter(row => row.status === '穿越中').length
  const returned = rows.filter(row => row.status === '已返回').length
  const overdosed = rows.filter(row => row.status === '已超时').length
  const relatedRoutes = listRows('patrol_route').filter(route =>
    rows.some(row =>
      String(row['出发位置'] || '').includes(String(route['起点位置'] || '')) ||
      String(row['抵达位置'] || '').includes(String(route['终点位置'] || ''))
    )
  ).length
  return {
    activeCrossings: crossing,
    completedReturns: returned,
    overdosedEntries: overdosed,
    timeoutRate: rows.length ? Math.round(overdosed / rows.length * 10000) / 100 : 0,
    relatedRoutes,
    returnRate: rows.length ? Math.round(returned / rows.length * 10000) / 100 : 0,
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
    const departure = String(row['出发位置'] || '')
    const arrival = String(row['抵达位置'] || '')
    if (departure && arrival && departure === arrival) {
      anomalies.push({ rowId: Number(row.id), message: '出发位置与抵达位置相同的无效穿越' })
    }
    if (row.status === '穿越中') {
      const ts = String(row['穿越时刻'] || '')
      if (ts) {
        const elapsed = Date.now() - new Date(ts).getTime()
        if (elapsed > 12 * 3600 * 1000) {
          anomalies.push({ rowId: Number(row.id), message: `穿越已超过12小时未返回` })
        }
      }
    }
  }
  return anomalies
}