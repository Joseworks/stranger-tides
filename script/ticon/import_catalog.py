#!/usr/bin/env python3
"""Reproducibly import the official TICON-4 CSV; never fetch or alter a database."""
import argparse
import collections
import csv
import datetime as dt
import gzip
import hashlib
import json
import math
from pathlib import Path

CONSTITUENTS = 'M2 N2 S2 K2 2N2 S1 K1 P1 O1 Q1 M1 M4 MM MF SA SSA T2 J1 L2 R2 2Q1 MSF MSQM EP2 M3 MU2 MTM NU2 LAMBDA2 MN4 MS4 MKS2 N4 M6 M8 S4 OO1 S3 MA2 MB2 T3 R3 RHO1 SGM 3L2 3N2 2SM2 2MS6 2MK5 2MO5'.split()
SOURCE = 'https://doi.org/10.17882/109129'
LICENCE = 'https://creativecommons.org/licenses/by/4.0/'
ATTRIBUTION = 'Hart-Davis, Michael; Dettmering, Denise; Seitz, Florian (2025). TICON-4: TIdal CONstants based on GESLA-4 sea-level records. SEANOE. doi:10.17882/109129. CC BY 4.0. Filtered and reformatted by JoseWorks Technologies LLC; predictions calculated by Stranger Tides.'


def number(value):
    result = float(value)
    if not math.isfinite(result):
        raise ValueError('Non-finite source value')
    return result


def import_catalog(source):
    policy = json.loads((Path(__file__).resolve().parents[2] / 'data/ticon/withheld_records.json').read_text())
    withheld = {row['station_id']: row for row in policy['stations']}
    groups = collections.defaultdict(list)
    with source.open(newline='', encoding='utf-8-sig') as stream:
        reader = csv.DictReader(stream)
        required = {'lat', 'lon', 'con', 'amp', 'pha', 'tide_gauge_name', 'country', 'gesla_source', 'type', 'record_quality', 'datum_information', 'start_date', 'end_date', 'years_of_obs'}
        if not required.issubset(reader.fieldnames or []):
            raise ValueError('Unexpected TICON-4 CSV schema')
        for row in reader:
            groups[(row['gesla_source'], row['tide_gauge_name'])].append(row)
    stations, excluded = [], collections.Counter()
    for (provider, name), rows in sorted(groups.items()):
        row = rows[0]
        if row['type'] not in ('Coastal', 'River'):
            excluded['lake_or_unknown_type'] += 1
            continue
        if row['record_quality'] != 'No obvious issues':
            excluded['source_record_quality'] += 1
            continue
        if len(rows) != 50 or {r['con'] for r in rows} != set(CONSTITUENTS):
            raise ValueError(f'Incomplete or duplicate constituent set: {name}')
        metadata = [k for k in required if k not in ('con', 'amp', 'pha')]
        if any(any(r[k] != row[k] for k in metadata) for r in rows):
            raise ValueError(f'Inconsistent source metadata: {name}')
        lat, lon = number(row['lat']), number(row['lon'])
        if not (-90 <= lat <= 90 and -180 <= lon <= 360):
            raise ValueError(f'Invalid coordinates: {name}')
        lon = (lon + 180) % 360 - 180
        harmonics = {r['con']: [number(r['amp']), number(r['pha']) % 360] for r in rows}
        if any(not 0 <= pair[0] <= 10000 for pair in harmonics.values()):
            raise ValueError(f'Invalid amplitude: {name}')
        if sum(harmonics[k][0] for k in ('M2', 'S2', 'K1', 'O1')) < 1:
            excluded['negligible_astronomical_tide'] += 1
            continue
        country = row['country']
        if len(country) != 3 or not country.isalpha():
            raise ValueError(f'Invalid country: {name}')
        code = hashlib.sha256(f'{provider}:{name}'.encode()).hexdigest()[:16]
        station_id = f'ticon-{code}'
        if station_id in withheld:
            review = withheld[station_id]
            if (review['record_source'], review['source_id']) != (provider, name):
                raise ValueError(f'Withheld identity mismatch: {name}')
            excluded['timing_validation'] += 1
            continue
        display = name.rsplit('-', 3)[0].replace('_', ' ').strip().title()
        first = dt.datetime.strptime(row['start_date'], '%d/%m/%Y').date().isoformat()
        last = dt.datetime.strptime(row['end_date'], '%d/%m/%Y').date().isoformat()
        stations.append({'station_id': f'ticon-{code}', 'station_name': display,
                         'source_id': name, 'record_source': provider,
                         'latitude': lat, 'longitude': lon, 'country': country,
                         'state': country, 'provider': 'ticon',
                         'capabilities': ['tidepredictions'], 'additional_products': [],
                         'prediction_type': 'H', 'prediction_only': True,
                         'datum': 'TICON record mean', 'source_datum': row['datum_information'].strip(),
                         'record_start': first, 'record_end': last,
                         'record_years': number(row['years_of_obs']), 'record_quality': row['record_quality'],
                         'gauge_type': row['type'], 'source_url': SOURCE,
                         'constituents': harmonics})
    return {'version': 1, 'source_url': SOURCE, 'licence_url': LICENCE, 'attribution': ATTRIBUTION,
            'source_sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
            'source_records': len(groups), 'excluded': dict(excluded),
            'stations': stations}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    payload = import_catalog(args.csv)
    raw = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix('.tmp')
    temporary.write_bytes(gzip.compress(raw, mtime=0))
    temporary.replace(args.output)
    print(json.dumps({k: v for k, v in payload.items() if k != 'stations'}, indent=2))
    print('Imported calculated-tide records:', len(payload['stations']))


if __name__ == '__main__':
    main()
