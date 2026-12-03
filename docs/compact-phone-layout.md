# Compact phone layout — December 3, 2026

Problem: fixed header descriptions and multiline provider credits consumed much of a phone viewport.
At 390 × 844 CSS pixels, actual local browser measurements were header142.19px, footer147.95px,
map487.86px. After the change: header52px, footer45px, map687px (about41% more map space).
The local browser had no development map key, so these measurements use the existing map fallback;
actual hosted Google Maps and physical handset acceptance must be checked separately.

At widths below900px, keep the title, top-right language selector, search and filter/list actions.
The existing footer notice becomes one44px touch control. Its full accessible name preserves the
noncommercial/navigation warning; a shorter translated visual label includes an information symbol.
Descriptions, the JoseWorks credit and the exact existing provider-credit nodes move into the
existing About dialog. No source links, licence notices or capabilities are removed or duplicated.
At desktop widths the same nodes return to their original locations. Focus moves safely to Close
or the footer trigger if resizing relocates the focused content. Opening the CHS notice first closes
About so dialogs do not stack. With JavaScript disabled the original descriptive/source DOM remains.

Acceptance:320×568,320×720,390×844,768×1024 and844×390, including German/French long text,
44px footer control, no horizontal overflow, available map/search/language tools, all four provider
credits, Escape/focus return, CHS dialog sequencing and desktop restoration without duplicate IDs.
Automated checks are browser emulation, not physical Brave/Safari or screen-reader certification.

Evidence:187 Rails examples pass (`../compact-phone-rails.log`); RuboCop102files clean and Brakeman
zero warnings (`../compact-phone-lint.log`, `../compact-phone-brakeman.log`). Local targeted browser
suite89passed/3old-selector failures; all three corrected journeys pass in both projects (6reruns),
covering all92distinct desktop/mobile checks (`../compact-phone-browser.log`, `../compact-phone-rerun.log`).
Independent review found no remaining actionable issue and inspected390×844 and320×568 screenshots.
Native local browser verified compact geometry and About access. Baseline screenshot:
`../../outputs/phone-space-before.jpg`. Current-head Linux CI and staging acceptance must be recorded
in the PR/checkpoint before release readiness is claimed.

## Desktop footer follow-up

The later shared-footer design supersedes desktop restoration of the full credit
paragraphs described above. Full provider credits now stay in About at every width;
desktop has concise live source links and direct CHS-notice access. The header,
toolbar and compact footer share one dark teal token. Header descriptions still
return to their desktop positions. See [project interface guidelines](ui-guidelines.md).
