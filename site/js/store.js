// Loads the data once and holds it for every view. Also keeps the reading list.
export const D = {};
export const papers = [];
export const byConcept = [];

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const fmt = (n) => n.toLocaleString('en');
export const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;
export const when = (d) => (d.length > 4 ? new Date(`${d}-15`).toLocaleDateString('en', { month: 'long', year: 'numeric' }) : d);

const KEY = 'conceptdial.reading-list';
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
export const saved = new Set(read());

// ---------- learning progress ----------
// One status per step, shared by every roadmap that contains it. A concept's key is its slug.
export const STATES = { learning: 'Learning', done: 'Done', skipped: 'Skipped' };
const PROGRESS = 'conceptdial.progress';
const tidy = (v) => ({
  steps: Object.fromEntries(Object.entries(v?.steps && typeof v.steps === 'object' ? v.steps : {}).filter(([k, s]) => /^[a-z0-9:-]+$/.test(k) && Object.hasOwn(STATES, s))),
  last: typeof v?.last === 'string' ? v.last : '',
});
export const progress = {
  now: tidy(null),
  read() { try { this.now = tidy(JSON.parse(localStorage.getItem(PROGRESS))); } catch { /* storage is blocked or damaged: keep what this visit has */ } },
  write() { try { localStorage.setItem(PROGRESS, JSON.stringify(this.now)); } catch { /* lasts for this visit */ } },
  of(key) { return this.now.steps[key] || ''; },
  set(key, state, road) {
    this.read(); // another tab may have saved since
    if (Object.hasOwn(STATES, state)) this.now.steps[key] = state; else delete this.now.steps[key];
    if (road) this.now.last = road;
    this.write();
  },
  backup: () => JSON.stringify({ app: 'conceptdial', version: 1, progress: progress.now, readingList: [...saved] }, null, 2),
  /** Add a backup to what is here. Where both have a step, the backup wins. */
  restore(text) {
    const file = JSON.parse(text);
    if (!['conceptdial', 'neurodial', 'guider'].includes(file?.app)) throw new Error('not a Conceptdial backup'); // the last two are the site's earlier names
    const from = tidy(file.progress), list = (Array.isArray(file.readingList) ? file.readingList : []).filter((id) => store.byId.has(id));
    this.read();
    this.now = { steps: { ...this.now.steps, ...from.steps }, last: from.last || this.now.last };
    this.write();
    list.forEach((id) => saved.add(id));
    try { localStorage.setItem(KEY, JSON.stringify([...saved])); } catch { /* lasts for this visit */ }
    return { steps: Object.keys(from.steps).length, papers: list.length };
  },
};
progress.read();

const link = (u) => (u.startsWith('a:') ? `https://arxiv.org/abs/${u.slice(2)}` : u.startsWith('d:') ? `https://doi.org/${u.slice(2)}` : /^https?:\/\//.test(u) ? u : '#/');

/** One paper's full author list, venue and references, fetched live from OpenAlex and kept for this visit. */
const known = new Map();
export async function details(id) {
  if (known.has(id)) return known.get(id);
  const ask = () => fetch(`https://api.openalex.org/works/${id}?select=authorships,primary_location,referenced_works`, { signal: AbortSignal.timeout(12000) });
  let r = await ask();
  if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 1200)); r = await ask(); } // asked too fast: try once more
  if (!r.ok) throw new Error(`OpenAlex: ${r.status}`);
  const w = await r.json();
  const found = {
    authors: (w.authorships || []).map((a) => a.author?.display_name).filter(Boolean),
    venue: w.primary_location?.source?.display_name || '',
    refs: (w.referenced_works || []).map((u) => u.split('/').pop()),
  };
  known.set(id, found);
  return found;
}

export const store = {
  byId: new Map(),
  async load() {
    const json = async (f) => { const r = await fetch(`data/${f}.json`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
    const [map, rows] = await Promise.all([json('map'), json('papers')]);
    Object.assign(D, map);
    D.concepts.forEach(() => byConcept.push([]));
    D.labs.forEach((l) => (l.papers = []));
    // Rows arrive sorted by citations, so every list below is too.
    rows.forEach(([title, by, date, cites, url, c, labs, landmark, id], i) => {
      papers.push({ title, by, date, cites, url: link(url), c, labs, landmark: Boolean(landmark), id });
      this.byId.set(id, i);
      byConcept[c[0]].push(i);
      labs.forEach((l) => D.labs[l].papers.push(i));
    });
  },
  toggle(id) {
    if (!saved.delete(id)) saved.add(id);
    try { localStorage.setItem(KEY, JSON.stringify([...saved])); } catch { /* storage is blocked: the list lasts for this visit */ }
  },
};
