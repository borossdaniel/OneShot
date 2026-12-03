from PIL import Image
import numpy as np, json
im = np.asarray(Image.open('ref.png').convert('RGB')).astype(int)
W = (im[...,0] > 235) & (im[...,1] > 235) & (im[...,2] > 235)
T = np.tan(np.radians(30))
def scan_col(x, y0, step):
    y = y0
    while not W[y, x]: y += step
    a = y
    while W[y, x]: y += step
    return a, y - step
def scan_row(y, x0, step):
    x = x0
    while not W[y, x]: x += step
    a = x
    while W[y, x]: x += step
    return a, x - step
E = {}
def sloped(name, s, xs, y0, step):
    c = []; w = []
    for x in xs:
        o, i = scan_col(x, y0, step); m = (o + i) / 2
        c.append(m - s * x); w.append(abs(i - o) + 1)
    E[name] = dict(kind='s', slope=s, b=float(np.median(c)), spread=float(np.ptp(c)), w=float(np.median(w)) * np.cos(np.radians(30)))
def vert(name, ys, x0, step):
    c = []; w = []
    for y in ys:
        o, i = scan_row(y, x0, step); c.append((o + i) / 2); w.append(abs(i - o) + 1)
    E[name] = dict(kind='v', x=float(np.median(c)), spread=float(np.ptp(c)), w=float(np.median(w)))
sloped('A_ul', -T, range(690, 762, 2), 200, 1)
sloped('A_ur', T, range(830, 952, 2), 200, 1)
vert('A_l', range(360, 392, 2), 580, 1)
vert('A_r', range(410, 500, 2), 1060, -1)
sloped('A_lr', -T, range(925, 956, 2), 720, -1)
vert('B_l', range(530, 625, 2), 480, 1)
vert('B_r', range(630, 666, 2), 960, -1)
sloped('B_ll', T, range(600, 700, 2), 830, -1)
sloped('B_lr', -T, range(780, 850, 2), 830, -1)
sloped('B_ul', -T, range(578, 610, 2), 380, 1)
sloped('B_ur', T, range(790, 845, 2), 345, 1)
for k, v in E.items(): print(k, {a: round(b, 2) for a, b in v.items() if a != 'kind'})
json.dump(E, open('edges.json', 'w'))
sloped('A_ll', T, range(690, 746, 2), 695, -1)
print('A_ll', E['A_ll'])
json.dump(E, open('edges.json', 'w'))
