import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'border_patrol'
export const ENTITY = '边界巡护'
export const NAME = '边界巡护'
export const OPERATION_TERM = "完成巡护"
export const FIELDS = ["区段编号", "巡护日期", "覆盖范围", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["区段编号", "巡护日期", "覆盖范围"]
export const STATUS_ORDER = ["待巡护", "已完成", "已跳过", "已补巡"]
export const ACTION_RULES: Record<string, string> = {"完成巡护": "已完成", "申请跳过": "已跳过", "补巡区段": "已补巡"}

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const sectionId = (values['区段编号'] || '').trim()
  if (sectionId && !/^BP-\d{3}$/.test(sectionId)) {
    warnings.push('区段编号格式应为BP-XXX')
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const coverage = (values['覆盖范围'] || '').trim()
  if (coverage) {
    const routes = listRows('patrol_route')
    const relatedRoutes = routes.filter(row =>
      String(row['起点位置'] || '').includes(coverage) || String(row['终点位置'] || '').includes(coverage)
    )
    if (!relatedRoutes.length && routes.length > 0) {
      issues.push('边界巡护覆盖范围未匹配任何巡护路线')
    }
    const points = listRows('patrol_point')
    const relatedPoints = points.filter(row =>
      String(row['所属区域'] || '').includes(coverage)
    )
    if (relatedPoints.length) {
      issues.push(`该区段包含${relatedPoints.length}个巡护点位`)
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const completed = rows.filter(row => row.status === '已完成').length
  const skipped = rows.filter(row => row.status === '已跳过').length
  const patched = rows.filter(row => row.status === '已补巡').length
  const sectionSet = new Set(rows.map(row => String(row['区段编号'] || '')))
  const relatedPoints = listRows('patrol_point').filter(point =>
    rows.some(row => String(row['覆盖范围'] || '').includes(String(point['所属区域'] || '')))
  ).length
  return {
    completedSections: completed,
    skippedSections: skipped,
    patchedSections: patched,
    uniqueSections: sectionSet.size,
    completionRate: rows.length ? Math.round(completed / rows.length * 10000) / 100 : 0,
    relatedPoints,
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
  const seenSections = new Map<string, number>()
  for (const row of rows) {
    const sectionId = String(row['区段编号'] || '')
    if (sectionId) {
      const c = (seenSections.get(sectionId) || 0) + 1
      seenSections.set(sectionId, c)
    }
  }
  for (const row of rows) {
    const sectionId = String(row['区段编号'] || '')
    if (sectionId && (seenSections.get(sectionId) || 0) > 1) {
      anomalies.push({ rowId: Number(row.id), message: `区段编号${sectionId}存在重复巡护记录` })
    }
    if (row.status === '已跳过') {
      anomalies.push({ rowId: Number(row.id), message: `区段${sectionId}被跳过，需后续补巡` })
    }
  }
  return anomalies
}