# `notebooks/`

Empty by default. Lives here for engagements that need Python notebooks alongside the app — for example, a notebook running on Domo Automation that produces a synthesis dataset the app reads.

## What goes here

- `.ipynb` files run on Domo Automation
- `.py` modules the notebooks import (helpers, transforms)
- A `pyproject.toml` if the notebook surface grows past one file

## What does NOT go here

- TypeScript / app source — that's in `src/`
- Customer-confidential data — that's in `context/raw/` (gitignored)
- A pure-Python engagement with no app at all — clone the [`revradar-notebooks`](../../internal/rev-radar-notebooks/) shape directly; this scaffold is the wrong starting point.

## Excluded from `domo app publish`

`public/manifest.json`'s `ignore` array excludes `notebooks/**/*`, so anything in this folder stays out of the deployed app bundle. Notebooks ship to Domo Automation through a separate path (the Automation UI or the Domo Python SDK), not through `domo app publish`.
