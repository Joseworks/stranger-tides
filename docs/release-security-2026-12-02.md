# Canadian feature release review — December 2, 2026

## Security findings, separate from test results

The December 2 GitHub security inventory has the following default-branch findings. All six dependency alerts are addressed by this branch's locked versions; they have not been manually dismissed. An alert remaining open against the old default branch is not a claim that the release candidate has the vulnerable version.

| Finding | Severity and impact | Candidate disposition |
| --- | --- | --- |
| [Dependabot #214](https://github.com/Joseworks/stranger-tides/security/dependabot/214) | High: websocket data buffered after closure can exhaust memory. | `websocket-driver` 0.9.1 meets the patch requirement. |
| [Dependabot #213](https://github.com/Joseworks/stranger-tides/security/dependabot/213) | High: compressed-message expansion can exhaust memory. | `websocket-driver` 0.9.1 is beyond the affected range ending at 0.9.0. |
| [Dependabot #212](https://github.com/Joseworks/stranger-tides/security/dependabot/212) | Critical: crafted client messages can corrupt messages or deny service. | `websocket-driver` 0.9.1 is beyond the affected range ending at 0.9.0. |
| [Dependabot #211](https://github.com/Joseworks/stranger-tides/security/dependabot/211) | Low: certain Addressable template patterns cause quadratic regular-expression construction. | `addressable` 2.10.0 meets the patch requirement; this dependency comes from test-only WebMock. |
| [Dependabot #210](https://github.com/Joseworks/stranger-tides/security/dependabot/210) | Medium: Addressable template regular-expression denial of service on affected Ruby runtimes. | `addressable` 2.10.0 meets the patch requirement. No advisory ignore was added. |
| [Dependabot #209](https://github.com/Joseworks/stranger-tides/security/dependabot/209) | High: compressed-message expansion can exhaust memory. | `websocket-extensions` 0.3.0 is beyond the affected range ending at 0.2.0. |
| Historical Google-key alerts #1 and #2 | GitHub reports unknown validity and does not assign severity. Unrestricted live keys could create financial exposure. | Prior owner-approved Google validation found one expired key and one browser-restricted key. The latter was subsequently matched and restricted to Maps JavaScript API and its existing HTTPS Heroku entries, with settings saved/reloaded. The November 14 release audit records that disposition and the corresponding local screenshots. These are historical credentials, absent from the current tracked files; the live app uses a different restricted key. The alerts remain open and explicitly assessed, not silently dismissed. This is prior mitigation evidence, not a claim of a fresh Google Cloud inspection today. |
| PR #64 chart-label content injection, thread `PRRT_kwDOBtHB3c6-Kdv5` | P2: upstream labels could introduce clickable HTML into Highcharts. | Fixed by literal-text escaping in chart titles, axes, series and tooltips; regression tests cover malicious label markup. The documented thread is resolved. Recheck its status after the final push. |

GitHub code scanning reports no analysis. This is not a clean CodeQL result; use the actual Brakeman/bundler-audit checks and review evidence instead. No new cloud-account inspection, credential change or secret-alert dismissal was performed during this release preparation.

## User experience and source-licence review

The footer notice now opens a native, labelled dialog on request. Close and Escape return focus; its close label and explanation are translated into English, Spanish, French and German. Phone/tablet/desktop checks cover 320×720, 390×844, 768×1024, 1280×800 and 1440×900. Close stays reachable while the long notice scrolls, and the footer trigger/close target are at least 44 CSS pixels high. The Canadian first-use notice waits for the general dialog to close, avoiding stacked modals.

Canadian CSVs retain their existing measurement columns and append source name, source URL, licence URL and the full existing English CHS notice to each row. The native CSV quoting preserves embedded paragraphs; formula-prefix protection is retained. NOAA and UK export columns are unchanged. Carrying the notice is an attribution fix, not a legal ruling on redistribution.

See [the source-based CHS review](chs-licence-review-2026-12-02.md) for primary sources and remaining interpretation questions. This engineering review does not certify legal compliance or enforceability of liability wording. No navigation capability, official certification, government endorsement, paid feature or commercial use is introduced.

## Validation and release gate

The first local pass completed 170 Rails examples, 56 focused desktop/phone browser checks, and RuboCop over 95 files without failures/offenses. A visual review then corrected the previously untranslated Close label; all four focused language/responsive desktop/phone checks then passed again after that correction. Final exact-head CI, independent review, real staging acceptance and production promotion are still pending at this checkpoint. Do not present this checkpoint as merge approval.

Physical Safari/iOS and Brave/Android testing, screen-reader testing, and native browser zoom remain unperformed. Automated layout/keyboard checks and browser emulation do not establish full WCAG conformance or physical-device acceptance.

## Review fixes after resuming

The four medium Copilot findings were confirmed against the code and fixed:

| Finding | Fix and verification |
| --- | --- |
| Extra/model refresh destroys compatible charts | Separate product identity from refresh revision; retain compatible results/chart instances through pending and failed replacements. Errors explicitly state that previous charts remain and offer retry. Desktop/phone tests retain the same chart, zoom and hidden-series state through pending, failed and recovered refreshes. |
| Midnight outside selected history dates | End historical requests at the selected UTC day's end, capped by the latest current observation interval. A request regression includes the start/end day's valid samples and rejects the following midnight. |
| Prediction failure discards observations | Read published streams independently and return surviving data with warnings. All-stream transport failure remains an error, preserving existing historical-error handling. Regressions cover each partial failure and complete failure. |
| Concurrent Canadian loads contend for the source budget | A per-page request queue serializes Canadian catalogs/reports/history/products; non-Canadian requests are unchanged. Queued cancelled requests are skipped. In-flight Canadian requests finish before the next begins so a client abort cannot free the queue while the server still holds its lock. Existing server rate limits/TLS are unchanged. Cold history deep-link and stale-product-selection browser tests pass. |

The previous Firefox failure was measurement precision: a 44px Close target was reported as 43.99999237060547px. The test now checks computed CSS minimum height remains at least 44px and rounds bounding-box measurement to 0.001px; no actual touch-size requirement was reduced.

Local validation after these fixes: 174 Rails examples pass (95.78% line / 81.77% branch coverage), all 62 Canadian/layout desktop/phone browser checks pass, and RuboCop over 95 files passes. Full Linux CI and an independent re-review of the new head remain required. No production deployment has occurred at this checkpoint. Physical-device, screen-reader and native-zoom limitations above remain unchanged.
