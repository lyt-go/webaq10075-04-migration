import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'patrol_point'
export const ENTITY = '巡护点位'
export const NAME = '巡护点位'
export const OPERATION_TERM = "确认点位"
export const FIELDS = ["点位编号", "所属区域", "路线名称", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["点位编号", "所属区域", "路线名称"]
export const STATUS_ORDER = ["待确认", "巡护中", "已完成", "已回退"]
export const ACTION_RULES: Record<string, string> = {"确认点位": "已完成", "标记巡护中": "巡护中", "回退记录": "已回退"}

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const pointId = (values['点位编号'] || '').trim()
  if (pointId && !/^PP-\d{4}$/.test(pointId)) {
    warnings.push('点位编号格式应为PP-XXXX')
  }
  const rows = listRows(MODULE)
  if (pointId && rows.some(row => row['点位编号'] === pointId)) {
    warnings.push(`点位编号 ${pointId} 已被使用`)
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const area = (values['所属区域'] || '').trim()
  const routeName = (values['路线名称'] || '').trim()
  if (routeName) {
    const routes = listRows('patrol_route')
    const matchedRoute = routes.filter(row =>
      String(row['起点位置'] || '').includes(routeName) || String(row['终点位置'] || '').includes(routeName)
    )
    if (!matchedRoute.length && routes.length > 0) {
      issues.push('巡护路线的起点/终点未包含该点位名称')
    }
  }
  if (area) {
    const surveys = listRows('terrain_survey')
    const relatedSurveys = surveys.filter(row => String(row['备注'] || '').includes(area))
    if (!relatedSurveys.length && surveys.length > 0) {
      issues.push('该区域暂未进行地形测绘')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const completed = rows.filter(row => row.status === '已完成').length
  const patrolling = rows.filter(row => row.status === '巡护中').length
  const areas = new Set(rows.map(row => String(row['所属区域'] || ''))).size
  const routeNames = new Set(rows.map(row => String(row['路线名称'] || ''))).size
  const relatedPhotos = listRows('photo_index').filter(row =>
    rows.some(r => String(row['拍摄对象'] || '').includes(String(r['点位编号'] || '')))
  ).length
  return {
    completedPoints: completed,
    patrollingPoints: patrolling,
    uniqueAreas: areas,
    uniqueRoutes: routeNames,
    completionRate: rows.length ? Math.round(completed / rows.length * 10000) / 100 : 0,
    relatedPhotos,
    coverageScore: calcCoverage(rows),
  }
}

function calcCoverage(rows: EntryRow[]): number {
  if (!rows.length) return 0
  const completed = rows.filter(row => row.status === '已完成').length
  const patrolling = rows.filter(row => row.status === '巡护中').length
  return Math.round(((completed * 0.7 + patrolling * 0.3) / rows.length) * 100)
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
  const seen = new Map<string, number>()
  for (const row of rows) {
    const pointId = String(row['点位编号'] || '')
    if (pointId) {
      const count = (seen.get(pointId) || 0) + 1
      seen.set(pointId, count)
    }
  }
  for (const row of rows) {
    const pointId = String(row['点位编号'] || '')
    const area = String(row['所属区域'] || '')
    if ((seen.get(pointId) || 0) > 1) {
      anomalies.push({ rowId: Number(row.id), message: `点位编号${pointId}存在重复` })
    }
    if (!area) {
      anomalies.push({ rowId: Number(row.id), message: `点位${pointId}缺少所属区域` })
    }
    const routes = listRows('patrol_route')
    const routeName = String(row['路线名称'] || '')
    if (routeName && routes.length > 0 && !routes.some(r =>
      String(r['起点位置'] || '').includes(routeName) || String(r['终点位置'] || '').includes(routeName))) {
      anomalies.push({ rowId: Number(row.id), message: `点位${pointId}关联路线${routeName}不存在` })
    }
  }
  return anomalies
}