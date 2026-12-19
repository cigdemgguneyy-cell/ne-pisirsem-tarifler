// Saf mantık: deste sırası, filtre, günlük seçim. Tarayıcıya ve teste bağımsız.

export function dayKey(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

function hash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Günün sırası: id'ye göre dizer, sonra günün tohumuyla karıştırır. */
export function deckOrder(recipes, day) {
  const list = [...recipes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const rand = mulberry32(hash(day));
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Önce hiç görülmemiş kartlar, ardından geçilenler (geçilme sırasıyla). Seçilenler çıkmaz. */
export function remaining(order, filter, state) {
  const liked = new Set(state.liked);
  const passed = new Set(state.disliked);
  const byId = new Map(order.map((r) => [r.id, r]));
  const fresh = order.filter((r) => !liked.has(r.id) && !passed.has(r.id));
  const again = state.disliked.map((id) => byId.get(id)).filter(Boolean);
  return [...fresh, ...again].filter((r) => filter === "all" || r.method === filter);
}

export function emptyState(day) {
  return { day, liked: [], disliked: [], history: [], checked: [] };
}

export function loadState(raw, today) {
  try {
    const s = JSON.parse(raw);
    if (s && s.day === today && Array.isArray(s.liked) && Array.isArray(s.history)) {
      return { ...emptyState(today), ...s };
    }
  } catch {
    // bozuk kayıt: sıfırdan başla
  }
  return emptyState(today);
}

export function record(state, id, direction) {
  if (state.liked.includes(id)) return state;
  const from = state.disliked.indexOf(id);
  const disliked = state.disliked.filter((x) => x !== id);
  return {
    ...state,
    history: [...state.history, { id, direction, from }],
    liked: direction === "like" ? [...state.liked, id] : state.liked,
    disliked: direction === "dislike" ? [...disliked, id] : disliked,
  };
}

export function undoLast(state) {
  const last = state.history[state.history.length - 1];
  if (!last) return { state, id: null };
  const disliked = state.disliked.filter((x) => x !== last.id);
  const from = typeof last.from === "number" ? last.from : -1;
  if (from >= 0) disliked.splice(from, 0, last.id);
  return {
    id: last.id,
    state: {
      ...state,
      history: state.history.slice(0, -1),
      liked: state.liked.filter((x) => x !== last.id),
      disliked,
    },
  };
}

/** Sepetten çıkarılan kart geçilenlere döner, destede yeniden görünür. */
export function removeLiked(state, id) {
  if (!state.liked.includes(id)) return state;
  return {
    ...state,
    liked: state.liked.filter((x) => x !== id),
    disliked: [...state.disliked.filter((x) => x !== id), id],
    history: state.history.filter((h) => h.id !== id),
  };
}

export function selectedRecipes(state, recipes) {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  return state.liked.map((id) => byId.get(id)).filter(Boolean);
}

export function toggleCheck(state, key) {
  const has = state.checked.includes(key);
  return { ...state, checked: has ? state.checked.filter((k) => k !== key) : [...state.checked, key] };
}

export function isValidCatalog(c) {
  return !!c && Array.isArray(c.recipes) && c.recipes.length > 0;
}
