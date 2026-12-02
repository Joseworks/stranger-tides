# CHS licence and attribution review — December 2, 2026

## Result

The existing Canadian notice matches the four paragraphs prescribed by clause 10 of the current CHS licence, with JoseWorks Technologies LLC substituted as the producer. The licence link is correct. This establishes a wording match, **not a legal certification of the website, its exports, or liability protection**.

The first-use modal makes the notice conspicuous, and the footer can reopen it. Whether that placement meets the licence's prominence requirement in every use context remains an interpretation; the short noncommercial footer alone does not replace the full notice. The initial audit found that Canadian CSV downloads lacked the notice. The release candidate now carries the full notice and licence link in Canadian CSV rows and includes the requested general navigation/liability popup.

## Official evidence

Reviewed on December 2, 2026:

| Source | What it establishes |
| --- | --- |
| [CHS licence agreement](https://tides.gc.ca/en/licence-agreement), modified August 14, 2023 | Clauses 3–5 restrict redistribution, commercial derivatives and navigation. Clause 10 prescribes attribution for permitted derivatives. Clauses 9, 11–12 require attention to notices, metadata and changing conditions. Clauses 13–14 protect CHS; they do not supply JoseWorks with its own liability waiver. Clauses 15–17 cover acceptance, termination and retained copies. |
| [CHS web-service documentation](https://tides.gc.ca/en/web-services-offered-canadian-hydrographic-service), modified October 22, 2026 | IWLS is free under its linked licence; both IWLS and SPINE use that agreement. The API has request/window limits and source quality flags. Official annual publications prevail over discrepant API information. |
| [CHS copyright and licensing](https://charts.gc.ca/copyright-droitdauteur/index-eng.html) | Crown copyright and product-specific licensing apply; the availability of free resources does not make all CHS material unrestricted. Do not copy official crests or imply government endorsement. |
| [Navigation Safety Regulations, 2020, section 142](https://laws-lois.justice.gc.ca/eng/regulations/SOR-2020-216/section-142.html) | Vessel carriage requirements concern official charts/publications, subject to stated exceptions. Stranger Tides should not be represented as satisfying those requirements. The fetched consolidation was current to November 12, 2026; this review is not a comprehensive legislative opinion. |

The specific licence linked by the IWLS documentation is the basis for this review. A different site's Open Government Licence label does not establish that the IWLS licence has changed.

## Examples found online

These are primary descriptions by their own operators, not evidence of CHS approval or legal compliance:

| Example | Verified evidence | Useful distinction |
| --- | --- | --- |
| [Find My Tide — sources, licences and safety](https://findmytide.com/sources) and [MCP service](https://findmytide.com/mcp) | Credits CHS, describes a noncommercial licence, warns against navigation, and says Canadian tool answers carry the full source notice. | Carry attribution with exported/tool-delivered data, rather than relying exclusively on a website footer. Its shorter sources-page notice is not a replacement template for our required full text. |
| [SalishSeaCast Tools — `get_chs_tides`](https://salishsea-meopar-tools.readthedocs.io/en/latest/_modules/salishsea_tools/data_tools.html) | Published implementation retrieves observed/predicted series from IWLS, retaining station chart datum and UTC timestamps. | A scientific software integration, not a public dashboard licensing precedent. |
| [BC Fishing Weather — status and sources](https://www.bcfishingweather.ca/status.php) | Lists CHS IWLS tide/current feeds and labels them OGL-Canada. | This label differs from the specific agreement linked by CHS. Do not copy its licensing conclusion without official confirmation. Its displayed feed dates are not proof of current operation. |

Search also found CoolCode's Tide Receipt with an indexed full CHS notice. Direct page retrieval failed twice, so it is not treated as a directly verified example here.

## Application audit and remaining decisions

| Area | Current evidence / next step |
| --- | --- |
| Attribution text | `app/views/stations/show_stations.html.erb` contains the required navigation warning, producer, Crown ownership and non-endorsement paragraphs. Keep the formal text intact and distinguish any explanatory translations. |
| Visibility | `updateAttribution()` in `app/assets/javascripts/stations.js` opens the CHS notice once per browser session when Canadian data are present. The footer offers a persistent reopening control while the Canadian network is displayed. Review prominence at initial use, after dismissal, in shared links, and in downloads. |
| CSV and API delivery | `exportCsv()` in `app/assets/javascripts/station_history.js` now appends Canadian source, licence and full-notice fields while preserving existing measurement columns and CSV quoting. This repairs the missing attribution identified in the initial audit; it does not resolve all redistribution questions. Public JSON routes remain part of the same clarification. |
| Noncommercial eligibility | The owner explicitly requires permanent free, noncommercial use. A company-branded demonstration is not automatically a legal determination of eligibility. Obtain CHS clarification for this exact free website, public graphs/JSON/CSV and JoseWorks credit, particularly the relationship between clauses 3 and 10. No ads, subscriptions or commercial reuse should be introduced on the assumption that a footer permits them. |
| Liability and ongoing duties | The candidate adds the requested explanatory popup, describing non-navigation use, data limitations, source licences and a qualified JoseWorks liability disclaimer. It preserves non-excludable legal rights and makes no claim of an absolute waiver or government endorsement. Counsel can review enforceability. Recheck official licence/notices when publishing changes; no monitoring automation was created. |

The official service page lists `chsinfo@dfo-mpo.gc.ca` for service information. A useful clarification request would describe the actual architecture and ask about noncommercial eligibility, public CSV/JSON redistribution, and acceptable prominent notice placement. **No message has been sent, and no additional licence acceptance was performed.**

## Popup content and interaction

The candidate makes the existing **Free, noncommercial demonstration · Not for navigation.** text a button, preserving its wording. A native labelled dialog opens on demand with the existing styling, keyboard Escape, a clearly labelled Close button and focus return. It is informational: no automatic general disclaimer or “I agree” transaction is added. The separate CHS first-use notice waits while the general dialog is open, avoiding stacked dialogs during asynchronous catalog loading.

Explain that Stranger Tides is for educational/informational exploration; maps, graphs, forecasts, location tools and downloads must not be used for passage planning, depth/clearance decisions, anchoring or safety-critical use. Direct users to current official charts, tide/current tables and notices. Describe delayed, preliminary, missing or inaccurate data and the differences between observations, astronomical predictions and model forecasts. Qualify any warranty/liability language by applicable law and preserve rights/liability that cannot legally be excluded. Translate the explanation into English, Spanish, French and German.

## Scope and limitations

This is a source-based engineering assessment, not legal advice or a finding of compliance with every Canadian law. The CHS wording check and code findings are verified; eligibility, redistribution interpretation, prominence sufficiency and disclaimer enforceability remain unconfirmed. Do not describe the site as “legally approved”, “CHS approved”, or fully compliant on the strength of this document.
