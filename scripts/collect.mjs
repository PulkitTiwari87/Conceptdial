// Downloads the most-cited AI / ML papers per year from OpenAlex (CC0) into .cache/.
// Each page is cached, so a rerun only fetches what is missing. One page = 1 of ~1000 free daily credits.
import { mkdir, writeFile, access } from 'node:fs/promises';

const CACHE = new URL('../.cache/', import.meta.url);

const SELECT = 'id,doi,title,type,publication_date,publication_year,cited_by_count,authorships,primary_topic,primary_location,locations,abstract_inverted_index';
const FIELD = 'primary_topic.subfield.id:1702|1707'; // Artificial Intelligence, Computer Vision & Pattern Recognition

const abstractText = (inv) => {
  if (!inv) return '';
  const words = [];
  for (const [w, at] of Object.entries(inv)) for (const i of at) words[i] = w;
  return words.join(' ');
};

export function reduce(w) {
  const urls = [w.primary_location, ...(w.locations || [])].map((l) => l?.landing_page_url).filter(Boolean);
  const arxiv = urls.map((u) => u.match(/arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5})/)?.[1]).find(Boolean) || '';
  return {
    id: w.id.split('/').pop(),
    title: w.title,
    type: w.type,
    date: w.publication_date,
    cites: w.cited_by_count,
    url: arxiv ? `https://arxiv.org/abs/${arxiv}` : w.doi || urls[0] || w.id,
    arxiv,
    topic: w.primary_topic?.display_name || '',
    venue: w.primary_location?.source?.display_name || '',
    authors: (w.authorships || []).slice(0, 3).map((a) => a.author?.display_name).filter(Boolean),
    nAuthors: (w.authorships || []).length,
    orgs: [...new Set((w.authorships || []).flatMap((a) => (a.institutions || []).map((i) => i.display_name)))].slice(0, 12),
    abstract: abstractText(w.abstract_inverted_index),
  };
}

export async function get(query) {
  const url = `https://api.openalex.org/works?${query}&select=${SELECT}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
    if (res?.ok) return res.json();
    if (res && res.status !== 429 && res.status < 500) throw new Error(`${res.status} ${await res.text()}`);
    await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
  }
  throw new Error(`gave up on ${url}`);
}

if (process.argv[1]?.endsWith('collect.mjs')) {
  await mkdir(CACHE, { recursive: true });
  const jobs = [];
  const add = (years, pages) => { for (let p = 1; p <= pages; p++) jobs.push({ years, p }); };
  add('1940-1979', 1);
  add('1980-1989', 2);
  for (let y = 1990; y <= 2011; y++) add(String(y), 3);
  for (let y = 2012; y <= 2026; y++) add(String(y), 12);
  let done = 0;
  const work = async () => {
    for (let job; (job = jobs.shift()); ) {
      const file = new URL(`${job.years}_${job.p}.json`, CACHE);
      if (await access(file).then(() => true, () => false)) continue;
      const data = await get(`filter=${FIELD},publication_year:${job.years}&sort=cited_by_count:desc&per-page=200&page=${job.p}`);
      await writeFile(file, JSON.stringify(data.results.filter((w) => w.title).map(reduce)));
      done++;
    }
  };
  await Promise.all(Array.from({ length: 5 }, work));
  console.log(`fetched ${done} pages`);
}
