"""Importer integrity tests with tiny, deliberately malformed source records."""
import csv
import gzip
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from import_catalog import CONSTITUENTS, import_catalog


class ImportTests(unittest.TestCase):
    def write(self, rows, path):
        with path.open('w', newline='') as stream:
            writer = csv.DictWriter(stream, fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)

    def rows(self):
        base = {'lat':'1', 'lon':'359', 'amp':'10', 'pha':'-20', 'tide_gauge_name':'harbor-1-esp-provider',
                'country':'ESP', 'gesla_source':'provider', 'type':'Coastal',
                'record_quality':'No obvious issues', 'datum_information':'Station datum',
                'start_date':'01/01/2000', 'end_date':'31/12/2020', 'years_of_obs':'21'}
        return [{**base, 'con':con} for con in CONSTITUENTS]

    def test_keeps_all_50_and_normalizes_coordinates_and_phase_without_adding_datum_offset(self):
        with tempfile.TemporaryDirectory() as temporary:
            path=Path(temporary)/'source.csv';self.write(self.rows(),path)
            result=import_catalog(path)['stations'][0]
            self.assertEqual(len(result['constituents']),50)
            self.assertEqual(result['longitude'],-1)
            self.assertEqual(result['constituents']['M2'],[10,340])
            self.assertEqual(result['datum'],'TICON record mean')
            self.assertNotIn('waterlevels',result['capabilities'])

    def test_rejects_incomplete_duplicate_or_inconsistent_records(self):
        for variant in [self.rows()[:-1], self.rows()+[self.rows()[0]], self.rows()[:-1]+[{**self.rows()[-1],'lat':'2'}]]:
            with tempfile.TemporaryDirectory() as temporary:
                path=Path(temporary)/'source.csv';self.write(variant,path)
                with self.assertRaises(ValueError):import_catalog(path)

    def test_filters_lakes_and_quality_flags_instead_of_publishing_them_as_active_gauges(self):
        for field,value in [('type','Lake'),('record_quality','Possible datum issues')]:
            with tempfile.TemporaryDirectory() as temporary:
                path=Path(temporary)/'source.csv';self.write([{**r,field:value} for r in self.rows()],path)
                self.assertEqual(import_catalog(path)['stations'],[])

    def test_withholds_only_the_five_reviewed_source_identities(self):
        root = Path(__file__).resolve().parents[2]
        policy = json.loads((root/'data/ticon/withheld_records.json').read_text())
        for record in policy['stations']:
            rows = [{**row, 'tide_gauge_name': record['source_id'],
                     'gesla_source': record['record_source']} for row in self.rows()]
            with tempfile.TemporaryDirectory() as temporary:
                path = Path(temporary)/'source.csv'
                self.write(rows, path)
                result = import_catalog(path)
                self.assertEqual(result['stations'], [])
                self.assertEqual(result['excluded']['timing_validation'], 1)

    def test_bundled_snapshot_preserves_every_unaffected_original_record_and_constant(self):
        root = Path(__file__).resolve().parents[2]
        fixture = json.loads((root/'spec/fixtures/files/ticon_timing_validation.json').read_text())
        result = json.loads(gzip.decompress((root/'data/ticon/catalog.json.gz').read_bytes()))
        encoded = json.dumps(result['stations'], sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()
        self.assertEqual(len(result['stations']), fixture['unaffected_records_count'])
        self.assertEqual(hashlib.sha256(encoded).hexdigest(), fixture['unaffected_records_sha256'])
        self.assertEqual(result['excluded']['timing_validation'], 5)
        archived = {key: {k: v for k, v in row.items() if k != 'validation_note'}
                    for key, row in fixture['stations'].items()}
        self.assertTrue(all(len(row['constituents']) == 50 for row in archived.values()))
        raw = json.dumps(archived, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), fixture['withheld_original_records_sha256'])
        ids = {row['station_id'] for row in result['stations']}
        self.assertFalse(ids.intersection(fixture['stations']))
        self.assertIn('ticon-d17b7b209c051444', ids)  # Separate CMEMS record is unchanged.


if __name__=='__main__':unittest.main()
