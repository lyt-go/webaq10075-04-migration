import { sendRouteBriefing } from './route-briefings.js';

const select = document.querySelector('#route');
const profile = document.querySelector('#profile');
const status = document.querySelector('#desk-status');
const send = document.querySelector('#send');
let currentSurvey;

async function openProfile() {
  const path = select.value;
  status.textContent = '正在打开沿线剖面…';
  send.disabled = true;
  try {
    const { renderProfile } = await import('./profile.js');
    const url = new URL(`${import.meta.env.BASE_URL}surveys/${path}.json`, location.origin);
    const response = await fetch(url);
    if (!response.ok) throw new Error('调查记录暂时无法打开');
    const survey = await response.json();
    renderProfile(profile, survey);
    currentSurvey = survey;
    send.disabled = false;
    status.textContent = `已载入 ${survey.revision}`;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error);
  }
}

document.querySelector('#open').addEventListener('click', openProfile);
select.addEventListener('change', () => {
  currentSurvey = undefined;
  profile.replaceChildren();
  send.disabled = true;
  status.textContent = '';
});
send.addEventListener('click', () => {
  if (!currentSurvey) return;
  const briefing = sendRouteBriefing(select.selectedOptions[0].dataset.routeId, currentSurvey);
  status.textContent = `已发给领队：${briefing.route} ${briefing.revision}`;
});
