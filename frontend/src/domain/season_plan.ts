import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'season_plan'
export const ENTITY = '季节调度'
export const NAME = '季节调度'
export const OPERATION_TERM = "发布计划"
export const FIELDS = ["季度", "重点区域", "调度说明", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["季度", "重点区域", "调度说明"]
export const STATUS_ORDER = ["待发布", "已发布", "已终止", "已归档"]
export const ACTION_RULES: Record<string, string> = {"发布计划": "已发布", "终止计划": "已终止", "归档计划": "已归档"}

const VALID_SEASONS = ['Q1', 'Q2', 'Q3', 'Q4', '春季', '夏季', '秋季', '冬季']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const season = (values['季度'] || '').trim()
  if (season && !VALID_SEASONS.includes(season)) {
    warnings.push(`季度格式应为${VALID_SEASONS.join('、')}之一`)
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const area = (values['重点区域'] || '').trim()
  if (area) {
    const fireRisks = listRows('fire_risk')
    const relatedFires = fireRisks.filter(row =>
      String(row['评估区域'] || '').includes(area)
    )
    if (!relatedFires.length && fireRisks.length > 0) {
      issues.push('重点区域未覆盖火险评估')
    }
    const patrolPoints = listRows('patrol_point')
    const relatedPoints = patrolPoints.filter(row =>
      String(row['所属区域'] || '').includes(area)
    )
    if (relatedPoints.length) {
      issues.push(`重点区域内有${relatedPoints.length}个巡护点位需关注`)
    }
  }
  const season = (values['季度'] || '').trim()
  if (season) {
    const prevPlans = listRows(MODULE).filter(row => String(row['季度'] || '') !== season)
    if (prevPlans.length > 0 && !prevPlans.some(r => r.status === '已归档')) {
      issues.push('上一季度计划尚未归档')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const published = rows.filter(row => row.status === '已发布').length
  const terminated = rows.filter(row => row.status === '已终止').length
  const archived = rows.filter(row => row.status === '已归档').length
  const seasonDist: Record<string, number> = {}
  for (const row of rows) {
    const s = String(row['季度'] || '未知')
    seasonDist[s] = (seasonDist[s] || 0) + 1
  }
  const relatedFireRisks = listRows('fire_risk').filter(row => row.status === '已预警').length
  const allRoutes = listRows('patrol_route').filter(r => r.status === '已发布').length
  return {
    publishedPlans: published,
    terminatedPlans: terminated,
    archivedPlans: archived,
    seasonDistribution: seasonDist,
    relatedFireWarnings: relatedFireRisks,
    activeRoutes: allRoutes,
    planActivityRate: rows.length ? Math.round(published / rows.length * 10000) / 100 : 0,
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
  const seenSeasons = new Map<string, number>()
  for (const row of rows) {
    const season = String(row['季度'] || '')
    if (season) {
      const c = (seenSeasons.get(season) || 0) + 1
      seenSeasons.set(season, c)
    }
    if (season && !VALID_SEASONS.includes(season)) {
      anomalies.push({ rowId: Number(row.id), message: `季度"${season}"格式未识别` })
    }
  }
  for (const row of rows) {
    const season = String(row['季度'] || '')
    if (season && (seenSeasons.get(season) || 0) > 1) {
      anomalies.push({ rowId: Number(row.id), message: `季度${season}存在多个调度计划` })
    }
    const area = String(row['重点区域'] || '')
    if (row.status === '已终止' && !area) {
      anomalies.push({ rowId: Number(row.id), message: '已终止的计划缺失重点区域信息' })
    }
  }
  return anomalies
}