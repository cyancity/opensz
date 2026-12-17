#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Fit licensed exhaust timbres to the existing Web Audio engine banks.

No network access. Use the exact recordings credited in public/audio/engine/CREDITS.md.
The profile's revHz and cylinder count determine cadence, not the donor car.
Requires the same NumPy + Node + FFmpeg/libvorbis setup as synth_engine.py.
"""
import argparse
import hashlib
from pathlib import Path
import subprocess

import numpy as np

from synth_engine import (SR, load_profiles, seed_for, synth_ice_band, write_ogg)

# IDs and hashes of the reviewed, unmodified Freesound HQ files.
SOURCES = {
    '754775': '6bb2ac28ffb644be408ed5a04a889a752f01e25c7948a0e6b5698d4b03d7f48f',
    '43483': '99613b1bcd85cae1b84e661adcf7807797ef18604ad096d6a6644e008d36589a',
    '90404': '7bf857bc72131b3dfb0e8b3cd9d3793280f9fe11ed7752f0efe530f2272c2d8a',
    '415276': 'e3c26e1448bc82b069777a6b23bc323d5a08b470cc3e3fdcd15f4a6dd0e38bbb',
    '669622': 'fe89840499181282ecaf837201c81cf7cdcffacefa2af6f453d9c29b530f94c0',
}

# A guide curve tells the pitch tracker which exhaust harmonic to follow.
# Each pair is (s, Hz) in the recording. We never splice in a complete run-up.
PORSCHE = [
    [(2.82, 60), (3.12, 60), (3.6, 56), (3.87, 58)],
    [(3.94, 122), (4.24, 145), (4.55, 181), (4.88, 216)],
    [(4.72, 200), (5.10, 232), (5.58, 256), (5.93, 274)],
    [(5.12, 233), (5.53, 254), (6.01, 277)],
]
BMW = [
    [(70.12, 53.5), (71.3, 59), (72.6, 63), (73.55, 66)],
    [(70.12, 107), (71.3, 119), (72.6, 127), (73.55, 132)],
    [(78.56, 173), (79.43, 210), (80.11, 236), (81.12, 272)],
    [(81.35, 281), (82.65, 324), (83.71, 355), (84.16, 366)],
]
MINI = [
    [(1.58, 37), (2.16, 59), (2.58, 63)],
    [(15.98, 59.5), (16.4, 59), (17.75, 58), (19.63, 57)],
    [(8.26, 134), (8.9, 135), (9.66, 131), (10.86, 121)],
    [(11.90, 145), (12.44, 173), (13.25, 171), (13.75, 175)],
]
V6 = [
    [(1.12, 72), (1.55, 78), (2.02, 81), (2.49, 79)],
    [(4.31, 104), (5.56, 116), (6.57, 130)],
    [(8.42, 198), (9.05, 212), (10.05, 236), (10.92, 254)],
    [(7.49, 356), (7.97, 372), (8.53, 401), (9.56, 445)],
]
# The two twelve-cylinder voices follow different orders of the same
# licensed recording. The shorter, brighter take is reserved for the hybrid.
V12 = [
    [(7.38, 86), (8.02, 85), (9.11, 83), (10.11, 78)],
    [(3, 164), (3.6, 163), (4.55, 168), (5.28, 173)],
    [(2.58, 287), (3.02, 271), (3.64, 275), (4.51, 281), (5.25, 284)],
    [(2.53, 408), (2.9, 392), (3.56, 378), (4.25, 388), (5.23, 397)],
]
HYBRID = [
    V12[0], V12[2],
    [(2.65, 406), (3.02, 382), (3.68, 382), (4.69, 388), (5.3, 402)],
    [(1.39, 465), (1.55, 506), (1.72, 516), (1.9, 501), (2.1, 471), (2.25, 450)],
]
# Coefficients mix the recorded mechanical layer with this project's own
# per-vehicle pulses. Off-throttle gets a quieter, more muffled exhaust.
BANKS = {
    'emira-v6': ('754775', V6, .91, .87),
    'svj': ('43483', V12, .89, .73),
    'revuelto': ('43483', HYBRID, .79, 1.02),
    'gt3-arrow': ('90404', PORSCHE, .91, 1.16),
    '964-flat6': ('90404', PORSCHE, .86, .72),
    'm4-f82': ('415276', BMW, .92, 1.00),
    'fit-spoon': ('669622', MINI, .65, 1.00),
}


def decode(path):
    return np.frombuffer(subprocess.run([
        'ffmpeg', '-nostdin', '-v', 'error', '-threads', '1', '-i', str(path),
        '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1',
    ], check=True, capture_output=True).stdout, dtype='<f4').astype(float)


def normalized(x):
    x = x - np.mean(x)
    return x / max(1.e-9, np.std(x))


def band(x, lo, hi):
    # Smooth slopes keep transient harmonics. The loop is built after this.
    frequencies = np.fft.rfftfreq(len(x), 1 / SR)
    hp = (frequencies / lo) ** 4
    filt = hp / (1 + hp) / (1 + (frequencies / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * filt, n=len(x))


def trace(clip, knots):
    times, target = np.array(knots).T
    start, end = times[0], times[-1]
    # A longer window helps at idle. Refine a local peak to sub-Hz resolution.
    half = round(SR * (.094 if min(target) < 80 else .068))
    window = np.hanning(half * 2)
    fft_size = 16384
    df = SR / fft_size
    centres = np.arange(round(start * SR), round(end * SR), SR // 60)
    expected = np.interp(centres / SR, times, target)
    found = []
    for mid, hint in zip(centres, expected):
        mag = abs(np.fft.rfft(clip[mid-half:mid+half] * window, fft_size))
        spread = max(4, hint * .045)
        left = round((hint - spread) / df)
        right = round((hint + spread) / df) + 1
        j = left + np.argmax(mag[left:right])
        a, b, c = np.log(1.e-10 + mag[j-1:j+2])
        offset = np.clip(.5 * (a - c) / min(a - 2*b + c, -1.e-8), -.5, .5)
        f = (j + offset) * df
        found.append(f if abs(f - hint) < spread else hint)
    hz = np.convolve(np.pad(found, 3, mode='edge'), [1,2,3,4,3,2,1], mode='valid') / 16
    ix = np.arange(round(start * SR), round(end * SR))
    cycles = np.cumsum(np.interp(ix, centres, hz)) / SR
    return clip[ix], cycles - cycles[0]


def retime(track, target):
    # Sample at equal engine-angle increments instead of equal time. This
    # removes the donor acceleration while preserving the timbre and burble.
    x, cycles = track
    out_cycles = np.arange(0, cycles[-1], target / SR)
    return np.interp(out_cycles, cycles, x)


def splice(samples, hz):
    # Leave an even number of ignition pulses in the complete loop.
    overlap = min(round(.15 * SR), len(samples) // 4)
    count = 2 * int((len(samples) - overlap) * hz / SR / 2)
    if count < 6:
        raise ValueError('sample too short')
    size = round(count * SR / hz)
    blend = .5 - .5 * np.cos(np.linspace(0, np.pi, overlap))
    out = samples[:size].copy()
    out[:overlap] = samples[size:size+overlap] * (1-blend) + samples[:overlap] * blend
    # Start each slot at a consistent phase. This avoids a deep bass notch
    # when two adjacent bands overlap in the player's acceleration ramp.
    ang = np.angle(np.fft.rfft(out)[count])
    return np.roll(out, round(ang * size / (2 * np.pi * count)))


def render(profile, settings, index, label, tracks):
    cfg, rpm = settings['synth'], settings['revHz'][index]
    _, _, weight, brightness = BANKS[profile]
    on = label == 'on'
    hz = rpm * cfg['cylinders'] / 120
    raw = retime(tracks[profile, index], hz)
    # Preserve the lower orders in the cabin and roll off the harsh top
    # on lift-off. Split the electrical noise floor from the low exhaust.
    hi = min(10200, (1650 + 1830 * index) * brightness)
    direct = normalized(band(raw, min(45, hz * .37), hi if on else hi * .45))
    synth = synth_ice_band(cfg, rpm, index, on, seed_for(profile, index, label))
    base = normalized(band(synth, max(67, hz * .93), hi if on else hi * .42))
    # Give each bank a different lift texture and retain the profile's own
    # ignition roughness instead of substituting an unrelated engine.
    if not on:
        direct = direct[len(direct) // 14:]
        weight -= .07
    n = min(len(direct), len(base))
    mix = splice(direct[:n] * weight + base[:n] * (1 - weight), hz)
    # One-page Vorbis streams can lose their final partial packet in
    # Chromium. Span a second page, repeating only complete cycles.
    return np.tile(mix, int(np.ceil(1.04 * SR / len(mix))))

def bake(inputs, output, names):
    if output.exists() and any(output.iterdir()):
        raise SystemExit("Choose an empty output directory for the comparison.")
    profiles = load_profiles()
    # Only the decode cache is keyed by recording. Reusing the first car's
    # pitch curve here would silently change the second car in a full bake.
    tracks, clips = {}, {}
    for name in names:
        source, rows, *_ = BANKS[name]
        if source not in clips:
            path = inputs / (source + '.mp3')
            if hashlib.sha256(path.read_bytes()).hexdigest() != SOURCES[source]:
                raise SystemExit("Unrecognized source " + source)
            clips[source] = decode(path)
        for i, row in enumerate(rows):
            tracks[name, i] = trace(clips[source], row)
    for name in names:
        settings = profiles[name]
        if len(settings['revHz']) != len(BANKS[name][1]):
            raise ValueError('Engine bands changed: ' + name)
        size, jump, peak = 0, 0., 0.
        for i in range(len(settings['revHz'])):
            for label in ('on', 'off'):
                file = output / settings['loopDir'] / (str(i) + '_' + label + '.ogg')
                loop = render(name, settings, i, label, tracks)
                size += write_ogg(loop, file, -12.5 if label == 'on' else -17)
                actual = decode(file)
                if len(actual) != len(loop):
                    raise ValueError('decoder lost the loop end ' + str(file))
                jump = max(jump, abs(actual[0] - actual[-1]))
                peak = max(peak, np.max(abs(actual)))
                if not np.all(np.isfinite(actual)) or len(actual) < .24 * SR:
                    raise ValueError('invalid output ' + str(file))
        print(name, size, 'bytes, max seam step %.3f, max peak %.3f' % (jump, peak))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inputs', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--profile', choices=sorted(BANKS), action='append')
    args = parser.parse_args()
    bake(args.inputs, args.output, args.profile or list(BANKS))
