#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Interior EV loops built from the two CC0 recordings in engine/CREDITS.md.

The two cars share donor recordings, not a motor or a calibrated dyno sweep.
Only the engine bank moves with the rotor. The runtime mixes road and wind
independently. Use an empty directory to audition, never write over a bank.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np

from mix_engine import SR, band, decode, load_profiles, normalized, seed_for, write_ogg


SOURCES = {
    '324119': 'daad27c1885234b731eaede9cfd40287247215dd17eae97fffbd6952f2fa2c33',
    '761685': '829df9ee2a528c982765c6955a6da60256b27c5806af28ca0359da194c94fe0b',
}


def source(inputs, name):
    path = inputs / (name + '.mp3')
    if hashlib.sha256(path.read_bytes()).hexdigest() != SOURCES[name]:
        raise ValueError('Unexpected source ' + name)
    return decode(path)


def piece(samples, start, end, low, high):
    clip = samples[round(start * SR):round(end * SR)]
    return normalized(band(clip, low, high))


def texture(clip, n, rng, seconds=.19):
    """Periodically overlap short pieces at constant power, avoiding both
    repeating a complete acceleration and replaying a fixed road bump."""
    hop = round(seconds * SR / 2)
    window = np.sin(np.pi * (np.arange(2 * hop) + .5) / (2 * hop))
    y = np.zeros(n)
    power = np.zeros(n)
    for k in range(0, n, hop):
        start = rng.integers(0, len(clip) - len(window))
        frame = clip[start:start + len(window)]
        idx = (np.arange(len(window)) + k) % n
        y[idx] += frame * window / np.clip(np.std(frame), .7, 1.6)
        power[idx] += window ** 2
    return normalized(y / np.sqrt(power))


def render(cabin, motor, name, key):
    rng = np.random.default_rng(seed_for(name, key))
    sport = name == 'evija-ev'
    n = SR * (4 if key == 'avas' else 3)

    def grain(x, start, end, low, high, secs):
        return texture(piece(x, start, end, low, high), n, rng, secs)

    if key == 'avas':
        # Low-speed exterior wash as heard inside. Keep its pulse broad and
        # quiet so stopping at a red light does not leave a sustained note.
        low = grain(cabin, 26.2, 35.8, 84, 330, .37)
        mid = grain(cabin, 20.8, 24.9, 225, 970, .28)
        alert = grain(motor, .16, 1.12, 362, 690, .27)
        return .68 * low + .48 * mid + (.24 if sport else .18) * alert

    top = key == 'run_1'
    a, b = (2.36, 4.86) if top else (.14, 1.23)
    low = grain(motor, a, b, 77 if sport else 69, 240, .25)
    hum = grain(motor, a, b, 260, 1080 if top else 760, .17)
    gear = grain(motor, a, b, 1160 if top else 685, 3450 if top else 2380, .14)
    bed = grain(cabin, 26.2, 35.8, 97, 490, .34)
    coil = grain(motor, a, b, 4500, 6900, .135)
    return (.66 * low + (.54 if sport else .42) * hum + (.31 if sport else .2) * gear
            + (.3 if sport else .6) * bed + (.059 if sport else .03) * coil)


def bake(inputs, output):
    if output.exists() and any(output.iterdir()):
        raise ValueError('Choose an empty output directory.')
    settings = load_profiles()
    cabin = source(inputs, '324119')
    motor = source(inputs, '761685')
    for name in ['modely-ev', 'evija-ev']:
        profile = settings[name]
        if profile['loopDir'] != name or len(profile['revHz']) != 2:
            raise ValueError('Unexpected EV profile')
        group = hashlib.sha256()
        for key in ['avas', 'run_0', 'run_1']:
            clip = render(cabin, motor, name, key)
            path = output / name / (key + '.ogg')
            level = (-28 if key == 'avas' else -16.5) - (1.5 if name == 'modely-ev' else 0)
            size = write_ogg(clip, path, target_db=level)
            actual = decode(path)
            jump = abs(actual[0] - actual[-1])
            if (len(actual) != len(clip) or not np.isfinite(actual).all() or
                    max(abs(actual)) >= .96 or jump > .09 or size > 300 * 1024):
                raise ValueError(f'Check {key}, peak {max(abs(actual)):.3f}, seam {jump:.3f}')
            group.update(path.read_bytes())
            print(name, key, size, 'bytes, seam %.4f, peak %.4f' % (jump, max(abs(actual))))
        print(name, group.hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inputs', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    bake(args.inputs, args.output)
