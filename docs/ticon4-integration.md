# TICON-4 calculated-tide feature

Branch: `codex/ticon4-predictions`, based on deployed main `b6196341`.
Feature gate: `STRANGER_TIDES_TICON_ENABLED=1`. Default is off.
No database migration, upstream paid API, account, new map key or catalog mutation is required.

## Data and prediction method

See `data/ticon/README.md` for the immutable source checksum, import policy and CC BY attribution.
The source is a historical harmonic database, not an active sensor inventory. Prediction locations
have only `tidepredictions`, never `waterlevels`, and use stable `ticon-...` IDs. Distinct source
records can share one gauge; the existing overlap picker preserves source selection.

The intended engine is the method demonstrated by pyTMD for this exact dataset:
https://pytmd.readthedocs.io/en/latest/notebooks/Plot-TICON-Stations.html
It explicitly maps third-degree `3L2` and `3N2` to prime notation and parses other aliases.
Use its GOT astronomical arguments and nodal corrections with Greenwich phase lags and centimetre
to metre conversion. We evaluate the 50 supplied harmonics, without inferred extra constituents.
No original mean/datum offset or observed-minus-predicted residual is invented. The source datum
text remains provenance, not an output height reference. High/low events are extrema sampled on
the fifteen-minute prediction grid; they are approximate, not agency-published events.

PyFES and UTide were evaluated first but do not accept the complete source constituent vocabulary.
Those candidates must not be used to silently discard source harmonics. The user approved pyTMD and its free dependencies. All 50 supplied constituents are evaluated.
Independent seven-day NOAA curves (672 samples each), after removing the unknown constant mean
offset, yield RMS differences of 0.024 m at San Francisco and 0.038 m at The Battery; maximum
differences are 0.074 m and 0.081 m. Correlations exceed .996. These are two benchmark curves,
not worldwide accuracy certification or datum conversion. Evidence: `../ticon-scientific.log`.

## Interface and operational bounds

Select “Global calculated tides — TICON-4” under Filters. That selection switches to the existing
prediction-location layer. Teal diamond/wave markers distinguish calculations from orange reporting
locations and purple extra-sensor markers. The primary chart opens directly; past/future selection
updates charts in place. No weather, flood, photo or measured-residual affordance is fabricated.
A visible explanation and current-value label distinguish calculations from live readings.

Fixed-date calculations support 31 days at fifteen-minute resolution or 365 days hourly.
CSV carries source name/DOI/licence/attribution, preserves numeric negatives and retains existing
spreadsheet formula-prefix protection. English, Spanish, French and German labels are included.
Station local time is unavailable without a verified timezone; use UTC or viewer-local time.

The worker is a local Python process with an allowlisted script path, JSON stdin, a 12-second
limit, bounded output and at most 9,000 timestamps. It does not inherit application secrets.
Calculation concurrency is one worker per Rails process; the browser serializes TICON requests.
Results are cached. Python socket connections are prohibited in the worker; temporal tables must
be available locally. Failures return a generic retryable message and retain existing charts.

## Validation and rollout

Importer tests validate completeness, coordinate/phase normalization and exclusion rules. Rails
request tests cover source identity, feature gate, zero/negative values, window bounds and failures.
Offline browser tests use explicitly synthetic renderer fixtures; they do not validate astronomy.
The independent scientific check must use the real worker and official NOAA curves before rollout.

For Heroku, prepare a Python buildpack before the existing Ruby buildpack, install pinned runtime
requirements and verify memory/latency on staging before enabling the feature. No buildpack or
feature flag on a deployed app has been changed by this branch. Production remains unchanged.
