import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'wildlife_log'
export const ENTITY = '动物踪迹'
export const NAME = '动物踪迹'
export const OPERATION_TERM = "登记踪迹"
export const FIELDS = ["物种名称", "发现时刻", "活动类型", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["物种名称", "发现时刻", "活动类型"]
export const STATUS_ORDER = ["待确认", "巡护中", "已完成", "已回退"]
export const ACTION_RULES: Record<string, string> = {"登记踪迹": "已完成", "标记巡护中": "巡护中", "回退记录": "已回退"}

const VALID_ACTIVITY_TYPES = ['觅食', '迁徙', '繁殖', '休憩', '饮水', '捕猎', '其他']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const activity = (values['活动类型'] || '').trim()
  if (activity && !VALID_ACTIVITY_TYPES.includes(activity)) {
    warnings.push(`活动类型应为${VALID_ACTIVITY_TYPES.join('、')}之一`)
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const remark = (values['备注'] || '').trim()
  if (remark) {
    const points = listRows('patrol_point')
    const relatedPoints = points.filter(row =>
      String(row['备注'] || '').includes(remark) || remark.includes(String(row['所属区域'] || ''))
    )
    if (!relatedPoints.length && points.length > 0) {
      issues.push('未找到与踪迹描述关联的巡护点位')
    }
    const photos = listRows('photo_index')
    const relatedPhotos = photos.filter(row =>
      String(row['拍摄对象'] || '').includes(remark) || remark.includes(String(row['拍摄对象'] || ''))
    )
    if (relatedPhotos.length) {
      issues.push(`有${relatedPhotos.length}条影像记录与该踪迹相关`)
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const completed = rows.filter(row => row.status === '已完成').length
  const speciesDist: Record<string, number> = {}
  for (const row of rows) {
    const species = String(row['物种名称'] || '未知')
    speciesDist[species] = (speciesDist[species] || 0) + 1
  }
  const photos = listRows('photo_index')
  const relatedPhotoCount = photos.filter(photo =>
    rows.some(r => String(photo['拍摄对象'] || '').includes(String(r['物种名称'] || '')))
  ).length
  return {
    completedTraces: completed,
    uniqueSpecies: Object.keys(speciesDist).length,
    speciesDistribution: speciesDist,
    activityBreakdown: rows.reduce((acc, row) => {
      const act = String(row['活动类型'] || '未知')
      acc[act] = (acc[act] || 0) + 1
      return acc
    }, {} as Record<string, number>),
    relatedPhotos: relatedPhotoCount,
    diversityScore: calcDiversity(speciesDist, completed, rows.length),
  }
}

function calcDiversity(speciesDist: Record<string, number>, completed: number, total: number): number {
  if (!total) return 0
  const speciesCount = Object.keys(speciesDist).length
  const speciesFactor = Math.min(1, speciesCount / 5)
  const completionFactor = total ? completed / total : 0
  return Math.round((speciesFactor * 50 + completionFactor * 50) * 100) / 100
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
  const seenSpecies = new Set<string>()
  for (const row of rows) {
    const species = String(row['物种名称'] || '')
    const activity = String(row['活动类型'] || '')
    if (!species) {
      anomalies.push({ rowId: Number(row.id), message: '物种名称为空' })
    }
    if (activity && !VALID_ACTIVITY_TYPES.includes(activity)) {
      anomalies.push({ rowId: Number(row.id), message: `活动类型"${activity}"不在有效列表中` })
    }
    if (species) seenSpecies.add(species)
  }
  return anomalies
}