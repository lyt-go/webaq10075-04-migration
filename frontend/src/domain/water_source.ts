import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'water_source'
export const ENTITY = '水源记录'
export const NAME = '水源记录'
export const OPERATION_TERM = "登记检测"
export const FIELDS = ["水源编号", "水质等级", "检测日期", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["水源编号", "水质等级", "检测日期"]
export const STATUS_ORDER = ["待检测", "已检测", "已通知", "已处理"]
export const ACTION_RULES: Record<string, string> = {"登记检测": "已检测", "发送通知": "已通知", "标记处理": "已处理"}

const VALID_WATER_GRADES = ['I级', 'II级', 'III级', 'IV级', 'V级']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const grade = (values['水质等级'] || '').trim()
  if (grade && !VALID_WATER_GRADES.some(g => g === grade || grade.includes(g.replace('级', '')))) {
    warnings.push(`水质等级应为${VALID_WATER_GRADES.join('、')}之一`)
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const waterId = (values['水源编号'] || '').trim()
  const remark = (values['备注'] || '').trim()
  if (waterId) {
    const supplies = listRows('supply_log')
    const relatedSupplies = supplies.filter(row => String(row['补给站点'] || '').includes('水源') || String(row['备注'] || '').includes(waterId))
    if (!relatedSupplies.length && supplies.length > 0) {
      issues.push('该水源未关联任何补给记录')
    }
  }
  const grade = (values['水质等级'] || '').trim()
  if (grade && (grade.includes('IV') || grade.includes('V'))) {
    const incidents = listRows('incident_report')
    if (!incidents.some(row => row.status === '已上报' && String(row['备注'] || '').includes('水质'))) {
      issues.push('水质不达标但未上报相关事件')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const tested = rows.filter(row => row.status === '已检测').length
  const notified = rows.filter(row => row.status === '已通知').length
  const handled = rows.filter(row => row.status === '已处理').length
  const gradeDist: Record<string, number> = {}
  for (const row of rows) {
    const g = String(row['水质等级'] || '未知')
    gradeDist[g] = (gradeDist[g] || 0) + 1
  }
  const poorWater = rows.filter(row => {
    const g = String(row['水质等级'] || '')
    return g.includes('IV') || g.includes('V')
  }).length
  return {
    testedSources: tested,
    notifiedSources: notified,
    handledSources: handled,
    testRate: rows.length ? Math.round(tested / rows.length * 10000) / 100 : 0,
    waterGradeDistribution: gradeDist,
    poorWaterCount: poorWater,
    safeRate: rows.length ? Math.round((rows.length - poorWater) / rows.length * 10000) / 100 : 0,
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
    const grade = String(row['水质等级'] || '')
    if (grade && !VALID_WATER_GRADES.some(g => g === grade || grade.includes(g.replace('级', '')))) {
      anomalies.push({ rowId: Number(row.id), message: `水质等级"${grade}"不在标准范围内` })
    }
    if (grade.includes('V')) {
      anomalies.push({ rowId: Number(row.id), message: 'V级水严重污染，需立即处理' })
    }
  }
  return anomalies
}