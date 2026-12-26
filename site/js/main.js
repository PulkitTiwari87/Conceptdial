import { Stage, readColors, buildDial, packRings, stackDots } from './dial.js';
import { esc, fmt, papers, plural, progress, saved, store, when, byConcept, D } from './store.js';
import { pages, paint, roadsWith, status } from './pages.js';

const $ = (s) => document.querySelector(s);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ---------- dials ----------
let conceptDial, labDial, yearDial;
const subDials = new Map();
const byFamily = (ids) => D.families.map((f, i) => ({ key: f.code, label: f.name, papers: ids.filter((id) => D.concepts[papers[id].c[0]].f === i) })).filter((s) => s.papers.length);
const sub = (n) => plural(n, 'paper');

function makeDials() {
  conceptDial = buildDial(D.families.map((f, i) => ({
    key: f.code, label: f.name, code: f.code, text: f.text,
    strips: D.concepts.flatMap((c, j) => (c.f === i && byConcept[j].length ? [{ key: c.slug, label: c.name, papers: byConcept[j], concept: j }] : [])),
  })), D.links, {
    ring: [...papers.keys()].filter((i) => papers[i].url.includes('arxiv')).sort((a, b) => (papers[b].date < papers[a].date ? -1 : 1)).slice(0, 20).map((i) => `arXiv ${papers[i].url.split('/').pop()}`),
  });
  conceptDial.groups.forEach((g) => (g.sub = sub(g.count)));

  const letters = new Map();
  D.labs.forEach((l, i) => {
    const plain = l.name.normalize('NFD').replace(/^(The|University of( the)?|Universit\p{L}+( \p{Ll}+)*|Institute of|École|Technische) /u, '').replace(/[^A-Za-z]/g, '');
    l.letter = (plain[0] || l.name[0]).toUpperCase();
    if (!letters.has(l.letter)) letters.set(l.letter, []);
    letters.get(l.letter).push(i);
  });
  labDial = buildDial([...letters].sort().map(([key, ids]) => ({
    key, code: key, label: D.labs[ids[0]].name, sub: `${key}: ${plural(ids.length, 'lab')}`, labs: ids,
    count: new Set(ids.flatMap((i) => D.labs[i].papers)).size,
    strips: ids.map((i) => ({ key: D.labs[i].slug, label: D.labs[i].name, papers: D.labs[i].papers })),
  })), [], { codes: true });
  labDial.inner = packRings(D.labs.map((l, lab) => ({ lab, weight: l.papers.length, text: initials(l.name) })));

  const spans = new Map();
  papers.forEach((p, i) => {
    const y = +p.date.slice(0, 4), key = y < 1980 ? 'before-1980' : y < 1990 ? '1980s' : String(y);
    if (!spans.has(key)) spans.set(key, []);
    spans.get(key).push(i);
  });
  const order = (k) => (k === 'before-1980' ? 1979 : parseInt(k, 10));
  yearDial = buildDial([...spans].sort((a, b) => order(a[0]) - order(b[0])).map(([key, ids]) => {
    const marks = ids.filter((i) => papers[i].landmark);
    return { key, label: key === 'before-1980' ? 'Before 1980' : key, code: key === 'before-1980' ? '<80' : key.slice(2), sub: `${sub(ids.length)}${marks.length ? ` ◆${marks.length}` : ''}`, ids, marks, strips: timeParts(key, ids) };
  }), [], { codes: true });
  yearDial.inner = yearDial.groups.flatMap((g) => stackDots(g, g.marks));
}
const initials = (n) => { const w = n.replace(/\b(of|the|for|and|de|at|in)\b/gi, '').split(/[^\p{L}]+/u).filter(Boolean); return (w.length === 1 ? w[0].slice(0, 2) : w.slice(0, 3).map((x) => x[0]).join('')).toUpperCase(); };

/** Years split into months, older spans into years. */
function timeParts(key, ids) {
  const byYear = !/^\d{4}$/.test(key), parts = new Map();
  for (const i of ids) { const k = byYear ? papers[i].date.slice(0, 4) : papers[i].date.slice(5, 7) || 'none'; if (!parts.has(k)) parts.set(k, []); parts.get(k).push(i); }
  return [...parts].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, list]) => ({ key: k, label: byYear ? k : k === 'none' ? 'Month unknown' : MONTHS[k - 1], code: byYear ? k.slice(2) : k === 'none' ? 'n/d' : MONTHS[k - 1].slice(0, 3), papers: list }));
}
function subDial(mode, g) {
  const id = `${mode}/${g.key}`;
  if (!subDials.has(id)) {
    const parts = mode === 'labs'
      ? g.labs.map((i) => ({ key: D.labs[i].slug, label: D.labs[i].name, code: initials(D.labs[i].name), papers: D.labs[i].papers }))
      : g.strips.map((s) => ({ key: s.key, label: s.label, code: s.code, papers: s.papers }));
    subDials.set(id, buildDial(parts.map((p) => ({ ...p, papers: undefined, ids: p.papers, sub: sub(p.papers.length), strips: byFamily(p.papers) })), [], { codes: true, parent: g }));
  }
  return subDials.get(id);
}

// ---------- routing ----------
const MODES = {
  concepts: { name: 'Concepts', all: 'Map' },
  labs: { name: 'Labs', all: 'Labs' },
  years: { name: 'Years', all: 'Years' },
};
let stage, state = {};
const hrefOf = (mode, ...path) => `#/${[mode === 'concepts' && !path.length ? '' : mode, ...path].filter(Boolean).join('/')}`;
const go = (href) => { location.hash = href; };

function parse() {
  const [raw, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const path = raw.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
  if (path[0] && !MODES[path[0]]) return { page: path[0], arg: path[1] };
  const mode = path.shift() || 'concepts', id = new URLSearchParams(query).get('p');
  const s = { mode, dial: { concepts: conceptDial, labs: labDial, years: yearDial }[mode], trail: [[MODES[mode].all, hrefOf(mode)]] };
  let href = [mode];
  const step = (item) => { href.push(item.key); s.trail.push([item.label, hrefOf(...href)]); };
  if (mode !== 'concepts' && path.length) {
    const g = s.dial.groups.find((q) => q.key === path[0]);
    if (!g) return s;
    s.top = g; s.dial = subDial(mode, g);
    step(mode === 'labs' ? { key: g.key, label: g.key } : g);
    path.shift();
  }
  s.group = s.dial.groups.find((q) => q.key === path[0]) || null;
  if (s.group) { step(s.group); s.strip = s.group.strips.find((q) => q.key === path[1]) || null; if (s.strip) step(s.strip); }
  s.paper = id ? store.byId.get(id) ?? null : null;
  return s;
}

const list = { sort: 'cites', only: 'all', from: 0, shown: 40 };
const NAMES = 24;
let listKey = '';

function render() {
  closeSearch();
  const next = parse(), wasPage = Boolean(state.page);
  document.body.classList.toggle('page', Boolean(next.page));
  if (next.page) {
    const page = pages[next.page] || pages.missing;
    const { title, html, ready, original } = page(next.arg);
    $('#original').hidden = !original;
    if (original) $('#original').href = original;
    document.title = `${title} · Neurodial`;
    $('#page').innerHTML = html;
    ready?.($('#page'));
    if (state.page !== next.page || state.arg !== next.arg) scrollTo(0, 0);
    state = next;
    chrome();
    return;
  }
  $('#original').hidden = true;
  const deeper = next.trail.length >= (state.trail?.length || 0);
  const key = `${next.mode}/${next.group?.key}/${next.strip?.key}`;
  if (key !== listKey) { Object.assign(list, { sort: 'cites', only: 'all', from: 0, shown: 40 }); listKey = key; }
  state = next;
  state.deeper = deeper;
  document.title = next.trail.length > 1 ? `${next.trail.at(-1)[0]} · Neurodial` : 'Neurodial: every AI concept, mapped to the papers behind it';
  document.body.classList.toggle('open', next.trail.length > 1);
  chrome();
  panel();
  if (wasPage) stage.resize();
  sync();
}

const shownPapers = () => {
  const ids = state.strip.papers.filter((i) => list.only === 'all' || (list.only === 'landmark' ? papers[i].landmark : papers[i].url.includes('arxiv')));
  if (list.sort !== 'cites') ids.sort((a, b) => (papers[a].date < papers[b].date ? 1 : -1) * (list.sort === 'new' ? 1 : -1));
  return ids;
};
const sync = () => stage.show({
  dial: state.dial, group: state.group, strip: state.strip, paper: state.paper, zoomIn: state.deeper,
  names: state.strip ? shownPapers().slice(list.from, list.from + NAMES) : [],
});

// ---------- header, corners ----------
const TABS = [['Map', '#/'], ['Browse', '#/browse'], ['Roadmaps', '#/roadmaps'], ['Problems', '#/problems'], ['Glossary', '#/glossary'], ['Papers', '#/papers']];
function chrome() {
  const { page, trail, mode, top, group, strip } = state;
  const link = ([name, href], on) => `<a href="${href}"${on ? ' aria-current="page"' : ''}>${name}</a>`;
  $('#nav').className = page || trail.length === 1 ? 'tabs' : 'crumbs';
  $('#nav').innerHTML = page ? TABS.map((t) => link(t, t[1] === `#/${page}` || t[1] === `#/${page}s`)).join('')
    : trail.length === 1 ? Object.entries(MODES).map(([m, v]) => link([v.name, hrefOf(m)], m === mode)).join('')
      : trail.map(([name, href], i) => (i === trail.length - 1 ? `<span aria-current="page">${esc(name)}</span>` : `<a href="${href}">${esc(name)}</a><i>/</i>`)).join('');
  // On a phone the row scrolls sideways: keep the current tab in sight.
  const now = $('#nav [aria-current]');
  if (page && now) $('#nav').scrollLeft = now.offsetLeft - ($('#nav').clientWidth - now.offsetWidth) / 2;
  $('#back').hidden = Boolean(page) || trail.length === 1;
  countSaved();
  if (page) return;

  const marks = papers.filter((p) => p.landmark).length;
  const intro = {
    concepts: ['Every AI concept, mapped to the papers behind it.', `${D.concepts.length} concepts across ${D.families.length} fields, and ${fmt(papers.length)} of the most cited papers. Open a field, pick a concept, and read where it came from.`, `<a href="${hrefOf('concepts', 'LLM')}">Explore a field</a>`],
    labs: ['Every lab, and what it has worked on.', `${D.labs.length} universities, institutes and companies behind the papers. Open a letter or a circle, then a lab, to see its work field by field.`, `<a href="${hrefOf('labs', D.labs[0].letter, D.labs[0].slug)}">Open the biggest lab</a>`],
    years: ['The history of AI, with the turning points lit up.', `${fmt(papers.length)} papers since ${papers.reduce((m, p) => (p.date < m ? p.date : m), '9').slice(0, 4)}, ${marks} of them landmarks that changed the field. Open a year, then a month.`, `<a href="${hrefOf('years', '2017')}">Open 2017</a>`],
  }[mode];
  $('#intro').innerHTML = `<h1>${intro[0]}</h1><p>${intro[1]}</p><p class="lead">${intro[2]} or <button type="button" data-find>search the papers</button>.</p><nav aria-label="Pages">${[...TABS.slice(1), ['About', '#/about']].map((t) => link(t)).join('')}</nav>`;
  const stats = {
    concepts: [['papers', papers.length], ['fields', D.families.length], ['concepts', D.concepts.length, '#/glossary'], ['labs', D.labs.length, '#/labs'], ['landmarks', marks, '#/papers']],
    labs: [['labs', D.labs.length], ['papers with a lab', papers.filter((p) => p.labs.length).length], ['letters', labDial.groups.length]],
    years: [['papers', papers.length], ['landmarks', marks, '#/papers', 1], ['this year', (yearDial.groups.at(-1)?.ids || []).length]],
  }[mode];
  const note = { concepts: 'Each strip is a concept. Zoom in and every dot is a paper. Lines through the middle join fields that share papers.', labs: 'Each hub is a letter and each strip a lab. Every circle inside is a lab too: click one to open it.', years: 'Each hub is a year and each strip a month. The bright dots inside are landmark papers: click one to read it.' }[mode];
  $('#stats').innerHTML = `<dl>${stats.map(([n, v, href, hot]) => `<div${hot ? ' class="hot"' : ''}><dt>${href ? `<a href="${href}">${n}</a>` : n}</dt><dd>${fmt(v)}</dd></div>`).join('')}</dl><p>${note}</p>`;
  const mid = strip || group ? '' : top ? `<b>${esc(mode === 'labs' ? top.key : top.label)}</b><span>${mode === 'labs' ? plural(top.labs.length, 'lab') : sub(top.ids.length)}</span>${top.marks?.length ? `<em>${plural(top.marks.length, 'landmark')}</em>` : ''}`
    : mode === 'labs' ? `<b>${D.labs.length}</b><span>labs</span>` : mode === 'years' ? `<b>${fmt(papers.length)}</b><span>papers</span><em>${marks} landmarks</em>` : '';
  $('#center').innerHTML = mid;
}
const countSaved = () => { $('#saved b').textContent = saved.size || ''; };

// ---------- side panel ----------
const row = (name, href, n, extra = '') => `<li><a href="${href}"><span>${esc(name)}${extra}</span><i>${n}</i></a></li>`;
const cites = (ids) => ids.reduce((s, i) => s + papers[i].cites, 0);
function panel() {
  const { mode, dial, top, group, strip, paper, trail } = state, box = $('#panel');
  if (trail.length === 1 && paper === null) { box.innerHTML = ''; return; }
  const base = mode === 'concepts' ? [mode] : [mode, top?.key];
  if (paper !== null && paper !== undefined) { box.innerHTML = paperCard(paper); box.scrollTop = 0; return; }
  if (strip) return stripPanel(box);
  if (group) {
    const ids = group.ids || group.strips.flatMap((s) => s.papers), f = mode === 'concepts' ? dial.groups.indexOf(group) : -1;
    const near = f < 0 ? [] : dial.links.filter((l) => l.a === group || l.b === group).slice(0, 8);
    const kind = { concepts: `F-${String(f + 1).padStart(2, '0')} · field`, labs: 'Lab', years: `${top?.label} ·` }[mode];
    box.innerHTML = `<p class="kind">${esc(kind)}</p><h2>${esc(group.label)}</h2><p class="hot">${sub(ids.length)} · ${fmt(cites(ids))} citations</p>${group.text ? `<p>${esc(group.text)}</p>` : ''}${mode === 'years' ? '' : `<p><a class="link" href="#/${mode === 'labs' ? 'lab' : 'field'}/${group.key}">Open the ${mode === 'labs' ? 'lab' : 'field'} page</a></p>`}
      <h3>${mode === 'concepts' ? 'Concepts in this field' : 'By field'}</h3><ul class="rows">${[...group.strips].sort((a, b) => b.papers.length - a.papers.length).map((s) => row(s.label, hrefOf(...base, group.key, s.key), fmt(s.papers.length))).join('')}</ul>
      ${near.length ? `<h3>Shares papers with</h3><ul class="rows">${near.map((l) => { const o = l.a === group ? l.b : l.a; return row(o.label, hrefOf(mode, o.key), sub(l.n)); }).join('')}</ul>` : ''}
      ${mode === 'concepts' ? '' : `<h3>Most cited</h3><ul class="papers">${[...ids].sort((a, b) => papers[b].cites - papers[a].cites).slice(0, 8).map(paperRow).join('')}</ul>`}`;
  } else {
    const n = top.ids ? top.ids.length : top.count;
    box.innerHTML = `<p class="kind">${mode === 'labs' ? 'Labs filed under' : 'Published'}</p><h2>${esc(mode === 'labs' ? top.key : top.label)}</h2><p class="hot">${mode === 'labs' ? `${plural(top.labs.length, 'lab')} · ${sub(n)}` : `${sub(n)}${top.marks.length ? ` · ${plural(top.marks.length, 'landmark')}` : ''}`}</p>
      <p>${mode === 'labs' ? 'Each hub on the dial is a lab. Its strips are the fields it published in.' : 'The dial reads like a clock. Each hub fans out into the fields published then.'}</p>
      ${top.marks?.length ? `<h3>Landmarks</h3><ul class="papers">${top.marks.map(paperRow).join('')}</ul>` : ''}
      <h3>${mode === 'labs' ? 'Labs' : top.key.length === 4 ? 'Months' : 'Years'}</h3><ul class="rows">${dial.groups.map((g) => row(g.label, hrefOf(mode, top.key, g.key), fmt(g.ids.length))).join('')}</ul>`;
  }
  box.scrollTop = 0;
}
const withPaper = (id) => `${location.hash.split('?')[0] || '#/'}?p=${papers[id].id}`;
const paperRow = (i) => { const p = papers[i]; return `<li><a href="${state.page ? `#/paper/${p.id}` : withPaper(i)}"><b>${p.landmark ? '<em title="Landmark paper">◆</em> ' : ''}${esc(p.title)}</b><span>${esc(p.by)} · ${p.date.slice(0, 4)} · ${plural(p.cites, 'citation')}</span></a></li>`; };

function stripPanel(box) {
  const { strip, group, mode } = state, c = strip.concept !== undefined ? D.concepts[strip.concept] : null, ids = shownPapers();
  const pill = (kind, value, name) => `<button type="button" data-${kind}="${value}" aria-pressed="${list[kind] === value}">${name}</button>`;
  const to = Math.min(ids.length, list.from + NAMES);
  box.innerHTML = `<p class="kind">${c ? `Concept in ${esc(group.label)}` : `${esc(group.label)} ·`}</p><h2>${esc(strip.label)}</h2><p class="hot">${sub(strip.papers.length)} · ${fmt(cites(strip.papers))} citations</p>
    ${c ? `<p class="define">${esc(c.text)}</p><p class="chips">${c.near.map((j) => `<a href="${hrefOf('concepts', D.families[D.concepts[j].f].code, D.concepts[j].slug)}">${esc(D.concepts[j].name)}</a>`).join('')}</p><p><a class="link" href="#/concept/${c.slug}">Open the concept page</a></p><p class="learn">${status(c.slug, c.name)}${roadsWith(strip.concept).sort((x, y) => (y.slug === progress.now.last) - (x.slug === progress.now.last)).slice(0, 1).map((r) => `<a class="link" href="#/roadmap/${r.slug}?at=${c.slug}">On the ${esc(r.name)} roadmap</a>`).join('')}</p>` : ''}
    ${ids.length ? `<p class="wide">Each dot on the map is one paper. Named beside it now: ${list.from + 1} to ${to}.</p>
    <p class="wide pills"><button type="button" data-names="-1"${list.from ? '' : ' disabled'}>Previous names</button><button type="button" data-names="1"${to < ids.length ? '' : ' disabled'}>Next names</button></p>` : ''}
    <p class="pills">${pill('sort', 'cites', 'Most cited')}${pill('sort', 'new', 'Newest')}${pill('sort', 'old', 'Oldest')}</p>
    <p class="pills">${pill('only', 'all', 'All')}${pill('only', 'landmark', 'Landmarks')}${pill('only', 'arxiv', 'On arXiv')}</p>
    <ul class="papers">${ids.slice(0, list.shown).map(paperRow).join('') || '<li class="none">No papers match this filter.</li>'}</ul>
    ${ids.length > list.shown ? `<button type="button" class="more" data-more>Show ${Math.min(40, ids.length - list.shown)} more</button>` : ''}`;
}
$('#panel').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !state.strip) return;
  const { sort, only, names } = b.dataset;
  if (sort) Object.assign(list, { sort, from: 0, shown: 40 });
  else if (only) Object.assign(list, { only, from: 0, shown: 40 });
  else if (names) list.from = Math.max(0, list.from + names * NAMES);
  else if ('more' in b.dataset) list.shown += 40;
  else return;
  const at = $('#panel').scrollTop, attr = [...b.attributes].find((a) => a.name.startsWith('data-'));
  stripPanel($('#panel'));
  $('#panel').scrollTop = at;
  $(`#panel [${attr.name}="${attr.value}"]`)?.focus();
  sync();
});
function paperCard(i) {
  const p = papers[i];
  return `<p class="kind">${p.landmark ? 'Landmark paper' : 'Paper'} · ${when(p.date)}</p><h2 class="long">${esc(p.title)}</h2><p class="hot">${plural(p.cites, 'citation')}</p>
    <p>${esc(p.by)}</p><p class="chips">${p.c.map((j) => `<a href="${hrefOf('concepts', D.families[D.concepts[j].f].code, D.concepts[j].slug)}">${esc(D.concepts[j].name)}</a>`).join('')}</p>
    <a class="button" href="#/paper/${p.id}">Open the full page</a>
    <p class="acts"><a class="link" href="${esc(p.url)}" target="_blank" rel="noopener">Read the paper</a><button type="button" class="link" data-save="${p.id}">${saved.has(p.id) ? 'Remove from reading list' : 'Save to reading list'}</button></p>`;
}

// ---------- search ----------
const box = $('#search'), field = $('#q'), results = $('#results');
let picks = [], pick = 0;
const SUGGEST = ['attention', 'diffusion models', 'protein structure', 'reward model', 'graph neural', 'quantization'];
function openSearch(text = '') { if (box.open) return; field.value = text; box.showModal(); runSearch(); field.focus(); }
function closeSearch() { if (box.open) box.close(); }
function runSearch() {
  const words = field.value.toLowerCase().split(/\s+/).filter(Boolean);
  pick = 0; picks = [];
  if (!words.length) {
    results.innerHTML = `<p>Search every paper by title or author, or jump to a concept, field or lab on the map.</p><p class="chips">${SUGGEST.map((s) => `<button type="button" data-q="${s}">${s}</button>`).join('')}</p>`;
    field.setAttribute('aria-expanded', 'false'); field.removeAttribute('aria-activedescendant');
    return;
  }
  const has = (s) => { const t = s.toLowerCase(); return words.every((w) => t.includes(w)); };
  const jump = [
    ...D.families.filter((f) => has(f.name) || f.code.toLowerCase() === words[0]).slice(0, 3).map((f) => ({ name: f.name, note: 'Field', href: hrefOf('concepts', f.code) })),
    ...D.concepts.map((c, i) => [c, i]).filter(([c]) => has(c.name)).slice(0, 6).map(([c, i]) => ({ name: c.name, note: `Concept in ${D.families[c.f].name} · ${sub(byConcept[i].length)}`, href: byConcept[i].length ? hrefOf('concepts', D.families[c.f].code, c.slug) : `#/concept/${c.slug}` })),
    ...D.roadmaps.filter((r) => has(`${r.name} roadmap`)).slice(0, 2).map((r) => ({ name: r.name, note: `Roadmap · ${plural(r.stages.reduce((n, g) => n + g.steps.length, 0), 'step')}`, href: `#/roadmap/${r.slug}` })),
    ...D.labs.filter((l) => has(l.name)).slice(0, 3).map((l) => ({ name: l.name, note: `Lab · ${sub(l.papers.length)}`, href: hrefOf('labs', l.letter, l.slug) })),
  ];
  const found = [];
  papers.forEach((p, i) => { if (has(`${p.title} ${p.by}`)) found.push(i); });
  found.sort((a, b) => papers[b].cites - papers[a].cites);
  const best = found.slice(0, 20).map((i) => ({ name: papers[i].title, note: `${papers[i].by} · ${papers[i].date.slice(0, 4)} · ${plural(papers[i].cites, 'citation')}`, href: `#/paper/${papers[i].id}` }));
  picks = [...jump, ...best];
  const item = (r, i) => `<a role="option" id="o${i}" href="${r.href}" aria-selected="${i === 0}" tabindex="-1"><b>${esc(r.name)}</b><span>${esc(r.note)}</span></a>`;
  results.innerHTML = !picks.length ? `<p>Nothing matches “${esc(field.value)}”. Try fewer or shorter words.</p>`
    : `${jump.length ? `<h3>On the map</h3>${jump.map(item).join('')}` : ''}${best.length ? `<h3>${plural(found.length, 'paper')}${found.length > 20 ? ', most cited 20 shown' : ''}</h3>${best.map((r, i) => item(r, i + jump.length)).join('')}` : ''}`;
  results.scrollTop = 0;
  field.setAttribute('aria-expanded', String(picks.length > 0));
  if (picks.length) field.setAttribute('aria-activedescendant', 'o0'); else field.removeAttribute('aria-activedescendant');
}
function choose(i) {
  if (!picks.length) return;
  $(`#o${pick}`)?.setAttribute('aria-selected', 'false');
  pick = (i + picks.length) % picks.length;
  const el = $(`#o${pick}`);
  el.setAttribute('aria-selected', 'true');
  el.scrollIntoView({ block: 'nearest' });
  field.setAttribute('aria-activedescendant', `o${pick}`);
}
field.addEventListener('input', runSearch);
field.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); choose(pick + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); choose(pick - 1); }
  else if (e.key === 'Enter' && picks[pick]) { e.preventDefault(); closeSearch(); go(picks[pick].href); }
});
results.addEventListener('click', (e) => {
  const q = e.target.closest('[data-q]');
  if (q) { field.value = q.dataset.q; runSearch(); field.focus(); } else if (e.target.closest('a')) closeSearch();
});
box.addEventListener('click', (e) => { if (e.target === box) closeSearch(); });

// ---------- global input ----------
function back() {
  if (state.page || state.trail.length === 1) return;
  if (state.paper !== null) go(location.hash.split('?')[0]);
  else go(state.trail.at(-2)[1]);
}
$('#back').addEventListener('click', back);
$('.brand').addEventListener('click', () => { if (/^(#\/?)?$/.test(location.hash)) stage.reframe(); });
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-find]')) openSearch();
  const s = e.target.closest('[data-save]');
  if (s) { store.toggle(s.dataset.save); s.textContent = saved.has(s.dataset.save) ? 'Remove from reading list' : 'Save to reading list'; countSaved(); if (state.page === 'saved') render(); }
});
document.addEventListener('change', (e) => {
  const { step, in: road } = e.target.dataset || {};
  if (step === undefined) return;
  // Marked outside a roadmap: stay on the path the reader was following if it has this step.
  const on = roadsWith(D.concepts.findIndex((c) => c.slug === step)).map((r) => r.slug);
  progress.set(step, e.target.value, road || (on.includes(progress.now.last) ? '' : on[0]));
  paint(document);
});
// Another tab changed something: show it here too.
addEventListener('storage', (e) => { if (e.key === 'neurodial.progress') { progress.read(); paint(document); } });
document.addEventListener('neurodial:saved', () => countSaved());
document.addEventListener('keydown', (e) => {
  if (box.open || $('#themes').matches(':popover-open') || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select, textarea')) return;
  if (e.key.toLowerCase() === 'f') { e.preventDefault(); openSearch(); }
  if (e.key === 'Escape') { if (!state.page && state.trail.length === 1) stage.reframe(); else back(); }
});

// ---------- theme ----------
const THEMES = { green: 'Black and green', cyan: 'Black and cyan', violet: 'Black and violet', crimson: 'Black and red', pink: 'Black and pink', orange: 'Black and orange' };
const root = document.documentElement, themes = $('#themes');
function wear(name) {
  root.dataset.theme = name in THEMES ? name : 'green';
  $('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
  readColors(); if (stage) stage.dirty = true;
}
wear(root.dataset.theme);
themes.innerHTML = `<fieldset><legend>Theme</legend>${Object.entries(THEMES).map(([k, name]) => `<label><input type="radio" name="theme" value="${k}"${k === root.dataset.theme ? ' checked' : ''}><i data-theme="${k}"></i>${name}</label>`).join('')}</fieldset>`;
themes.addEventListener('change', (e) => {
  wear(e.target.value);
  try { localStorage.setItem('neurodial.theme', e.target.value); } catch { /* not remembered */ }
});
themes.addEventListener('toggle', (e) => { if (e.newState === 'open') themes.querySelector(':checked').focus(); });

// ---------- drifting labs at the sides of the overview ----------
function drift() {
  const shown = D.labs.slice(0, 14).map((l, i) => {
    const a = document.createElement('a');
    a.href = hrefOf('labs', l.letter, l.slug); a.textContent = initials(l.name); a.title = l.name; a.setAttribute('aria-label', l.name);
    a.addEventListener('focus', () => { a.dataset.hold = 1; }); a.addEventListener('blur', () => { delete a.dataset.hold; });
    $('#drift').append(a);
    return { a, side: i % 2 ? 1 : -1, at: Math.floor(i / 2) / 7 };
  });
  let t = 0, last = 0, hold = false;
  $('#drift').addEventListener('pointerover', () => { hold = true; });
  $('#drift').addEventListener('pointerout', () => { hold = false; });
  const tick = (now) => {
    requestAnimationFrame(tick);
    const dt = Math.min(50, now - last); last = now;
    const on = !state.page && state.mode === 'concepts' && state.trail.length === 1 && stage.W >= 1180 && stage.cam.k <= stage.goal().k * 1.02 && !stage.tween;
    $('#drift').classList.toggle('on', on);
    if (!on) return;
    if (!hold && !stage.motion.matches && !shown.some((s) => s.a.dataset.hold)) t += dt / 90000;
        for (const s of shown) {
      const f = (s.at + t) % 1, bulge = Math.sin(f * Math.PI) * 34;
      s.a.style.transform = `translate(${stage.cx + s.side * (stage.W / 2 - 92 + bulge) - 13}px,${stage.H * (0.14 + 0.5 * (s.side > 0 ? f : 1 - f))}px)`;
      s.a.style.opacity = Math.min(1, 9 * f, 9 * (1 - f));
    }
  };
  requestAnimationFrame(tick);
}

// ---------- start ----------
try {
  await store.load();
  makeDials();
  stage = new Stage({
    base: $('#base'), fx: $('#fx'), labels: $('#labels'), papers,
    onOpen: (g, s) => {
      const base = state.mode === 'concepts' ? ['concepts'] : [state.mode, state.top?.key];
      if (state.mode !== 'concepts' && !state.top) go(hrefOf(state.mode, g.key, s?.key));
      else go(hrefOf(...base, g.key, s?.key));
    },
    onPaper: (i) => go(state.strip ? withPaper(i) : `#/paper/${papers[i].id}`),
    onLab: (i) => go(hrefOf('labs', D.labs[i].letter, D.labs[i].slug)),
  });
  stage.onTip = (tip, at) => {
    const el = $('#tip');
    el.hidden = !tip || !at;
    if (el.hidden) return;
    const p = tip.paper !== undefined ? papers[tip.paper] : null, l = p ? null : D.labs[tip.lab];
    el.innerHTML = p ? `<b>${esc(p.title)}</b><span>${esc(p.by)} · ${p.date.slice(0, 4)} · ${plural(p.cites, 'citation')}</span>` : `<b>${esc(l.name)}</b><span>${sub(l.papers.length)}</span>`;
    const flip = at[0] > stage.W - 320;
    el.style.transform = `translate(${at[0] + (flip ? -14 : 14)}px,${at[1] - 12}px) translate(${flip ? '-100%' : '0'},-100%)`;
  };
  drift();
  addEventListener('hashchange', render);
  render();
  document.body.classList.remove('loading');
} catch (err) {
  console.error(err);
  $('#loading').textContent = 'The map data could not be loaded. Reload the page to try again.';
}
