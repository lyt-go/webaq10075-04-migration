import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'fire_risk'
export const ENTITY = '火险评估'
export const NAME = '火险评估'
export const OPERATION_TERM = "完成评估"
export const FIELDS = ["评估区域", "火险等级", "评估日期", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["评估区域", "火险等级", "评估日期"]
export const STATUS_ORDER = ["待评估", "已评估", "已预警", "已解除"]
export const ACTION_RULES: Record<string, string> = {"完成评估": "已评估", "触发预警": "已预警", "解除预警": "已解除"}

const VALID_FIRE_LEVELS = ['无风险', '低风险', '中风险', '高风险', '极高风险']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const level = (values['火险等级'] || '').trim()
  if (level && !VALID_FIRE_LEVELS.includes(level)) {
    warnings.push(`火险等级应为${VALID_FIRE_LEVELS.join('、')}之一`)
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const area = (values['评估区域'] || '').trim()
  const level = (values['火险等级'] || '').trim()
  if (area) {
    const weatherLogs = listRows('weather_log')
    const relatedWeather = weatherLogs.filter(row => String(row['备注'] || '').includes(area))
    if (!relatedWeather.length && weatherLogs.length > 0) {
      issues.push('该评估区域缺少气象记录支撑')
    }
    const hazards = listRows('hazard_alert')
    if (level.includes('高') || level.includes('极高')) {
      const relatedHazards = hazards.filter(row =>
        String(row['发现位置'] || '').includes(area) && row.status === '已启动'
      )
      if (!relatedHazards.length && hazards.length > 0) {
        issues.push('高风险区域未触发隐患预警')
      }
    }
  }
  const patrolPoints = listRows('patrol_point')
  if (area && patrolPoints.length > 0 && !patrolPoints.some(row =>
    String(row['所属区域'] || '').includes(area))) {
    issues.push('评估区域不在巡护点位覆盖范围内')
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const assessed = rows.filter(row => row.status === '已评估').length
  const warned = rows.filter(row => row.status === '已预警').length
  const resolved = rows.filter(row => row.status === '已解除').length
  const levelDist: Record<string, number> = {}
  for (const row of rows) {
    const l = String(row['火险等级'] || '未知')
    levelDist[l] = (levelDist[l] || 0) + 1
  }
  const highRisk = rows.filter(row => {
    const l = String(row['火险等级'] || '')
    return l.includes('高风险') || l.includes('极高风险')
  }).length
  const relatedHazards = listRows('hazard_alert').filter(row =>
    rows.some(r => String(row['发现位置'] || '').includes(String(r['评估区域'] || '')))
  ).length
  return {
    assessedAreas: assessed,
    warnedAreas: warned,
    resolvedAreas: resolved,
    highRiskCount: highRisk,
    riskLevelDistribution: levelDist,
    relatedHazards,
    assessmentRate: rows.length ? Math.round(assessed / rows.length * 10000) / 100 : 0,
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
    const level = String(row['火险等级'] || '')
    if (level && !VALID_FIRE_LEVELS.includes(level)) {
      anomalies.push({ rowId: Number(row.id), message: `火险等级"${level}"未识别` })
    }
    const area = String(row['评估区域'] || '')
    const duplicates = rows.filter(r => r['评估区域'] === area && r.id !== row.id)
    if (duplicates.length > 1) {
      anomalies.push({ rowId: Number(row.id), message: `评估区域${area}存在重复评估` })
    }
  }
  return anomalies
}