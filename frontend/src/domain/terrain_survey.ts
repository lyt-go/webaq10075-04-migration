import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'terrain_survey'
export const ENTITY = '地形测绘'
export const NAME = '地形测绘'
export const OPERATION_TERM = "签发测绘"
export const FIELDS = ["高程数据", "坡度", "坡向", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["高程数据", "坡度", "坡向"]
export const STATUS_ORDER = ["待确认", "已签发", "已回退", "已锁定"]
export const ACTION_RULES: Record<string, string> = {"签发测绘": "已签发", "申请调整": "待确认", "回退测绘": "已回退"}

const VALID_ASPECTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', '北', '东北', '东', '东南', '南', '西南', '西', '西北']

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const elevation = parseFloat((values['高程数据'] || '').trim())
  if (isNaN(elevation) || elevation < 0) {
    warnings.push('高程数据必须为非负数字（单位：米）')
  }
  const slope = parseFloat((values['坡度'] || '').trim())
  if (isNaN(slope) || slope < 0 || slope > 90) {
    warnings.push('坡度必须为0~90之间的数字')
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const remark = (values['备注'] || '').trim()
  if (remark) {
    const routes = listRows('patrol_route')
    const relatedRoutes = routes.filter(row =>
      String(row['备注'] || '').includes(remark) || remark.includes(String(row['起点位置'] || ''))
    )
    if (!relatedRoutes.length && routes.length > 0) {
      issues.push('该测绘区域未关联巡护路线')
    }
  }
  const elevation = parseFloat((values['高程数据'] || '').trim())
  if (!isNaN(elevation) && elevation > 3000) {
    const weatherLogs = listRows('weather_log')
    if (weatherLogs.length > 0) {
      issues.push('高海拔区域需关注气象记录中的极端低温')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const issued = rows.filter(row => row.status === '已签发').length
  const locked = rows.filter(row => row.status === '已锁定').length
  const elevations = rows.map(row => parseFloat(String(row['高程数据'] || '0'))).filter(e => !isNaN(e))
  const slopes = rows.map(row => parseFloat(String(row['坡度'] || '0'))).filter(s => !isNaN(s))
  const aspectDist: Record<string, number> = {}
  for (const row of rows) {
    const a = String(row['坡向'] || '未知')
    aspectDist[a] = (aspectDist[a] || 0) + 1
  }
  return {
    issuedSurveys: issued,
    lockedSurveys: locked,
    avgElevation: elevations.length ? Math.round(elevations.reduce((a, b) => a + b, 0) / elevations.length) : 0,
    maxElevation: elevations.length ? Math.max(...elevations) : 0,
    avgSlope: slopes.length ? Math.round(slopes.reduce((a, b) => a + b, 0) / slopes.length * 10) / 10 : 0,
    aspectDistribution: aspectDist,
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
    const elevation = parseFloat(String(row['高程数据'] || ''))
    const slope = parseFloat(String(row['坡度'] || ''))
    if (isNaN(elevation)) {
      anomalies.push({ rowId: Number(row.id), message: '高程数据无效' })
    }
    if (slope > 80) {
      anomalies.push({ rowId: Number(row.id), message: `坡度${slope}°接近悬崖，巡护风险较高` })
    }
    const aspect = String(row['坡向'] || '')
    if (aspect && !VALID_ASPECTS.includes(aspect)) {
      anomalies.push({ rowId: Number(row.id), message: `坡向"${aspect}"不在有效范围内` })
    }
  }
  return anomalies
}