# Escurece o interior da boca de uma cabeça (cor de vértice no próprio .glb).
# Um ponto da pele está "dentro" quando, no rosto em repouso, uma linha reta para a frente ainda bate em pele.
# uso: boca.py cabeca.glb [cabeca2.glb ...]   (pode rodar de novo: refaz a cor)
import sys, json, struct
import numpy as np
CT = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
for path in sys.argv[1:]:
    f = open(path, 'rb').read(); n = struct.unpack('<I', f[12:16])[0]; j = json.loads(f[20:20 + n]); o = 20 + n; m = struct.unpack('<I', f[o:o + 4])[0]; b = bytearray(f[o + 8:o + 8 + m])
    def acc(i, nc):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
        return np.frombuffer(bytes(b), CT[a['componentType']], a['count'] * nc, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, nc)
    mesh = lambda s: next(x for x in j['meshes'] if s in j['materials'][x['primitives'][0]['material']]['name'].lower())['primitives'][0]
    body, teeth = mesh('body'), acc(mesh('teeth')['attributes']['POSITION'], 3)
    P = acc(body['attributes']['POSITION'], 3).astype(np.float64); T = acc(body['indices'], 1).reshape(-1, 3).astype(int)
    lo, hi = teeth.min(0), teeth.max(0)
    cand = np.where((np.abs(P[:, 0]) < .055) & (P[:, 1] > lo[1] - .035) & (P[:, 1] < hi[1] + .03))[0]
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; near = (np.maximum(np.maximum(A[:, 1], B[:, 1]), C[:, 1]) > lo[1] - .036) & (np.minimum(np.minimum(A[:, 1], B[:, 1]), C[:, 1]) < hi[1] + .031) & (np.minimum(np.minimum(np.abs(A[:, 0]), np.abs(B[:, 0])), np.abs(C[:, 0])) < .056)
    A, B, C = A[near], B[near], C[near]
    # projeção em xy: em que triângulos o ponto cai, e a que profundidade
    d = (B[:, 1] - C[:, 1]) * (A[:, 0] - C[:, 0]) + (C[:, 0] - B[:, 0]) * (A[:, 1] - C[:, 1]); ok = np.abs(d) > 1e-12; A, B, C, d = A[ok], B[ok], C[ok], d[ok]
    inside = np.zeros(len(P), bool)
    for i in cand:
        x, y, z = P[i]; u = ((B[:, 1] - C[:, 1]) * (x - C[:, 0]) + (C[:, 0] - B[:, 0]) * (y - C[:, 1])) / d; v = ((C[:, 1] - A[:, 1]) * (x - C[:, 0]) + (A[:, 0] - C[:, 0]) * (y - C[:, 1])) / d; w = 1 - u - v
        h = (u >= 0) & (v >= 0) & (w >= 0)
        if h.any() and (u[h] * A[h, 2] + v[h] * B[h, 2] + w[h] * C[h, 2]).max() > z + .0015: inside[i] = True
    # só vale o que está ligado ao miolo da boca (a nuca e as narinas também têm rosto na frente)
    _, key = np.unique(np.round(P, 5), axis=0, return_inverse=True); key = key.ravel(); K = key[T]; hid = np.zeros(key.max() + 1, bool); hid[key[inside]] = True
    box = (np.abs(P[:, 0]) < hi[0]) & (P[:, 1] > lo[1]) & (P[:, 1] < hi[1]) & (P[:, 2] > (lo[2] + hi[2]) / 2) & (P[:, 2] < hi[2]) & inside
    got = np.zeros_like(hid); got[key[box]] = True
    for _ in range(200):
        t = K[got[K].any(1)]; new = np.unique(t[hid[t]]); before = got.sum(); got[new] = True
        if got.sum() == before: break
    inside = got[key]
    col = np.full((len(P), 4), 255, np.uint8); col[inside, :3] = (22, 6, 6)
    while len(b) % 4: b.append(0)
    if 'COLOR_0' in body['attributes']:
        v = j['bufferViews'][j['accessors'][body['attributes']['COLOR_0']]['bufferView']]; b[v['byteOffset']:v['byteOffset'] + v['byteLength']] = col.tobytes()
    else:
        j['bufferViews'].append({'buffer': 0, 'byteOffset': len(b), 'byteLength': col.nbytes}); b += col.tobytes()
        j['accessors'].append({'bufferView': len(j['bufferViews']) - 1, 'componentType': 5121, 'normalized': True, 'count': len(P), 'type': 'VEC4'}); body['attributes']['COLOR_0'] = len(j['accessors']) - 1
    j['buffers'][0]['byteLength'] = len(b); t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(b)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(b), b'BIN\0') + bytes(b))
    print(path, 'pontos dentro da boca:', int(inside.sum()), 'de', len(cand))
