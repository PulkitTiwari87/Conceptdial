# Conceptdial

A zoomable map of AI and machine learning: 302 concepts in 21 fields, linked to about 17,900 of the most cited papers.

## Run it

    npm start

Then open http://localhost:4173. There is nothing to install: no dependencies and no build step.
Live at https://conceptdial.pages.dev, hosted on Cloudflare Pages. To update it, open the `conceptdial` project there, choose "Create deployment" and drop in the `site/` folder. Pushing to GitHub does not update it. Any other static host works too. The privacy page (`privacy` in `site/js/pages.js`) names Cloudflare as the host, so change it if you use another.

## Change it

| To change | Edit |
|---|---|
| Colors | the theme blocks at the top of `site/style.css` (the map reads them too) |
| The list of themes | `THEMES` in `site/js/main.js`, plus a block in `site/style.css` |
| Concepts, explanations, fields, problems | `data/concepts.txt` (format is described at the top) |
| Roadmaps | `data/roadmaps.txt` (format is described at the top) |
| Landmark papers | `LANDMARKS` in `scripts/build-data.mjs` |
| The map | `site/js/dial.js` |
| Panel, search, routing | `site/js/main.js` |
| Reading pages | `site/js/pages.js` |

After editing concepts, roadmaps or landmarks, run `node scripts/build-data.mjs` (a few seconds).

Learning progress and the reading list live in each visitor's browser (`localStorage`). The Roadmaps page can save them to a file and load them back.

## Refresh the papers

Delete `.cache/` and run `npm run data`. It uses about 250 of OpenAlex's 1,000 free daily requests, and needs no key.

## How papers are matched

A paper belongs to a concept when its title or abstract contains one of the concept's aliases. Title matches count more, and rarer concepts win over common ones. The best match decides where its dot sits. This is word matching, so some papers are filed imperfectly.

Data: [OpenAlex](https://openalex.org) (CC0). Abstracts are used for matching and are not stored in `site/`. A paper's page loads its authors and references live from OpenAlex, which allows single lookups for free, and shows the PDF itself straight from arXiv when the paper is there (about 44%). No PDFs are copied.
