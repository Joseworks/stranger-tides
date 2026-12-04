# SHOM / REFMAR source investigation — December 2, 2026

User supplied: https://share.google/mCr7jPbCNozDVwJ0E (share link could not be resolved by the web reader).
Official documentation was located directly. This is research, not an implemented provider.

- Free measured sea-level observations: https://services.data.shom.fr/support/en/services/refmar
- Catalog: `https://services.data.shom.fr/maregraphie/service/tidegauges`.
- Station details: `/maregraphie/service/completetidegauge/{shom_id}`.
- Observations: `/maregraphie/observation/json/{shom_id}?sources=...&dtStart=...&dtEnd=...`.
- Synchronous reads limited to 31 days; asynchronous `/dl/observations` for longer ranges.
- Source types distinguish high-frequency/raw/delayed/validated/hourly data. Preserve source QC,
  station/provider identity, height reference and observation timestamps; do not describe every
  raw value as verified. Retain the app's general navigation disclaimer.

SHOM's official tide-prediction services (SUP/SPM and SAPM) require a purchased subscription key:
https://diffusion.shom.fr/services-numeriques/api-shom.html
Do not subscribe or use those paid services for this permanently free demonstration.
Free widgets exist but are not a raw data API for our own charts.

## Licensing distinction to resolve before a public provider rollout

The government dataset entry for SHOM's own RONIM measurements explicitly lists Open Licence 2.0:
https://www.data.gouv.fr/datasets/reseaux-de-reference-des-observations-maregraphiques-refmar-maregraphes-ronim
The partner metadata catalog also lists Open Licence 2.0, but do not infer that every partner's
observation stream has identical rights from catalog metadata alone.

A separate REFMAR policy page still asks for registration, project description, source/owner credits,
research results and no onward redistribution:
https://refmar.shom.fr/politique-d-acces-aux-donnees
This conflicts with treating every observation as unrestricted open data. Before implementation,
verify each selected dataset's current original licence (start with explicitly open SHOM-owned RONIM)
and preserve source/owner-specific attribution. No registration, agreement acceptance or outbound
message was performed in this investigation. Do not claim blanket SHOM licence compliance.

## Fit after TICON-4

REFMAR could supply actual French/overseas observations alongside TICON calculations. Keep the
sources separate; compare only the same physical station and compatible height references. A
TICON zero-mean curve is not automatically comparable to a SHOM chart/geodetic datum. No SHOM
application code or deployed configuration has been changed in the TICON branch.
