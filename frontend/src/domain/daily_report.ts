import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'daily_report'
export const ENTITY = '日报汇总'
export const NAME = '日报汇总'
export const OPERATION_TERM = "提交日报"
export const FIELDS = ["报告日期", "覆盖区域", "异常条数", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["报告日期", "覆盖区域", "异常条数"]
export const STATUS_ORDER = ["待编辑", "已提交", "已驳回", "已确认"]
export const ACTION_RULES: Record<string, string> = {"提交日报": "已提交", "驳回重报": "已驳回", "确认日报": "已确认"}

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const abnormalCount = parseInt((values['异常条数'] || '').trim(), 10)
  if (isNaN(abnormalCount) || abnormalCount < 0) {
    warnings.push('异常条数必须为非负整数')
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const area = (values['覆盖区域'] || '').trim()
  if (area) {
    const patrolPoints = listRows('patrol_point')
    const relatedPoints = patrolPoints.filter(row =>
      String(row['所属区域'] || '').includes(area)
    )
    const uncompleted = relatedPoints.filter(r => r.status !== '已完成')
    if (uncompleted.length) {
      issues.push(`覆盖区域有${uncompleted.length}个巡护点位尚未完成`)
    }
    const incidents = listRows('incident_report')
    const dayIncidents = incidents.filter(row => row.status === '已上报')
    if (dayIncidents.length) {
      issues.push(`当天有${dayIncidents.length}条事件报告需汇总`)
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const submitted = rows.filter(row => row.status === '已提交').length
  const confirmed = rows.filter(row => row.status === '已确认').length
  const rejected = rows.filter(row => row.status === '已驳回').length
  const totalAbnormal = rows.reduce((sum, row) => {
    const n = parseInt(String(row['异常条数'] || '0'), 10)
    return sum + (isNaN(n) ? 0 : n)
  }, 0)
  const areaSet = new Set(rows.map(row => String(row['覆盖区域'] || '')))
  const allPatrolPoints = listRows('patrol_point').length
  const allIncidents = listRows('incident_report').filter(r => r.status === '已上报').length
  return {
    submittedReports: submitted,
    confirmedReports: confirmed,
    rejectedReports: rejected,
    confirmationRate: rows.length ? Math.round(confirmed / rows.length * 10000) / 100 : 0,
    totalAbnormalItems: totalAbnormal,
    uniqueCoveredAreas: areaSet.size,
    totalPatrolPoints: allPatrolPoints,
    totalIncidents: allIncidents,
    reportCoverageScore: calcCoverage(rows, allPatrolPoints),
  }
}

function calcCoverage(rows: EntryRow[], totalPoints: number): number {
  if (!rows.length || !totalPoints) return 0
  const submitted = rows.filter(r => r.status === '已提交' || r.status === '已确认').length
  return Math.round((submitted / rows.length) * 100)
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
    const abnormalCount = parseInt(String(row['异常条数'] || '0'), 10)
    const area = String(row['覆盖区域'] || '')
    if (isNaN(abnormalCount) || abnormalCount < 0) {
      anomalies.push({ rowId: Number(row.id), message: '异常条数数据无效' })
    }
    if (abnormalCount > 20) {
      anomalies.push({ rowId: Number(row.id), message: `异常条数${abnormalCount}偏高，需排查区域${area}` })
    }
  }
  return anomalies
}