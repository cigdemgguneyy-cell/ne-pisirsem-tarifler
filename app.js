import * as core from "./core.js";

const STATE_KEY = "nepisirsem.state.v1";
const CATALOG_KEY = "nepisirsem.catalog.v1";
const FILTER_KEY = "nepisirsem.filter.v1";
const THRESHOLD = 110;

const app = document.getElementById("app");
let catalog = null;
let state = core.loadState(localStorage.getItem(STATE_KEY), today());
let filter = localStorage.getItem(FILTER_KEY) || "all";
let flying = false;

function today() { return core.dayKey(new Date()); }
function save() { localStorage.setItem(STATE_KEY, JSON.stringify(state)); }
function recipes() { return catalog ? catalog.recipes : []; }

// ---------- İkonlar ----------
const svg = (body, size = 22, stroke = 2.2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const icon = {
  x: (s) => svg('<path d="M18 6 6 18M6 6l12 12"/>', s, 2.6),
  heart: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.1C.9 8.6 3 5 6.6 5c2.1 0 3.4 1.2 4.1 2.3h.6C12 6.2 13.3 5 15.4 5 19 5 21.1 8.6 19.6 11.9 17.5 16.4 12 21 12 21z"/></svg>`,
  undo: (s) => svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', s),
  basket: (s) => svg('<path d="m15 11-1 9M19 11l-4-7M2 11h20M3.5 11l1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4M4.5 15.5h15M5 11l4-7M9 11l1 9"/>', s, 2),
  back: (s) => svg('<path d="m15 18-6-6 6-6"/>', s, 2.4),
  clock: (s) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', s),
  people: (s) => svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>', s),
  oven: (s) => svg('<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M3 9h18M7 6h.01M11 6h.01M15 6h2"/><rect x="7" y="12" width="10" height="6" rx="1"/>', s),
  pot: (s) => svg('<path d="M3 10h18v3a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7v-3z"/><path d="M1 10h2M21 10h2M8 6c0-1 1-1 1-2M12 6c0-1 1-1 1-2M16 6c0-1 1-1 1-2"/>', s),
  check: (s) => svg('<path d="m5 12 5 5 9-10"/>', s, 3),
  arrow: (s) => svg('<path d="M5 12h14M13 6l6 6-6 6"/>', s),
  link: (s) => svg('<path d="M14 4h6v6M20 4 11 13M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', s),
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const methodName = (m) => (m === "oven" ? "Fırın" : "Tencere");
const methodChip = (r) => `<span class="chip ${r.method}">${r.method === "oven" ? icon.oven(14) : icon.pot(14)}${methodName(r.method)}</span>`;
const timeChip = (r) => `<span class="chip">${icon.clock(14)}${r.durationMinutes} dk</span>`;
const servingsChip = (r) => `<span class="chip">${icon.people(14)}${r.servings} kişilik</span>`;
const img = (r, eager = false) =>
  r.coverImage ? `<img src="${esc(r.coverImage)}" alt="" ${eager ? "" : 'loading="lazy"'} decoding="async">` : "";

// ---------- Veri ----------
async function loadCatalog() {
  try {
    const res = await fetch("recipes.json", { cache: "no-cache" });
    const c = await res.json();
    if (core.isValidCatalog(c)) {
      localStorage.setItem(CATALOG_KEY, JSON.stringify(c));
      return c;
    }
  } catch { /* çevrimdışı ya da bozuk: önbelleğe dön */ }
  try {
    const c = JSON.parse(localStorage.getItem(CATALOG_KEY));
    if (core.isValidCatalog(c)) return c;
  } catch { /* yok */ }
  return null;
}

function refreshDay() {
  if (state.day !== today()) {
    state = core.emptyState(today());
    save();
    render();
  }
}

// ---------- Yönlendirme ----------
function route() {
  const h = location.hash.replace(/^#\/?/, "");
  if (h === "sepet") return { name: "basket" };
  if (h.startsWith("tarif/")) return { name: "detail", id: decodeURIComponent(h.slice(6)) };
  return { name: "home" };
}

function render() {
  if (!catalog) {
    app.innerHTML = `<div class="loading">Tarifler yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.</div>`;
    return;
  }
  const r = route();
  if (r.name === "basket") renderBasket();
  else if (r.name === "detail") renderDetail(r.id);
  else renderHome();
}

// ---------- Ana ekran ----------
function renderHome() {
  const order = core.deckOrder(recipes(), state.day);
  const cards = core.remaining(order, filter, state);
  const count = core.selectedRecipes(state, recipes()).length;
  const date = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long" })
    .format(new Date()).toLocaleUpperCase("tr-TR");

  const deck = cards.length
    ? cards.slice(0, 3).map((r, i) => cardHTML(r, i)).reverse().join("")
    : emptyHTML();

  app.innerHTML = `
  <section class="home">
    <header class="top">
      <div>
        <p class="date">${esc(date)}</p>
        <h1>Bugün ne<br>pişirsem?</h1>
      </div>
      <a class="basket" href="#/sepet" aria-label="Seçtiklerim (${count})">
        ${icon.basket(24)}${count ? `<span class="badge">${count}</span>` : ""}
      </a>
    </header>
    <nav class="filters" aria-label="Filtre">
      ${["all", "oven", "pot"].map((f) => `<button class="filter" data-filter="${f}" aria-pressed="${f === filter}">${f === "all" ? "Hepsi" : methodName(f)}</button>`).join("")}
      <span class="count">${cards.length} tarif</span>
    </nav>
    <div class="deck">${deck}</div>
    <div class="actions">
      <button class="act nope" data-act="nope" aria-label="İstemiyorum" ${cards.length ? "" : "disabled"}>${icon.x(26)}</button>
      <button class="act undo" data-act="undo" aria-label="Geri al" ${state.history.length ? "" : "disabled"}>${icon.undo(20)}</button>
      <button class="act like" data-act="like" aria-label="İstiyorum" ${cards.length ? "" : "disabled"}>${icon.heart(32)}</button>
    </div>
  </section>`;

  app.querySelectorAll("[data-filter]").forEach((b) =>
    b.addEventListener("click", () => {
      filter = b.dataset.filter;
      localStorage.setItem(FILTER_KEY, filter);
      render();
    }));
  app.querySelector('[data-act="nope"]').addEventListener("click", () => cards[0] && fly(cards[0], "dislike"));
  app.querySelector('[data-act="like"]').addEventListener("click", () => cards[0] && fly(cards[0], "like"));
  app.querySelector('[data-act="undo"]').addEventListener("click", () => {
    state = core.undoLast(state).state;
    save();
    render();
  });
  const showAll = app.querySelector("[data-show-all]");
  if (showAll) showAll.addEventListener("click", () => { filter = "all"; localStorage.setItem(FILTER_KEY, filter); render(); });

  if (cards[0]) attachDrag(app.querySelector('.card[data-depth="0"]'), cards[0]);
}

function cardHTML(r, depth) {
  return `
  <article class="card" data-depth="${depth}" style="--depth:${depth}" ${depth ? 'aria-hidden="true"' : `role="button" tabindex="0" aria-label="${esc(r.title)}, ${r.durationMinutes} dakika, ${methodName(r.method)}"`}>
    <div class="img">${img(r, depth === 0)}</div>
    <div class="body">
      <div class="chips">${methodChip(r)}${timeChip(r)}</div>
      <h2>${esc(r.title)}</h2>
      <p>${r.ingredients.length} malzeme · tek kapta</p>
    </div>
    <span class="stamp like">İSTİYORUM</span>
    <span class="stamp nope">GEÇ</span>
  </article>`;
}

function emptyHTML() {
  const any = core.selectedRecipes(state, recipes()).length > 0;
  return `
  <div class="empty">
    <span style="color:var(--terracotta)">${icon.pot(56)}</span>
    <h2>${filter === "all" ? "Hepsini seçtin" : `Bütün ${methodName(filter).toLocaleLowerCase("tr-TR")} tariflerini seçtin`}</h2>
    <p>${any ? "Seçtiğin tarifler sepette hazır." : "Yarın yeni bir deste seni bekliyor."}</p>
    <div class="btn-row">
      ${filter === "all" ? "" : '<button class="btn ghost" data-show-all>Hepsini göster</button>'}
      <a class="btn primary" href="#/sepet">Seçtiklerimi gör</a>
    </div>
  </div>`;
}

function setCardTransform(el, dx, dy) {
  el.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
  el.querySelector(".stamp.like").style.opacity = Math.max(0, dx) / THRESHOLD;
  el.querySelector(".stamp.nope").style.opacity = Math.max(0, -dx) / THRESHOLD;
}

function attachDrag(el, recipe) {
  let start = null;
  let last = { x: 0, t: 0, v: 0 };

  el.addEventListener("pointerdown", (e) => {
    if (flying) return;
    start = { x: e.clientX, y: e.clientY };
    last = { x: e.clientX, t: e.timeStamp, v: 0 };
    el.setPointerCapture(e.pointerId);
    el.classList.remove("settling");
  });
  el.addEventListener("pointermove", (e) => {
    if (!start) return;
    const dt = e.timeStamp - last.t || 1;
    last = { x: e.clientX, t: e.timeStamp, v: (e.clientX - last.x) / dt };
    setCardTransform(el, e.clientX - start.x, e.clientY - start.y);
  });
  const end = (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    const projected = dx + last.v * 180;
    if (Math.hypot(dx, dy) < 8) {
      el.style.transform = "";
      location.hash = `#/tarif/${encodeURIComponent(recipe.id)}`;
    } else if (dx > THRESHOLD || projected > THRESHOLD * 2.5) {
      fly(recipe, "like", el, dy);
    } else if (dx < -THRESHOLD || projected < -THRESHOLD * 2.5) {
      fly(recipe, "dislike", el, dy);
    } else {
      el.classList.add("settling");
      el.style.transform = "";
      el.querySelectorAll(".stamp").forEach((s) => (s.style.opacity = 0));
    }
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") location.hash = `#/tarif/${encodeURIComponent(recipe.id)}`;
    if (e.key === "ArrowRight") fly(recipe, "like");
    if (e.key === "ArrowLeft") fly(recipe, "dislike");
  });
}

function fly(recipe, direction, el = app.querySelector('.card[data-depth="0"]'), dy = 0) {
  if (flying || !el) return;
  flying = true;
  const sign = direction === "like" ? 1 : -1;
  if (navigator.vibrate) navigator.vibrate(8);
  el.classList.add("flying");
  requestAnimationFrame(() => setCardTransform(el, sign * window.innerWidth * 1.4, dy + 40));
  setTimeout(() => {
    state = core.record(state, recipe.id, direction);
    save();
    flying = false;
    render();
  }, 260);
}

// ---------- Sepet ----------
function checklistHTML(r) {
  return `<ul class="checklist">${r.ingredients.map((it, i) => {
    const key = `${r.id}#${i}`;
    const on = state.checked.includes(key);
    return `<li><button class="check" data-check="${esc(key)}" aria-pressed="${on}">
      <span class="box">${on ? `<span style="color:#fff">${icon.check(12)}</span>` : ""}</span>
      <span class="name">${esc(it.name)}</span><span class="amt">${esc(it.amount)}</span>
    </button></li>`;
  }).join("")}</ul>`;
}

function bindChecks(root) {
  root.querySelectorAll("[data-check]").forEach((b) =>
    b.addEventListener("click", () => {
      const y = window.scrollY;
      state = core.toggleCheck(state, b.dataset.check);
      save();
      render();
      window.scrollTo(0, y);
    }));
}

function renderBasket() {
  const list = core.selectedRecipes(state, recipes());
  const total = list.reduce((n, r) => n + r.ingredients.length, 0);
  app.innerHTML = `
  <section class="page">
    <a class="back" href="#/" aria-label="Geri">${icon.back(22)}</a>
    <h1>Bugünün seçimleri</h1>
    ${list.length ? `<p class="sub">${list.length} tarif · ${total} malzeme · elindekileri işaretle</p>` : ""}
    ${list.length ? list.map(selCardHTML).join("") : `
      <div class="empty" style="position:static">
        <span style="color:var(--terracotta)">${icon.basket(52)}</span>
        <h2>Sepet şimdilik boş</h2>
        <p>Beğendiğin tarifleri sağa at, burada malzemeleriyle birlikte görünsün.</p>
        <a class="btn primary" href="#/">Kartlara dön</a>
      </div>`}
  </section>`;
  bindChecks(app);
  app.querySelectorAll("[data-remove]").forEach((b) =>
    b.addEventListener("click", () => {
      state = core.removeLiked(state, b.dataset.remove);
      save();
      render();
    }));
}

function selCardHTML(r) {
  const have = r.ingredients.filter((_, i) => state.checked.includes(`${r.id}#${i}`)).length;
  return `
  <article class="sel">
    <div class="img">${img(r)}
      <button class="remove" data-remove="${esc(r.id)}" aria-label="${esc(r.title)} listeden çıkar">${icon.x(16)}</button>
    </div>
    <div class="body">
      <h2>${esc(r.title)}</h2>
      <div class="chips">${methodChip(r)}${timeChip(r)}${servingsChip(r)}</div>
      <div class="label-row"><span class="label">MALZEMELER</span>
        <span class="have ${have === r.ingredients.length ? "done" : ""}">${have}/${r.ingredients.length} elimde</span></div>
      ${checklistHTML(r)}
      <a class="btn primary go" href="#/tarif/${encodeURIComponent(r.id)}">Tarife geç ${icon.arrow(20)}</a>
    </div>
  </article>`;
}

// ---------- Detay ----------
function renderDetail(id) {
  const r = recipes().find((x) => x.id === id);
  if (!r) { location.hash = "#/"; return; }
  app.innerHTML = `
  <article class="detail">
    <div class="hero">${img(r, true)}
      <button class="back" data-back aria-label="Geri">${icon.back(22)}</button>
    </div>
    <div class="sheet">
      <h1>${esc(r.title)}</h1>
      <div class="chips">${methodChip(r)}${timeChip(r)}${servingsChip(r)}</div>
      <h3>Malzemeler</h3>
      <div class="box-card">${checklistHTML(r)}</div>
      <h3>Hazırlanışı</h3>
      <ol class="steps">${r.steps.map((s, i) => `
        <li><span class="num">${i + 1}</span><div><p>${esc(s.text)}</p>${s.image ? `<img src="${esc(s.image)}" alt="" loading="lazy">` : ""}</div></li>`).join("")}
      </ol>
      <a class="btn source" href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">${icon.link(18)} Tarifin kaynağına git</a>
    </div>
  </article>`;
  bindChecks(app);
  app.querySelector("[data-back]").addEventListener("click", () =>
    history.length > 1 ? history.back() : (location.hash = "#/"));
}

// ---------- Başlat ----------
let lastRoute = "";
window.addEventListener("hashchange", () => {
  render();
  if (location.hash !== lastRoute) window.scrollTo(0, 0);
  lastRoute = location.hash;
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refreshDay();
});

catalog = await loadCatalog();
render();

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
