import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'hazard_alert'
export const ENTITY = '隐患预警'
export const NAME = '隐患预警'
export const OPERATION_TERM = "确认隐患"
export const FIELDS = ["危险类型", "发现位置", "紧急等级", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["危险类型", "发现位置", "紧急等级"]
export const STATUS_ORDER = ["待确认", "已启动", "已解除", "已误报"]
export const ACTION_RULES: Record<string, string> = {"确认隐患": "已启动", "启动处置": "已启动", "解除报警": "已解除"}

const VALID_HAZARD_TYPES = ['山体滑坡', '泥石流', '火险', '塌方', '道路损毁', '洪水', '雷击', '其他']
const VALID_URGENCY = ['低', '中', '高', '紧急']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const hazardType = (values['危险类型'] || '').trim()
  if (hazardType && !VALID_HAZARD_TYPES.includes(hazardType)) {
    warnings.push(`危险类型应为${VALID_HAZARD_TYPES.join('、')}之一`)
  }
  const urgency = (values['紧急等级'] || '').trim()
  if (urgency && !VALID_URGENCY.includes(urgency)) {
    warnings.push(`紧急等级应为${VALID_URGENCY.join('、')}之一`)
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const location = (values['发现位置'] || '').trim()
  if (location) {
    const points = listRows('patrol_point')
    const relatedPoints = points.filter(row =>
      String(row['所属区域'] || '').includes(location) || location.includes(String(row['所属区域'] || ''))
    )
    if (!relatedPoints.length && points.length > 0) {
      issues.push('隐患位置未在巡护点位中登记')
    }
    const routes = listRows('patrol_route')
    if (routes.length > 0 && !routes.some(row =>
      String(row['起点位置'] || '').includes(location) || String(row['终点位置'] || '').includes(location))) {
      issues.push('隐患位置未覆盖在任何巡护路线上')
    }
  }
  const hazardType = (values['危险类型'] || '').trim()
  if (hazardType === '火险') {
    const fireRisks = listRows('fire_risk')
    const relatedFires = fireRisks.filter(row => row.status === '已预警')
    if (!relatedFires.length && fireRisks.length > 0) {
      issues.push('火险类隐患缺少对应的火险评估预警')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const active = rows.filter(row => row.status === '已启动').length
  const resolved = rows.filter(row => row.status === '已解除').length
  const falseAlarm = rows.filter(row => row.status === '已误报').length
  const typeDist: Record<string, number> = {}
  for (const row of rows) {
    const t = String(row['危险类型'] || '未知')
    typeDist[t] = (typeDist[t] || 0) + 1
  }
  const urgentCount = rows.filter(r => String(r['紧急等级'] || '') === '紧急').length
  const highCount = rows.filter(r => String(r['紧急等级'] || '') === '高').length
  const relatedIncidents = listRows('incident_report').filter(r => r.status === '已上报').length
  return {
    activeAlerts: active,
    resolvedAlerts: resolved,
    falseAlarmRate: rows.length ? Math.round(falseAlarm / rows.length * 10000) / 100 : 0,
    hazardTypeDistribution: typeDist,
    urgentAlerts: urgentCount,
    highRiskAlerts: highCount + urgentCount,
    relatedIncidents,
    resolutionRate: rows.length ? Math.round((resolved + falseAlarm) / rows.length * 10000) / 100 : 0,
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
    const hazardType = String(row['危险类型'] || '')
    const urgency = String(row['紧急等级'] || '')
    if (hazardType && !VALID_HAZARD_TYPES.includes(hazardType)) {
      anomalies.push({ rowId: Number(row.id), message: `危险类型"${hazardType}"未识别` })
    }
    if (urgency && !VALID_URGENCY.includes(urgency)) {
      anomalies.push({ rowId: Number(row.id), message: `紧急等级"${urgency}"不在有效范围` })
    }
    if (row.status === '已启动' && urgency === '低') {
      anomalies.push({ rowId: Number(row.id), message: `低紧急等级隐患仍处于启动状态，建议解除` })
    }
  }
  return anomalies
}