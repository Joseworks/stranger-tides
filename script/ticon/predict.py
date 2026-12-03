#!/usr/bin/env python3
"""Bounded, offline TICON-4 harmonic reconstruction. JSON in, metres out."""
import json
import math
import sys

# Use the prime notation explicitly documented in pyTMD's TICON-4 example.
# Other TICON aliases are parsed by the library (SGM, EP2, MA2, MB2, ...).
ALIASES = {'3L2': "L2'", '3N2': "N2'"}


def no_network(event, _args):
    if event == 'socket.connect':
        raise PermissionError('TICON calculations are offline')


sys.addaudithook(no_network)

import numpy as np
import pyTMD.constituents
from timescale.time import Timescale


def predict(payload):
    first, last, interval = (payload[k] for k in ('first', 'last', 'interval'))
    if any(type(v) is not int for v in (first, last, interval)):
        raise ValueError('Integer UTC timestamps and interval required')
    if interval not in (900, 3600) or not 0 <= last - first <= 366 * 86400:
        raise ValueError('Unsupported prediction window')
    size = (last - first) // interval + 1
    if not 1 <= size <= 9000 or not -2208988800 <= first <= last < 4133980800:
        raise ValueError('Unsupported prediction window')
    latitude = float(payload['latitude'])
    if not math.isfinite(latitude) or not -90 <= latitude <= 90:
        raise ValueError('Invalid latitude')
    constants = payload['constituents']
    if not isinstance(constants, dict) or not 1 <= len(constants) <= 50:
        raise ValueError('Invalid harmonic constants')
    names, amplitudes, phases = [], [], []
    for source, pair in constants.items():
        name = pyTMD.constituents._parse_name(ALIASES.get(source, source))
        if name in names or not isinstance(pair, list) or len(pair) != 2:
            raise ValueError('Unknown or duplicate harmonic constituent')
        amplitude, phase = map(float, pair)
        if not math.isfinite(amplitude) or not math.isfinite(phase) or not 0 <= amplitude <= 10000:
            raise ValueError('Invalid harmonic constant')
        names.append(name)
        amplitudes.append(amplitude / 100)  # TICON amplitudes: centimetres -> metres.
        phases.append(phase % 360)           # Greenwich phase lag, not a raw cosine phase.
    dates = np.arange(first, first + size * interval, interval).astype('datetime64[s]')
    ts = Timescale().from_datetime(dates)
    # Same GOT nodal corrections and astronomical arguments as the published
    # TICON-4 example. Evaluate every supplied harmonic; no inferred constituents,
    # mean/datum offset, trend or weather term is introduced.
    pu, pf, arguments = pyTMD.constituents.arguments(
        ts.MJD, names, deltat=ts.tt_ut1, corrections='GOT')
    values = np.sum(np.array(amplitudes)[None, :] * pf *
                    np.cos(np.radians(arguments) + pu - np.radians(phases)[None, :]), axis=1)
    if not np.isfinite(values).all():
        raise ValueError('Non-finite harmonic reconstruction')
    return values.tolist()


def main():
    raw = sys.stdin.buffer.read(32769)
    if len(raw) > 32768:
        raise ValueError('Prediction input too large')
    values = predict(json.loads(raw))
    # Decimal rounding bounds the process output, with micrometre precision.
    sys.stdout.write(json.dumps([round(v, 6) for v in values], allow_nan=False))


if __name__ == '__main__':
    try:
        main()
    except (KeyError, TypeError, ValueError, PermissionError):
        sys.stderr.write('Invalid or unsupported TICON-4 prediction request.\n')
        sys.exit(1)
