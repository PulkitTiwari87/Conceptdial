// Tags the cached papers with concepts from data/concepts.txt and writes site/data/{map,papers}.json.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { get, reduce } from './collect.mjs';

const CACHE = new URL('../.cache/', import.meta.url);
const OUT = new URL('../site/data/', import.meta.url);

// ---------- taxonomy ----------
const families = [], concepts = [], problems = [];
for (const line of (await readFile(new URL('../data/concepts.txt', import.meta.url), 'utf8')).split(/\r?\n/)) {
  const parts = (s) => s.split('|').map((x) => x.trim());
  if (line.startsWith('## ')) {
    const [code, name, text] = parts(line.slice(3));
    families.push({ code, name, text });
  } else if (line.startsWith('%% ')) {
    const [name, text, list] = parts(line.slice(3));
    problems.push({ name, text, list: list.split(';').map((s) => s.trim()) });
  } else if (line.trim() && !line.startsWith('#')) {
    const [name, alias, text] = parts(line);
    const aliases = alias.split(';').map((s) => s.trim()).filter(Boolean);
    const banned = aliases.some((a) => a.startsWith('!'));
    if (!banned) aliases.push(name.toLowerCase());
    concepts.push({ name, text, f: families.length - 1, aliases: aliases.filter((a) => !a.startsWith('!')) });
  }
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
concepts.forEach((c) => (c.slug = slug(c.name)));
const byName = new Map(concepts.map((c, i) => [c.name.toLowerCase(), i]));
const conceptIndex = (name) => {
  const i = byName.get(name.toLowerCase());
  if (i === undefined) throw new Error(`unknown concept "${name}"`);
  return i;
};
if (byName.size !== concepts.length) throw new Error('duplicate concept name');
problems.forEach((p) => (p.list = p.list.map(conceptIndex)));

// ---------- roadmaps ----------
const roadmaps = [];
for (const [n, raw] of (await readFile(new URL('../data/roadmaps.txt', import.meta.url), 'utf8')).split(/\r?\n/).entries()) {
  const line = raw.trim(), parts = (s) => s.split('|').map((x) => x.trim()), fail = (why) => { throw new Error(`data/roadmaps.txt line ${n + 1}: ${why}`); };
  const road = roadmaps.at(-1), stage = road?.stages.at(-1);
  if (line.startsWith('## ')) {
    const [name, text] = parts(line.slice(3));
    if (!text) fail('a path needs a name and a description');
    if (roadmaps.some((r) => r.slug === slug(name))) fail(`two paths are called "${name}"`);
    roadmaps.push({ name, slug: slug(name), text, stages: [] });
  } else if (line.startsWith('-- ')) {
    if (!road) fail('a stage needs a path above it');
    road.stages.push({ name: line.slice(3).trim(), steps: [] });
  } else if (line && !line.startsWith('#')) {
    if (!stage) fail('a step needs a stage above it');
    const known = (name) => { try { return conceptIndex(name); } catch (e) { return fail(e.message); } };
    let step;
    if (line.startsWith('+ ')) {
      const [name, text, see = ''] = parts(line.slice(2));
      if (!text) fail('a step of your own needs a name and an explanation');
      step = { key: `step:${slug(name)}`, name, text, see: see.split(';').map((s) => s.trim()).filter(Boolean).map(known) };
    } else step = known(line);
    const same = (s) => (s.key ?? s) === (step.key ?? step);
    if (road.stages.some((s) => s.steps.some(same))) fail(`"${line.split('|')[0].trim()}" is in this path twice`);
    stage.steps.push(step);
  }
}

// ---------- matcher: one pass over tokens, aliases bucketed by first word ----------
const tokens = (s) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const buckets = new Map();
concepts.forEach((c, i) => c.aliases.forEach((a) => {
  const exact = /[A-Z]/.test(a);
  const t = tokens(a);
  const key = t[0].toLowerCase();
  if (!buckets.has(key)) buckets.set(key, []);
  buckets.get(key).push({ i, exact, t });
}));
function match(text) {
  const raw = tokens(text), low = raw.map((t) => t.toLowerCase()), found = new Set();
  for (let p = 0; p < raw.length; p++) {
    const stem = low[p].endsWith('s') ? low[p].slice(0, -1) : null;
    for (const key of stem ? [low[p], stem] : [low[p]]) {
      for (const { i, exact, t } of buckets.get(key) || []) {
        if (found.has(i)) continue;
        const src = exact ? raw : low;
        if (t.every((w, k) => src[p + k] === w || (!exact && k === t.length - 1 && src[p + k] === w + 's'))) found.add(i);
      }
    }
  }
  return found;
}

// ---------- landmarks: checked to exist, with their true first date ----------
const LANDMARKS = `
A logical calculus of the ideas immanent in nervous activity | 1943-12 | Perceptron
Computing Machinery and Intelligence | 1950-10 | Artificial general intelligence
The perceptron: A probabilistic model for information storage and organization in the brain | 1958-11 | Perceptron
Learning representations by back-propagating errors | 1986-10 | Backpropagation
Multilayer feedforward networks are universal approximators | 1989-07 | Universal approximation
Support-vector networks | 1995-09 | Support vector machine
Long Short-Term Memory | 1997-11 | Long short-term memory
Gradient-based learning applied to document recognition | 1998-11 | Convolutional neural networks
Random Forests | 2001-10 | Random forest
Latent Dirichlet Allocation | 2003-01 | Topic models
A fast learning algorithm for deep belief nets | 2006-07 | Hopfield and Boltzmann machines
Visualizing Data using t-SNE | 2008-11 | t-SNE and UMAP
ImageNet: A large-scale hierarchical image database | 2009-06 | Datasets and benchmarks
ImageNet classification with deep convolutional neural networks | 2012-12 | Image classification
Efficient Estimation of Word Representations in Vector Space | 2013-01 | Word embeddings
Playing Atari with Deep Reinforcement Learning | 2013-12 | Deep Q-networks
Auto-Encoding Variational Bayes | 2013-12 | Variational autoencoders
Intriguing properties of neural networks | 2013-12 | Adversarial examples
Dropout: a simple way to prevent neural networks from overfitting | 2014-06 | Dropout
Generative Adversarial Nets | 2014-06 | Generative adversarial networks
Neural Machine Translation by Jointly Learning to Align and Translate | 2014-09 | Attention mechanism
Very Deep Convolutional Networks for Large-Scale Image Recognition | 2014-09 | Convolutional neural networks
Sequence to Sequence Learning with Neural Networks | 2014-09 | Encoder-decoder
Adam: A Method for Stochastic Optimization | 2014-12 | Adaptive optimizers
Batch Normalization: Accelerating Deep Network Training by Reducing Internal Covariate Shift | 2015-02 | Batch normalization
Human-level control through deep reinforcement learning | 2015-02 | Deep Q-networks
Distilling the Knowledge in a Neural Network | 2015-03 | Knowledge distillation
Deep Unsupervised Learning using Nonequilibrium Thermodynamics | 2015-03 | Diffusion models
U-Net: Convolutional Networks for Biomedical Image Segmentation | 2015-05 | U-Net
You Only Look Once: Unified, Real-Time Object Detection | 2015-06 | Object detection
Deep Residual Learning for Image Recognition | 2015-12 | Residual connections
Mastering the game of Go with deep neural networks and tree search | 2016-01 | Game playing
Communication-Efficient Learning of Deep Networks from Decentralized Data | 2016-02 | Federated learning
XGBoost: A Scalable Tree Boosting System | 2016-03 | Gradient boosting
Semi-Supervised Classification with Graph Convolutional Networks | 2016-09 | Graph convolutional networks
Model-Agnostic Meta-Learning for Fast Adaptation of Deep Networks | 2017-03 | Meta-learning
Attention Is All You Need | 2017-06 | Transformer
Proximal Policy Optimization Algorithms | 2017-07 | Proximal policy optimization
Deep contextualized word representations | 2018-02 | Word embeddings
The Lottery Ticket Hypothesis: Finding Sparse, Trainable Neural Networks | 2018-03 | Lottery ticket hypothesis
BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding | 2018-10 | BERT and masked pretraining
Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer | 2019-10 | Transfer learning
Scaling Laws for Neural Language Models | 2020-01 | Scaling laws
A Simple Framework for Contrastive Learning of Visual Representations | 2020-02 | Contrastive learning
NeRF: Representing Scenes as Neural Radiance Fields for View Synthesis | 2020-03 | Neural radiance fields
Language Models are Few-Shot Learners | 2020-05 | In-context learning
Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks | 2020-05 | Retrieval-augmented generation
Denoising Diffusion Probabilistic Models | 2020-06 | Diffusion models
An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale | 2020-10 | Vision transformer
Learning Transferable Visual Models From Natural Language Supervision | 2021-03 | Vision-language models
LoRA: Low-Rank Adaptation of Large Language Models | 2021-06 | LoRA and adapters
Highly accurate protein structure prediction with AlphaFold | 2021-07 | Protein structure prediction
High-Resolution Image Synthesis with Latent Diffusion Models | 2021-12 | Text-to-image generation
Chain-of-Thought Prompting Elicits Reasoning in Large Language Models | 2022-01 | Chain-of-thought reasoning
Training language models to follow instructions with human feedback | 2022-03 | RLHF
Training Compute-Optimal Large Language Models | 2022-03 | Scaling laws
ReAct: Synergizing Reasoning and Acting in Language Models | 2022-10 | LLM agents
LLaMA: Open and Efficient Foundation Language Models | 2023-02 | Large language models
Segment Anything | 2023-04 | Foundation models
Visual Instruction Tuning | 2023-04 | Multimodal large language models
Direct Preference Optimization: Your Language Model is Secretly a Reward Model | 2023-05 | RLHF
Mamba: Linear-Time Sequence Modeling with Selective State Spaces | 2023-12 | State space models
DeepSeek-R1 incentivizes reasoning in LLMs through reinforcement learning | 2025-01 | Chain-of-thought reasoning
`.trim().split('\n').map((l) => { const [title, date, c] = l.split('|').map((s) => s.trim()); return { title, date, c: conceptIndex(c) }; });

// ---------- papers ----------
const norm = (s) => tokens(s.replace(/<[^>]+>/g, '').toLowerCase()).join(' ');
const DROP = /^(paratext|erratum|retraction|editorial|letter|peer-review|grant|dataset|supplementary-materials|other)$/;
const papers = new Map();
const put = (p) => {
  const key = norm(p.title), old = papers.get(key);
  if (!old) return papers.set(key, p);
  old.arxiv ||= p.arxiv;
  if (p.arxiv) old.url = p.url;
  if (p.date < old.date) old.date = p.date;
  if (!old.abstract) old.abstract = p.abstract;
  if (!old.orgs.length) old.orgs = p.orgs;
  old.cites = Math.max(old.cites, p.cites);
};
for (const f of await readdir(CACHE)) {
  if (/^\d{4}(-\d{4})?_\d+\.json$/.test(f)) for (const p of JSON.parse(await readFile(new URL(f, CACHE)))) if (!DROP.test(p.type) && !/^(proceedings of|table of contents|front matter)/i.test(p.title)) put(p);
}

// Landmarks filed under another subject are looked up once by title.
const extraFile = new URL('landmarks.json', CACHE);
const extra = JSON.parse(await readFile(extraFile, 'utf8').catch(() => '{}'));
for (const l of LANDMARKS) {
  const key = norm(l.title);
  if (!papers.has(key) && !(l.title in extra)) {
    const q = encodeURIComponent(l.title.replace(/[,:|]/g, ' '));
    const r = await get(`filter=title.search:${q}&sort=cited_by_count:desc&per-page=10`);
    extra[l.title] = r.results.filter((w) => w.title && norm(w.title) === key).map(reduce);
    await writeFile(extraFile, JSON.stringify(extra));
  }
  (extra[l.title] || []).forEach(put);
  const p = papers.get(key);
  if (!p) { console.warn('MISSING landmark:', l.title); continue; }
  p.landmark = true; p.date = l.date; p.pin = l.c;
}

const all = [...papers.values()].map((p) => {
  if (!p.landmark) {
    if (p.arxiv) {
      const ym = `20${p.arxiv.slice(0, 2)}-${p.arxiv.slice(2, 4)}`;
      p.date = ym < p.date.slice(0, 7) || p.date.endsWith('-01-01') ? ym : p.date.slice(0, 7);
    } else p.date = p.date.endsWith('-01-01') ? p.date.slice(0, 4) : p.date.slice(0, 7); // Jan 1 = month unknown
  }
  p.inTitle = match(p.title);
  p.found = new Set([...p.inTitle, ...match(p.abstract)]);
  if (p.pin !== undefined) p.found.add(p.pin);
  return p;
}).filter((p) => p.found.size && p.date <= '2026-12');

const df = concepts.map(() => 0);
all.forEach((p) => p.found.forEach((i) => df[i]++));
for (const p of all) {
  const score = (i) => (p.inTitle.has(i) ? 4 : 1) * Math.log(all.length / df[i]);
  p.c = [...p.found].sort((a, b) => score(b) - score(a)).slice(0, 6);
  if (p.pin !== undefined) p.c = [p.pin, ...p.c.filter((i) => i !== p.pin)].slice(0, 6);
}

// Keep the most cited of each year, plus enough for every concept to have something to read.
all.sort((a, b) => b.cites - a.cites);
const perYear = {}, perConcept = {};
const kept = all.filter((p) => {
  const y = +p.date.slice(0, 4);
  perYear[y] = (perYear[y] || 0) + 1;
  perConcept[p.c[0]] = (perConcept[p.c[0]] || 0) + 1;
  return p.landmark || perYear[y] <= (y >= 2012 ? 800 : 240) || perConcept[p.c[0]] <= 15;
});

// ---------- labs ----------
const MERGE = { Meta: 'Meta AI', Facebook: 'Meta AI' };
const orgName = (o) => { const n = o.replace(/\s*\([^)]*\)$/, '').trim(); return MERGE[n] || n; };
const orgCount = new Map();
for (const p of kept) {
  p.labs = [...new Set(p.orgs.map(orgName))];
  p.labs.forEach((o) => orgCount.set(o, (orgCount.get(o) || 0) + 1));
}
const labs = [...orgCount].filter(([n]) => /^[A-Za-zÀ-ž]/.test(n)).sort((a, b) => b[1] - a[1]).slice(0, 420).map(([name]) => ({ name, slug: slug(name) }));
const labIndex = new Map(labs.map((l, i) => [l.name, i]));

// ---------- output ----------
const fams = concepts.map((c) => c.f);
const links = new Map();
for (const p of kept) {
  const fs = [...new Set(p.c.slice(0, 4).map((i) => fams[i]))].sort((a, b) => a - b);
  for (let a = 0; a < fs.length; a++) for (let b = a + 1; b < fs.length; b++) links.set(`${fs[a]},${fs[b]}`, (links.get(`${fs[a]},${fs[b]}`) || 0) + 1);
}
const near = concepts.map(() => new Map());
for (const p of kept) for (const a of p.c) for (const b of p.c) if (a !== b) near[a].set(b, (near[a].get(b) || 0) + 1);

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const clean = (t) => t.replace(/<[^>]+>/g, '').replace(/&(\w+);/g, (m, e) => ENTITY[e] ?? m).replace(/\s+/g, ' ').trim();
const rows = kept.map((p) => [
  clean(p.title),
  p.authors[0] ? p.authors[0] + (p.nAuthors > 1 ? ' et al.' : '') : '',
  p.date, p.cites,
  p.arxiv ? `a:${p.arxiv}` : p.url.replace('https://doi.org/', 'd:'),
  p.c, p.labs.map((o) => labIndex.get(o)).filter((i) => i !== undefined),
  p.landmark ? 1 : 0, p.id,
]);
const map = {
  built: new Date().toISOString().slice(0, 10),
  families,
  concepts: concepts.map((c, i) => ({
    name: c.name, slug: c.slug, text: c.text, f: c.f,
    near: [...near[i]].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([j]) => j),
  })),
  problems, roadmaps, labs,
  links: [...links].map(([k, n]) => [...k.split(',').map(Number), n]),
};
await mkdir(OUT, { recursive: true });
await writeFile(new URL('map.json', OUT), JSON.stringify(map));
await writeFile(new URL('papers.json', OUT), JSON.stringify(rows));

const count = concepts.map(() => 0);
rows.forEach((r) => count[r[5][0]]++);
console.log(`${papers.size} unique, ${all.length} matched, ${rows.length} kept, ${labs.length} labs, ${concepts.length} concepts, ${families.length} families`);
console.log('roadmaps', roadmaps.map((r) => `${r.name}:${r.stages.reduce((s, g) => s + g.steps.length, 0)}`).join(', '));
console.log('landmarks', rows.filter((r) => r[7]).length, 'of', LANDMARKS.length);
console.log('families', families.map((f, i) => `${f.code}:${rows.filter((r) => fams[r[5][0]] === i).length}`).join(' '));
console.log('thin (<8):', concepts.map((c, i) => [c.name, count[i]]).filter(([, n]) => n < 8).map((x) => x.join(':')).join(', '));
console.log('top concepts:', concepts.map((c, i) => [c.name, count[i]]).sort((a, b) => b[1] - a[1]).slice(0, 14).map((x) => x.join(':')).join(', '));
console.log('labs:', labs.slice(0, 20).map((l) => l.name).join(', '));
