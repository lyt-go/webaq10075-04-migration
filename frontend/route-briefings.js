const STORAGE = 'patrol-recorder-webaq10075:route-briefings';

export function listRouteBriefings() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveBriefings(briefings) {
  localStorage.setItem(STORAGE, JSON.stringify(briefings));
}

export function sendRouteBriefing(routeId, survey) {
  const briefings = listRouteBriefings();
  const briefing = {
    id: `${routeId}:${survey.revision}`,
    routeId,
    route: survey.route,
    revision: survey.revision,
    measuredOn: survey.measuredOn,
    totalMeters: survey.segments.reduce((total, segment) => total + segment.meters, 0),
    surfaces: Array.from(new Set(survey.segments.map(segment => segment.surface))),
    phase: '待接收',
  };
  if (!briefings.some(item => item.id === briefing.id)) saveBriefings([...briefings, briefing]);
  return briefing;
}

export function acceptRouteBriefing(id, lead) {
  const briefings = listRouteBriefings();
  const briefing = briefings.find(item => item.id === id);
  if (!briefing || briefing.phase !== '待接收' || !lead.trim()) return null;
  const receipt = { ...briefing, phase: '已接收', lead: lead.trim() };
  saveBriefings(briefings.map(item => item.id === id ? receipt : item));
  return receipt;
}
