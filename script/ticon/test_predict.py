"""Scientific acceptance: real engine, all source terms and independent NOAA curves.

Bounds are selected before running the new engine: demeaned RMS <= 0.12 m,
maximum departure <= 0.30 m, correlation >= .98 at both benchmark gauges.
These validate shape/phase, not a conversion to NOAA chart datum or navigation use.
"""
import datetime as dt
import gzip
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

import numpy as np
from predict import predict

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / 'spec/fixtures/files'


class PredictionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.records = json.loads((FIXTURES/'ticon_noaa_validation.json').read_text())
        cls.stations = json.loads(gzip.decompress((FIXTURES/'ticon_catalog.json.gz').read_bytes()))['stations']

    def payload(self, station, first=1796083200, last=1796169600, interval=900):
        return {'first':first,'last':last,'interval':interval,'latitude':station['latitude'],
                'constituents':station['constituents']}

    def test_all_50_source_terms_are_evaluated_at_four_coasts_with_zero_mean_reference(self):
        for station in self.stations:
            self.assertEqual(len(station['constituents']),50)
            values=predict(self.payload(station))
            self.assertEqual(len(values),97)
            self.assertTrue(np.isfinite(values).all())
            self.assertGreater(np.ptp(values),0.1)
            self.assertLess(min(values),0)
            self.assertGreater(max(values),0)

    def test_unknown_terms_and_unbounded_work_are_rejected(self):
        payload=self.payload(self.stations[0])
        for variant in [{**payload,'last':payload['first']-1},
                        {**payload,'interval':1},
                        {**payload,'last':payload['first']+400*86400},
                        {**payload,'constituents':{'bogus':[1,0]}}]:
            with self.assertRaises((ValueError, KeyError)):predict(variant)

    def test_independent_noaa_curves_match_shape_and_phase_after_removing_unknown_mean_offset(self):
        receipts=[]
        for record in self.records:
            rows=record['predictions']
            first=int(dt.datetime.strptime(rows[0]['t'],'%Y-%m-%d %H:%M').replace(tzinfo=dt.timezone.utc).timestamp())
            last=first+(len(rows)-1)*900
            actual=np.array(predict(self.payload(record['ticon_station'],first,last)))
            reference=np.array([float(r['v']) for r in rows])
            actual-=actual.mean();reference-=reference.mean()
            error=actual-reference
            rms=float(np.sqrt(np.mean(error**2)));maximum=float(np.max(np.abs(error)))
            correlation=float(np.corrcoef(actual,reference)[0,1])
            receipts.append({'station':record['noaa_id'],'samples':len(rows),'rms_m':rms,
                             'maximum_m':maximum,'correlation':correlation})
            self.assertLessEqual(rms,0.12,record['noaa_id'])
            self.assertLessEqual(maximum,0.30,record['noaa_id'])
            self.assertGreaterEqual(correlation,.98,record['noaa_id'])
        print('NOAA curve validation:',json.dumps(receipts),flush=True)

    def test_actual_cli_outputs_bounded_metres_and_rejects_network_access(self):
        payload=self.payload(self.stations[0])
        environment={**os.environ,'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'1'}
        run=subprocess.run([sys.executable,'-I',str(ROOT/'script/ticon/predict.py')],
                           input=json.dumps(payload),capture_output=True,text=True,
                           timeout=12,env=environment,check=True)
        values=json.loads(run.stdout)
        self.assertEqual(len(values),97)
        self.assertTrue(all(np.isfinite(values)))
        # A real connect attempt must fail with our explicit audit-hook error,
        # not a connection-refused error from the operating system.
        guard = ("import sys; sys.path.insert(0, " + repr(str(ROOT/'script/ticon')) + "); "
                 "import predict, socket; "
                 "socket.socket().connect(('127.0.0.1', 9))")
        blocked = subprocess.run([sys.executable, '-I', '-c', guard],
                                 capture_output=True, text=True, timeout=12, env=environment)
        self.assertNotEqual(blocked.returncode, 0)
        self.assertIn('PermissionError: TICON calculations are offline', blocked.stderr)


if __name__=='__main__':unittest.main()
