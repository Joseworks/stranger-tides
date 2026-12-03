# TICON-4 validation — December 2, 2026

## Scientific engine

User approved the free pyTMD engine and its dependencies. The pinned installed engine is pyTMD 3.1.0.
Seven Python tests pass: import integrity/exclusions, all 50 supplied terms at four coast locations,
invalid/bounded work, real offline CLI, and two independent NOAA curves. The subprocess test also
attempts an actual socket connection and requires the explicit network-prohibition error.

Benchmark source: official NOAA `predictions`, metric, UTC, MSL, December 1–7, 2026, at 15-minute
intervals (672 samples per station). Fixture contains full source URLs and source TICON records.
Each curve is demeaned independently because TICON does not provide the mean offset needed for
datum conversion. This tests shape and phase; it does not establish absolute chart-datum heights.

| Station | RMS difference | Maximum difference | Correlation |
| --- | --- | --- | --- |
| San Francisco, 9414290 | 0.02397 m | 0.07382 m | 0.99895 |
| The Battery, 8518750 | 0.03767 m | 0.08067 m | 0.99691 |

Limits were declared before running: RMS <= 0.12 m, maximum <= 0.30 m, correlation >= .98.
These benchmarks are not a claim of worldwide accuracy. Other locations may be less accurate,
especially older/river records. No storm/surge response or live observation is inferred.

Maximum hourly window: 8,760 points in 3.16 seconds, maximum resident memory 142,618,624 bytes
on this local Mac. Heroku latency/memory remain unmeasured. The worker budget is 12 seconds and
one calculation per Rails process. Actual Rails/Python report/history bridge passes with full source
catalog: Newlyn 193 past + 673 future points, 27 approximate events and 24 hourly historical points.

Evidence: `../ticon-python-tests.log`, `../ticon-scientific.log`, `../ticon-max-resource.log`,
`../ticon-max-output.json`, `../ticon-bridge.log`.

## Application checks

187 Rails examples pass, including feature gate, provider routing, bounds, source attribution,
zero/negative values, metre/foot conversion and explicit unavailable-engine responses.
48 focused desktop/mobile Chromium renderer/layout checks and two 320/1280px preview checks pass.
Those browser tests use explicitly synthetic chart values. Actual scientific output is verified
separately above. Full local browser regressions: 250 passed; two Great Lakes assertions initially
matched both a lake explanation and a hidden TICON note. Scoping those assertions to the station
summary preserves the original checks; both desktop/mobile reruns pass (252 checks covered).
Evidence: `../ticon-full-browser.log`, `../ticon-great-lakes-rerun.log`.
The initial remote workflow failed before creating jobs because an unquoted command contained
YAML's colon-space delimiter. The command is now quoted and all workflow run fields parse as strings.
Corrected head `62053c62` passed all Linux jobs, including 504 browser checks in 8.6 minutes
(Actions run `47033783897`). A subsequent real-browser inspection found an empty extra legend
series in TICON historical charts. The TICON-only series/label correction has 18 passing local
TICON browser checks and independent review; latest-head CI must finish before readiness is claimed.

RuboCop: 102 files, no offenses. Brakeman: zero errors/warnings. PyPI published vulnerability metadata
for all 18 exact pinned Python versions contains no reported advisories as checked on this date;
this is not a guarantee against unknown vulnerabilities. Receipt: `../../outputs/ticon-python-security.json`.

Independent code review found no functional/security blocker. One minor test-coverage finding
(network rejection was claimed but not exercised) was fixed with an actual isolated socket attempt.
Local Firefox/WebKit and physical devices remain untested; Linux CI covers the browser matrix.

## Local execution

Use Python 3.12 and a local database. Do not copy production credentials into a shared file.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 .venv/bin/python -m unittest discover -s script/ticon
TICON_PYTHON="$PWD/.venv/bin/python" STRANGER_TIDES_TICON_ENABLED=1 bin/rails server
```

Open `http://127.0.0.1:3000/?network=ticon&station=ticon-c97784dbcf1c17ff&units=metric`.
A separately restricted development Google Maps key is needed for local map tiles; list/charts
remain usable through the existing map-failure fallback. Select the global calculated network
under Filters. Staging needs the official Python buildpack before Ruby and an explicit TICON flag.
No app buildpack, deployed flag, database or paid resource has been changed by this feature.

## Hosted runtime verification

The first staging Eco runner exposed a Heroku-specific startup requirement: the isolated worker
could not load `libpython3.12.so.1.0` without the buildpack's `LD_LIBRARY_PATH`. A staging diagnostic
confirmed startup succeeds when only that runtime path joins the existing PATH/BLAS allowlist.
`unsetenv_others`, isolated Python mode and the socket prohibition remain enabled. An actual
executable subprocess regression confirms runtime-path forwarding and exclusion of an application
secret. Full Rails suite now188examples passes; no secret/configuration values are logged.
Evidence: `../ticon-staging-diagnostic.log`, `../ticon-staging-diagnostic-fixed.log`,
`../ticon-heroku-runtime-rails.log`, `../ticon-heroku-runtime-lint.log`.
The TICON feature stays disabled on staging until full real report/history calculations pass.
