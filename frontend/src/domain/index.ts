import * as patrol_point from './patrol_point'
import * as patrol_route from './patrol_route'
import * as wildlife_log from './wildlife_log'
import * as weather_log from './weather_log'
import * as terrain_survey from './terrain_survey'
import * as sample_collect from './sample_collect'
import * as hazard_alert from './hazard_alert'
import * as photo_index from './photo_index'
import * as equip_check from './equip_check'
import * as crossing_log from './crossing_log'
import * as border_patrol from './border_patrol'
import * as incident_report from './incident_report'
import * as shift_handover from './shift_handover'
import * as water_source from './water_source'
import * as fire_risk from './fire_risk'
import * as supply_log from './supply_log'
import * as daily_report from './daily_report'
import * as season_plan from './season_plan'

const DOMAINS = {
  patrol_point,
  patrol_route,
  wildlife_log,
  weather_log,
  terrain_survey,
  sample_collect,
  hazard_alert,
  photo_index,
  equip_check,
  crossing_log,
  border_patrol,
  incident_report,
  shift_handover,
  water_source,
  fire_risk,
  supply_log,
  daily_report,
  season_plan,
}

export function domainFor(key: string) {
  const domain = DOMAINS[key as keyof typeof DOMAINS]
  if (!domain) throw new Error(`没有登记名为 ${key} 的本地领域模块`)
  return domain
}
