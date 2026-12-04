# TICON-4 release review — December 3, 2026

## Security findings

The authenticated PR #66 review inventory on `f07d151b` contained no review submissions,
review requests or inline threads. Dependabot reported no open alerts. GitHub code scanning
returned “no analysis found”; this is not a clean CodeQL result. CI runs Brakeman and
bundler-audit instead. Refresh this inventory on the final head immediately before merging.

Historical Google API-key alerts #1 and #2 remain open with unknown validity and no severity
assigned by GitHub. Their potential impact is unauthorized API charges. The prior owner-approved
mitigation records one expired key and one key restricted to Maps JavaScript and approved HTTPS
Heroku origins. They are absent from current tracked code, and production uses a different
restricted key. See `docs/release-security-2026-12-02.md` and the earlier release evidence.
No new key inspection, permission change or alert dismissal is part of this release.

Rack 3.2.9 fixes high-severity GHSA-58mf-c3jj-277p (unauthenticated multipart CPU exhaustion).
The December 3 official PyPI version metadata check for all 18 pinned Python packages reported
no published advisories. This does not establish absence of unknown vulnerabilities.

## Runtime finding and correction

A warm Puma replica on staging's existing 512 MB Eco tier exposed an important memory risk
before production deployment. Five simultaneous distinct maximum-length TICON histories peaked
at 619,028,480 bytes of sampled process-family RSS. The worker mutex correctly returned one
successful result and four retryable busy responses, but that did not protect catalogue loading.

The catalogue used the general Rails cache, deserializing its complete harmonic dataset into
separate request objects before worker admission. The bundled catalogue now loads under one
process mutex into a shared, deeply frozen JSON object. Custom snapshot paths remain isolated;
public catalogue responses still omit harmonics. A concurrent regression verifies shared identity
and that nested harmonic arrays cannot be changed by another request.

Repeat the same-size warm-server probe on the corrected slug before production enablement.
Record actual Puma worker/thread count, baseline/peak/after memory, cgroup usage where available,
five distinct cache keys, retry behavior and an ordinary NOAA request during the burst.
Production must remain unchanged until the current-head review and required checks pass.

## Release boundaries

No migration, station inventory write, paid add-on or credential change is required. Production
needs Python before Ruby in its buildpacks. Verify effective Puma concurrency after that change,
then verify the deployed runtime before enabling only `STRANGER_TIDES_TICON_ENABLED`.
Preserve all unrelated settings and record a rollback baseline. Physical-device acceptance,
worldwide prediction accuracy and production load capacity are not certified by these checks.

## Copilot findings assessed before merge

The review on815d2cd8 reported two medium correctness issues. Both were confirmed and treated
as blockers. Explicit water-level filters on NOAA/UK now remain serialized in shared URLs,
preserving the choice after reload and a subsequent switch to All networks. Desktop/phone
regressions cover both networks. TICON history end times now round down to the selected UTC
sampling interval, so requests in the same interval share a prediction cache key. Hourly and
fifteen-minute request regressions cover seconds-apart calls. No worker limits or offline
protections were relaxed. Fresh final-head reviews and CI remain required.
