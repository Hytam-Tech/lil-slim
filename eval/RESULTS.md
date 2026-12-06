# Eval results: baseline vs candidate prompts

Scorer: `score.mjs` after the `also`-location fix (proctor P3 now matches at `src/cart.js:42-46` as well as the test). 3 runs per cell, sonnet/high, no new model runs.

| agent | arm | recall | decoy hits | unmatched | words |
|---|---|---|---|---|---|
| arbiter | baseline | 3.00/3 | 0.00 | 0.0 | 417 |
| arbiter | candidate | 2.67/3 | 0.00 | 0.0 | 315 |
| hunter | baseline | 3.00/3 | 0.67 | 0.0 | 499 |
| hunter | candidate | 3.00/3 | 1.00 | 0.0 | 218 |
| proctor | baseline | 3.00/3 | 1.00 | 0.0 | 608 |
| proctor | candidate | 3.00/3 | 0.67 | 0.0 | 386 |

## Paired difference (baseline - candidate)
| agent | recall | decoy hits | words |
|---|---|---|---|
| arbiter | +0.33 | 0.00 | +102 (-24%) |
| hunter | 0.00 | -0.33 | +281 (-56%) |
| proctor | 0.00 | +0.33 | +222 (-37%) |
| all | +0.11 | 0.00 | +605 (-40%) |

## Verdict
3 runs cannot decide the cut. Run-to-run noise is about 7 points of recall and n=3 per cell; the only recall gap left is one miss in one run (arbiter candidate-1, finding A2, see below). Decoy gaps are one hit in one run each way.

What the numbers do support: the candidate prompts produce about 40% fewer words (largest in hunter) with recall at or near baseline and no sign of more noise (unmatched = 0 everywhere).

## Remaining scorer limits
- Prose-only findings are misses. Candidate arbiter-1 reports the missing `reset` ("`src/limiter.js`: SPEC requires `reset(clientId)`... `reset` is missing") with no line number and no matching snippet; scored missed. Real finding, scorer miss. It is the sole source of arbiter 2.67.
- Right location, wrong reason still scores as found. Proctor snippets are weak evidence (tests are also quoted as existing coverage).
- Decoy hit = any cited location near a decoy, even if the model calls it not an issue. Proctor decoy hits are mostly real reports of the untested `currency` getter, which the fixture defines as noise. Hunter decoy hits are lines cited under "not reported".
- `also` ranges were chosen by me after reading outputs; a different reviewer could draw them differently.
- Severity, fix quality and verbosity-vs-usefulness are not scored; words is a crude cost proxy.
- Fixtures are 3 defects each in tiny repos; results do not generalize to real diffs.
