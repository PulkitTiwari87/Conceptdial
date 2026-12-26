// The reading pages: browse, problems, glossary, papers, roadmaps, reading list, about, and one page per roadmap, field, concept, lab and paper.
import { STATES, details, esc, fmt, papers, progress, plural, saved, store, when, byConcept, D } from './store.js';

const bar = (n, max) => `<span class="bar"><i style="width:${Math.max(1, (100 * n) / max)}%"></i></span>`;
const head = (title, text, crumb) => `${crumb ? `<p class="crumb"><a href="#/browse">Browse</a> / ${esc(crumb)}</p>` : ''}<h1>${title}</h1><p class="intro">${text}</p>`;
const stat = (list) => `<dl class="stat">${list.map(([n, v, hot]) => `<div${hot ? ' class="hot"' : ''}><dt>${n}</dt><dd>${fmt(v)}</dd></div>`).join('')}</dl>`;
const rule = (t) => `<h2 class="rule">${t}</h2>`;
const mapOf = (j) => `#/concepts/${D.families[D.concepts[j].f].code}/${D.concepts[j].slug}`;
const conceptLink = (j) => `<a href="#/concept/${D.concepts[j].slug}">${esc(D.concepts[j].name)}</a>`;
const paperLine = (i) => {
  const p = papers[i];
  return `<li><a href="#/paper/${p.id}"><b>${p.landmark ? '<em title="Landmark paper">◆</em> ' : ''}${esc(p.title)}</b><span>${esc(p.by)} · ${when(p.date)} · ${esc(D.concepts[p.c[0]].name)}</span></a><i>${fmt(p.cites)}</i></li>`;
};
const lines = (ids) => `<ul class="lines">${ids.map(paperLine).join('')}</ul>`;
const byCites = (a, b) => papers[b].cites - papers[a].cites;
/** The paper itself, framed straight from arXiv. Other publishers mostly refuse framing, and phones rarely show a PDF inside a page. */
function reader(p) {
  const [, a, b] = p.url.match(/arxiv\.org\/abs\/(.+)|10\.48550\/arxiv\.(.+)/i) || [], id = a || b;
  const open = `<a href="${esc(p.url)}" target="_blank" rel="noopener">`;
  if (!id) return `<p class="noreader">This paper can’t be shown here, because it isn’t on arXiv. ${open}Read it at ${esc(new URL(p.url, location.href).hostname)}</a>.</p>`;
  const pdf = `https://arxiv.org/pdf/${esc(id)}`;
  if (navigator.pdfViewerEnabled === false || !matchMedia('(min-width: 721px)').matches) return `<p class="noreader">On this screen the paper reads better on its own. <a href="${pdf}" target="_blank" rel="noopener">Open the PDF from arXiv</a>.</p>`;
  return `<figure class="reader"><iframe src="${pdf}#navpanes=0&view=FitH" title="${esc(p.title)}, the full paper"></iframe><figcaption>Loaded from arXiv. If it stays blank, <a href="${pdf}" target="_blank" rel="noopener">open the PDF</a>.</figcaption></figure>`;
}
const labLink = (l) => `<a href="#/lab/${D.labs[l].slug}">${esc(D.labs[l].name)}</a>`;
const ranked = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1]);
const bars = (rows) => { const max = Math.max(1, ...rows.map((r) => r[2])); return `<ul class="bars">${rows.map(([name, href, n]) => `<li><a href="${href}">${esc(name)}</a>${bar(n, max)}<i>${fmt(n)}</i></li>`).join('')}</ul>`; };

/** A paper list with filter buttons. Put LISTING in the page, then call listing() on it. */
const LISTING = '<div class="listing"><p class="pills"></p><div class="out"></div><button type="button" class="more">Show more</button></div>';
function listing(root, ids) {
  const box = root.querySelector('.listing'), views = {
    'Most cited': () => ids,
    Newest: () => [...ids].sort((a, b) => (papers[a].date < papers[b].date ? 1 : -1)),
    Landmarks: () => ids.filter((i) => papers[i].landmark),
    'On arXiv': () => ids.filter((i) => papers[i].url.includes('arxiv')),
  };
  let view = 'Most cited', shown = 15;
  box.querySelector('.pills').innerHTML = Object.keys(views).map((v) => `<button type="button" data-view="${v}">${v}</button>`).join('');
  const draw = () => {
    const now = views[view]();
    box.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
    box.querySelector('.out').innerHTML = now.length ? lines(now.slice(0, shown)) : '<p class="none">No papers match this filter.</p>';
    box.querySelector('.more').hidden = now.length <= shown;
  };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.view) { view = b.dataset.view; shown = 15; } else shown += 30;
    draw();
  });
  draw();
}
const landmarks = () => [...papers.keys()].filter((i) => papers[i].landmark).sort((a, b) => (papers[a].date < papers[b].date ? -1 : 1));

// ---------- roadmaps ----------
const stepOf = (s) => (typeof s === 'number' ? { ...D.concepts[s], key: D.concepts[s].slug, j: s } : s);
const stepsOf = (r) => r.stages.flatMap((g) => g.steps.map(stepOf));
/** Where a path stands. Skipped steps don't count against it. The next step is one being learned, else the first untouched one. */
function standing(r) {
  const steps = stepsOf(r), is = (v) => steps.filter((s) => progress.of(s.key) === v), done = is('done').length, skipped = is('skipped').length, total = steps.length - skipped;
  return { done, skipped, total, learning: is('learning').length, percent: total ? Math.round((100 * done) / total) : 0, next: is('learning')[0] || is('')[0] };
}
const meter = (r) => `<div class="meter" data-meter="${r.slug}"></div>`;
/** The status menu for one step or concept. main.js saves its changes. */
export const status = (key, name, road = '') => `<label class="status"><span class="sr">Your progress on ${esc(name)}</span><select data-step="${esc(key)}" data-in="${road}"><option value="">Not started</option>${Object.entries(STATES).map(([v, t]) => `<option value="${v}"${progress.of(key) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
export const roadsWith = (j) => D.roadmaps.filter((r) => r.stages.some((g) => g.steps.includes(j)));
const roadChips = (list) => `<p class="chips">${list.map((r) => `<a href="#/roadmap/${r.slug}">${esc(r.name)}</a>`).join('')}</p>`;
/** Bring every meter, status and "continue" link on screen up to date without redrawing the page. */
export function paint(root) {
  root.querySelectorAll('[data-meter]').forEach((el) => {
    const r = D.roadmaps.find((x) => x.slug === el.dataset.meter), s = standing(r);
    el.innerHTML = `<span class="track" role="progressbar" aria-label="${esc(r.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.percent}"><i style="width:${s.percent}%"></i></span><span>${s.done} of ${s.total} done${s.learning ? `, ${s.learning} learning` : ''}${s.skipped ? `, ${s.skipped} skipped` : ''}</span>`;
  });
  root.querySelectorAll('[data-step]').forEach((el) => { const v = progress.of(el.dataset.step), li = el.closest('li[data-key]'); el.value = v; if (li) li.dataset.state = v; });
  root.querySelectorAll('[data-next]').forEach((el) => {
    const r = D.roadmaps.find((x) => x.slug === (el.dataset.next || progress.now.last));
    el.hidden = !r;
    if (!r) return;
    const s = standing(r);
    el.innerHTML = s.next ? `<a class="button small" href="#/roadmap/${r.slug}?at=${encodeURIComponent(s.next.key)}">${s.done + s.learning + s.skipped ? 'Continue' : 'Start'}: ${esc(s.next.name)}</a>${el.dataset.next ? '' : `<span>in ${esc(r.name)}</span>`}`
      : `<strong>You finished ${esc(r.name)}.</strong> <a class="link" href="#/roadmaps">Pick another</a>`;
  });
  root.querySelectorAll('[data-total]').forEach((el) => { el.textContent = fmt(Object.values(progress.now.steps).filter((v) => v === el.dataset.total).length); });
}

export const pages = {
  roadmaps: () => ({
    title: 'Roadmaps',
    html: `${head('Learn AI in order', `${D.roadmaps.length} paths through the concepts on the map, from first principles to running a model for real. Mark what you know, and Neurodial keeps your place.`, 'Roadmaps')}
      <p class="acts" data-next hidden></p>
      <dl class="stat"><div class="hot"><dt>steps done</dt><dd data-total="done"></dd></div><div><dt>learning now</dt><dd data-total="learning"></dd></div><div><dt>paths</dt><dd>${D.roadmaps.length}</dd></div></dl>
      <ul class="cards">${D.roadmaps.map((r) => `<li><h2><a href="#/roadmap/${r.slug}">${esc(r.name)}</a></h2><p>${esc(r.text)}</p>${meter(r)}</li>`).join('')}</ul>
      ${rule('Keep your progress safe')}<p class="note">Progress and your reading list are kept in this browser only. Save a copy before you clear it or change computers.</p>
      <p class="acts"><button type="button" class="button small" id="backup">Save a copy</button><label class="link filepick">Load a copy<input type="file" id="restore" accept="application/json,.json"></label><span id="restored" role="status"></span></p>
      ${rule('Further reading')}<p class="note">These paths are Neurodial’s own. For community-made career roadmaps, see <a href="https://roadmap.sh" target="_blank" rel="noopener">roadmap.sh</a>.</p>`,
    ready: (root) => {
      paint(root);
      root.querySelector('#backup').addEventListener('click', () => {
        const a = document.createElement('a'), url = URL.createObjectURL(new Blob([progress.backup()], { type: 'application/json' }));
        a.href = url; a.download = 'neurodial-progress.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      root.querySelector('#restore').addEventListener('change', async (e) => {
        const say = root.querySelector('#restored'), [file] = e.target.files;
        if (!file) return;
        try { const n = progress.restore(await file.text()); say.textContent = `Loaded ${plural(n.steps, 'step')} and ${plural(n.papers, 'saved paper')}.`; paint(root); document.dispatchEvent(new Event('neurodial:saved')); }
        catch { say.textContent = 'That file is not a Neurodial copy, so nothing was changed.'; }
        e.target.value = '';
      });
    },
  }),

  roadmap: (slug) => {
    const r = D.roadmaps.find((x) => x.slug === slug);
    if (!r) return pages.missing();
    const best = (j) => [...byConcept[j]].sort((a, b) => papers[b].landmark - papers[a].landmark || byCites(a, b)).slice(0, 3);
    const step = (s) => {
      const read = s.j === undefined ? [] : best(s.j);
      return `<li data-key="${s.key}"><div class="what"><h3>${s.j === undefined ? esc(s.name) : conceptLink(s.j)}</h3><p>${esc(s.text)}</p>
        ${s.see?.length ? `<p class="chips">${s.see.map(conceptLink).join('')}</p>` : ''}
        ${read.length ? `<details><summary>${read.length === 1 ? 'A paper' : `${read.length} papers`} to start with</summary>${lines(read)}<p><a class="link" href="${mapOf(s.j)}">See all ${plural(byConcept[s.j].length, 'paper')} on the map</a></p></details>` : ''}</div>${status(s.key, s.name, r.slug)}</li>`;
    };
    return {
      title: `${r.name} roadmap`,
      html: `<p class="crumb"><a href="#/roadmaps">Roadmaps</a> / ${esc(r.name)}</p><h1>${esc(r.name)}</h1><p class="intro">${esc(r.text)}</p>
        ${meter(r)}<p class="acts" data-next="${r.slug}"></p>
        ${r.stages.map((g, i) => `<h2 class="rule">${i + 1}. ${esc(g.name)}</h2><ol class="path">${g.steps.map((s) => step(stepOf(s))).join('')}</ol>`).join('')}`,
      ready: (root) => {
        paint(root);
        const show = () => {
          const at = new URLSearchParams(location.hash.split('?')[1]).get('at'), li = at && root.querySelector(`[data-key="${CSS.escape(at)}"]`);
          if (li) requestAnimationFrame(() => { li.scrollIntoView({ block: 'center' }); li.querySelector('select').focus({ preventScroll: true }); });
        };
        show();
        // The same step again: the address doesn't change, so go there by hand.
        root.querySelector('[data-next]').addEventListener('click', (e) => { if (e.target.closest('a')?.getAttribute('href') === location.hash) show(); });
      },
    };
  },

  browse: () => {
    const count = D.families.map((_, f) => papers.filter((p) => D.concepts[p.c[0]].f === f).length), max = Math.max(...count), top = D.labs[0].papers.length;
    return {
      title: 'Browse',
      html: `${head(`Browse ${fmt(papers.length)} AI papers`, 'By field and concept, or by the lab that wrote them. Stuck on something specific? Start from the <a href="#/problems">problem you have</a>, or look a term up in the <a href="#/glossary">glossary</a>.')}
        ${stat([['papers', papers.length], ['fields', D.families.length], ['concepts', D.concepts.length], ['labs', D.labs.length]])}
        ${rule('Learn it in order')}<ul class="cards">${D.roadmaps.slice(0, 4).map((r) => `<li><h2><a href="#/roadmap/${r.slug}">${esc(r.name)}</a></h2>${meter(r)}</li>`).join('')}</ul><p><a class="link" href="#/roadmaps">See all ${D.roadmaps.length} roadmaps</a></p>
        ${rule('Fields')}<ul class="bars">${D.families.map((f, i) => `<li><a href="#/field/${f.code}">${esc(f.name)}</a>${bar(count[i], max)}<i>${fmt(count[i])}</i></li>`).join('')}</ul>
        ${rule('Labs with the most papers here')}<ul class="bars">${D.labs.slice(0, 30).map((l) => `<li><a href="#/lab/${l.slug}">${esc(l.name)}</a>${bar(l.papers.length, top)}<i>${fmt(l.papers.length)}</i></li>`).join('')}</ul>
        <p><a class="link" href="#/labs">See all ${D.labs.length} labs on the map</a></p>`,
      ready: paint,
    };
  },

  problems: () => ({
    title: 'Problems',
    html: `${head('Start from the problem', `${D.problems.length} things that go wrong when you build with machine learning, and the concepts people use to fix them.`, 'Problems')}
      <ul class="cards">${D.problems.map((p) => `<li><h2>${esc(p.name)}</h2><p>${esc(p.text)}</p><p class="chips">${p.list.map(conceptLink).join('')}</p></li>`).join('')}</ul>`,
  }),

  glossary: () => {
    const order = [...D.concepts.keys()].sort((a, b) => D.concepts[a].name.localeCompare(D.concepts[b].name, 'en', { numeric: true }));
    return {
      title: 'Glossary',
      html: `${head('Every concept, A to Z', `${D.concepts.length} ideas in AI and machine learning, each explained in a sentence and linked to its papers.`, 'Glossary')}
        <label class="field"><span>Filter concepts</span><input type="search" id="filter" placeholder="Name or meaning" autocomplete="off"></label>
        <ul class="index">${order.map((j) => `<li data-t="${esc(`${D.concepts[j].name} ${D.concepts[j].text}`.toLowerCase())}">${conceptLink(j)}<s></s><i>${fmt(byConcept[j].length)}</i></li>`).join('')}</ul><p class="none" hidden>No concept matches that.</p>`,
      ready: (root) => root.querySelector('#filter').addEventListener('input', (e) => {
        const q = e.target.value.trim().toLowerCase();
        let n = 0;
        root.querySelectorAll('.index li').forEach((li) => { li.hidden = !li.dataset.t.includes(q); n += !li.hidden; });
        root.querySelector('.none').hidden = n > 0;
      }),
    };
  },

  papers: () => ({
    title: 'Papers',
    html: `${head('The paper library', 'The most cited AI and machine learning papers of each year. Filter by field and date, or start with the ones that changed direction for everyone.', 'Papers')}
      <p><a class="button small" href="#/years">See every year on the map</a></p>
      ${stat([['papers', papers.length], ['landmarks', landmarks().length, 1], ['on arXiv', papers.filter((p) => p.url.includes('arxiv')).length], ['fields', D.families.length]])}
      ${rule('All papers')}
      <form class="filters"><label class="field"><span>Title or author</span><input type="search" name="q" autocomplete="off"></label>
        <label class="field"><span>Field</span><select name="f"><option value="">All fields</option>${D.families.map((f, i) => `<option value="${i}">${esc(f.name)}</option>`).join('')}</select></label>
        <label class="field"><span>From year</span><input type="number" name="y" min="1940" max="2026" placeholder="1943" inputmode="numeric"></label>
        <label class="field"><span>Show</span><select name="s"><option value="landmarks">Landmarks, in order</option><option value="cites">Most cited</option><option value="new">Newest</option></select></label></form>
      <p class="found" role="status"></p><div class="out"></div><button type="button" class="more">Show more</button>`,
    ready: (root) => {
      const form = root.querySelector('form'), out = root.querySelector('.out'), more = root.querySelector('.more');
      let shown = 40;
      const draw = () => {
        const { q, f, y, s } = Object.fromEntries(new FormData(form)), words = q.toLowerCase().split(/\s+/).filter(Boolean);
        const ids = (s === 'landmarks' ? landmarks() : [...papers.keys()]).filter((i) => {
          const p = papers[i], t = `${p.title} ${p.by}`.toLowerCase();
          return (f === '' || D.concepts[p.c[0]].f === +f) && (!y || +p.date.slice(0, 4) >= +y) && words.every((w) => t.includes(w));
        });
        if (s === 'cites') ids.sort(byCites);
        if (s === 'new') ids.sort((a, b) => (papers[a].date < papers[b].date ? 1 : -1));
        root.querySelector('.found').textContent = ids.length ? `${plural(ids.length, s === 'landmarks' ? 'landmark' : 'paper')}. The number on the right is citations.` : `Nothing matches.${s === 'landmarks' ? ' Try showing “Most cited” to search every paper.' : ''}`;
        out.innerHTML = lines(ids.slice(0, shown));
        more.hidden = ids.length <= shown;
      };
      form.addEventListener('input', () => { shown = 40; draw(); });
      form.addEventListener('submit', (e) => e.preventDefault());
      more.addEventListener('click', () => { shown += 40; draw(); });
      draw();
    },
  }),

  concept: (slug) => {
    const j = D.concepts.findIndex((c) => c.slug === slug), c = D.concepts[j];
    if (!c) return pages.missing();
    const ids = byConcept[j], years = {};
    ids.forEach((i) => { const y = papers[i].date.slice(0, 4); if (y >= '1990') years[y] = (years[y] || 0) + 1; });
    const max = Math.max(1, ...Object.values(years)), span = Array.from({ length: 37 }, (_, k) => 1990 + k);
    const first = [...ids].sort((a, b) => (papers[a].date < papers[b].date ? -1 : 1)).slice(0, 5), also = [...papers.keys()].filter((i) => papers[i].c.includes(j) && papers[i].c[0] !== j).sort(byCites).slice(0, 10);
    const solves = D.problems.filter((p) => p.list.includes(j));
    return {
      title: c.name,
      html: `${head(esc(c.name), esc(c.text), c.name)}
        <p class="acts">${ids.length ? `<a class="button small" href="${mapOf(j)}">See it on the map</a>` : ''}${status(c.slug, c.name)}<a class="link" href="#/field/${D.families[c.f].code}">${esc(D.families[c.f].name)}</a></p>
        ${stat([['papers', ids.length], ['also mentioned in', papers.filter((p) => p.c.includes(j)).length - ids.length], ['citations', ids.reduce((s, i) => s + papers[i].cites, 0)]])}
        ${ids.length ? `${rule('Papers per year since 1990')}<div class="years" role="img" aria-label="${esc(span.filter((y) => years[y]).map((y) => `${y}: ${years[y]}`).join(', ')) || 'None since 1990'}">${span.map((y) => `<i style="height:${(100 * (years[y] || 0)) / max}%" title="${y}: ${years[y] || 0}"></i>`).join('')}</div><p class="axis"><span>1990</span><span>2026</span></p>
        ${rule('Start here: most cited')}${lines(ids.slice(0, 15))}${rule('Where it began: earliest here')}${lines(first)}` : '<p class="none">No paper in this collection has this as its main concept yet.</p>'}
        ${also.length ? `${rule('Also discussed in')}${lines(also)}` : ''}
        ${roadsWith(j).length ? `${rule('On these roadmaps')}${roadChips(roadsWith(j))}` : ''}
        ${solves.length ? `${rule('Helps when')}<ul class="plain">${solves.map((p) => `<li><a href="#/problems">${esc(p.name)}</a></li>`).join('')}</ul>` : ''}
        ${c.near.length ? `${rule('Close to')}<p class="chips">${c.near.map(conceptLink).join('')}</p>` : ''}`,
    };
  },

  paper: (id) => {
    const i = store.byId.get(id), p = papers[i];
    if (!p) return pages.missing();
    const c = p.c[0], C = D.concepts[c], F = D.families[C.f], like = byConcept[c].filter((k) => k !== i).slice(0, 6);
    const read = (cls, text = 'Read the paper') => `<a class="${cls}" href="${esc(p.url)}" target="_blank" rel="noopener">${text}</a>`;
    const fact = (name, value, id = '') => `<div${id ? ` id="${id}"` : ''}${value ? '' : ' hidden'}><dt>${name}</dt><dd>${value}</dd></div>`;
    return {
      title: p.title, original: p.url,
      html: `<div class="two"><div>
          <p class="crumb"><a href="#/papers">Papers</a> / <a href="#/field/${F.code}">${esc(F.name)}</a> / <a href="#/concept/${C.slug}">${esc(C.name)}</a></p>
          <h1 class="long">${esc(p.title)}</h1>
          ${stat([['citations', p.cites], ['published', when(p.date)], ['concepts', p.c.length], ...(p.landmark ? [['status', 'Landmark', 1]] : [])])}
          <p class="acts">${read('button')}<a class="link" href="${mapOf(c)}?p=${p.id}">See it on the map</a><button type="button" class="link" data-save="${p.id}">${saved.has(p.id) ? 'Remove from reading list' : 'Save to reading list'}</button></p>
          ${reader(p)}
          ${rule('The ideas in it, explained')}<dl class="terms">${p.c.map((j) => `<dt>${conceptLink(j)}</dt><dd>${esc(D.concepts[j].text)}</dd>`).join('')}</dl>
          <div id="builds"></div>
        </div><aside>
          <h2>More</h2><p class="chips"><a href="#/concept/${C.slug}">${esc(C.name)}</a>${p.labs.slice(0, 3).map((l) => `<a href="#/lab/${D.labs[l].slug}">${esc(D.labs[l].name)}</a>`).join('')}</p>
          <h2>Facts</h2><dl class="facts">${fact('Authors', esc(p.by), 'authors')}${fact('Published', when(p.date))}${fact('Published in', '', 'venue')}${fact('Field', `<a href="#/field/${F.code}">${esc(F.name)}</a>`)}${fact('Main concept', conceptLink(c))}${fact(p.labs.length > 1 ? 'Labs' : 'Lab', p.labs.map(labLink).join(', '))}${fact('Original', `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(new URL(p.url, location.href).hostname)}</a>`)}</dl>
          ${like.length ? `<h2>More papers on this concept</h2><ul class="lines">${like.map(paperLine).join('')}</ul>` : ''}
        </aside></div>`,
      ready: async (root) => {
        const slot = root.querySelector('#builds');
        let w;
        try { w = await details(id); } catch { return; } // the page is complete without these extras
        if (!slot.isConnected) return; // the reader has moved on
        const fill = (name, text) => { if (text) { const el = root.querySelector(name); el.querySelector('dd').textContent = text; el.hidden = false; } };
        fill('#authors', w.authors.length > 12 ? `${w.authors.slice(0, 12).join(', ')} and ${w.authors.length - 12} more` : w.authors.join(', '));
        fill('#venue', w.venue);
        const from = w.refs.map((r) => store.byId.get(r)).filter((k) => k !== undefined && k !== i).sort(byCites);
        if (from.length) slot.innerHTML = `${rule('Builds on')}${lines(from.slice(0, 8))}`;
      },
    };
  },

  field: (code) => {
    const f = D.families.findIndex((x) => x.code === code), F = D.families[f];
    if (!F) return pages.missing();
    const own = [...D.concepts.keys()].filter((j) => D.concepts[j].f === f).sort((x, y) => byConcept[y].length - byConcept[x].length);
    const ids = own.flatMap((j) => byConcept[j]).sort(byCites), shared = {};
    // Paths that spend at least three steps in this field.
    const roads = D.roadmaps.filter((r) => stepsOf(r).filter((s) => own.includes(s.j)).length >= 3);
    ids.forEach((i) => new Set(papers[i].c.map((j) => D.concepts[j].f)).forEach((g) => { if (g !== f) shared[g] = (shared[g] || 0) + 1; }));
    return {
      title: F.name,
      html: `${head(esc(F.name), esc(F.text), F.name)}
        <p class="acts"><a class="button small" href="#/concepts/${F.code}">See it on the map</a><a class="link" href="#/glossary">Glossary</a><a class="link" href="#/problems">Problems</a></p>
        ${stat([['papers', ids.length], ['concepts', own.length], ['landmarks', ids.filter((i) => papers[i].landmark).length, 1], ['citations', ids.reduce((n, i) => n + papers[i].cites, 0)]])}
        ${rule('Concepts in this field')}${bars(own.map((j) => [D.concepts[j].name, `#/concept/${D.concepts[j].slug}`, byConcept[j].length]))}
        ${roads.length ? `${rule('Learn it in order')}${roadChips(roads)}` : ''}
        ${rule('Often found together with')}${bars(ranked(shared).slice(0, 8).map(([g, n]) => [D.families[g].name, `#/field/${D.families[g].code}`, n]))}
        ${rule('Top papers')}${LISTING}`,
      ready: (root) => listing(root, ids),
    };
  },

  lab: (slug) => {
    const l = D.labs.findIndex((x) => x.slug === slug), L = D.labs[l];
    if (!L) return pages.missing();
    const ids = [...L.papers].sort(byCites), fields = {}, ideas = {}, partners = {};
    ids.forEach((i) => {
      const [c] = papers[i].c, f = D.concepts[c].f;
      fields[f] = (fields[f] || 0) + 1; ideas[c] = (ideas[c] || 0) + 1;
      papers[i].labs.forEach((o) => { if (o !== l) partners[o] = (partners[o] || 0) + 1; });
    });
    const top = ranked(fields), dates = ids.map((i) => papers[i].date.slice(0, 4)).sort(), names = top.slice(0, 2).map(([f]) => D.families[f].name);
    return {
      title: L.name,
      html: `${head(esc(L.name), `${plural(ids.length, 'paper')} in this collection, ${dates[0] === dates.at(-1) ? `from ${dates[0]}` : `from ${dates[0]} to ${dates.at(-1)}`}. Works most on ${esc(names.join(' and '))}.`, L.name)}
        <p class="acts"><a class="button small" href="#/labs/${L.letter}/${L.slug}">See its papers on the map</a></p>
        ${stat([['papers', ids.length], ['landmarks', ids.filter((i) => papers[i].landmark).length, 1], ['fields', top.length], ['citations', ids.reduce((n, i) => n + papers[i].cites, 0)]])}
        ${rule('What it publishes on')}${bars(top.map(([f, n]) => [D.families[f].name, `#/field/${D.families[f].code}`, n]))}
        ${rule('Concepts it returns to')}<p class="chips">${ranked(ideas).slice(0, 12).map(([c]) => conceptLink(c)).join('')}</p>
        ${Object.keys(partners).length ? `${rule('Publishes with')}${bars(ranked(partners).slice(0, 8).map(([o, n]) => [D.labs[o].name, `#/lab/${D.labs[o].slug}`, n]))}` : ''}
        ${rule('Top papers')}${LISTING}`,
      ready: (root) => listing(root, ids),
    };
  },

  saved: () => {
    const ids = [...saved].map((id) => store.byId.get(id)).filter((i) => i !== undefined);
    return {
      title: 'Reading list',
      html: `${head('Your reading list', 'Papers you saved. The list is kept in this browser only, so there is no account to make.')}
        ${ids.length ? `<ul class="lines">${ids.map((i) => paperLine(i).replace('</li>', `<button type="button" class="link" data-save="${papers[i].id}" aria-label="Remove ${esc(papers[i].title)}">Remove</button></li>`)).join('')}</ul>` : '<p class="none">Nothing saved yet. Open any paper and choose “Save to reading list”.</p><p><a class="button small" href="#/papers">Find a paper</a></p>'}`,
    };
  },

  about: () => ({
    title: 'About',
    html: `<div class="narrow">${head('Every AI concept, mapped to the papers behind it.', `Neurodial is a map of ${D.concepts.length} concepts in AI and machine learning and ${fmt(papers.length)} of the most cited papers about them. Open a field, pick a concept, and go straight to the source.`)}
      ${rule('How to read the map')}<ul><li>The dial reads clockwise, like a speedometer. Each round hub is a field and each bar beyond it is a concept. Open one and every dot is a paper. Brighter dots are cited more, and colored dots are landmarks.</li><li>The lines inside the dial join fields that share papers. Thicker lines mean more shared papers.</li><li>The Labs view files every lab under a letter. Open one to see what it published, field by field.</li><li>The Years view runs from the first neuron model to today. Open a year, then a month.</li><li>Scroll to zoom, drag to move, press <kbd>F</kbd> to search and <kbd>Esc</kbd> to step back.</li></ul>
      ${rule('Where the data comes from')}<ul><li>Papers, citation counts, authors and institutions come from <a href="https://openalex.org" target="_blank" rel="noopener">OpenAlex</a>, which is free to reuse (CC0). This copy was built on ${esc(D.built)}.</li><li>The concepts, their explanations, the problems, the roadmaps and the choice of landmarks were written for Neurodial.</li><li>Your progress and reading list stay in your browser. Save a copy from the <a href="#/roadmaps">Roadmaps</a> page if they matter to you. See <a href="#/privacy">Privacy</a> for the details.</li><li>Papers that are on arXiv are shown inside their page, loaded straight from arXiv by your browser. Neurodial keeps no copies. The full author list and references are loaded from OpenAlex in the same way.</li><li>“Read the paper” always goes to the original on arXiv or the publisher’s site.</li></ul>
      ${rule('What it does not do')}<ul><li>It is not every AI paper. It holds the most cited papers of each year, so very new and niche work is thin.</li><li>Papers are matched to concepts by the words in their titles and abstracts. Some are filed imperfectly.</li><li>Citation counts and dates are as OpenAlex reports them. Where only a year is known, the month is left out.</li></ul>
      <p><a href="#/">Open the map</a> · <a href="#/browse">Browse as a list</a></p></div>`,
  }),

  privacy: () => ({
    title: 'Privacy',
    html: `<div class="narrow">${head('Privacy', 'Neurodial has no accounts, no ads, no analytics and no cookies of its own. What you save stays in your browser.')}
      ${rule('What is kept, and where')}<ul><li>Your reading list, your progress on the roadmaps and your theme are kept in this browser’s storage. They are not sent to Neurodial, and nobody else can see them.</li><li>Clearing this site’s data in your browser deletes them for good. The <a href="#/roadmaps">Roadmaps</a> page can save a copy to a file first.</li></ul>
      ${rule('Who your browser contacts')}<p>Like any website, these services receive your IP address and browser details when your browser asks them for something.</p><ul><li><strong>Cloudflare</strong> hosts the site and handles every visit. <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener">Its privacy policy</a></li><li><strong>Google Fonts</strong> supplies the typeface on every visit. <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Its privacy policy</a></li><li><strong>OpenAlex</strong> supplies authors and references when you open a paper’s page, so it can tell which paper was looked up. <a href="https://openalex.org/privacy" target="_blank" rel="noopener">Its privacy policy</a></li><li><strong>arXiv</strong> supplies the PDF when a paper is shown inside its page. <a href="https://info.arxiv.org/help/policies/privacy_policy.html" target="_blank" rel="noopener">Its privacy policy</a></li></ul>
      ${rule('Questions and changes')}<p>Ask by opening an issue on <a href="https://github.com/PulkitTiwari87/Neurodial/issues" target="_blank" rel="noopener">GitHub</a>. If the site starts to store anything about you, this page will say so first. Last updated 26 December 2026.</p></div>`,
  }),

  missing: () => ({ title: 'Not found', html: `${head('That page is not on the map', 'The link may be old or mistyped.')}<p><a class="button small" href="#/">Open the map</a></p>` }),
};
