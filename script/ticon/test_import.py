"""Importer integrity tests with tiny, deliberately malformed source records."""
import csv
import gzip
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


if __name__=='__main__':unittest.main()
