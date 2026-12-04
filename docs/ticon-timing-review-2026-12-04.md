# TICON timing review: issue #68

The five source records identified in [issue #68](https://github.com/Joseworks/stranger-tides/issues/68)
are temporarily withheld. Their original harmonics are archived in
`spec/fixtures/files/ticon_timing_validation.json`. The shared policy is
`data/ticon/withheld_records.json`; it applies to imports, map catalogs, direct station
lookups and prediction construction, including access to previously cached results.

The remaining 3,930 records and every one of their constants are unchanged from
`454bcce27ec6a61065ec1a4aca0deeadd0d04091`. A canonical SHA-256 regression checks that
entire retained array. This is preservation, not new worldwide accuracy validation.
The separate Vlissingen CMEMS record (`ticon-d17b7b209c051444`) remains selectable.
No timestamps, phases or amplitudes were shifted to make a reference fit.

## Independent reference checks

The current engine reproduced these discrepancies using 15-minute calculations:

| Source record | Reference window | Result |
| --- | --- | --- |
| Norderney Riffgat, WSV | December 5–9, 2026; 20 events | Median 56.57 minutes late; range 50.76–65.45 minutes late |
| Vlissingen, RWS | June 20–24, 2026; 20 events | Median 78.11 minutes late; range 58.01–129.05 minutes late |
| Vlissingen, RWS | December 1–5, 2026; 20 events | Median 19.82 minutes late; range 11.47 minutes early to 34.74 minutes late |
| Hong Kong 329/329a/329b | June 20–29 and December 1–10, 2026; 240 hourly values per window | Unshifted demeaned RMS 0.1478–0.1611 m; best alignment at evaluation offset −60 minutes gives 0.0361–0.0382 m |

Positive event error means calculated extremum UTC time minus reference UTC time.
For hourly comparisons, an evaluation offset means `model(reference_time + offset)`.
Thus the Hong Kong result `model(t − 60 minutes) ≈ reference(t)` means the model's
features occur **early**; a plotted curve would move **later** to align it. The issue's
Hong Kong shift-direction wording is reversed. This diagnostic is not an approved
clock correction. Vlissingen's seasonal difference and the differing signs prevent a
single hour shift from addressing these cases.

Hong Kong 329a is the older 1962–1985 record at different coordinates. Modern Quarry
Bay is a nearby reference comparison, not proof of an identical gauge, a timing-cause
attribution or a validated correction for that historical record. It remains withheld
pending source-appropriate validation.

## Sources and time interpretation

- [BSH predictions published by Staatsbad Norderney](https://www.norderney.de/informationen/service/gezeiten): local German winter time converted using `Europe/Berlin`. The fetched page begins December 5, so this fixture checks December 5–9; the original issue checked December 4–8.
- [MDK - afdeling Kust - Vlaamse Hydrografie, Getijtafels 2026](https://www.agentschapmdk.be/nl/bijlage/c8929f0d-ba42-4e25-a568-241ed33a6e54/2026-getijtafels-taw): Vlissingen predictions supplied by Rijkswaterstaat - Nederland, PDF pages 73 and 79 (printed pages 71 and 77). The document specifies UTC+2 in summer and UTC+1 in winter. Heights use TAW; only event times are compared here. Rendered pages were inspected; unrestricted text extraction also exposes invisible adjacent-month content and must not be used without page-boundary filtering.
- [Hong Kong Observatory hourly predictions](https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=HHOT&station=QUB&year=2026&rformat=csv), with the [official file layout](https://data.weather.gov.hk/weatherAPI/hko_data/tide/File_layout_for_predicted_tides_en.pdf): columns `01`–`24` mean **01:00–24:00 HKT**, UTC+8, including the following midnight. The fixture preserves those UTC timestamps. Each series is demeaned for comparison; chart datum is not converted into TICON's unknown record mean.

The fixture includes source URLs, attribution and downloaded-file SHA-256 values.
Reference data were fetched on December 4, 2026. The original TICON CSV hash remains
`cea4a8d11cea3d7a5db02d3b75662c32a1459c262c4427b0eb28bb4fca5de366`.

[Slackwater's WSV investigation](https://github.com/openwatersio/slackwater-database/pull/97)
reports local legal time mislabeled as UTC in underlying WSV observations and refits
its harmonics. That is supporting investigation, not a correction imported into
Stranger Tides or evidence that every record from another provider is defective.

## Screening and reinstatement

The scientific suite checks these cases alongside the existing independent NOAA
comparisons. Event screening requires median absolute timing error at most 15 minutes
and maximum absolute error at most 30 minutes. Hourly screening requires **unshifted**
demeaned RMS at most 0.08 m and a best diagnostic alignment within 15 minutes. These
are application screening limits, not navigation tolerances or a certification.
All current targeted cases fail screening. A case may pass the suite only if its
raw UTC predictions meet the limits **or its exact source identity remains withheld**.
The test output labels withheld cases as withheld, never as accuracy passes.

To restore a source record:

1. Establish the source timestamps' true UTC/DST convention and station identity.
2. Supply validated replacement/refitted constants and source-appropriate independent references across seasons; retain provenance and all supported constituents.
3. Pass the unshifted comparisons and existing NOAA regressions. A fitted lag alone does not qualify.
4. Remove only the reviewed policy entry, regenerate the snapshot and update prediction cache identity if constants change.
5. Recheck map, old links, historical reports and the current-head review/security gate before release.

No new dependencies, paid services, database changes or runtime settings are required.
Historical originals remain available in the fixture for diagnosis; app users receive
a translated timing-review explanation instead of a known unvalidated calculation.
