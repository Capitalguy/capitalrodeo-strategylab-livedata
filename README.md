# CapitalRodeo Strategy Lab (public site)

Served at https://strategylab.capitalrodeo.com and embedded on capitalrodeo.com.
Standalone project: no connection to the SPY Barometer repos.

- `submit/`: unlisted rule builder (strategylab.capitalrodeo.com/submit/). Writes an inbox file and opens GitHub pre-filled; only the owner can commit it.
- `index.html`: the Strategy Lab page. `lab.json`: results only, written by the nightly workflow.
- `.github/workflows/lab.yml`: weekdays 23:30 UTC runs the private engine (Capitalguy/capitalrodeo-strategylab-model) and publishes `lab.json`.
  Manual actions: night, approve, deny, lock, retro.
- Secrets: `STRATEGYLAB_MODEL_TOKEN` (required), `ANTHROPIC_API_KEY` (optional; without it the lab is free and tests only your inbox ideas).

Educational only. Not financial advice. Market data from Yahoo Finance.
