import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'photo_index'
export const ENTITY = '影像索引'
export const NAME = '影像索引'
export const OPERATION_TERM = "确认影像"
export const FIELDS = ["拍摄对象", "拍摄时刻", "设备编号", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["拍摄对象", "拍摄时刻", "设备编号"]
export const STATUS_ORDER = ["待确认", "已关联", "已退回", "已归档"]
export const ACTION_RULES: Record<string, string> = {"确认影像": "已关联", "关联点位": "已关联", "退回重拍": "已退回"}

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const deviceId = (values['设备编号'] || '').trim()
  if (deviceId && !/^CAM-\d{3}$/.test(deviceId)) {
    warnings.push('设备编号格式应为CAM-XXX')
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const subject = (values['拍摄对象'] || '').trim()
  if (subject) {
    const points = listRows('patrol_point')
    const relatedPoints = points.filter(row =>
      String(row['点位编号'] || '').includes(subject) || subject.includes(String(row['所属区域'] || ''))
    )
    if (!relatedPoints.length && points.length > 0) {
      issues.push('拍摄对象暂未关联任何巡护点位')
    }
    const wildlife = listRows('wildlife_log')
    const relatedWildlife = wildlife.filter(row =>
      String(row['物种名称'] || '').includes(subject)
    )
    if (relatedWildlife.length) {
      issues.push(`有${relatedWildlife.length}条动物踪迹与该影像相关`)
    }
  }
  const deviceId = (values['设备编号'] || '').trim()
  if (deviceId) {
    const equips = listRows('equip_check')
    const relatedEquip = equips.filter(row => String(row['装备名称'] || '').includes(deviceId))
    if (!relatedEquip.length && equips.length > 0) {
      issues.push('该设备未在装备核验中找到记录')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const linked = rows.filter(row => row.status === '已关联').length
  const archived = rows.filter(row => row.status === '已归档').length
  const subjectDist: Record<string, number> = {}
  for (const row of rows) {
    const s = String(row['拍摄对象'] || '未知')
    subjectDist[s] = (subjectDist[s] || 0) + 1
  }
  const relatedPoints = listRows('patrol_point').filter(point =>
    rows.some(row => String(row['拍摄对象'] || '').includes(String(point['所属区域'] || '')))
  ).length
  return {
    linkedPhotos: linked,
    archivedPhotos: archived,
    linkRate: rows.length ? Math.round(linked / rows.length * 10000) / 100 : 0,
    uniqueSubjects: Object.keys(subjectDist).length,
    relatedPoints,
    subjectDistribution: subjectDist,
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
    const subject = String(row['拍摄对象'] || '')
    const deviceId = String(row['设备编号'] || '')
    if (!subject) {
      anomalies.push({ rowId: Number(row.id), message: '拍摄对象为空' })
    }
    if (deviceId && !/^CAM-\d{3}$/.test(deviceId)) {
      anomalies.push({ rowId: Number(row.id), message: `设备编号${deviceId}格式异常` })
    }
  }
  return anomalies
}