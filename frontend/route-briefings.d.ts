export type RouteBriefing = {
  id: string
  routeId: string
  route: string
  revision: string
  measuredOn: string
  totalMeters: number
  surfaces: string[]
  phase: '待接收' | '已接收'
  lead?: string
}

export function listRouteBriefings(): RouteBriefing[]
export function acceptRouteBriefing(id: string, lead: string): RouteBriefing | null
