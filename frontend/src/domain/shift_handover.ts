import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'shift_handover'
export const ENTITY = '换班交接'
export const NAME = '换班交接'
export const OPERATION_TERM = "发起交接"
export const FIELDS = ["交班人员", "接班人员", "交接时刻", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["交班人员", "接班人员", "交接时刻"]
export const STATUS_ORDER = ["待接班", "已接班", "已驳回", "已完成"]
export const ACTION_RULES: Record<string, string> = {"发起交接": "已接班", "确认接班": "已接班", "驳回交接": "已驳回"}

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const from = (values['交班人员'] || '').trim()
  const to = (values['接班人员'] || '').trim()
  if (from && to && from === to) {
    warnings.push('交班人员与接班人员不能相同')
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const from = (values['交班人员'] || '').trim()
  const to = (values['接班人员'] || '').trim()
  if (from) {
    const patrolPoints = listRows('patrol_point')
    const relatedPoints = patrolPoints.filter(row => String(row['巡护员'] || '').includes(from))
    if (relatedPoints.length) {
      issues.push(`${from}尚有${relatedPoints.length}个点位待交接`)
    }
    const crossings = listRows('crossing_log')
    const activeCrossings = crossings.filter(row => String(row['巡护员'] || '').includes(from) && row.status === '穿越中')
    if (activeCrossings.length) {
      issues.push(`${from}有${activeCrossings.length}条穿越记录仍在进行中`)
    }
  }
  if (to) {
    const patrolPoints = listRows('patrol_point')
    const existing = patrolPoints.filter(row => String(row['巡护员'] || '').includes(to))
    if (!existing.length && patrolPoints.length > 0) {
      issues.push(`${to}尚未分配到任何巡护点位`)
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const accepted = rows.filter(row => row.status === '已接班').length
  const rejected = rows.filter(row => row.status === '已驳回').length
  const completed = rows.filter(row => row.status === '已完成').length
  const fromSet = new Set(rows.map(row => String(row['交班人员'] || '')))
  const toSet = new Set(rows.map(row => String(row['接班人员'] || '')))
  return {
    acceptedShifts: accepted,
    rejectedShifts: rejected,
    completedShifts: completed,
    acceptanceRate: rows.length ? Math.round(accepted / rows.length * 10000) / 100 : 0,
    uniqueHandoverStaff: fromSet.size,
    uniqueReceivingStaff: toSet.size,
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
    const from = String(row['交班人员'] || '')
    const to = String(row['接班人员'] || '')
    if (from && to && from === to) {
      anomalies.push({ rowId: Number(row.id), message: '交班人员与接班人员为同一人' })
    }
    if (!from || !to) {
      anomalies.push({ rowId: Number(row.id), message: '交接人员信息不完整' })
    }
  }
  return anomalies
}