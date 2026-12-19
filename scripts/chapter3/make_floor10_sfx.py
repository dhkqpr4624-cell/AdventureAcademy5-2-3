#!/usr/bin/env python3
"""Phase 11 · procedural SFX for Floor 10 that were not supplied (request: "제공하지 않은 효과음은 직접 제작").

    python3 -I scripts/chapter3/make_floor10_sfx.py public/assets/audio/sfx/unit3-f10

Every sound is synthesised here from noise / oscillators (no samples, no third-party audio) and written as
44.1 kHz mono MP3 (ffmpeg, -q:a 4). Loops are 16-bit WAV (no MP3 encoder padding). Peak-normalised to -3 dBFS; the game sets the playback level.
The lullaby is an original 8-bar music-box melody written for this game (not an existing song).
"""
import os
import subprocess
import sys
import tempfile

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
OUT = sys.argv[1]
rng = np.random.default_rng(1010)


def t(sec):
    return np.arange(int(SR * sec)) / SR


def env(n, a, d, sustain=0.0, r=None):
    """attack / decay (s) exponential envelope of n samples."""
    x = np.arange(n) / SR
    e = np.where(x < a, x / max(a, 1e-4), np.exp(-(x - a) / max(d, 1e-4)) * (1 - sustain) + sustain)
    if r:
        e *= np.clip((n / SR - x) / r, 0, 1)
    return e


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], btype="band", fs=SR, output="sos"), x)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, btype="low", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, btype="high", fs=SR, output="sos"), x)


def noise(sec):
    return rng.standard_normal(int(SR * sec))


def sweep_osc(f0, f1, sec, shape="sine"):
    f = np.geomspace(f0, f1, int(SR * sec))
    ph = 2 * np.pi * np.cumsum(f) / SR
    if shape == "saw":
        return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if shape == "tri":
        return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    return np.sin(ph)


def tvfilter(x, f_start, f_end, q=1.0, steps=48):
    """Band-pass whose centre moves from f_start to f_end (block-wise)."""
    out = np.zeros_like(x)
    n = len(x)
    edges = np.linspace(0, n, steps + 1).astype(int)
    fc = np.geomspace(f_start, f_end, steps)
    for i in range(steps):
        lo, hi = fc[i] / (1 + q), min(fc[i] * (1 + q), SR / 2 - 100)
        seg = bp(x[max(0, edges[i] - 2048):edges[i + 1]], lo, hi)
        out[edges[i]:edges[i + 1]] = seg[-(edges[i + 1] - edges[i]):]
    return out


def reverb(x, sec=1.2, mix=0.25):
    ir_n = int(SR * sec)
    ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / (SR * sec / 5))
    ir = lp(ir, 5000)
    wet = fftconvolve(x, ir)
    wet = np.concatenate([wet, np.zeros(1)])[: len(x) + ir_n]
    wet /= np.max(np.abs(wet)) + 1e-9
    dry = np.concatenate([x, np.zeros(ir_n)])
    return dry * (1 - mix) + wet * mix * np.max(np.abs(x))


def pad(x, sec):
    return np.concatenate([x, np.zeros(int(SR * sec))])


def mix(*parts):
    n = max(len(p) for p in parts)
    out = np.zeros(n)
    for p in parts:
        out[: len(p)] += p
    return out


def at(x, sec, total):
    out = np.zeros(int(SR * total))
    s = int(SR * sec)
    out[s:s + len(x)] += x[: len(out) - s]
    return out


def save(name, x):
    x = np.asarray(x, dtype=np.float64)
    x = x / (np.max(np.abs(x)) + 1e-9) * 10 ** (-3 / 20)
    if not name.endswith(".wav"):  # loops (.wav) keep their ends: they are seamless by construction
        fade = min(len(x), int(SR * 0.01))
        x[-fade:] *= np.linspace(1, 0, fade)
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, "a.wav")
        wavfile.write(wav, SR, (x * 32767).astype(np.int16))
        if name.endswith(".wav"):
            wavfile.write(os.path.join(OUT, name), SR, (x * 32767).astype(np.int16))
            print(name, round(len(x) / SR, 2), "s")
            return
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-ac", "1", "-ar", str(SR), "-q:a", "4", os.path.join(OUT, name)], check=True)
    print(name, round(len(x) / SR, 2), "s")


# ------------------------------------------------------------------ boss attacks
def claw_sweep():
    n = noise(0.9)
    whoosh = tvfilter(n, 300, 2600, q=0.8) * env(len(n), 0.32, 0.18)
    rip = hp(noise(0.35), 1800) * env(int(SR * 0.35), 0.005, 0.07)
    low = sweep_osc(120, 45, 0.6) * env(int(SR * 0.6), 0.01, 0.2)
    return reverb(mix(whoosh * 0.8, at(rip * 0.6, 0.33, 0.9), at(low * 0.7, 0.3, 0.9)), 0.8, 0.2)


def eye_charge():
    sec = 0.9
    whine = sweep_osc(220, 1400, sec, "tri") * np.linspace(0.1, 1, int(SR * sec)) ** 2
    shimmer = bp(noise(sec), 2000, 6000) * np.linspace(0, 0.6, int(SR * sec))
    hum = np.sin(2 * np.pi * 55 * t(sec)) * 0.4
    return reverb(mix(whine * 0.5, shimmer * 0.4, hum), 0.6, 0.2)


def beam_sweep():
    sec = 1.3
    x = t(sec)
    core = np.sin(2 * np.pi * (180 + 40 * np.sin(2 * np.pi * 7 * x)) * x) + 0.5 * sweep_osc(900, 600, sec, "saw")
    hiss = bp(noise(sec), 1500, 7000) * 0.7
    body = (core * 0.4 + hiss) * env(int(SR * sec), 0.05, 0.9, sustain=0.6, r=0.25)
    return reverb(body, 0.9, 0.25)


def burst():
    sec = 1.1
    boom = lp(noise(sec), 400) * env(int(SR * sec), 0.002, 0.25) * 2.2
    crack = hp(noise(0.12), 2500) * env(int(SR * 0.12), 0.001, 0.03)
    sub = sweep_osc(90, 35, 0.7) * env(int(SR * 0.7), 0.002, 0.25)
    return reverb(mix(boom, crack * 0.8, sub * 1.2), 1.2, 0.25)


def burst_chain():
    total = 1.6
    parts = [at(burst()[: int(SR * 1.0)] * (0.7 + 0.08 * i), 0.09 * i * 1.4, total) for i in range(5)]
    return mix(*parts)


# ------------------------------------------------------------------ barrier
def barrier_break():
    total = 1.8
    cracks = [at(hp(noise(0.05), 3000) * env(int(SR * 0.05), 0.001, 0.012), s, total) for s in (0.04, 0.12, 0.5, 0.56, 0.6)]
    shards = []
    for i in range(26):
        f = rng.uniform(2200, 7000)
        d = rng.uniform(0.08, 0.35)
        ping = np.sin(2 * np.pi * f * t(d)) * env(int(SR * d), 0.001, d / 4) * rng.uniform(0.2, 0.6)
        shards.append(at(ping, 0.84 + rng.uniform(0, 0.55), total))
    smash = at(bp(noise(0.6), 900, 9000) * env(int(SR * 0.6), 0.002, 0.12) * 1.4, 0.84, total)
    thud = at(sweep_osc(140, 50, 0.5) * env(int(SR * 0.5), 0.002, 0.15), 0.84, total)
    return reverb(mix(*cracks, *shards, smash, thud), 1.0, 0.3)


def barrier_hum():
    sec = 2.0
    x = t(sec)
    hum = np.sin(2 * np.pi * 110 * x) + 0.6 * np.sin(2 * np.pi * 165.5 * x) + 0.3 * np.sin(2 * np.pi * 220.5 * x)
    hum *= 0.6 + 0.4 * np.sin(2 * np.pi * 0.5 * x)  # 2 s period: seamless loop (all partials whole cycles in 2 s)
    return hum * 0.5


# ------------------------------------------------------------------ party skills
def sword_swing():
    n = noise(0.45)
    swish = tvfilter(n, 600, 4000, q=0.7) * env(len(n), 0.12, 0.08)
    ring = np.sin(2 * np.pi * 2350 * t(0.5)) * env(int(SR * 0.5), 0.001, 0.12) * 0.35
    hit = lp(noise(0.2), 900) * env(int(SR * 0.2), 0.001, 0.04)
    return reverb(mix(swish, at(hit, 0.16, 0.7), at(ring, 0.16, 0.7)), 0.5, 0.15)


def sword_thrust():
    n = noise(0.3)
    zip_ = tvfilter(n, 1200, 5000, q=0.6) * env(len(n), 0.06, 0.05)
    clang = (np.sin(2 * np.pi * 1900 * t(0.45)) + 0.6 * np.sin(2 * np.pi * 3170 * t(0.45))) * env(int(SR * 0.45), 0.001, 0.1) * 0.35
    hit = lp(noise(0.15), 1200) * env(int(SR * 0.15), 0.001, 0.03)
    return reverb(mix(zip_, at(hit, 0.07, 0.6), at(clang, 0.07, 0.6)), 0.5, 0.15)


def cannon():
    total = 1.0
    bang = mix(lp(noise(0.6), 700) * env(int(SR * 0.6), 0.001, 0.09) * 2, hp(noise(0.08), 2000) * env(int(SR * 0.08), 0.001, 0.015))
    sub = sweep_osc(110, 40, 0.5) * env(int(SR * 0.5), 0.001, 0.12)
    smoke = bp(noise(0.8), 300, 1500) * env(int(SR * 0.8), 0.05, 0.3) * 0.25
    return reverb(mix(at(bang, 0, total), at(sub, 0, total), at(smoke, 0.05, total)), 0.8, 0.2)


def ice():
    total = 1.0
    crack = hp(noise(0.06), 2500) * env(int(SR * 0.06), 0.001, 0.015)
    tinkles = [at(np.sin(2 * np.pi * rng.uniform(2500, 6500) * t(0.4)) * env(int(SR * 0.4), 0.001, 0.08) * rng.uniform(0.2, 0.5), rng.uniform(0.02, 0.35), total) for _ in range(14)]
    freeze = tvfilter(noise(0.5), 5000, 1500, q=0.5) * env(int(SR * 0.5), 0.01, 0.2) * 0.4
    return reverb(mix(at(crack, 0, total), at(freeze, 0, total), *tinkles), 0.9, 0.3)


def light_magic():
    sec = 1.2
    chord = sum(np.sin(2 * np.pi * f * t(sec)) for f in (523.25, 659.25, 783.99, 1046.5)) / 4
    chord *= env(int(SR * sec), 0.01, 0.35)
    shimmer = bp(noise(sec), 4000, 9000) * env(int(SR * sec), 0.005, 0.25) * 0.5
    rise = sweep_osc(400, 1600, 0.25) * env(int(SR * 0.25), 0.01, 0.1) * 0.3
    return reverb(mix(chord, shimmer, rise), 1.2, 0.35)


def magic_circle():
    sec = 1.4
    x = t(sec)
    tone = np.sin(2 * np.pi * (330 + 330 * np.minimum(1, x / 1.0)) * x) * 0.3
    sparkle = bp(noise(sec), 3000, 8000) * (0.2 + 0.3 * np.sin(2 * np.pi * 9 * x) ** 2)
    return reverb((tone + sparkle) * env(int(SR * sec), 0.3, 0.6, sustain=0.3, r=0.2), 1.0, 0.3)


def eagle_dive():
    total = 1.0
    whoosh = tvfilter(noise(0.5), 500, 3500, q=0.8) * env(int(SR * 0.5), 0.25, 0.06)
    cry = sweep_osc(2600, 1700, 0.3, "tri") * env(int(SR * 0.3), 0.02, 0.1) * 0.25
    hit = lp(noise(0.15), 1500) * env(int(SR * 0.15), 0.001, 0.03)
    return reverb(mix(at(cry, 0, total), at(whoosh, 0.05, total), at(hit, 0.28, total), at(whoosh * 0.7, 0.45, total), at(hit * 0.8, 0.7, total)), 0.6, 0.2)


# ------------------------------------------------------------------ final attack (blue beam)
def blue_beam_start():
    sec = 0.9
    rise = sweep_osc(200, 900, 0.25, "saw") * env(int(SR * 0.25), 0.02, 0.1) * 0.4
    blast = mix(lp(noise(0.7), 1200) * env(int(SR * 0.7), 0.002, 0.15) * 1.5, bp(noise(0.7), 2000, 8000) * env(int(SR * 0.7), 0.002, 0.2) * 0.6)
    return reverb(mix(at(rise, 0, sec), at(blast, 0.2, sec)), 1.0, 0.3)


def blue_beam_loop():
    sec = 2.0
    x = t(sec)
    core = np.sin(2 * np.pi * 220 * x) + 0.5 * np.sin(2 * np.pi * 330 * x) + 0.25 * np.sin(2 * np.pi * 440 * x)
    core *= 0.7 + 0.3 * np.sin(2 * np.pi * 2 * x)  # 4 cycles in 2 s: seamless
    # periodic band noise: filtered in the frequency domain (circular), so sample n-1 runs into sample 0
    spec = np.fft.rfft(noise(sec))
    freqs = np.fft.rfftfreq(int(SR * sec), 1 / SR)
    spec[(freqs < 1500) | (freqs > 6000)] = 0
    air = np.fft.irfft(spec, int(SR * sec))
    air = air / np.max(np.abs(air)) * (0.4 + 0.2 * np.sin(2 * np.pi * 1 * x))
    return core * 0.35 + air * 0.35


def blue_pulse():
    sec = 0.35
    thump = sweep_osc(240, 90, sec) * env(int(SR * sec), 0.002, 0.08)
    spark = bp(noise(sec), 3000, 9000) * env(int(SR * sec), 0.001, 0.04) * 0.5
    return mix(thump, spark)


def blue_beam_end():
    sec = 1.2
    fall = sweep_osc(500, 120, 0.8, "tri") * env(int(SR * 0.8), 0.01, 0.3) * 0.4
    air = bp(noise(sec), 1500, 6000) * env(int(SR * sec), 0.01, 0.3) * 0.4
    return reverb(mix(fall, air), 1.2, 0.35)


def final_burst():
    total = 3.2
    boom = lp(noise(2.5), 300) * env(int(SR * 2.5), 0.005, 0.6) * 2.5
    sub = sweep_osc(70, 25, 2.0) * env(int(SR * 2.0), 0.005, 0.7) * 1.4
    glass = bp(noise(1.5), 2500, 10000) * env(int(SR * 1.5), 0.002, 0.3) * 0.6
    chord = sum(np.sin(2 * np.pi * f * t(3.0)) for f in (261.6, 392.0, 523.3, 659.3, 784.0)) / 5 * env(int(SR * 3.0), 0.4, 1.2) * 0.5
    return reverb(mix(at(boom, 0, total), at(sub, 0, total), at(glass, 0, total), at(chord, 0.1, total)), 2.0, 0.35)


# ------------------------------------------------------------------ ending / misc
def name_rise():
    sec = 1.6
    notes = (784.0, 987.8, 1174.7)
    s = mix(*[at(np.sin(2 * np.pi * f * t(1.0)) * env(int(SR * 1.0), 0.005, 0.4) * 0.5, i * 0.12, sec) for i, f in enumerate(notes)])
    return reverb(s, 1.5, 0.4)


def soul_swallow():
    sec = 1.6
    suck = tvfilter(noise(sec), 3000, 200, q=0.8) * env(int(SR * sec), 0.9, 0.3) * 0.9
    low = sweep_osc(180, 50, sec) * env(int(SR * sec), 0.8, 0.4) * 0.6
    return reverb(mix(suck, low), 1.2, 0.3)


def silhouette_flash():
    sec = 1.2
    hit = lp(noise(0.5), 600) * env(int(SR * 0.5), 0.002, 0.12) * 1.5
    dissonant = (np.sin(2 * np.pi * 116.5 * t(sec)) + np.sin(2 * np.pi * 123.5 * t(sec))) * env(int(SR * sec), 0.005, 0.4) * 0.4
    return reverb(mix(hit, dissonant), 1.4, 0.35)


def dissolve():
    sec = 3.0
    x = t(sec)
    shimmer = bp(noise(sec), 2500, 9000) * env(int(SR * sec), 0.6, 1.4) * 0.6
    sparkles = mix(*[at(np.sin(2 * np.pi * rng.uniform(1500, 4000) * t(0.5)) * env(int(SR * 0.5), 0.003, 0.1) * 0.3, rng.uniform(0, 2.3), sec) for _ in range(24)])
    low = lp(noise(sec), 250) * env(int(SR * sec), 0.3, 1.0) * 0.6
    return reverb(mix(shimmer, sparkles, low), 1.6, 0.4)


def lullaby():
    """Original short 4-bar music-box lullaby (3/4, 66 bpm)."""
    beat = 60 / 66
    # (MIDI note, beats)
    melody = [(72, 1), (76, 1), (79, 1), (77, 2), (76, 1), (74, 1), (77, 1), (76, 1), (72, 3)]
    bass = [(48, 3), (53, 3), (55, 3), (48, 3)]
    total = sum(b for _, b in melody) * beat + 2.5
    out = np.zeros(int(SR * total))

    def box(midi, dur, amp):
        f = 440 * 2 ** ((midi - 69) / 12)
        d = dur + 1.2
        x = t(d)
        tone = np.sin(2 * np.pi * f * x) + 0.3 * np.sin(2 * np.pi * 2 * f * x) * np.exp(-x * 6) + 0.15 * np.sin(2 * np.pi * 3.01 * f * x) * np.exp(-x * 9)
        return tone * np.exp(-x * 2.2) * amp

    pos = 0.0
    for note, b in melody:
        tone = box(note, b * beat, 0.5)
        s = int(SR * pos)
        out[s:s + len(tone)] += tone[: len(out) - s]
        pos += b * beat
    pos = 0.0
    for note, b in bass:
        tone = box(note, b * beat, 0.22)
        s = int(SR * pos)
        out[s:s + len(tone)] += tone[: len(out) - s]
        pos += b * beat
    return reverb(out, 1.8, 0.35)


save("claw-sweep.mp3", claw_sweep())
save("eye-charge.mp3", eye_charge())
save("beam-sweep.mp3", beam_sweep())
save("burst.mp3", burst())
save("burst-chain.mp3", burst_chain())
save("barrier-break.mp3", barrier_break())
save("barrier-hum-loop.wav", barrier_hum())
save("skill-kapp.mp3", sword_swing())
save("skill-kaiden.mp3", sword_thrust())
save("skill-luna.mp3", cannon())
save("skill-theo.mp3", ice())
save("skill-deneb.mp3", light_magic())
save("deneb-cast.mp3", magic_circle())
save("skill-aron.mp3", eagle_dive())
save("blue-beam-start.mp3", blue_beam_start())
save("blue-beam-loop.wav", blue_beam_loop())
save("blue-pulse.mp3", blue_pulse())
save("blue-beam-end.mp3", blue_beam_end())
save("final-burst.mp3", final_burst())
save("name-rise.mp3", name_rise())
save("soul-swallow.mp3", soul_swallow())
save("silhouette-flash.mp3", silhouette_flash())
save("boss-dissolve.mp3", dissolve())
save("lullaby.mp3", lullaby())
