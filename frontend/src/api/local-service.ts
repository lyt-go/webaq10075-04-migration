import { MODULE_BY_KEY } from '@/data/modules'
import { allRows, listRows, resetRows, saveRows } from '@/data/local-store'
import type { ActionResult, EntryRow, ModuleMeta, OverviewResult, PageResult } from '@/data/types'
import { domainFor } from '@/domain'

// 会写进数据的「往回走」动作：命中就把这条记录标成异常态，看板上能一眼看出来。
const NEGATIVE_ACTIONS = ['撤回', '撤销', '作废', '拒绝', '驳回', '停用', '忽略', '下线', '回滚']

export function moduleMeta(key: string): ModuleMeta {
  const meta = MODULE_BY_KEY.get(key)
  if (!meta) {
    throw new Error(`没有登记名为 ${key} 的业务模块`)
  }
  return meta
}

export function filterRows(rows: EntryRow[], filters: Record<string, string>): EntryRow[] {
  const pairs = Object.entries(filters).filter(([, value]) => value.trim() !== '')
  if (pairs.length === 0) {
    return rows
  }
  return rows.filter((row) =>
    pairs.every(([field, value]) => String(row[field] ?? '').includes(value.trim())),
  )
}

export function listEntries(key: string, filters: Record<string, string> = {}): PageResult {
  const matched = filterRows(listRows(key), filters)
  return { items: matched, total: matched.length, page: 1, size: matched.length }
}

export function createEntry(key: string, values: Record<string, string>): ActionResult {
  const meta = moduleMeta(key)
  const missing = domainFor(key).validate(values)
  if (missing.length) {
    return { ok: false, message: `缺少必填字段：${missing.join('、')}` }
  }
  const rows = listRows(key)
  const id = Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
  const entry: EntryRow = {
    id,
    ...Object.fromEntries(meta.fields.map((field) => [field, values[field]?.trim() ?? ''])),
    status: meta.statuses[0],
    pending: true,
    abnormal: false,
  }
  saveRows(key, [...rows, entry])
  return { ok: true, message: `${meta.entity}已登记` }
}

export function runAction(key: string, id: number, action: string): ActionResult {
  const meta = moduleMeta(key)
  const target = domainFor(key).actionTarget(action)
  if (!target) {
    return { ok: false, message: `${meta.entity}没有登记「${action}」这个动作` }
  }
  const rows = listRows(key)
  const index = rows.findIndex((row) => Number(row.id) === id)
  if (index < 0) {
    return { ok: false, message: `没有找到编号为 ${id} 的${meta.entity}` }
  }
  const hold = meta.hold
  if (hold && action === hold.action) {
    const link = rows[index][hold.match_field]
    if (!link || listRows(hold.source).some(row => row[hold.match_field] === link && row.status === hold.source_status)) {
      return { ok: false, message: hold.message }
    }
  }
  const lastStatus = meta.statuses[meta.statuses.length - 1]
  const updated: EntryRow = {
    ...rows[index],
    status: target,
    pending: target !== lastStatus && target !== '已确认',
    abnormal: NEGATIVE_ACTIONS.some((verb) => action.startsWith(verb)),
  }
  const next = [...rows]
  next[index] = updated
  saveRows(key, next)

  // 跨模块联动钩子
  if (key === 'patrol_point' && action === '确认点位') {
    syncPhotoOnPointConfirm(updated)
    syncRouteOnPointConfirm(updated)
  }
  if (key === 'patrol_route' && action === '发布路线') {
    syncPointsOnRoutePublish(updated)
  }
  if (key === 'wildlife_log' && action === '登记踪迹') {
    syncPhotoOnWildlifeRecord(updated)
    checkIncidentForWildlife(updated)
  }
  if (key === 'hazard_alert' && action === '确认隐患') {
    syncFireRiskOnHazard(updated)
    createIncidentOnHazard(updated)
  }
  if (key === 'weather_log' && action === '发布警告') {
    triggerFireRiskOnExtremeWeather(updated)
  }
  if (key === 'fire_risk' && action === '触发预警') {
    syncHazardOnFireWarning(updated)
  }
  if (key === 'shift_handover' && action === '确认接班') {
    updateCrossingOnHandover(updated)
    updatePointsOnHandover(updated)
  }
  if (key === 'water_source' && action === '发送通知') {
    triggerIncidentOnWaterAlert(updated)
  }
  if (key === 'daily_report' && action === '确认日报') {
    archiveCompletedPoints(updated)
  }

  return { ok: true, message: `${meta.entity}已${action}，当前状态「${target}」` }
}

// ===== 跨模块联动实现 =====

function syncPhotoOnPointConfirm(point: EntryRow): void {
  const pointId = String(point['点位编号'] || '').trim()
  if (!pointId) return
  const photos = listRows('photo_index')
  const related = photos.filter(row => String(row['拍摄对象'] || '').includes(pointId))
  if (!related.length) {
    const newId = Math.max(0, ...photos.map(r => Number(r.id) || 0)) + 1
    const photoEntry: EntryRow = {
      id: newId,
      拍摄对象: `${pointId}_全景点位`,
      拍摄时刻: new Date().toISOString().slice(0, 19).replace('T', ' '),
      设备编号: 'CAM-A01',
      登记编号: `PIC-${String(newId).padStart(4, '0')}`,
      巡护员: String(point['巡护员'] || ''),
      最后记录: String(point['最后记录'] || ''),
      备注: `由${pointId}确认时自动生成`,
      status: '待确认',
      pending: true,
      abnormal: false,
    }
    saveRows('photo_index', [...photos, photoEntry])
  }
}

function syncRouteOnPointConfirm(point: EntryRow): void {
  const area = String(point['所属区域'] || '').trim()
  if (!area) return
  const routes = listRows('patrol_route')
  const matched = routes.filter(row =>
    String(row['起点位置'] || '').includes(area) || String(row['终点位置'] || '').includes(area)
  )
  const updatedRoutes = routes.map(row => {
    const startHasArea = String(row['起点位置'] || '').includes(area)
    const endHasArea = String(row['终点位置'] || '').includes(area)
    if ((startHasArea || endHasArea) && row.status === '草稿') {
      return { ...row, status: '待发布', pending: true }
    }
    return row
  })
  if (!matched.length) return
  saveRows('patrol_route', updatedRoutes)
}

function syncPointsOnRoutePublish(route: EntryRow): void {
  const start = String(route['起点位置'] || '').trim()
  const end = String(route['终点位置'] || '').trim()
  if (!start || !end) return
  const points = listRows('patrol_point')
  const affected = points.filter(row =>
    String(row['所属区域'] || '').includes(start) || String(row['所属区域'] || '').includes(end)
  )
  if (!affected.length) return
  const updatedPoints = points.map(row => {
    const matches = String(row['所属区域'] || '').includes(start) || String(row['所属区域'] || '').includes(end)
    if (matches && row.status === '待确认') {
      return { ...row, status: '巡护中', pending: true }
    }
    return row
  })
  saveRows('patrol_point', updatedPoints)
}

function syncPhotoOnWildlifeRecord(wildlife: EntryRow): void {
  const species = String(wildlife['物种名称'] || '').trim()
  if (!species) return
  const photos = listRows('photo_index')
  const related = photos.filter(row => String(row['拍摄对象'] || '').includes(species))
  if (!related.length && photos.length > 0) {
    const updatedPhotos = photos.map(row => {
      if (row.status === '待确认' && String(row['拍摄对象'] || '').includes('动物')) {
        return { ...row, status: '已关联', pending: false }
      }
      return row
    })
    saveRows('photo_index', updatedPhotos)
  }
}

function checkIncidentForWildlife(wildlife: EntryRow): void {
  const species = String(wildlife['物种名称'] || '').trim()
  const activity = String(wildlife['活动类型'] || '').trim()
  if (activity === '捕猎') {
    const incidents = listRows('incident_report')
    const hasReport = incidents.some(row =>
      String(row['事件类型'] || '').includes('偷猎') || String(row['备注'] || '').includes(species)
    )
    if (!hasReport) {
      const newId = Math.max(0, ...incidents.map(r => Number(r.id) || 0)) + 1
      const incidentEntry: EntryRow = {
        id: newId,
        事件类型: '非法狩猎',
        发生地点: `${species}发现点`,
        牵涉人员: String(wildlife['巡护员'] || '系统'),
        登记编号: `INC-${String(newId).padStart(4, '0')}`,
        巡护员: String(wildlife['巡护员'] || ''),
        最后记录: new Date().toISOString().slice(0, 10),
        备注: `由${species}捕猎活动自动触发`,
        status: '待上报',
        pending: true,
        abnormal: false,
      }
      saveRows('incident_report', [...incidents, incidentEntry])
    }
  }
}

function syncFireRiskOnHazard(hazard: EntryRow): void {
  const location = String(hazard['发现位置'] || '').trim()
  const type = String(hazard['危险类型'] || '').trim()
  if (type === '火险' && location) {
    const fireRisks = listRows('fire_risk')
    const related = fireRisks.filter(row => String(row['评估区域'] || '').includes(location))
    if (related.length) {
      const updatedRisks = fireRisks.map(row => {
        if (String(row['评估区域'] || '').includes(location) && row.status === '已评估') {
          return { ...row, status: '已预警', pending: false }
        }
        return row
      })
      saveRows('fire_risk', updatedRisks)
    }
  }
}

function createIncidentOnHazard(hazard: EntryRow): void {
  const urgency = String(hazard['紧急等级'] || '').trim()
  if (urgency !== '紧急') return
  const incidents = listRows('incident_report')
  const newId = Math.max(0, ...incidents.map(r => Number(r.id) || 0)) + 1
  const incidentEntry: EntryRow = {
    id: newId,
    事件类型: String(hazard['危险类型'] || '其他'),
    发生地点: String(hazard['发现位置'] || ''),
    牵涉人员: String(hazard['巡护员'] || '系统'),
    登记编号: `INC-${String(newId).padStart(4, '0')}`,
    巡护员: String(hazard['巡护员'] || ''),
    最后记录: new Date().toISOString().slice(0, 10),
    备注: `由${hazard['危险类型']}紧急隐患自动生成`,
    status: '待上报',
    pending: true,
    abnormal: false,
  }
  saveRows('incident_report', [...incidents, incidentEntry])
}

function triggerFireRiskOnExtremeWeather(weather: EntryRow): void {
  const temp = parseFloat(String(weather['温度'] || '0'))
  const humidity = parseFloat(String(weather['湿度'] || '100'))
  if (temp <= 35 || humidity >= 30) return
  const fireRisks = listRows('fire_risk')
  if (fireRisks.some(r => r.status === '已预警')) return
  const newId = Math.max(0, ...fireRisks.map(r => Number(r.id) || 0)) + 1
  const riskEntry: EntryRow = {
    id: newId,
    评估区域: `气象自动监测区`,
    火险等级: temp > 40 ? '高风险' : '中风险',
    评估日期: new Date().toISOString().slice(0, 10),
    登记编号: `FIR-${String(newId).padStart(4, '0')}`,
    巡护员: String(weather['巡护员'] || '系统'),
    最后记录: new Date().toISOString().slice(0, 10),
    备注: `由高温${temp}℃低湿${humidity}%气象警告自动生成`,
    status: '待评估',
    pending: true,
    abnormal: false,
  }
  saveRows('fire_risk', [...fireRisks, riskEntry])
}

function syncHazardOnFireWarning(fireRisk: EntryRow): void {
  const area = String(fireRisk['评估区域'] || '').trim()
  if (!area) return
  const hazards = listRows('hazard_alert')
  const hasAlert = hazards.some(row =>
    String(row['发现位置'] || '').includes(area) && String(row['危险类型'] || '') === '火险'
  )
  if (hasAlert) return
  const newId = Math.max(0, ...hazards.map(r => Number(r.id) || 0)) + 1
  const hazardEntry: EntryRow = {
    id: newId,
    危险类型: '火险',
    发现位置: area,
    紧急等级: String(fireRisk['火险等级'] || '').includes('极高') ? '紧急' : '高',
    登记编号: `HZD-${String(newId).padStart(4, '0')}`,
    巡护员: String(fireRisk['巡护员'] || '系统'),
    最后记录: new Date().toISOString().slice(0, 10),
    备注: `由火险评估${area}预警自动生成`,
    status: '待确认',
    pending: true,
    abnormal: false,
  }
  saveRows('hazard_alert', [...hazards, hazardEntry])
}

function updateCrossingOnHandover(handover: EntryRow): void {
  const from = String(handover['交班人员'] || '').trim()
  if (!from) return
  const crossings = listRows('crossing_log')
  const activeCrossings = crossings.filter(row =>
    String(row['巡护员'] || '').includes(from) && row.status === '穿越中'
  )
  if (!activeCrossings.length) return
  const updatedCrossings = crossings.map(row => {
    if (String(row['巡护员'] || '').includes(from) && row.status === '穿越中') {
      return { ...row, 巡护员: String(handover['接班人员'] || from), 备注: `${row['备注']}【已交接】` }
    }
    return row
  })
  saveRows('crossing_log', updatedCrossings)
}

function updatePointsOnHandover(handover: EntryRow): void {
  const from = String(handover['交班人员'] || '').trim()
  const to = String(handover['接班人员'] || '').trim()
  if (!from || !to) return
  const points = listRows('patrol_point')
  const affectedPoints = points.filter(row =>
    String(row['巡护员'] || '').includes(from) && row.status === '巡护中'
  )
  if (!affectedPoints.length) return
  const updatedPoints = points.map(row => {
    if (String(row['巡护员'] || '').includes(from) && row.status === '巡护中') {
      return { ...row, 巡护员: to, 备注: `${row['备注']}【${from}→${to}交接】` }
    }
    return row
  })
  saveRows('patrol_point', updatedPoints)
}

function triggerIncidentOnWaterAlert(water: EntryRow): void {
  const grade = String(water['水质等级'] || '').trim()
  if (!grade.includes('IV') && !grade.includes('V')) return
  const incidents = listRows('incident_report')
  const hasReport = incidents.some(row =>
    String(row['备注'] || '').includes('水质') && row.status !== '已结案'
  )
  if (hasReport) return
  const newId = Math.max(0, ...incidents.map(r => Number(r.id) || 0)) + 1
  const incidentEntry: EntryRow = {
    id: newId,
    事件类型: '水灾',
    发生地点: String(water['水源编号'] || ''),
    牵涉人员: String(water['巡护员'] || '系统'),
    登记编号: `INC-${String(newId).padStart(4, '0')}`,
    巡护员: String(water['巡护员'] || ''),
    最后记录: new Date().toISOString().slice(0, 10),
    备注: `水源${water['水源编号']}水质${grade}自动触发`,
    status: '待上报',
    pending: true,
    abnormal: false,
  }
  saveRows('incident_report', [...incidents, incidentEntry])
}

function archiveCompletedPoints(report: EntryRow): void {
  const area = String(report['覆盖区域'] || '').trim()
  if (!area) return
  const points = listRows('patrol_point')
  const affected = points.filter(row =>
    String(row['所属区域'] || '').includes(area) && row.status === '已完成'
  )
  if (!affected.length) return
  const updatedPoints = points.map(row => {
    if (String(row['所属区域'] || '').includes(area) && row.status === '已完成') {
      return { ...row, pending: false, 备注: `${row['备注']}【日报已确认】` }
    }
    return row
  })
  saveRows('patrol_point', updatedPoints)
}

export function resetModule(key: string): PageResult {
  resetRows(key)
  return listEntries(key)
}

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (/^[=+@-]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function exportEntries(
  key: string,
  filters: Record<string, string> = {},
): { filename: string; content: string } {
  const meta = moduleMeta(key)
  const header = ['id', ...meta.fields, 'status']
  const lines = [header.map(csvCell).join(',')]
  for (const row of filterRows(listRows(key), filters)) {
    lines.push([row.id, ...meta.fields.map((field) => row[field] ?? ''), row.status].map(csvCell).join(','))
  }
  return { filename: `${meta.key}.csv`, content: `\uFEFF${lines.join('\n')}` }
}

export function downloadEntries(key: string, filters: Record<string, string> = {}): void {
  const { filename, content } = exportEntries(key, filters)
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

export function loadOverview(): OverviewResult {
  const rows = allRows()
  const modules = [...MODULE_BY_KEY.values()].map((meta) => {
    const entries = rows[meta.key] ?? []
    return {
      name: meta.name,
      created: entries.length,
      pending: entries.filter((row) => row.pending).length,
      abnormal: entries.filter((row) => row.abnormal).length,
    }
  })
  const cards = [
    { label: '业务模块', value: modules.length },
    { label: '登记总量', value: modules.reduce((sum, item) => sum + item.created, 0) },
    { label: '待处理', value: modules.reduce((sum, item) => sum + item.pending, 0) },
    { label: '异常量', value: modules.reduce((sum, item) => sum + item.abnormal, 0) },
  ]
  return { cards, modules }
}

export function crossModuleAnalysis(): { key: string; name: string; crossCheckCount: number }[] {
  const modules = [...MODULE_BY_KEY.values()]
  return modules.map(meta => {
    const rows = listRows(meta.key)
    let crossCheckCount = 0
    const domain = domainFor(meta.key)
    if (domain.validateCrossModule) {
      for (const row of rows) {
        const values: Record<string, string> = {}
        for (const field of meta.fields) {
          values[field] = String(row[field] ?? '')
        }
        const issues = domain.validateCrossModule(values)
        crossCheckCount += issues.length
      }
    }
    return { key: meta.key, name: meta.name, crossCheckCount }
  })
}

export function detectAnomalies(key: string): { rowId: number; message: string }[] {
  const domain = domainFor(key)
  if (domain.detectAnomalies) {
    return domain.detectAnomalies(listRows(key))
  }
  return []
}

export function getAggregations(key: string): Record<string, unknown> | null {
  const domain = domainFor(key)
  if (domain.aggregations) {
    return domain.aggregations(listRows(key))
  }
  return null
}