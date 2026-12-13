# Cocktail collection

Handwritten index cards, magazine pages, a book page, and a web recipe, transcribed to JSON and turned into a searchable, explorable collection.

## Layout

| Folder | What's in it |
|---|---|
| `data/` | The transcription batches (`recipes_batch_01.json` ... `09`). Edit these to fix a recipe. |
| `docs/` | Generated: `recipes.json`, `ingredients.json`, `sources.json`. GitHub Pages serves this folder. |
| `notebooks/` | `cocktail_cards_pipeline.ipynb` merges, cleans, tags, and exports. |
| `review_flags.csv` | Generated: recipes still flagged for a check against the original. |

The site does not use the original photos, so they are not part of this repo. Each recipe in `data/` keeps its original file name in `source_image`, which is how you find the photo in your own library when a recipe is flagged.

## Workflow

1. Work through `review_flags.csv`: fix the matching recipe in `data/` (then set `needs_review` to `false` and clear `review_notes`).
2. Run the notebook top to bottom. It rewrites `docs/` and `review_flags.csv`.
3. Commit and push. GitHub Pages (Settings > Pages > Deploy from branch > `/docs`) serves the site.

To add recipes later, drop a new `recipes_batch_NN.json` into `data/` using the same fields. If it introduces an ingredient the notebook has not seen, the categories cell stops and names it so you can add it.

## Setup

```
pip install -r requirements.txt
jupyter lab
```

Open `notebooks/cocktail_cards_pipeline.ipynb`.

## Notes

- Cards use a few house terms: "monk juice" means chartreuse, "ds" is a dash, "bs" is a barspoon.
- Magazine, book, and web recipes carry a `source` (creator, bar, city). Their method and prep notes are condensed paraphrases, not the original text.
- Ingredients marked `homemade` are house-made infusions, syrups, and the like; `preps` on each recipe summarizes how they are made.
- Recipes with a null title (`untitled-...`) are ones whose name was not visible in the photo.

## The phone site

`docs/` is a static site (no build step, no dependencies, no card photos). It reads
`recipes.json`, `ingredients.json` and `sources.json` in the same folder.

Views: search and filters (base spirit, style, glass, method, source, no alcohol,
skip house-made prep, only what I can make), recipe pages with similar drinks,
a "My bar" checklist with *can make* and *one away / buy next*, and browse by bar
or creator. Your bar is saved in the browser (localStorage) on that device only.
The site works offline after the first visit and can be added to the home screen.

### Publish on GitHub Pages
1. Create a repo and push this folder.
2. Settings > Pages > Source: *Deploy from a branch*, branch `main`, folder `/docs`.
3. Open `https://<you>.github.io/<repo>/` on your phone, then Share > Add to Home Screen.

### Preview locally
    cd docs && python -m http.server 8000      # then open http://localhost:8000

### Updating recipes
Edit `data/recipes_batch_*.json`, rerun the notebook (it rewrites `docs/*.json`), commit, push.
If the phone shows old data, bump `CACHE` in `docs/sw.js` (e.g. `cocktails-v2`).

Three recipes carry `"title_invented": true` (Late Shift, Crescent Stir, Providence Dusk):
the originals had no readable name. Rename by editing the title (and id) in the batch file.

### Launch pages and design rules
`docs/` includes `terms.html`, `privacy.html`, `robots.txt`, and favicon files (`icon.svg`, `icon-32.png`, `favicon.ico`, plus home-screen icons).
Design: neo-Swiss (Helvetica stack, flush-left type, hairline rules, square corners, one red accent, no gradients, no emoji icons, no third-party scripts).
Note: crawlers only read `robots.txt` at the root of a domain. On a project site (`user.github.io/repo/`) it is served one level down, so it is
documentation of intent; the `robots` meta tag in each page is what search engines actually honour. A custom domain would make `robots.txt` effective.
