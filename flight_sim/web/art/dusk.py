"""הנוף שבחלונות: צילום שקיעה + צילום לילה מאותו מקום -> שעת דמדומים עם אורות עיר.  dusk.py sunset.png night.png out.jpg"""
import sys
import numpy as np
from PIL import Image, ImageFilter
s, n, out = sys.argv[1:]
a = np.asarray(Image.open(s).convert('RGB')).astype(float) / 255
b = np.asarray(Image.open(n).convert('RGB')).astype(float) / 255
h, w, _ = a.shape
y = np.linspace(0, 1, h)[:, None, None]
lum = a.mean(2, keepdims=True)
HZ = .4  # קו האופק
sky = np.clip((HZ - y) / HZ, 0, 1)
stops = [(0, (1.0, .62, .34)), (.06, (.96, .7, .5)), (.15, (.5, .62, .76)), (.32, (.2, .43, .7)), (1, (.07, .22, .46))]
grad = np.stack([np.interp(sky[..., 0], [q[0] for q in stops], [q[1][c] for q in stops]) for c in range(3)], -1)
top = grad * (.62 + .5 * lum)
ground = np.concatenate([lum * .3, lum * .5, lum * .74], 2) ** 1.05 * .95 + np.array([.02, .05, .1])
haze = np.exp(-np.clip(y - HZ, 0, 1) * 16) * .55
ground = ground * (1 - haze) + np.array([.66, .5, .46]) * haze
m = np.clip((y - HZ + .012) / .024, 0, 1)
im = top * (1 - m) + ground * m
lights = np.clip(b - .22, 0, 1) * m * np.array([1.9, 1.45, .95])
g = np.asarray(Image.fromarray((np.clip(lights, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5))).astype(float) / 255
im = 1 - (1 - np.clip(im, 0, 1)) * (1 - np.clip(lights, 0, 1)) * (1 - .6 * g)
Image.fromarray((np.clip(im, 0, 1) * 255).astype('uint8')).save(out, quality=90)
