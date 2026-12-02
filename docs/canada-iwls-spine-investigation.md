# Canadian water-level services: IWLS and SPINE

Feature branch `codex/canada-iwls-spine`. Research began November 25, 2026; the IWLS preview was implemented December 1, 2026. Canadian integration remains behind `STRANGER_TIDES_CANADA_ENABLED=1`; the default is off. No API key, paid subscription, additional database or add-on is required.

## Confirmed application purpose — December 1, 2026

The owner confirmed that Stranger Tides will always remain a free, noncommercial demonstration. The interface now states that purpose explicitly in its footer, in every supported language. This resolves the previously unanswered intended-use question; it does not replace CHS’s required attribution and non-endorsement notice when Canadian data are displayed.

## Original recommendation

Start implementation with IWLS station discovery and available water-level observations/predictions. Add per-station forecasts and extra measurements through capability discovery. Treat SPINE as a separate St.Lawrence model layer, not a national station inventory. The map, station search, radial selection, current/history panels and time/unit controls can be reused, but provider identifiers, datums, quality codes, request budgets and attribution must remain distinct.

## Official sources

- [CHS service descriptions and request restrictions](https://tides.gc.ca/en/web-services-offered-canadian-hydrographic-service)
- [CHS data licence](https://tides.gc.ca/en/licence-agreement)
- [IWLS Swagger](https://api-iwls.dfo-mpo.gc.ca/swagger-ui/index.html?configUrl=/v3/api-docs/swagger-config)
- [SPINE Swagger](https://api-spine.dfo-mpo.gc.ca/swagger-ui/index.html)

## IWLS: countrywide station products

CHS describes IWLS as free under its licence. Available products include water-level observations, predictions and forecasts; station metadata/data holdings, benchmarks, height types and datum conversions; tide tables, statistics and photos. Certain sites also supply current speed/direction, temperature, salinity or dynamic bridge clearance. Availability must be discovered per station/series, not assumed from its presence on the map.

The official description lists nine endpoint families: station statistics, height types, tide tables, station metadata, data, stations, time-series definitions, benchmarks and phenomena. These map naturally onto station details, planning/history charts and the extra-product highlighting already present in Stranger Tides.

Published limits are3requests/second and30requests/minute per clientIP. Individual requests may span one week of1-minute data, three weeks of3-minute data, or one month for lower resolutions. A shared Heroku outboundIP can represent many users, so per-browser throttling alone is insufficient. Use a server-wide request budget, shared cache, bounded windows, cancellation and429 backoff. Avoid issuing every product request when opening each station; load additional products on demand and batch compatible queries.

Retain each sample's `qcFlagCode`:1means good,2means not evaluated/unknown,3means suspect. Never map2to verified or silently chart3as good. Preserve missing/flagged gaps, source timestamps and datum identity. Chart observed-minus-predicted only when series timestamps, units and vertical references are compatible; do not reuse NOAA MLLW or UK ODN assumptions for Canada.

## SPINE: a regional interpolated forecast

SPINE supplies interpolated forecasts for the St.Lawrence navigation-channel region between Montreal and Saint-Joseph-de-la-Rive. It is not a collection of additional coastal observation stations. Its documented30-day horizon combines approximately two days of hydrodynamic forecasts with28days of nonstationary prediction, adjusted using nearby observations.

Documented GET routes:

| Route | Inputs | Useful application behavior |
| --- | --- | --- |
| `/rest/v1/waterLevel` | Decimal latitude/longitude and UTC ISO8601 time; repeated coordinate/time triples supported | A clearly labelled forecast-at-location tool; batched chart samples after checking limits |
| `/rest/v1/boundarySpatial` | None | Show the supported model region rather than extrapolating globally |
| `/rest/v1/boundaryDate` | None | Bound the time picker using actual model availability |

The water-level response includes chart-datum elevation, calculation age in minutes and uncertainty (`precision`). Display all three; do not present interpolated model output as a measured tide-gauge reading. Preserve `DISTANCE_OUT_OF_RANGE` and `DATE_OUT_OF_RANGE` as clear empty/out-of-range states. A model-region badge/filter is more accurate than an “extra sensor” marker for SPINE.

## Cost, access and licence assessment

IWLS is explicitly described as free; no paid subscription or per-call tariff is advertised on the reviewed page. Neither reviewed service description requests an API key. The IWLS Swagger configuration was retrieved without a credential and identifies its v1 OpenAPI document at `/v3/api-docs/v1`. This establishes public documentation access, not a verified authentication contract for every data endpoint.

The local machine still fails certificate-chain verification against IWLS. Verification was never disabled. On December 1, verified-TLS requests from staging returned HTTP 200 without credentials for the full IWLS schema, station catalog, phenomena, station metadata and observations. The captured schema reports version 1.3.1. SPINE's separate interpolated-at-location endpoint has not been tested.

The owner confirmed permanent free, noncommercial use. The footer states this purpose in English, Spanish, French and German. Canadian data additionally trigger the prescribed CHS notice on first use in each browser session, with a persistent footer control to reopen it. This is an informational notice, not a request for users to accept a new agreement. The formal English notice is retained verbatim, with JoseWorks Technologies LLC identified as the producer. The licence link remains available.

## Implemented IWLS preview

- Discovery is deliberately limited to operating Canadian sites with valid identifiers, coordinates and published series. The live December 1 inventory contains 140 such sites, including 135 with observations. The full upstream catalog contains 1,577 locations, including historical and prediction-only entries outside this first operating-station preview.
- Canadian IDs are namespaced (`chs-07735`), flags use an original maple-leaf SVG, and source/province identity stays separate from NOAA and UK stations. The All networks view preserves all three providers. A NOAA station in California is never treated as Canadian.
- Observations, compatible predictions, future planning and exact-timestamp observed-minus-predicted differences reuse the existing station panels. Recent windows range from 24 hours to 30 days; historical dates accept up to 31 days at fifteen-minute or hourly resolution, with CSV export. Hourly CHS data are not automatically labelled verified.
- Each station's additional time series loads automatically when More data is opened or its selector changes, including temperature, salinity, currents, dynamic clearance and station forecast series where published. IWLS `wlf-spine` series are supported; this does not implement the separate SPINE forecast-at-any-location flow. At stations without astronomical predictions, the planning panel loads a published water-level model forecast on expansion and explains why a tide-prediction comparison is unavailable. No station photos, benchmark explorer, datum conversion or standalone SPINE map layer is included.
- IWLS legacy `Canada/*` timezone aliases are mapped to canonical IANA zones (for example `America/Vancouver`), because staging tzdata omits the optional legacy links. Seasonal and Newfoundland half-hour offsets are preserved. Water levels retain chart datum (`CD (CHS)`), with no conversion to NOAA MLLW, UK ODN or geodetic elevation. Metres/feet, Celsius/Fahrenheit and source knots/metres-per-second are converted explicitly. Missing and suspect samples remain chart gaps; source QC/review flags are retained. Predictions can fail independently of observations.

### Request budget and deployment

Successful upstream responses are cached. A PostgreSQL advisory lock serializes cold IWLS requests across all processes sharing this app's database, with a 2.1-second cooldown after every attempted request. It requires no migration or paid service. Contending requests return a clear busy response rather than creating an unbounded queue. HTTP 429 triggers bounded Retry-After backoff without automatic retries. Requests from other apps sharing a provider IP may still consume the upstream quota; the budget cannot govern those apps. The cache and 429 backoff use the app's configured Rails cache, so memory-cache entries are process-local; the advisory lock is shared.

Enable only on staging with `STRANGER_TIDES_CANADA_ENABLED=1` after the branch checks. Disable the flag to remove Canadian catalog, controls and report access while preserving NOAA/UK operation. Production remains unchanged until a separately reviewed merge and deployment. No Canadian records are written into the NOAA database inventory.

### Validation

Offline request, client, concurrency and browser fixtures cover negative/zero readings, suspect suppression, conversions, per-station product allowlists, historical bounds, feature isolation, flag identity, source attribution and a 320×568 French phone layout. Request-budget contention is tested using a genuinely separate PostgreSQL session. Live staging acceptance must separately check verified TLS, catalog counts, observed/predicted values, extra series and first-use attribution; fixture tests cannot establish live data availability.

## Proposed delivery and acceptance

1. Verify TLS, endpoint auth, licence eligibility and attribution wording; capture versioned OpenAPI schemas and representative metadata fixtures.
2. Add a CHS provider with namespaced IDs and data-holding discovery. Show country/source and supported products; preserve NOAA and UK routes independently.
3. Normalize units, timestamps, datum and quality; add bounded observation/prediction/history graphs, CSV, photos and selected extra series. Implement the sharedIP rate budget before load testing.
4. Add SPINE coverage/time bounds and a separate forecast-at-location flow, with age, uncertainty, model identity and explicit out-of-range behavior.
5. Test request limits,429 recovery, stale/missing/suspect observations, datetime/datum conversions, asynchronous station changes, product-specific colors and desktop/phone layouts. Deploy to staging only after review.

Working estimate after access/reuse questions are settled:3–5development days for IWLS station observations/predictions on the current interface;1–2additional days for initial SPINE regional forecasts. Extra sensors, photos, datum conversion and extensive history add scope and should be sized after schema/series inventory is verified. These original estimates predate the operating-station IWLS preview above. Standalone SPINE and photos remain follow-up scope.
