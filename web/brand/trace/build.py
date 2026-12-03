"""Builds the Qurren mark from the measured edges (edges.json, in the 1536x1024 reference's pixels).
Each ring: a hexagon centreline (30-degree edges, vertical sides) with rounded corners, drawn as a filled
band (outer outline clockwise, inner outline counter-clockwise), so the two rings union where they cross,
exactly like the render. Outputs SVG path data in reference pixels, or fitted to a 256 viewBox."""
import json, math, sys
E = json.load(open('edges.json'))
D = 26.0   # half stroke (measured 51-53 px)
R = float(sys.argv[1]) if len(sys.argv) > 1 else 30.0  # centreline corner radius

def line(e):
    # Return (n, c) with unit normal n (not yet oriented) and n.p = c.
    if e['kind'] == 'v':
        return (1.0, 0.0), e['x']
    s, b = e['slope'], e['b']            # y = s x + b  ->  -s x + y = b
    k = math.hypot(s, 1)
    return (-s / k, 1 / k), b / k

def inter(l1, l2):
    (a1, b1), c1 = l1; (a2, b2), c2 = l2
    det = a1 * b2 - a2 * b1
    return ((c1 * b2 - c2 * b1) / det, (a1 * c2 - a2 * c1) / det)

def ring(names):
    L = [line(E[n]) for n in names]
    V = [inter(L[i - 1], L[i]) for i in range(len(L))]   # V[i] = start of edge i
    cx = sum(v[0] for v in V) / len(V); cy = sum(v[1] for v in V) / len(V)
    # orient normals outward
    out = []
    for (n, c) in L:
        if n[0] * cx + n[1] * cy > c: n, c = (-n[0], -n[1]), -c
        out.append((n, c))
    return V, out

def outline(L, d, r):
    """Rounded polygon: edges offset by d (outward), corners arcs of radius r+d around centres inset r."""
    k = len(L); pts = []
    for i in range(k):
        (n0, c0), (n1, c1) = L[i - 1], L[i]
        C = inter((n0, c0 - r), (n1, c1 - r))
        rr = r + d
        p0 = (C[0] + n0[0] * rr, C[1] + n0[1] * rr)
        p1 = (C[0] + n1[0] * rr, C[1] + n1[1] * rr)
        pts.append((p0, p1, rr))
    return pts

def path(pts, reverse=False, f=lambda p: p):
    fmt = lambda p: f'{f(p)[0]:.2f} {f(p)[1]:.2f}'
    scale = f((1, 0))[0] - f((0, 0))[0]
    if not reverse:
        s = f'M{fmt(pts[0][0])}'
        for i, (p0, p1, rr) in enumerate(pts):
            if i: s += f'L{fmt(p0)}'
            s += f'A{rr * scale:.2f} {rr * scale:.2f} 0 0 1 {fmt(p1)}'
        return s + 'Z'
    s = f'M{fmt(pts[-1][1])}'
    for i, (p0, p1, rr) in enumerate(reversed(pts)):
        if i: s += f'L{fmt(p1)}'
        s += f'A{rr * scale:.2f} {rr * scale:.2f} 0 0 0 {fmt(p0)}'
    return s + 'Z'

A = ring(['A_l', 'A_ul', 'A_ur', 'A_r', 'A_lr', 'A_ll'])
B = ring(['B_l', 'B_ul', 'B_ur', 'B_r', 'B_lr', 'B_ll'])

def ring_d(Rg, f):
    V, L = Rg
    # Screen coordinates (y down): this edge order runs clockwise, so arcs sweep with flag 1.
    return path(outline(L, D, R), False, f) + path(outline(L, -D, R), True, f)

def bbox(Rg):
    V, L = Rg
    xs = []; ys = []
    for (p0, p1, rr) in outline(L, D, R):
        xs += [p0[0], p1[0]]; ys += [p0[1], p1[1]]
    return min(xs), min(ys), max(xs), max(ys)

if __name__ == '__main__':
    mode = sys.argv[2] if len(sys.argv) > 2 else 'ref'
    if mode == 'ref':
        f = lambda p: p
        print(ring_d(A, f) + ring_d(B, f))
    else:
        # fit into 256x256 with the union bbox (true extents include arcs) centred, height 232
        x0, y0, x1, y1 = [min(a, b) if i < 2 else max(a, b) for i, (a, b) in enumerate(zip(bbox(A), bbox(B)))]
        x0, y0, x1, y1 = 524.0, 235.0, 1013.0, 788.0   # measured extents of the render (white pixels)
        s = 232 / (y1 - y0)
        ox = 128 - (x0 + x1) / 2 * s; oy = 128 - (y0 + y1) / 2 * s
        f = lambda p: (p[0] * s + ox, p[1] * s + oy)
        print(json.dumps({'A': ring_d(A, f), 'B': ring_d(B, f), 'scale': s, 'ox': ox, 'oy': oy, 'D': D * s}))
