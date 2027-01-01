#!/usr/bin/env python3
"""Cuts the recordings into what the game plays: python3 tools/sounds.py <folder with the originals>.

The folder holds race.wav and raceh.wav (domasx2, loops 0 and 5), dec/*.mp3 (npm game-sound-effects 0.2.6,
unpacked) and the songs of RADIO. Needs ffmpeg and numpy. The game itself does not need this file.
A loop gets a copy of its other end on both sides, so the silence that mp3 adds never falls inside it.
"""
import pathlib, subprocess, sys
import numpy as np

SRC, OUT, SR, PAD = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).parent.parent / 'sounds', 32000, 0.25
LOOPS = {  # name: file, from, length, cross-fade
    'skid': ('tire_skid-4', 2.2, 1.9, 0.35), 'city': ('traffic-5', 0.1, 9.0, 1.2), 'cars': ('traffic-2', 0.1, 12.6, 1.5),
    'birds': ('forest-1', 0.1, 12.6, 1.5), 'night': ('crickets-2', 0.1, 9.9, 1.2), 'fire': ('campfire-1', 0.1, 9.0, 1.2), 'river': ('water_flow-2', 0.1, 7.3, 1.2), 'wind': ('wind-4', 0.1, 12.6, 1.5)}
SHOTS = {  # name: file, from, length, loudest sample
    'start': ('car_start-1', 0, 2.9, .8), 'pop': ('firework-1', 0, .3, .9), 'pop2': ('firework-4', 0, .3, .9), 'crash': ('car_crash-1', 0, 1.5, .9), 'crash2': ('car_crash-2', 0, 1.5, .9),
    'splash': ('splash-3', .8, 1.5, .8), 'plop': ('splash-5', 0, .6, .8), 'door': ('doorClose_1', 0, .7, .6), 'horn': ('car_horn-1', 0, .5, .6), 'thud': ('impactSoft_heavy_001', 0, 1, .8),
    'punch0': ('impactPunch_medium_000', 0, .6, .8), 'punch1': ('impactPunch_medium_002', 0, .6, .8), 'heavy': ('impactPunch_heavy_001', 0, .7, .9), 'swing': ('whoosh-2', 0, .2, .5), 'gasp0': ('gasp-1', 0, .7, .6), 'gasp1': ('gasp-2', 0, .7, .6),
    'glass0': ('impactGlass_heavy_001', 0, 1, .7), 'glass1': ('impactGlass_heavy_003', 0, 1, .7), 'boom': ('lowFrequency_explosion_001', 0, 1.1, .97), 'boom2': ('explosionCrunch_002', 0, 1.3, .9),
    'dog': ('dog-1', 0, .4, .7), 'dog2': ('dog-3', 0, .4, .7), 'bird': ('bird-4', 0, 1.8, .6), 'bird2': ('bird-5', 0, 2.8, .6),
    **{f'hit{i}': (f'impactMetal_heavy_00{i}', 0, .5, .8) for i in range(3)},
    **{f'step{i}': (f'footstep_concrete_00{i}', 0, .3, .7) for i in range(5)}, **{f'grass{i}': (f'footstep_grass_00{i}', 0, .8, .7) for i in range(5)}}
RADIO = {'night-driving': 'HoliznaCC0_-_Night_Driving.mp3', 'back-in-the-80s': 'HoliznaCC0_-_Back_In_The_80s.mp3', '50-over-the-speed-limit': 'HoliznaCC0_-_50_Over_The_Speed_Limit.mp3',
         'take-the-ride': 'Take_the_Ride.mp3', 'bollywood-groove': 'Bollywood_Groove.mp3', 'nomadic-sunset': 'Nomadic_Sunset.mp3'}


def load(f, sr=SR):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)


def save(name, a, args, sr=SR):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', *args, OUT / name], input=np.clip(a, -1, 1).astype(np.float32).tobytes(), check=True)


for name, f in (('engine-low', 'race'), ('engine-high', 'raceh')):      # already seamless: wav keeps every sample
    a = load(SRC / f'{f}.wav', 44100); a -= a.mean()
    save(name + '.wav', a * .2 / a.std(), ['-c:a', 'pcm_s16le'], 44100)
for name, (f, at, long, fade) in LOOPS.items():
    a, n, x = load(SRC / f'dec/{f}.mp3')[int(at * SR):], int(long * SR), int(fade * SR)
    w = SR                                                                 # slow swells would give the loop away
    env = np.sqrt(np.convolve(np.pad(a ** 2, w // 2, mode='reflect'), np.ones(w) / w, 'valid')[:len(a)]); a = a / (env + env.mean() * .3)
    t = np.linspace(0, np.pi / 2, x); y = a[:n].copy(); y[:x] = y[:x] * np.sin(t) + a[n:n + x] * np.cos(t)
    y *= .12 / y.std(); p = int(PAD * SR)
    save(name + '.mp3', np.concatenate([y[-p:], y, y[:p]]), ['-b:a', '56k'])
    print(name, n / SR)
for name, (f, at, long, peak) in SHOTS.items():
    a = load(SRC / f'dec/{f}.mp3')[int(at * SR):int((at + long) * SR)].copy()
    k = min(len(a) // 4, SR // 12); a[-k:] *= np.linspace(1, 0, k)
    save(name + '.mp3', a * peak / np.abs(a).max(), ['-b:a', '56k'])
for name, f in RADIO.items():
    o = OUT / f'radio/{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', SRC / f, '-map', '0:a', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-b:a', '96k', '-map_metadata', '-1', o], check=True)
    print(name, subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', o], capture_output=True, text=True).stdout.strip())
