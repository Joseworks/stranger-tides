# TICON-4 snapshot

Source: [Hart-Davis, Dettmering & Seitz (2025), SEANOE](https://doi.org/10.17882/109129).
Licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Original CSV: https://www.seanoe.org/data/00980/109129/data/122848.csv
Manual: https://www.seanoe.org/data/00980/109129/data/122852.pdf

This is a filtered and reformatted snapshot, not a live station inventory. The downloaded CSV
contains 4,838 records and 50 constituents per record (241,900 rows). The landing page currently
says 4,383; the actual CSV and attached manual say 4,838. Counts come from the CSV.

Original SHA-256: `cea4a8d11cea3d7a5db02d3b75662c32a1459c262c4427b0eb28bb4fca5de366`.

Rebuild without network access or database writes:

```sh
python3 script/ticon/import_catalog.py /path/to/TICON_4.csv --output data/ticon/catalog.json.gz
```

Policy: accept only Coastal/River records whose source quality is “No obvious issues”; exclude
lakes, flagged source records, and records whose M2+S2+K1+O1 amplitude sum is less than 1 cm.
Retain all 50 harmonic constituents, original source IDs, source quality, source datum text and
record dates. Stable namespaced IDs are hashes of the source agency and original source ID.
No operating status is inferred. Several source records can describe the same physical gauge;
the snapshot preserves their identities and the app’s overlap picker makes them selectable.

The derived JSON contains 3,930 records; 623 were excluded for source quality, 125 for lake/type,
155 for negligible astronomical tides, and five exact source records are withheld pending
independent timing validation. The policy is `withheld_records.json`; see
[the timing review](../../docs/ticon-timing-review-2026-12-04.md) for references, archived
original constants, comparison windows and reinstatement criteria. No blanket provider ban
or one-hour correction is applied. The gzip has a deterministic timestamp.

**Height reference:** predictions have zero mean and are relative to the source record mean.
The CSV's `datum_information` describes the original observations; it does not supply the mean
height needed to convert a harmonic reconstruction into that datum. Do not label these heights
MLLW, LAT, chart datum, or a present-day geodetic elevation. Negative values are expected.
These calculations are astronomical predictions, not live observations, surge forecasts or
navigation products. No observed-minus-predicted residual is fabricated.

Attribution is included in the map footer and exported CSV. The CC BY notice applies to the
published TICON-4 dataset; original observational agency names are preserved as provenance.
