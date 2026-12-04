"""Independent UTC timing comparisons; no phase or clock corrections are applied."""
import datetime as dt

import numpy as np

from predict import predict


def epoch(value):
    return int(dt.datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp())


def compare(station, case):
    rows = case['events'] if case['method'] == 'events' else case['heights']
    times = [epoch(row['time']) for row in rows]
    first, last = min(times) - 14400, max(times) + 14400
    values = np.array(predict({'first': first, 'last': last, 'interval': 900,
                               'latitude': station['latitude'],
                               'constituents': station['constituents']}))
    if case['method'] == 'events':
        extrema = {'H': [], 'L': []}
        for index in range(1, len(values) - 1):
            a, b, c = values[index - 1:index + 2]
            kind = 'H' if b > a and b >= c else 'L' if b < a and b <= c else None
            if kind:
                offset = .5 * (a - c) / (a - 2 * b + c)
                extrema[kind].append(first + (index + offset) * 900)
        errors, matched = [], set()
        for row in rows:
            time = epoch(row['time'])
            nearest = min(extrema[row['kind']], key=lambda value: abs(value - time))
            if abs(nearest - time) > 3 * 3600 or nearest in matched:
                raise ValueError('Missing or reused like-for-like reference event')
            matched.add(nearest)
            errors.append((nearest - time) / 60)
        return {'events': len(errors), 'median_lateness_minutes': float(np.median(errors)),
                'min_lateness_minutes': float(min(errors)), 'max_lateness_minutes': float(max(errors)),
                'acceptable': bool(np.median(np.abs(errors)) <= 15 and max(np.abs(errors)) <= 30)}
    if case['method'] != 'hourly':
        raise ValueError('Unknown timing comparison')
    reference = np.array([row['height_m'] for row in rows])
    reference -= reference.mean()
    scores = []
    for offset in range(-120, 121, 15):
        model = values[[(time + offset * 60 - first) // 900 for time in times]]
        model = model - model.mean()
        scores.append((offset, float(np.sqrt(np.mean((model - reference) ** 2)))))
    best = min(scores, key=lambda row: row[1])
    rms = dict(scores)[0]
    # A negative evaluation offset means model(t-60min) matches reference(t):
    # model features are early, and a plotted curve would move LATER, not earlier.
    return {'samples': len(rows), 'zero_shift_rms_m': rms,
            'best_evaluation_offset_minutes': best[0], 'best_rms_m': best[1],
            'acceptable': rms <= .08 and abs(best[0]) <= 15}
