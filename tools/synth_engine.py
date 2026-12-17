#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Synthesize OpenSZ's engine loops from the local engine profiles.

Run: python tools/synth_engine.py --check             # render in a temporary directory
     python tools/synth_engine.py --profile revuelto # render only this engine
     python tools/synth_engine.py                     # regenerate all loops and pops
Requires Python with NumPy, Node.js and FFmpeg with libvorbis. No recordings.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

import numpy as np

SR = 44100
REPO = Path(__file__).resolve().parents[1]
PROFILES_JS = REPO / "src/audio/engine/profiles.js"
OUT_DIR = REPO / "public/audio/engine/loops"


def load_profiles():
    """Use an argument for the URL so spaces and quotes in paths are safe."""
    js = ("import(process.argv[1]).then(m => "
          "process.stdout.write(JSON.stringify(m.ENGINE_PROFILES)))")
    out = subprocess.run(
        ["node", "-e", js, PROFILES_JS.as_uri()], capture_output=True,
        encoding="utf-8", check=True)
    profiles = json.loads(out.stdout)
    folders = {"pops"}
    for key, prof in profiles.items():
        folder = prof["loopDir"]
        if (not folder or folder in (".", "..") or Path(folder).name != folder
                or folder in folders or prof["kind"] not in ("ice", "ev")):
            raise ValueError(f"Invalid profile or loop folder: {key}")
        folders.add(folder)
    return profiles


def seed_for(*parts):
    """Derive a stable seed across Python invocations."""
    key = json.dumps(parts, separators=(",", ":")).encode("utf-8")
    return int.from_bytes(hashlib.sha256(key).digest()[:4], "big")


def _h(b, a, n):
    """Frequency response of a biquad at rfft bins of length n."""
    w = 2.0 * np.pi * np.arange(n // 2 + 1) / n
    z1 = np.exp(-1j * w)
    z2 = z1 * z1
    return (b[0] + b[1] * z1 + b[2] * z2) / (a[0] + a[1] * z1 + a[2] * z2)


def fftfilt(b, a, x):
    """Apply a biquad in the frequency domain (LTI exact; the tiny circular
    wrap-around is harmless here because every loop is crossfade-wrapped)."""
    spec = np.fft.rfft(x)
    spec *= _h(b, a, len(x))
    return np.fft.irfft(spec, n=len(x))


def biquad(kind, f0, q=0.707):
    w = 2.0 * np.pi * min(f0, SR * 0.45) / SR
    cw, sw = np.cos(w), np.sin(w)
    alpha = sw / (2.0 * q)
    if kind == "lp":
        b0, b1, b2 = (1 - cw) / 2, 1 - cw, (1 - cw) / 2
    elif kind == "hp":
        b0, b1, b2 = (1 + cw) / 2, -(1 + cw), (1 + cw) / 2
    elif kind == "bp":
        b0, b1, b2 = alpha, 0.0, -alpha
    else:
        raise ValueError(kind)
    a0, a1, a2 = 1 + alpha, -2 * cw, 1 - alpha
    return ([b0 / a0, b1 / a0, b2 / a0], [1.0, a1 / a0, a2 / a0])


def filter_pair(x, hp_hz, lp_hz, order=2):
    """hp/lp chain implemented with cascaded biquads, single rfft pass."""
    n = len(x)
    bhp, ahp = biquad("hp", hp_hz)
    blp, alp = biquad("lp", lp_hz)
    h = (_h(bhp, ahp, n) * _h(blp, alp, n)) ** order
    spec = np.fft.rfft(x) * h
    return np.fft.irfft(spec, n=n)


def spectral_tilt(x, ref_hz, db_per_oct):
    """Apply a smooth tilt around ref_hz in the frequency domain (single rfft)."""
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(len(x), 1.0 / SR)
    with np.errstate(divide="ignore", invalid="ignore"):
        ratio = np.maximum(freqs, 20.0) / max(ref_hz, 20.0)
    gain = np.power(ratio, db_per_oct / 6.0206)  # dB/oct -> exponent of 2
    spec *= gain
    return np.fft.irfft(spec, n=len(x))


def resonant_bank(x, freqs, q, gain):
    """Sum of narrow bandpass resonances, returns the resonance layer only."""
    n = len(x)
    h = np.zeros(n // 2 + 1, dtype=complex)
    for f in freqs:
        b, a = biquad("bp", f, q)
        h += _h(b, a, n)
    spec = np.fft.rfft(x) * h
    return np.fft.irfft(spec, n=n) * gain


def wrap_to_loop(x, loop_len, fade=256):
    """Cut x to loop_len samples, crossfading the tail into the head so the
    loop is seamless. x must be longer than loop_len + fade."""
    head = x[:loop_len].copy()
    tail = x[loop_len:loop_len + fade]
    t = np.linspace(0.0, 1.0, fade, endpoint=False)
    head[:fade] = head[:fade] * t + tail * (1.0 - t)
    return head


def soft_clip(x, drive):
    return np.tanh(x * drive) / np.tanh(np.array(drive))


def write_ogg(pcm, path, target_db=-12.0):
    """Normalize to an RMS level (not peak — peak normalization would erase
    the loudness difference between on/off throttle loops). A transparent
    soft limiter (tanh around 0.95) then re-normalization tames the high
    crest factor of idle pulse trains without clipping."""
    target = 10.0 ** (target_db / 20.0)
    for _ in range(2):
        rms = float(np.sqrt(np.mean(pcm ** 2)))
        if rms > 0:
            pcm = pcm * (target / rms)
        pcm = 0.95 * np.tanh(pcm / 0.95)
    pcm16 = np.clip(pcm, -1.0, 1.0)
    pcm16 = (pcm16 * 32767.0).astype("<i2")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-f", "s16le",
         "-ar", str(SR), "-ac", "1", "-i", "pipe:0", "-threads", "1",
         "-fflags", "+bitexact", "-flags:a", "+bitexact",
         "-c:a", "libvorbis", "-q:a", "4", "-ac", "1", path],
        input=pcm16.tobytes(), check=True)
    return os.path.getsize(path)


# ------------------------------------------------------------------- ICE

def fire_schedule(rpm, cylinders, crossplane, duration, rng, weak_prob,
                  lobe_scatter):
    """Return list of (time_s, amplitude) ignition events.
    Four-stroke: mean fire rate = rpm/60 * cylinders/2.
    Crossplane inline-4: 270-180-90-180 deg pattern over 720 deg of crank.
    """
    mean_rate = rpm / 60.0 * cylinders / 2.0
    crank_hz = rpm / 60.0  # crank revolutions per second
    if crossplane:
        degs = [270.0, 180.0, 90.0, 180.0]
        intervals = [d / 360.0 / crank_hz for d in degs]
    else:
        intervals = [1.0 / mean_rate] * cylinders
    events = []
    t = 0.0
    k = 0
    while t < duration:
        amp = 1.0 + rng.uniform(-lobe_scatter, lobe_scatter)
        if rng.random() < weak_prob:
            amp *= 0.6  # lean misfire on overrun
        events.append((t, amp))
        t += intervals[k % len(intervals)]
        k += 1
    return events, mean_rate


def pulse_train(events, pulse_sharp, attack_exp, decay_exp, mean_rate, duration):
    """Sum of exp-decay ignition pulses with fast attack."""
    n = int(duration * SR)
    x = np.zeros(n)
    # pulse width scales with firing interval so high rpm is a continuous wail
    interval = 1.0 / mean_rate
    tau_d = (interval / decay_exp) * (1.6 - pulse_sharp)
    tau_d = max(tau_d, 0.0008)
    tau_a = min(max(interval / attack_exp, 0.0003), 0.005)
    plen = int(min(tau_d * 6.0, 0.04) * SR)
    plen = max(plen, int(0.004 * SR))
    t = np.arange(plen) / SR
    shape = (1.0 - np.exp(-t / tau_a)) * np.exp(-t / tau_d)
    shape /= shape.max()
    for t0, amp in events:
        i0 = int(t0 * SR)
        i1 = min(i0 + plen, n)
        seg = plen if i1 - i0 == plen else i1 - i0
        x[i0:i1] += shape[:seg] * amp
    return x


def synth_ice_band(synth, rpm, band_idx, on, seed):
    rng = np.random.default_rng(seed)
    cyl = synth["cylinders"]
    cross = bool(synth.get("crossplane") or not synth.get("even", True))

    # loop length: integer number of full firing cycles
    crank_hz = rpm / 60.0
    cycle_len = 2.0 / crank_hz  # 720 deg of crank = one full firing pattern
    if rpm < 2000:
        target = 2.2
    elif rpm < 5000:
        target = 1.6
    else:
        target = 1.15
    cycles = max(2, int(round(target / cycle_len)))
    loop_len = cycles * cycle_len
    fade_t = 0.05
    duration = loop_len + fade_t + 0.02

    weak_prob = 0.0 if on else 0.2
    scatter = synth.get("lobeScatter", 0.05)
    events, mean_rate = fire_schedule(rpm, cyl, cross, duration, rng,
                                      weak_prob, scatter)

    x = pulse_train(events, synth.get("pulseSharp", 0.7),
                    synth.get("attackExp", 20), synth.get("decayExp", 5.5),
                    mean_rate, duration)
    # throttle-on burns a touch harder before distortion; the loudness gap
    # itself comes from the per-file RMS target (on loops sit higher).
    x *= 1.1 if on else 0.95

    # exhaust thump: the raw pulse comb low-passed around the first firing
    # harmonics. Mixed in after the band filtering (which would otherwise
    # hp-gut the fundamental), it carries the perceived pitch — this is the
    # "idle thump" of a real exhaust.
    thump = x.copy()
    for _ in range(2):
        b, a = biquad("lp", min(mean_rate * 2.5, 900.0), 0.9)
        thump = fftfilt(b, a, thump)

    # harmonic tilt
    tilt = synth.get("harmonicTilt", -5)
    x = spectral_tilt(x, mean_rate, tilt)

    # metallic resonance 2-4 kHz
    met = synth.get("metallic", 0.0)
    if met > 0:
        f0 = 2100.0 * (0.9 + 0.2 * rng.random())
        layer = resonant_bank(x, [f0, f0 * 1.27, f0 * 1.55], q=18, gain=met)
        x = x + layer * 0.55

    n = len(x)
    t = np.arange(n) / SR

    # rasp: bandpassed noise with rpm-synced AM
    rasp = synth.get("rasp", 0.0)
    if rasp > 0:
        lo, hi = synth.get("raspHz", [1800, 4200])
        noise = rng.standard_normal(n)
        b, a = biquad("hp", lo, 0.9)
        noise = fftfilt(b, a, noise)
        b, a = biquad("lp", hi, 0.9)
        noise = fftfilt(b, a, noise)
        am = 0.5 + 0.5 * np.sin(2 * np.pi * mean_rate * t + rng.uniform(0, 6.28))
        noise *= (0.35 + 0.65 * am)
        noise /= max(np.max(np.abs(noise)), 1e-9)
        x += noise * rasp * 0.5 * (1.0 if on else 0.6)

    # fan noise (air-cooled 964): broadband + blade pass tone
    fan = synth.get("fanNoise", 0.0)
    if fan > 0:
        noise = rng.standard_normal(n)
        b, a = biquad("lp", 3000.0)
        noise = fftfilt(b, a, noise)
        noise /= max(np.max(np.abs(noise)), 1e-9)
        blade_hz = crank_hz * 11.0  # 11-blade fan on crank pulley
        blade = np.sin(2 * np.pi * blade_hz * t)
        x += noise * fan * 0.35 + blade * fan * 0.12

    # turbo hiss (throttle-on only, high-passed)
    turbo = synth.get("turboHiss", 0.0)
    if turbo > 0 and on:
        noise = rng.standard_normal(n)
        b, a = biquad("hp", 4500.0)
        noise = fftfilt(b, a, noise)
        noise /= max(np.max(np.abs(noise)), 1e-9)
        x += noise * turbo * 0.4

    # supercharger whine: rotor spins at several times crank speed
    sc = synth.get("superchargerWhine", 0.0)
    if sc > 0:
        rotor = crank_hz * 4.6
        whine = np.sin(2 * np.pi * rotor * t) * 1.0 \
            + np.sin(2 * np.pi * rotor * 2 * t) * 0.3
        x += whine * sc * 0.16 * (1.0 if on else 0.55)

    # exhaust airflow noise, high-passed
    nm = synth.get("noiseMix", 0.2)
    if nm > 0:
        noise = rng.standard_normal(n)
        b, a = biquad("hp", synth.get("noiseHpHz", 900))
        noise = fftfilt(b, a, noise)
        noise /= max(np.max(np.abs(noise)), 1e-9)
        x += noise * nm * 0.45 * (1.0 if on else 0.6)

    # band filter: filterHzByBand entries are [hpHz, lpHz]
    fb = synth["filterHzByBand"][band_idx]
    x = filter_pair(x, fb[0], fb[1], order=2)

    # distortion
    drive = synth.get("driveOn" if on else "driveOff", 2.0)
    x = soft_clip(x, drive)

    # mix the clean thump back in, post-distortion, level-matched to the body
    rms_x = float(np.sqrt(np.mean(x ** 2)))
    rms_t = float(np.sqrt(np.mean(thump ** 2)))
    if rms_t > 1e-9:
        x += thump * (0.45 * rms_x / rms_t) * (1.0 if on else 0.7)

    # seamless loop wrap
    n_loop = int(round(loop_len * SR))
    x = wrap_to_loop(x, n_loop, fade=int(fade_t * SR))
    return x


# -------------------------------------------------------------------- EV

def synth_ev_run(synth, rpm, seed):
    rng = np.random.default_rng(seed)
    duration = 2.0
    n = int(duration * SR)
    t = np.arange(n) / SR
    order = synth.get("whineOrder", 12)
    tilt = synth.get("whineTilt", -9)
    f1 = rpm / 60.0 * order

    def harm_gain(mult):
        return 10.0 ** (tilt * np.log2(mult) / 20.0) if mult > 1 else 1.0

    x = np.zeros(n)
    phase = 2 * np.pi * f1 * t
    x += np.sin(phase)
    x += np.sin(2 * phase) * harm_gain(2)
    x += np.sin(3 * phase) * harm_gain(3)
    # subtle pitch shimmer so the loop isn't sterile
    x *= 1.0 + 0.02 * np.sin(2 * np.pi * 3.1 * t)

    car = synth.get("carrier", 0.5)
    if car > 0:
        noise = rng.standard_normal(n)
        b, a = biquad("bp", 8000.0, q=4.0)
        cn = fftfilt(b, a, noise)
        cn /= max(np.max(np.abs(cn)), 1e-9)
        x += cn * car * 0.35

    hiss = synth.get("hiss", 0.1)
    if hiss > 0:
        noise = rng.standard_normal(n)
        noise /= max(np.max(np.abs(noise)), 1e-9)
        x += noise * hiss

    hp, lp = synth.get("filterHz", [900, 7500])
    x = filter_pair(x, hp, lp, order=2)
    x = soft_clip(x, 1.4)
    x = wrap_to_loop(x, n - int(0.05 * SR), fade=int(0.05 * SR))
    return x


def synth_avas(seed, dur=3.5):
    """Futuristic pedestrian warning: two close sines beating over a soft
    filtered-noise bed, slow breathing amplitude."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    f_a, f_b = 390.0, 407.0
    breath = 0.55 + 0.45 * np.sin(2 * np.pi * (1.0 / dur) * 2 * t - np.pi / 2)
    x = (np.sin(2 * np.pi * f_a * t) + np.sin(2 * np.pi * f_b * t)) * 0.5
    x *= breath
    noise = rng.standard_normal(n)
    b, a = biquad("lp", 1200.0)
    noise = fftfilt(b, a, noise)
    noise /= max(np.max(np.abs(noise)), 1e-9)
    x += noise * 0.18
    b, a = biquad("hp", 250.0)
    x = fftfilt(b, a, x)
    x *= 0.55
    x = wrap_to_loop(x, n - int(0.08 * SR), fade=int(0.08 * SR))
    return x


# ------------------------------------------------------------------ pops

def synth_pop(shape, variant, seed):
    rng = np.random.default_rng(seed)
    dur = [0.22, 0.3, 0.38][variant]
    n = int(dur * SR)
    t = np.arange(n) / SR

    if shape == "sharp":
        # mid-frequency noise crack, very fast decay + HF snap
        body_len = [0.09, 0.13, 0.17][variant]
        noise = rng.standard_normal(n)
        b, a = biquad("bp", 1400 + variant * 500, q=1.6)
        body = fftfilt(b, a, noise)
        env = np.exp(-t / (body_len / 3.0))
        x = body * env
        snap = np.zeros(n)
        m = int(0.012 * SR)
        snap[:m] = rng.standard_normal(m) * np.exp(-np.arange(m) / (0.002 * SR))
        b, a = biquad("hp", 2500.0)
        snap = fftfilt(b, a, snap)
        x = x * 0.8 + snap * 0.7
    elif shape == "boom":
        # low sine sweep 80->40 Hz thump + noise burst
        f0, f1 = 80.0, 40.0
        k = (f1 - f0) / dur
        phase = 2 * np.pi * (f0 * t + 0.5 * k * t * t)
        sweep = np.sin(phase) * np.exp(-t / (dur / 3.5))
        noise = rng.standard_normal(n)
        b, a = biquad("bp", 700.0, q=1.2)
        burst = fftfilt(b, a, noise) * np.exp(-t / 0.03)
        x = sweep * 1.2 + burst * 0.5
    elif shape == "dry":
        # clap-like: short filtered noise burst + quick echo slap
        noise = rng.standard_normal(n)
        b, a = biquad("bp", 1100.0, q=2.5)
        body = fftfilt(b, a, noise) * np.exp(-t / 0.028)
        echo = np.zeros_like(body)
        d = int(0.021 * SR)
        echo[d:] = body[:-d] * 0.4
        x = body + echo
    elif shape == "hollow":
        # hollow can resonance: damped sine at ~320 Hz + noise pop
        ring = np.sin(2 * np.pi * 300.0 * t) * np.exp(-t / 0.05)
        ring += np.sin(2 * np.pi * 451.0 * t) * np.exp(-t / 0.037) * 0.5
        noise = rng.standard_normal(n)
        b, a = biquad("bp", 900.0, q=1.4)
        burst = fftfilt(b, a, noise) * np.exp(-t / 0.02)
        x = ring * 0.9 + burst * 0.6
    else:
        raise ValueError(shape)

    # exhaust resonance tail common to all
    tailf = 240.0 + variant * 60.0
    x += np.sin(2 * np.pi * tailf * t) * np.exp(-t / 0.09) * 0.25
    x = soft_clip(x, 2.2)
    # hard fade the last 15 ms to zero to avoid click on one-shot playback
    m = int(0.015 * SR)
    x[-m:] *= np.linspace(1.0, 0.0, m)
    return x


# ------------------------------------------------------------ self-check

def analyze(path, fire_hint=None):
    """Decode ogg with ffmpeg.
    Returns (duration, rms, low_peak): low_peak is the dominant spectral line
    in the low band around the firing frequency (where the ignition pulse
    train lives); broadband layers dominate the full spectrum and would make
    a naive argmax meaningless."""
    out = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-threads", "1", "-i", path, "-f", "f32le", "-ac", "1",
         "-ar", str(SR), "-"], capture_output=True, check=True)
    raw = np.frombuffer(out.stdout, dtype="<f4")
    if len(raw) == 0:
        return 0.0, 0.0, 0.0
    dur = len(raw) / SR
    rms = float(np.sqrt(np.mean(raw ** 2)))
    spec = np.abs(np.fft.rfft(raw * np.hanning(len(raw))))
    freqs = np.fft.rfftfreq(len(raw), 1.0 / SR)
    hi = max(250.0, (fire_hint or 0.0) * 1.8)
    band = (freqs >= 30.0) & (freqs <= hi)
    if not np.any(band):
        return dur, rms, 0.0
    idx = np.argmax(spec[band])
    peak_f = float(freqs[band][idx])
    return dur, rms, peak_f


def generate(output, profiles, *, shared=True):
    report = []  # (path, size, dur, rms, peak_f)
    checks = []

    ice = {k: p for k, p in profiles.items() if p.get("kind") == "ice"}
    ev = {k: p for k, p in profiles.items() if p.get("kind") == "ev"}
    print(f"profiles: {len(ice)} ICE, {len(ev)} EV")

    for pid, prof in ice.items():
        synth = prof["synth"]
        for idx, rpm in enumerate(prof["revHz"]):
            fire_hz = rpm / 60.0 * synth["cylinders"] / 2.0
            for onoff, on in (("on", True), ("off", False)):
                seed = seed_for(pid, idx, onoff)
                x = synth_ice_band(synth, rpm, idx, on, seed)
                rel = os.path.join(prof["loopDir"], f"{idx}_{onoff}.ogg")
                path = output / rel
                # on-throttle loops sit ~4.5 dB above off-throttle loops
                size = write_ogg(x, path, target_db=-11.0 if on else -15.5)
                dur, rms, peak_f = analyze(path, fire_hz)
                report.append((rel, size, dur, rms, peak_f))
                print(f"  {rel}: {size/1024:.0f}KB dur={dur:.2f}s "
                      f"rms={rms:.3f} peak={peak_f:.0f}Hz")
                checks.append({
                    "file": rel, "rpm": rpm, "band": idx, "on": on,
                    "fireHz": fire_hz, "peak": peak_f, "rms": rms,
                    "size": size, "dur": dur,
                })

    for pid, prof in ev.items():
        synth = prof["synth"]
        for idx, rpm in enumerate(prof["revHz"]):
            x = synth_ev_run(synth, rpm, seed_for(pid, idx))
            rel = os.path.join(prof["loopDir"], f"run_{idx}.ogg")
            path = output / rel
            size = write_ogg(x, path)
            dur, rms, peak_f = analyze(path)
            report.append((rel, size, dur, rms, peak_f))
            print(f"  {rel}: {size/1024:.0f}KB dur={dur:.2f}s "
                  f"rms={rms:.3f} peak={peak_f:.0f}Hz")
        x = synth_avas(seed_for(pid, "avas"))
        rel = os.path.join(prof["loopDir"], "avas.ogg")
        path = output / rel
        size = write_ogg(x, path, target_db=-22.0)  # pedestrian warning: quiet
        dur, rms, peak_f = analyze(path)
        report.append((rel, size, dur, rms, peak_f))
        print(f"  {rel}: {size/1024:.0f}KB dur={dur:.2f}s "
              f"rms={rms:.3f} peak={peak_f:.0f}Hz")

    shapes = ["sharp", "boom", "dry"] if shared else []
    for i, shape in enumerate(shapes):
        x = synth_pop(shape, i, 1234 + i)
        rel = os.path.join("pops", f"pop{i+1}.ogg")
        path = output / rel
        size = write_ogg(x, path, target_db=-9.0)  # one-shots can be hot
        dur, rms, peak_f = analyze(path)
        report.append((rel, size, dur, rms, peak_f))
        print(f"  {rel}: {size/1024:.0f}KB dur={dur:.2f}s "
              f"rms={rms:.3f} peak={peak_f:.0f}Hz")

    # -------- numeric self-check summary --------
    print("\n== self-check ==")
    oversize = [r for r in report if r[1] > 300 * 1024]
    print(f"files over 300KB: {len(oversize)}")
    for r in oversize:
        print(f"  OVERSIZE {r[0]}: {r[1]/1024:.0f}KB")

    by_prof = {}
    for c in checks:
        by_prof.setdefault(Path(c["file"]).parent.name, []).append(c)
    ok = bool(report) and not oversize
    for rel, size, duration, rms, _ in report:
        if size == 0 or duration <= 0 or not np.isfinite(rms) or rms <= 0:
            print(f"  INVALID {rel}")
            ok = False
    for pid, cs in sorted(by_prof.items()):
        cs.sort(key=lambda c: (c["rpm"], not c["on"]))
        idle = [c for c in cs if c["band"] == 0]
        for c in idle:
            fh = c["fireHz"]
            # dominant spectral line should sit near the firing frequency
            hit = min(
                abs(c["peak"] - fh) / fh,
                abs(c["peak"] - 2 * fh) / (2 * fh),
                abs(c["peak"] - 3 * fh) / (3 * fh),
            )
            status = "ok" if hit < 0.25 else "MISS"
            if hit >= 0.25:
                ok = False
            print(f"  {pid} idle: fireHz={fh:.1f} peak={c['peak']:.1f}Hz "
                  f"relerr={hit:.2f} [{status}]")
        lo_on = next(c for c in cs if c["band"] == 0 and c["on"])
        hi_on = max((c for c in cs if c["on"]), key=lambda c: c["rpm"])
        trend = "ok" if hi_on["peak"] > lo_on["peak"] * 1.3 else "FAIL"
        if hi_on["peak"] <= lo_on["peak"] * 1.3:
            ok = False
        print(f"  {pid} peak rising idle->high: {lo_on['peak']:.0f} -> "
              f"{hi_on['peak']:.0f}Hz [{trend}]")
        for band in range(len(cs) // 2):
            on_c = next(c for c in cs if c["band"] == band and c["on"])
            off_c = next(c for c in cs if c["band"] == band and not c["on"])
            louder = on_c["rms"] > off_c["rms"]
            if not louder:
                ok = False
            print(f"  {pid} band{band} rms on={on_c['rms']:.3f} "
                  f"off={off_c['rms']:.3f} [{'ok' if louder else 'FAIL'}]")
    print(f"{len(report)} files: {'PASS' if ok else 'CHECK FAILURES ABOVE'}")
    return ok


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true",
                        help="Synthesize and verify loops without replacing existing assets.")
    parser.add_argument("--profile", help="Only render this profile ID, skipping shared pops.")
    options = parser.parse_args()
    profiles = load_profiles()
    if options.profile is not None:
        if options.profile not in profiles:
            parser.error("Unknown profile. Choose from: " + ", ".join(profiles))
        profiles = {options.profile: profiles[options.profile]}
    if options.check:
        with tempfile.TemporaryDirectory(prefix="opensz-audio-") as folder:
            return generate(Path(folder), profiles, shared=options.profile is None)
    return generate(OUT_DIR, profiles, shared=options.profile is None)


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
