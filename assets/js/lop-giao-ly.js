"use strict";
function renderClass(path) {
  const info = classInfo[path];
  $("#class-crumb").textContent = info.title;
  $("#class-title").textContent = info.title;
  const mottos = { "chien-con": "Hiền lành", "au-nhi": "Ngoan", "thieu-nhi": "Hy sinh" };
  $("#class-description").textContent = mottos[path];
  $("#page-class").dataset.className = path;
  const link = $("#class-link");
  link.removeAttribute("href");
  const url = state.user && state.links?.[info.key];
  const ready = !!url && /^https:\/\/(?:drive|docs)\.google\.com\//i.test(url);
  link.hidden = !ready;
  $("#class-empty").hidden = !state.user || ready;
  if (ready) link.href = url;
}
