import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'equip_check'
export const ENTITY = '装备核验'
export const NAME = '装备核验'
export const OPERATION_TERM = "核验装备"
export const FIELDS = ["装备名称", "核验时刻", "电量状态", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["装备名称", "核验时刻", "电量状态"]
export const STATUS_ORDER = ["待核验", "已核验", "已禁用", "已维修"]
export const ACTION_RULES: Record<string, string> = {"核验装备": "已核验", "禁用一个": "已禁用", "送修": "已维修"}

const VALID_BATTERY = ['充足', '正常', '偏低', '告警', '耗尽']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const battery = (values['电量状态'] || '').trim()
  if (battery && !VALID_BATTERY.includes(battery)) {
    warnings.push(`电量状态应为${VALID_BATTERY.join('、')}之一`)
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const equipName = (values['装备名称'] || '').trim()
  if (equipName) {
    const photos = listRows('photo_index')
    const relatedPhotos = photos.filter(row => String(row['设备编号'] || '').includes(equipName))
    if (!relatedPhotos.length && photos.length > 0) {
      issues.push('该装备未关联任何影像拍摄记录')
    }
    const supplies = listRows('supply_log')
    const relatedSupplies = supplies.filter(row => String(row['物资类型'] || '').includes('装备'))
    if (relatedSupplies.length > 0 && !relatedSupplies.some(r => String(r['备注'] || '').includes(equipName))) {
      issues.push('装备物资补给记录中未提及该装备')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const verified = rows.filter(row => row.status === '已核验').length
  const disabled = rows.filter(row => row.status === '已禁用').length
  const repairing = rows.filter(row => row.status === '已维修').length
  const batteryDist: Record<string, number> = {}
  for (const row of rows) {
    const b = String(row['电量状态'] || '未知')
    batteryDist[b] = (batteryDist[b] || 0) + 1
  }
  return {
    verifiedEquip: verified,
    disabledEquip: disabled,
    repairingEquip: repairing,
    verificationRate: rows.length ? Math.round(verified / rows.length * 10000) / 100 : 0,
    batteryDistribution: batteryDist,
    lowBatteryCount: rows.filter(r => String(r['电量状态'] || '') === '偏低' || String(r['电量状态'] || '') === '告警').length,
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
    const battery = String(row['电量状态'] || '')
    if (battery && !VALID_BATTERY.includes(battery)) {
      anomalies.push({ rowId: Number(row.id), message: `电量状态"${battery}"无效` })
    }
    if (battery === '耗尽' && row.status === '已核验') {
      anomalies.push({ rowId: Number(row.id), message: '电量耗尽的装备仍为已核验状态' })
    }
  }
  return anomalies
}