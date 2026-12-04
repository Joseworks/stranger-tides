# CANDHIS wave observations pilot

The pilot adds a **Waves** tab to the Brest and Le Conquet SHOM tide gauges. It
shows the last 48 hours from the separate Les Pierres Noires buoy, campaign 02911.
Significant height (H1/3) and maximum height share a chart. Significant period
(TH1/3), direction at the spectral peak, and sea temperature have separate charts
when the corresponding observations are available. Source readings are preliminary.
The tab does not change the existing tide history or forecasts.

## Source and access

- [Cerema's CANDHIS data conditions](https://candhis.cerema.fr/doc/01_UtilisationFR.pdf)
  specify [Etalab Open Licence 2.0](https://www.data.gouv.fr/datasets/licence-ouverte-2-0)
  and campaign partner attribution. Annex 1 lists
  Cerema, LOPS MARC Ifremer, and DIRM NAMO for 02911. The tab links to the source
  and licence and carries that credit.
- The [API documentation](https://candhis.cerema.fr/doc/04_Candhis_API_v1_Utilisateur.pdf)
  requires a key in the `Authorization` header. Request access from `candhis@cerema.fr`
  using your name, activity, and organization type. Confirm no charges for the
  proposed use when requesting the key. The catalog lists account-based open
  access and the data are free to reuse. There is no paid service in this pilot.
- The fixed HTTPS `getCampTR.php` request fetches the documented H1/3 response for
  campaign 02911. It is cached for 20 minutes, with a cooldown on quota or lock
  responses. The browser never receives the key. Missing values including 999.9999
  remain gaps and measurements are filtered to the requested rolling window.
  An authenticated staging check must compare API timestamps against Cerema's
  published times to confirm the UTC assumption before wider rollout.

## Staging acceptance

1. Enable only `STRANGER_TIDES_CANDHIS_ENABLED=1` on the staging app. Brest should
   open on Tides. Waves should show the correctly attributed buoy link and access
   status when no validly formatted key is configured. Never load test readings
   in a hosted application.
2. Add `CANDHIS_API_KEY` using the staging Heroku Config Vars UI. After authentication,
   check data/time/units against Cerema, including midnight, and keep stale or absent
   observations distinguishable from unavailable service. The local tests exercise
   documented response shapes with synthetic fixtures.
3. Disable the staging flag to hide the tab and reject the pilot route. The pilot
   needs no add-on, database change, scheduler, new dependency, or new dyno.
