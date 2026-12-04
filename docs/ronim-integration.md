# French SHOM RONIM observations

This provider uses the free, unauthenticated REFMAR observation API. Enable it with
`STRANGER_TIDES_FRANCE_ENABLED=1`. It adds the existing station/report/history/CSV flow;
no database migration, subscription, new dependency or prediction service is required.

## Scope and source licence

Only catalogue rows explicitly tagged `RONIM` are listed. `OLD` and `HIDDEN` records
are excluded; temporary `KO`, `PB` and delayed `ASYNC` states are retained rather than
mistaken for permanent closure. A selected station must also identify the same ID,
RONIM network and Shom as manager before any observations are fetched. Partner REFMAR
networks are outside this integration.

The [official RONIM catalogue](https://services.data.shom.fr/geonetwork/static/api/records/OBSERVATION_NIVEAU_MER_REFMAR_RONIM.xml)
explicitly identifies Open Licence 2.0 and the required REFMAR/RONIM DOI attribution.
This specific record is the basis for the limited RONIM scope, not an assumption that
all partner records have the same licence. The source link, licence and attribution
are shown in About/data credits and travel with every historical CSV row.

[REFMAR API documentation](https://services.data.shom.fr/support/en/services/refmar)
and the [March 2026 OpenAPI specification](https://api.data.shom.fr/support/sites/default/files/2026-03/service_refmar_fr.yaml)
describe these public GETs under `https://services.data.shom.fr/maregraphie`:

- `/service/tidegauges`
- `/service/completetidegauge/{shom_id}`
- `/observation/json/{shom_id}` with UTC `dtStart`, `dtEnd`, `sources` and `interval`.

## Measurements, time and reference

Source values are metres. The adapter converts only units when feet are requested.
`verticalRef.zero_hydro=zero_hydrographique` is labelled **ZH (SHOM)**; otherwise the
height reference is explicitly unspecified. `verticalRef.zh_ref` is an offset to a
geodetic datum, not a measurement or an instruction to shift the plotted values.
It is never added to the observations. No NOAA, CHS, TICON or French datum is blended.

The API's `YYYY/MM/DD HH:MM:SS` timestamps are UTC, parsed strictly and bounded to the
requested window. The source `fuseau_horaire` describes the source convention and is
not treated as a civil-time zone. Mainland coordinates use Europe/Paris; documented
existing overseas gauge IDs use their IANA civil zones. An unrecognized overseas
location has no station-time option until its zone is verified; viewer-local and UTC
remain usable.

Recent reports and ten-minute history request sources 1/2/3 with ten-minute sampling.
This is not a claim that sampled high-frequency values are ten-minute averages.
When timestamps coincide, source 3 (validated ten-minute) wins over source 2 (raw
ten-minute), which wins over source 1 (raw high-frequency). A missing validated value
remains a gap and is not silently replaced by a raw reading. Sources 3/4 are labelled
source-validated; 1/2/5 are preliminary. Original source codes/descriptions are retained
in flags and CSV. Invalid station IDs, unsupported sources, malformed timestamps,
non-numeric/non-finite values and out-of-window points cannot become numeric readings.

Hourly history requests the actual published sources 4/5, preferring validated source 4;
it never fabricates hourly means or calls raw source 5 verified. Availability can lag:
Brest October 2026 source 3 was available in the implementation probe, while hourly
source 4/5 for that date was empty; October 2020 source 4 had measurements. Empty data
and transport failures are distinct states. Fixed-date history is limited to 31 UTC
calendar days per request and does not include the following midnight.

## Interface and operational limits

France appears as a network, with local French-flag pins and ordinary overlap selection.
The water-level chart opens directly. Existing units/time/range selectors update in place.
No unsupported weather, forecast, planning, photo or nearby-NOAA calls are offered.
The history panel offers only automatic/ten-minute/hourly source resolutions. English,
Spanish, French and German are included. No new button or modal is introduced.

Requests use a fixed HTTPS origin and allowlisted paths, bounded IDs, timeouts, response
size checks and caching (catalogue six hours; selected metadata one day; readings five
minutes). Source failure is isolated from other providers in the all-network catalogue.
RONIM supplies measured levels, not free native tide-prediction series; paid SUP/SAPM
services, CANDHIS and external forecast widgets are separate features.

## Acceptance

Use Brest (`ronim-3`) as the live pilot; verify recent metric/feet values and UTC/civil
time, October 2026 ten-minute history, October 2020 hourly history, CSV attribution,
empty data, failure/retry, French pins, translated narrow layouts and preservation of
NOAA/EA/CHS/TICON data. Renderer fixtures are synthetic and do not validate live readings.
Keep deployment gated by the exact-head code/security review and staged real-data checks.

### Verified locally on December 4, 2026

The live catalogue returned 50 eligible gauges. All 50 selected metadata records
matched their catalogue ID, RONIM network, Shom manager and chart-height reference.
The live Rails adapter returned 145 Brest points over 24 hours, with identical metric
and feet values after unit conversion. October 1, 2026 returned exactly 144 validated
ten-minute readings; October 1, 2020 returned exactly 24 validated hourly readings.
Neither historical response included the following midnight.

The full Rails suite passed 208 examples (95.81% line, 82.34% branch coverage).
All 44 RONIM/TICON checks passed in desktop and mobile Chromium profiles. Layout
checks covered 320, 390, 768, 1280 and 1440 CSS-pixel widths and all four languages.
Local map fixtures establish rendering and interaction, not native Google SDK or
physical-device behavior; those need separate staged checks.
