import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'

export const MODULE = 'weather_log'
export const ENTITY = '气象记录'
export const NAME = '气象记录'
export const OPERATION_TERM = "确认记录"
export const FIELDS = ["记录时刻", "温度", "湿度", "登记编号", "巡护员", "最后记录", "备注"]
export const REQUIRED_FIELDS = ["记录时刻", "温度", "湿度"]
export const STATUS_ORDER = ["待确认", "已发布", "已回撤", "已归档"]
export const ACTION_RULES: Record<string, string> = {"确认记录": "已发布", "发布警告": "已发布", "回撤记录": "已回撤"}

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  const warnings: string[] = []
  const temp = parseFloat((values['温度'] || '').trim())
  if (isNaN(temp)) {
    warnings.push('温度必须为数字（单位：℃）')
  }
  if (temp > 50 || temp < -40) {
    warnings.push('温度数值超出常规范围，请确认')
  }
  const humidity = parseFloat((values['湿度'] || '').trim())
  if (isNaN(humidity) || humidity < 0 || humidity > 100) {
    warnings.push('湿度必须为0~100之间的数字')
  }
  return missing.length ? missing : warnings
}

export function validateCrossModule(values: Record<string, string>): string[] {
  const issues: string[] = []
  const temp = parseFloat((values['温度'] || '').trim())
  if (!isNaN(temp) && temp > 35) {
    const fireRisks = listRows('fire_risk')
    const relatedWarnings = fireRisks.filter(row => row.status === '已预警')
    if (!relatedWarnings.length && fireRisks.length > 0) {
      issues.push('高温记录未触发火险预警')
    }
  }
  const remark = (values['备注'] || '').trim()
  if (remark) {
    const reports = listRows('daily_report')
    const mentioned = reports.filter(row => String(row['备注'] || '').includes(remark))
    if (mentioned.length) {
      issues.push('已有日报引用了该气象备注')
    }
  }
  return issues
}

export function aggregations(rows: EntryRow[]) {
  const published = rows.filter(row => row.status === '已发布').length
  const temps = rows.map(row => parseFloat(String(row['温度'] || '0'))).filter(t => !isNaN(t))
  const humidities = rows.map(row => parseFloat(String(row['湿度'] || '0'))).filter(h => !isNaN(h))
  const relatedFireRisks = listRows('fire_risk').filter(row => row.status === '已预警').length
  return {
    publishedRecords: published,
    avgTemp: temps.length ? Math.round(temps.reduce((a, b) => a + b, 0) / temps.length * 10) / 10 : 0,
    maxTemp: temps.length ? Math.max(...temps) : 0,
    minTemp: temps.length ? Math.min(...temps) : 0,
    avgHumidity: humidities.length ? Math.round(humidities.reduce((a, b) => a + b, 0) / humidities.length) : 0,
    relatedFireWarnings: relatedFireRisks,
    extremeEvents: temps.filter(t => t > 35 || t < -10).length + humidities.filter(h => h > 90 || h < 10).length,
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
    const temp = parseFloat(String(row['温度'] || ''))
    const humidity = parseFloat(String(row['湿度'] || ''))
    if (isNaN(temp)) {
      anomalies.push({ rowId: Number(row.id), message: '温度数据无效' })
    }
    if (temp > 48) {
      anomalies.push({ rowId: Number(row.id), message: `温度${temp}℃异常偏高` })
    }
    if (isNaN(humidity) || humidity < 0 || humidity > 100) {
      anomalies.push({ rowId: Number(row.id), message: '湿度数据超出有效范围' })
    }
  }
  return anomalies
}