"use strict";

const $ = id => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG, tag);
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
  return el;
};
const project = ([lon, lat]) => [15 + (lon + 74.5) / 42 * 410, 14 + (6 - lat) / 40.5 * 390];
const state = { points: [], tab: "news", request: 0, results: { news: [], videos: [], checks: [] }, status: {} };
const features = window.BRASIL_GEO.features;
const paths = new Map();

function rings(feature) {
  const g = feature.geometry;
  const polygons = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  return polygons.map(p => p[0]).filter(r => r && r.length > 2);
}
function center(ring) {
  let x = 0, y = 0, area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    const cross = ax * by - bx * ay;
    area += cross; x += (ax + bx) * cross; y += (ay + by) * cross;
  }
  return { area: Math.abs(area), point: Math.abs(area) > 1e-8 ? [x / (3 * area), y / (3 * area)] : ring[0] };
}
function drawMap() {
  features.forEach(feature => {
    const { nome, sigla } = feature.properties;
    const rs = rings(feature);
    if (!rs.length) return;
    const d = rs.map(r => r.map((p, i) => (i ? "L" : "M") + project(p).join(",")).join(" ") + " Z").join(" ");
    const path = svg("path", { d, class: "state", tabindex: "0", role: "button", "aria-label": nome });
    path.addEventListener("click", () => selectState(feature));
    path.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectState(feature); }
    });
    const title = svg("title"); title.textContent = nome; path.append(title);
    $("states").append(path);
    paths.set(sigla, path);
  });
}
function selectState(feature) {
  if (state.points.length === 2) state.points = [];
  const largest = rings(feature).map(center).sort((a, b) => b.area - a.area)[0];
  state.points.push({ name: feature.properties.nome, uf: feature.properties.sigla, point: largest.point });
  updateMap();
  if (state.points.length === 2) {
    search();
    if (matchMedia("(max-width: 760px)").matches) $("research").scrollIntoView({ behavior: "smooth" });
  }
}
function updateMap() {
  paths.forEach(p => p.classList.remove("selected-origin", "selected-destination"));
  $("map-overlay").replaceChildren();
  state.points.forEach((p, i) => {
    paths.get(p.uf)?.classList.add(i ? "selected-destination" : "selected-origin");
  });
  const points = state.points.map(p => project(p.point));
  if (points.length === 2) {
    $("map-overlay").append(svg("line", { x1: points[0][0], y1: points[0][1], x2: points[1][0], y2: points[1][1], stroke: "#ffcb78", "stroke-width": 3, "stroke-linecap": "round" }));
  }
  points.forEach(([x, y], i) => {
    $("map-overlay").append(svg("circle", { cx: x, cy: y, r: 6, fill: i ? "#ffcb78" : "#66e2b9", stroke: "#10242b", "stroke-width": 2 }));
  });
  $("origin").textContent = state.points[0]?.name || "Não selecionada";
  $("destination").textContent = state.points[1]?.name || "Não selecionado";
}

async function request(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(url, { ...options, signal: controller });
    if (!response.ok) throw new Error("Fonte indisponível (" + response.status + ")");
    return await response.json();
  } finally { clearTimeout(timeout); }
}
function googleRss(query) {
  return "https://news.google.com/rss/search?" + new URLSearchParams({ q: query, hl: "pt-BR", gl: "BR", ceid: "BR:pt-419" });
}
function googlePage(query) {
  return "https://news.google.com/search?" + new URLSearchParams({ q: query, hl: "pt-BR", gl: "BR", ceid: "BR:pt-419" });
}
async function newsFeed(query) {
  const data = await rssJsonp(googleRss(query));
  if (data.status !== "ok" || !Array.isArray(data.items)) throw new Error("RSS indisponível");
  return data.items.map(item => ({
    title: item.title || "", url: item.link || "", date: item.pubDate || "",
    source: (item.title || "").split(" - ").slice(1).join(" - ") || "Google Notícias"
  })).filter(item => validUrl(item.url));
}
// A API oferece JSONP para páginas estáticas, inclusive quando abertas por file://.
function rssJsonp(url) {
  return new Promise((resolve, reject) => {
    const name = "atlasFeed" + Date.now() + Math.floor(Math.random() * 100000);
    const script = document.createElement("script");
    let timer;
    const cleanup = () => { clearTimeout(timer); script.remove(); delete window[name]; };
    window[name] = data => { cleanup(); resolve(data); };
    script.onerror = () => { cleanup(); reject(new Error("RSS indisponível")); };
    timer = setTimeout(() => { cleanup(); reject(new Error("Tempo esgotado")); }, 20000);
    script.src = "https://api.rss2json.com/v1/api.json?" + new URLSearchParams({ rss_url: url, callback: name });
    document.head.append(script);
  });
}
function validUrl(value) {
  try { return ["https:", "http:"].includes(new URL(value).protocol); } catch { return false; }
}
async function videoFeed(query, hours) {
  const data = await request("https://framatube.org/api/v1/search/videos?" + new URLSearchParams({ search: query, sort: "-publishedAt", count: "50" }));
  const now = Date.now();
  return (data.data || []).filter(v => {
    const published = Math.min(...[v.publishedAt, v.originallyPublishedAt].filter(Boolean).map(d => Date.parse(d)).filter(Number.isFinite));
    const age = now - published;
    return Number.isFinite(published) && age >= 0 && age <= hours * 3600000 && v.duration > 0 && v.duration <= 57600 && validUrl(v.url);
  }).map(v => ({ title: v.name, url: v.url, date: v.publishedAt, source: "PeerTube · " + Math.ceil(v.duration / 60) + " min" }));
}
const stop = new Set("para com uma dos das que por sobre mais pela pelo como entre brasil sao sua seu noticia noticias".split(" "));
function words(text) {
  return new Set(text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]{4,}/g)?.filter(w => !stop.has(w)) || []);
}
function related(a, b) {
  const aw = words(a), bw = words(b);
  let common = 0; aw.forEach(w => { if (bw.has(w)) common++; });
  return common >= 2 && common / Math.max(1, Math.min(aw.size, bw.size)) >= 0.35;
}
async function checkFeed(news, query) {
  const checks = await newsFeed("(" + query + ") (site:aosfatos.org OR site:lupa.uol.com.br)");
  return checks.filter(c => /(^|\.)aosfatos\.org$|(^|\.)lupa\.uol\.com\.br$/i.test(new URL(c.url).hostname) ||
    /Aos Fatos|Lupa/i.test(c.source)).flatMap(c => {
      const match = news.find(n => related(n.title, c.title));
      return match ? [{ ...c, related: match.title }] : [];
    });
}
function currentQuery() {
  const topic = $("topic").value.trim() || "Brasil";
  return [topic, ...new Set(state.points.map(p => p.name))].join(" ");
}
async function search() {
  const id = ++state.request;
  const query = currentQuery();
  const hours = Number($("hours").value);
  state.query = query;
  state.results = { news: [], videos: [], checks: [] };
  state.status = { news: "Buscando notícias…", videos: "Buscando vídeos…", checks: "Aguardando notícias…" };
  render();
  const update = (tab, items, status) => {
    if (id !== state.request) return;
    state.results[tab] = items; state.status[tab] = status;
    if (tab === state.tab) render();
  };
  const newsTask = (async () => {
    try {
      const news = await newsFeed(query);
      update("news", news.slice(0, 15), news.length + " notícias encontradas");
      update("checks", [], "Buscando checagens relacionadas…");
      try {
        const checks = await checkFeed(news, query);
        update("checks", checks, checks.length ? "Possíveis checagens relacionadas" : "Nenhuma checagem relacionada encontrada.");
      } catch { update("checks", [], "Fonte de checagens indisponível."); }
    } catch {
      update("news", [], "A fonte de notícias está indisponível. Tente abrir a busca no Google.");
      update("checks", [], "A busca de notícias precisa estar disponível.");
    }
  })();
  const videoTask = (async () => {
    try {
      const videos = await videoFeed(query, hours);
      update("videos", videos.slice(0, 15), videos.length + " vídeos no período e limite de duração.");
    } catch { update("videos", [], "A fonte de vídeos está indisponível."); }
  })();
  await Promise.all([newsTask, videoTask]);
}
function element(tag, text, cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function link(label, url) {
  const a = element("a", label);
  a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
  return a;
}
function render() {
  const tab = state.tab;
  document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  $("results").setAttribute("aria-labelledby", "tab-" + tab);
  $("status").textContent = state.status[tab] || "";
  $("cards").replaceChildren();
  state.results[tab].forEach(item => {
    const card = element("article", undefined, "card");
    card.append(element("h3", item.title));
    card.append(element("p", [item.source, item.date].filter(Boolean).join(" · ")));
    if (item.related) card.append(element("p", "Possível relação com: " + item.related));
    card.append(link(tab === "news" ? "Abrir notícia ↗" : tab === "videos" ? "Abrir vídeo ↗" : "Ler checagem ↗", item.url));
    $("cards").append(card);
  });
  if (state.results[tab].length) {
    const button = element("button", "Resumir títulos com IA");
    button.type = "button";
    const out = element("p", "Envia apenas os títulos ao serviço público de IA.", "status");
    button.addEventListener("click", async () => {
      button.disabled = true; out.textContent = "Gerando resumo…";
      try { out.textContent = await summarize(state.results[tab]); }
      catch { out.textContent = "Serviço de IA indisponível. Tente novamente mais tarde."; }
      button.disabled = false;
    });
    $("cards").append(button, out);
  }
  const query = state.query || currentQuery();
  if (tab !== "videos") $("cards").append(link(tab === "checks" ? "Pesquisar checagens no Google ↗" : "Abrir busca no Google Notícias ↗", googlePage(tab === "checks" ? query + " (site:aosfatos.org OR site:lupa.uol.com.br)" : query)));
}
async function summarize(items) {
  const prompt = "Resuma em português, em até 50 palavras, os temas dos títulos públicos a seguir. Não conclua que são verdadeiros. " + items.slice(0, 8).map(i => i.title).join(" | ");
  const body = JSON.stringify({ model: "auto:free", messages: [{ role: "user", content: prompt }], stream: false });
  const data = await request("https://www.grexlabs.in/api/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  const answer = data.choices?.[0]?.message?.content;
  if (!answer) throw new Error("Sem resposta");
  return answer.slice(0, 1200);
}
$("clear").addEventListener("click", () => { state.points = []; updateMap(); });
$("go-research").addEventListener("click", () => $("research").scrollIntoView({ behavior: "smooth" }));
$("search-form").addEventListener("submit", e => { e.preventDefault(); search(); });
document.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { state.tab = b.dataset.tab; render(); }));
drawMap();
updateMap();
search();
