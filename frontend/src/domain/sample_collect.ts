import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'sample_collect'
export const ENTITY = '样方采集'
export const NAME = '样方采集'
export const OPERATION_TERM = "登记采集"
export const FIELDS = ["样方编号", "采集方法", "样本类型", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["样方编号", "采集方法", "样本类型"]
export const STATUS_ORDER = ["待采集", "已采集", "已封样", "已废弃"]
export const ACTION_RULES: Record<string, string> = {"登记采集": "已采集", "封存样方": "已封样", "废弃样本": "已废弃"}

const VALID_METHODS = ['样方法', '样带法', '样点法', '无样地法', '随机抽样']
const VALID_SAMPLE_TYPES = ['植物', '土壤', '水体', '微生物', '昆虫', '其他']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const method = (values['采集方法'] || '').trim()
  if (method && !VALID_METHODS.some(m => method.includes(m))) {
    warnings.push(`采集方法建议为${VALID_METHODS.join('、')}之一`)
  }
  const sampleType = (values['样本类型'] || '').trim()
  if (sampleType && !VALID_SAMPLE_TYPES.includes(sampleType)) {
    warnings.push(`样本类型应为${VALID_SAMPLE_TYPES.join('、')}之一`)
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const quadratId = (values['样方编号'] || '').trim()
  if (quadratId) {
    const points = listRows('patrol_point')
    const relatedPoints = points.filter(row =>
      String(row['备注'] || '').includes(quadratId) || quadratId.includes(String(row['所属区域'] || ''))
    )
    if (!relatedPoints.length && points.length > 0) {
      issues.push('该样方未与任何巡护点位关联')
    }
  }
  const remark = (values['备注'] || '').trim()
  if (remark) {
    const photos = listRows('photo_index')
    if (photos.some(row => String(row['拍摄对象'] || '').includes('样方') || String(row['拍摄对象'] || '').includes(remark))) {
      issues.push('已有影像记录关联该样方')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const collected = rows.filter(row => row.status === '已采集').length
  const sealed = rows.filter(row => row.status === '已封样').length
  const discarded = rows.filter(row => row.status === '已废弃').length
  const typeDist: Record<string, number> = {}
  for (const row of rows) {
    const t = String(row['样本类型'] || '未知')
    typeDist[t] = (typeDist[t] || 0) + 1
  }
  const methodDist: Record<string, number> = {}
  for (const row of rows) {
    const m = String(row['采集方法'] || '未知')
    methodDist[m] = (methodDist[m] || 0) + 1
  }
  return {
    collectedSamples: collected,
    sealedSamples: sealed,
    discardedSamples: discarded,
    collectionRate: rows.length ? Math.round(collected / rows.length * 10000) / 100 : 0,
    sampleTypeDistribution: typeDist,
    methodDistribution: methodDist,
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
  const seenIds = new Map<string, number>()
  for (const row of rows) {
    const quadratId = String(row['样方编号'] || '')
    if (quadratId) {
      const c = (seenIds.get(quadratId) || 0) + 1
      seenIds.set(quadratId, c)
    }
    const sampleType = String(row['样本类型'] || '')
    if (sampleType && !VALID_SAMPLE_TYPES.includes(sampleType)) {
      anomalies.push({ rowId: Number(row.id), message: `样本类型"${sampleType}"未识别` })
    }
  }
  for (const row of rows) {
    const quadratId = String(row['样方编号'] || '')
    if (quadratId && (seenIds.get(quadratId) || 0) > 1) {
      anomalies.push({ rowId: Number(row.id), message: `样方编号${quadratId}存在重复` })
    }
  }
  return anomalies
}