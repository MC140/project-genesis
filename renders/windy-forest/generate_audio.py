#!/usr/bin/env python3
"""
Procedural 8-second woodland forest ambient audio synthesizer.
Generates stereo 48kHz 16-bit WAV with:
  1. Gusting wind and rustling foliage
  2. Soft bubbling woodland brook (bed + resonant water bubbles)
  3. Distant natural birdsong with forest echo
"""

import math
import wave
import numpy as np


SAMPLE_RATE = 48000
DURATION = 8.0
NUM_SAMPLES = int(SAMPLE_RATE * DURATION)


def fft_bandpass(signal: np.ndarray, low_hz: float, high_hz: float, sr: int = SAMPLE_RATE) -> np.ndarray:
    """Smooth cosine-tapered FFT bandpass filter."""
    n = len(signal)
    freqs = np.fft.rfftfreq(n, d=1.0 / sr)
    spec = np.fft.rfft(signal)

    # Smooth transition bands
    low_width = max(low_hz * 0.35, 20.0)
    high_width = max(high_hz * 0.25, 80.0)

    mask = np.ones_like(freqs)
    if low_hz > 0:
        lo_ramp = np.clip((freqs - (low_hz - low_width)) / (2.0 * low_width), 0.0, 1.0)
        mask *= 0.5 - 0.5 * np.cos(np.pi * lo_ramp)
    if high_hz < sr * 0.5:
        hi_ramp = np.clip(((high_hz + high_width) - freqs) / (2.0 * high_width), 0.0, 1.0)
        mask *= 0.5 - 0.5 * np.cos(np.pi * hi_ramp)

    return np.fft.irfft(spec * mask, n=n)


def pink_noise(n: int, rng: np.random.Generator) -> np.ndarray:
    """Generate 1/f pink noise via spectral shaping."""
    white = rng.standard_normal(n)
    freqs = np.fft.rfftfreq(n, d=1.0 / SAMPLE_RATE)
    spec = np.fft.rfft(white)
    scale = np.ones_like(freqs)
    scale[1:] = 1.0 / np.sqrt(freqs[1:])
    scale[0] = 0.0
    out = np.fft.irfft(spec * scale, n=n)
    return out / (np.std(out) + 1e-8)


def generate_wind_and_leaves(t: np.ndarray, rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
    """Gusting wind bed + shimmering rustling leaves."""
    n = len(t)

    # Slow organic gust envelopes (slightly offset L/R for spatial sweep)
    gust_l = (
        0.55
        + 0.25 * np.sin(2.0 * np.pi * 0.22 * t + 0.4)
        + 0.15 * np.sin(2.0 * np.pi * 0.47 * t + 1.9)
        + 0.08 * np.sin(2.0 * np.pi * 0.83 * t + 0.2)
    )
    gust_r = (
        0.55
        + 0.25 * np.sin(2.0 * np.pi * 0.22 * t + 0.85)
        + 0.15 * np.sin(2.0 * np.pi * 0.47 * t + 2.4)
        + 0.08 * np.sin(2.0 * np.pi * 0.83 * t + 0.7)
    )
    gust_l = np.clip(gust_l, 0.15, 1.15)
    gust_r = np.clip(gust_r, 0.15, 1.15)

    # Low warm wind body (140 - 460 Hz)
    p_l = pink_noise(n, rng)
    p_r = pink_noise(n, rng)
    low_l = fft_bandpass(p_l, 140.0, 460.0) * gust_l * 0.22
    low_r = fft_bandpass(p_r, 140.0, 460.0) * gust_r * 0.22

    # Rustling leaves (1400 - 5200 Hz), responds nonlinearly to gusts
    leaf_env_l = np.power(gust_l, 1.6)
    leaf_env_r = np.power(gust_r, 1.6)
    leaves_l = fft_bandpass(rng.standard_normal(n), 1500.0, 5400.0)
    leaves_r = fft_bandpass(rng.standard_normal(n), 1500.0, 5400.0)
    leaves_l = leaves_l / (np.std(leaves_l) + 1e-8) * leaf_env_l * 0.085
    leaves_r = leaves_r / (np.std(leaves_r) + 1e-8) * leaf_env_r * 0.085

    return low_l + leaves_l, low_r + leaves_r


def generate_brook(t: np.ndarray, rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
    """Flowing woodland stream bed + hundreds of soft bubbling droplets."""
    n = len(t)

    # Gentle continuous water flow (slightly stronger in center-bottom)
    flow_l = fft_bandpass(pink_noise(n, rng), 320.0, 2400.0)
    flow_r = fft_bandpass(pink_noise(n, rng), 320.0, 2400.0)
    # Slow undulation
    mod_l = 0.85 + 0.15 * np.sin(2.0 * np.pi * 0.35 * t + 0.3)
    mod_r = 0.85 + 0.15 * np.sin(2.0 * np.pi * 0.38 * t + 1.5)
    out_l = flow_l / (np.std(flow_l) + 1e-8) * mod_l * 0.13
    out_r = flow_r / (np.std(flow_r) + 1e-8) * mod_r * 0.13

    # Soft high-frequency water sparkle
    sparkle_l = fft_bandpass(rng.standard_normal(n), 2800.0, 6800.0)
    sparkle_r = fft_bandpass(rng.standard_normal(n), 2800.0, 6800.0)
    out_l += sparkle_l / (np.std(sparkle_l) + 1e-8) * 0.025
    out_r += sparkle_r / (np.std(sparkle_r) + 1e-8) * 0.025

    # Procedural babbling bubbles (resonant upward-gliding droplets)
    num_bubbles = 260
    for _ in range(num_bubbles):
        start_sec = rng.uniform(0.02, DURATION - 0.12)
        dur_sec = rng.uniform(0.018, 0.065)
        start_idx = int(start_sec * SAMPLE_RATE)
        length = int(dur_sec * SAMPLE_RATE)
        if start_idx + length >= n:
            continue

        bt = np.linspace(0.0, dur_sec, length, endpoint=False)
        f0 = rng.uniform(450.0, 1950.0)
        f1 = f0 * rng.uniform(1.18, 1.55)
        # Quadratic frequency chirp typical of a rising air bubble in water
        phase = 2.0 * np.pi * (f0 * bt + (f1 - f0) * (bt ** 2) / (2.0 * dur_sec))
        env = np.sin(np.pi * (bt / dur_sec)) ** 0.6 * np.exp(-bt / (dur_sec * 0.42))
        amp = rng.uniform(0.012, 0.048)
        bubble = np.sin(phase) * env * amp

        pan = rng.uniform(0.18, 0.82)
        out_l[start_idx : start_idx + length] += bubble * math.cos(pan * math.pi * 0.5)
        out_r[start_idx : start_idx + length] += bubble * math.sin(pan * math.pi * 0.5)

    return out_l, out_r


def add_bird_note(
    buf_l: np.ndarray,
    buf_r: np.ndarray,
    start_sec: float,
    dur_sec: float,
    f_start: float,
    f_peak: float,
    f_end: float,
    amp: float,
    pan: float,
    vib_hz: float = 0.0,
    vib_depth: float = 0.0,
):
    """Synthesize a single expressive woodland songbird syllable with distant forest echo."""
    n = len(buf_l)
    start_idx = int(start_sec * SAMPLE_RATE)
    length = int(dur_sec * SAMPLE_RATE)
    if start_idx < 0 or start_idx + length >= n:
        return

    bt = np.linspace(0.0, dur_sec, length, endpoint=False)
    u = bt / dur_sec
    # Smooth arched pitch contour
    freq = (1 - u) ** 2 * f_start + 2 * (1 - u) * u * f_peak + (u ** 2) * f_end
    if vib_hz > 0:
        freq = freq + vib_depth * np.sin(2.0 * np.pi * vib_hz * bt)

    phase = 2.0 * np.pi * np.cumsum(freq) / SAMPLE_RATE
    # Fundamental + gentle 2nd harmonic
    tone = 0.88 * np.sin(phase) + 0.12 * np.sin(2.0 * phase)
    # Soft attack and release
    env = np.sin(np.pi * np.clip(u, 0.0, 1.0)) ** 0.75
    note = tone * env * amp

    gain_l = math.cos(pan * math.pi * 0.5)
    gain_r = math.sin(pan * math.pi * 0.5)
    buf_l[start_idx : start_idx + length] += note * gain_l
    buf_r[start_idx : start_idx + length] += note * gain_r

    # Subtle distant woodland reflections
    for delay_sec, decay, echo_pan in [(0.11, 0.28, 1.0 - pan), (0.24, 0.14, 0.5)]:
        d_idx = start_idx + int(delay_sec * SAMPLE_RATE)
        if d_idx + length < n:
            buf_l[d_idx : d_idx + length] += note * decay * math.cos(echo_pan * math.pi * 0.5)
            buf_r[d_idx : d_idx + length] += note * decay * math.sin(echo_pan * math.pi * 0.5)


def generate_birdsong(n: int) -> tuple[np.ndarray, np.ndarray]:
    """Distant, melodic forest songbirds spaced naturally over 8 seconds."""
    buf_l = np.zeros(n, dtype=np.float64)
    buf_r = np.zeros(n, dtype=np.float64)

    # Phrase 1: gentle three-note thrush call (left canopy, ~1.1s)
    add_bird_note(buf_l, buf_r, 1.05, 0.16, 2850, 3450, 3200, 0.055, 0.25)
    add_bird_note(buf_l, buf_r, 1.26, 0.22, 3200, 3950, 3600, 0.060, 0.25, vib_hz=28, vib_depth=55)
    add_bird_note(buf_l, buf_r, 1.54, 0.26, 3550, 3150, 2900, 0.050, 0.25, vib_hz=22, vib_depth=35)

    # Phrase 2: distant high warbler (right canopy, ~3.4s)
    add_bird_note(buf_l, buf_r, 3.35, 0.11, 3800, 4400, 4100, 0.038, 0.78)
    add_bird_note(buf_l, buf_r, 3.50, 0.12, 4050, 4650, 4250, 0.042, 0.78)
    add_bird_note(buf_l, buf_r, 3.66, 0.18, 4300, 3900, 3500, 0.036, 0.78, vib_hz=32, vib_depth=60)

    # Phrase 3: warm flute-like woodbird (center-left, ~5.6s)
    add_bird_note(buf_l, buf_r, 5.55, 0.24, 2400, 2950, 2800, 0.048, 0.35)
    add_bird_note(buf_l, buf_r, 5.85, 0.30, 2850, 3300, 2650, 0.045, 0.35, vib_hz=18, vib_depth=30)

    # Phrase 4: soft answering chirp (far right, ~6.8s)
    add_bird_note(buf_l, buf_r, 6.75, 0.14, 3400, 3950, 3700, 0.032, 0.82)
    add_bird_note(buf_l, buf_r, 6.94, 0.19, 3750, 3450, 3150, 0.028, 0.82)

    return buf_l, buf_r


def main(output_path: str = "/home/antigravity/ambient_forest.wav"):
    rng = np.random.default_rng(42)
    t = np.linspace(0.0, DURATION, NUM_SAMPLES, endpoint=False)

    wind_l, wind_r = generate_wind_and_leaves(t, rng)
    brook_l, brook_r = generate_brook(t, rng)
    bird_l, bird_r = generate_birdsong(NUM_SAMPLES)

    mix_l = wind_l + brook_l + bird_l
    mix_r = wind_r + brook_r + bird_r

    # Smooth fade-in (0.45s) and fade-out (0.65s)
    fade_in = int(0.45 * SAMPLE_RATE)
    fade_out = int(0.65 * SAMPLE_RATE)
    env = np.ones(NUM_SAMPLES, dtype=np.float64)
    env[:fade_in] = 0.5 - 0.5 * np.cos(np.pi * np.linspace(0.0, 1.0, fade_in))
    env[-fade_out:] = 0.5 + 0.5 * np.cos(np.pi * np.linspace(0.0, 1.0, fade_out))
    mix_l *= env
    mix_r *= env

    # Gentle normalization to -3 dB peak
    peak = max(float(np.max(np.abs(mix_l))), float(np.max(np.abs(mix_r))), 1e-6)
    target = 0.72
    mix_l = np.tanh((mix_l / peak) * 1.15) * (target / math.tanh(1.15))
    mix_r = np.tanh((mix_r / peak) * 1.15) * (target / math.tanh(1.15))

    stereo = np.empty((NUM_SAMPLES, 2), dtype=np.int16)
    stereo[:, 0] = np.clip(mix_l * 32767.0, -32767, 32767).astype(np.int16)
    stereo[:, 1] = np.clip(mix_r * 32767.0, -32767, 32767).astype(np.int16)

    with wave.open(output_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(stereo.tobytes())

    print(f"Generated {output_path} ({DURATION:.1f}s, {SAMPLE_RATE}Hz stereo)")


if __name__ == "__main__":
    main()
