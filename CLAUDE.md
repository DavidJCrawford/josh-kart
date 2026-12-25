# Flagstaff Racers

Third-person three.js time-trial racer round Maia Place, Borman Road and the school in Flagstaff, Hamilton. Same engine as Innovation Kart. Read `spec/README.md` for what we're building and `kb/index.md` (an Open Knowledge Format v0.3 bundle) for facts and decisions.

## Rules
- **Mind the privacy.** The game and repo are public by the owner's choice (see `kb/decisions/adr-006-public-link.md`). Never add a surname, house number, address or photo to the game, the docs or the share picture.
- Keep `spec/` current: update it in the same change as any behaviour, tuning or look change. Tick `spec/roadmap.md`.
- New facts/research/decisions go in `kb/` as OKF concepts (frontmatter with `type`; standard markdown links, not wikilinks; add to the directory index and `kb/log.md`).
- Never commit satellite or Street View images (`reference/` is ignored). No real logos: shop names are jokes. No real people.
- Main target is an M-series MacBook at 60 fps on a Retina screen; phones and tablets use the `mid` detail level.
- Camera is locked to the third-person chase view. Drive on the left. Three original karts (see `kb/decisions/adr-008-three-karts.md`).
- `npm run dev`, `npm run build` (type-checks first). `npm run build-map` regenerates the map data (needs Python with numpy, scipy, shapely, pillow).
- Test without a visible browser using `?test`: `startRace(); setAutopilot(true); ff(90)` runs a full race synchronously; `frame(n)` renders n frames; `view(x, z, heading)` puts a camera anywhere to compare with Street View.
