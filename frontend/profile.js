export function renderProfile(container, survey) {
  const title = document.createElement('h2');
  title.textContent = `${survey.route} · ${survey.revision}`;
  const list = document.createElement('ol');
  for (const { name, meters, fromHeight, toHeight, surface } of survey.segments) {
    const row = document.createElement('li');
    row.textContent = `${name}，${meters} 米，海拔 ${fromHeight} 至 ${toHeight} 米，${surface}`;
    list.append(row);
  }
  container.replaceChildren(title, list);
}
