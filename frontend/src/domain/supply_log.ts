import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'supply_log'
export const ENTITY = '物资补给'
export const NAME = '物资补给'
export const OPERATION_TERM = "登记补给"
export const FIELDS = ["物资类型", "数量", "补给站点", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["物资类型", "数量", "补给站点"]
export const STATUS_ORDER = ["待补给", "已补给", "已消耗", "已作废"]
export const ACTION_RULES: Record<string, string> = {"登记补给": "已补给", "核销消耗": "已消耗", "作废记录": "已作废"}

const VALID_SUPPLY_TYPES = ['食品', '饮用水', '燃料', '医疗包', '通讯设备', '衣物', '帐篷', '工具', '其他']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const supplyType = (values['物资类型'] || '').trim()
  if (supplyType && !VALID_SUPPLY_TYPES.includes(supplyType)) {
    warnings.push(`物资类型应为${VALID_SUPPLY_TYPES.join('、')}之一`)
  }
  const quantity = parseInt((values['数量'] || '').trim(), 10)
  if (isNaN(quantity) || quantity <= 0) {
    warnings.push('数量必须为正整数')
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const station = (values['补给站点'] || '').trim()
  if (station) {
    const patrolPoints = listRows('patrol_point')
    const relatedPoints = patrolPoints.filter(row =>
      String(row['所属区域'] || '').includes(station) || station.includes(String(row['所属区域'] || ''))
    )
    if (!relatedPoints.length && patrolPoints.length > 0) {
      issues.push('补给站点不在巡护点位覆盖范围内')
    }
  }
  const supplyType = (values['物资类型'] || '').trim()
  if (supplyType === '饮用水') {
    const waterSources = listRows('water_source')
    const relatedWater = waterSources.filter(row =>
      String(row['备注'] || '').includes(station) || station.includes(String(row['水源编号'] || ''))
    )
    if (!relatedWater.length && waterSources.length > 0) {
      issues.push('饮用水补给未关联水源检测记录')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const supplied = rows.filter(row => row.status === '已补给').length
  const consumed = rows.filter(row => row.status === '已消耗').length
  const typeDist: Record<string, number> = {}
  let totalQuantity = 0
  for (const row of rows) {
    const t = String(row['物资类型'] || '未知')
    typeDist[t] = (typeDist[t] || 0) + 1
    const q = parseInt(String(row['数量'] || '0'), 10)
    totalQuantity += isNaN(q) ? 0 : q
  }
  const stationDist: Record<string, number> = {}
  for (const row of rows) {
    const s = String(row['补给站点'] || '未知')
    stationDist[s] = (stationDist[s] || 0) + 1
  }
  return {
    suppliedCount: supplied,
    consumedCount: consumed,
    totalQuantity,
    avgQuantityPerSupply: rows.length ? Math.round(totalQuantity / rows.length) : 0,
    supplyTypeDistribution: typeDist,
    stationDistribution: stationDist,
    consumptionRate: supplied > 0 ? Math.round(consumed / supplied * 10000) / 100 : 0,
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
  const typeTotals: Record<string, number> = {}
  for (const row of rows) {
    const supplyType = String(row['物资类型'] || '')
    const quantity = parseInt(String(row['数量'] || '0'), 10)
    if (supplyType && !VALID_SUPPLY_TYPES.includes(supplyType)) {
      anomalies.push({ rowId: Number(row.id), message: `物资类型"${supplyType}"未识别` })
    }
    if (isNaN(quantity) || quantity <= 0) {
      anomalies.push({ rowId: Number(row.id), message: '物资数量无效或为零' })
    }
    if (supplyType) {
      typeTotals[supplyType] = (typeTotals[supplyType] || 0) + (isNaN(quantity) ? 0 : quantity)
    }
  }
  for (const [type, total] of Object.entries(typeTotals)) {
    if (total === 0) {
      anomalies.push({ rowId: 0, message: `物资类型${type}总量为零` })
    }
  }
  return anomalies
}