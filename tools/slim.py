# Emagrece um personagem .glb para a cena dos potes: fica só a cabeça (corta abaixo do pescoço, tira a roupa),
# só as expressões que a cena usa, e texturas menores em WebP.  uso: slim.py entrada.glb saida.glb
import json, struct, sys, io
import numpy as np
from PIL import Image
USED = ['eyeBlinkLeft', 'eyeBlinkRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight', 'mouthSmileLeft', 'mouthSmileRight', 'cheekSquintLeft', 'cheekSquintRight',
        'eyeWideLeft', 'eyeWideRight', 'jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthStretchLeft', 'mouthStretchRight', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookInRight', 'eyeLookOutRight',
        'eyeLookUpLeft', 'eyeLookUpRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'mouthClose', 'mouthPressLeft', 'mouthPressRight', 'noseSneerLeft', 'noseSneerRight', 'cheekPuff', 'mouthFrownLeft', 'mouthFrownRight',
  'eyeSquintLeft', 'eyeSquintRight', 'mouthLeft', 'mouthRight', 'jawLeft', 'jawRight', 'jawForward', 'mouthShrugUpper', 'mouthShrugLower', 'mouthDimpleLeft', 'mouthDimpleRight', 'mouthRollLower', 'mouthRollUpper', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'tongueOut']
CLOTH = ('suit', 'shirt', 'dress', 'cloth', 'jacket', 'coat', 'sweater', 'blouse')
SIZE = {'skin': 1024, 'hair': 1024, 'eye': 256, 'teeth': 256, 'tongue': 128, 'eyebrow': 512, 'eyelash': 512}
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
src, dst = sys.argv[1], sys.argv[2]
raw = open(src, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; J = json.loads(raw[20:20 + n]); B = raw[20 + n + 8:]
def view(i): v = J['bufferViews'][i]; return B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']], v.get('byteStride')
def read(ai):
    a = J['accessors'][ai]; dt = np.dtype(CT[a['componentType']]); nc = NC[a['type']]; cnt = a['count']
    if 'bufferView' in a:
        buf, stride = view(a['bufferView']); off = a.get('byteOffset', 0); size = dt.itemsize * nc
        if stride and stride != size: arr = np.stack([np.frombuffer(buf, dt, nc, off + i * stride) for i in range(cnt)])
        else: arr = np.frombuffer(buf, dt, cnt * nc, off).reshape(cnt, nc)
        arr = arr.copy()
    else: arr = np.zeros((cnt, nc), dt)
    if 'sparse' in a:
        s = a['sparse']; ib, _ = view(s['indices']['bufferView']); vb, _ = view(s['values']['bufferView'])
        idx = np.frombuffer(ib, CT[s['indices']['componentType']], s['count'], s['indices'].get('byteOffset', 0))
        arr[idx] = np.frombuffer(vb, dt, s['count'] * nc, s['values'].get('byteOffset', 0)).reshape(s['count'], nc)
    return arr
out = bytearray(); views = []; accs = []
def put(data, target=None):
    while len(out) % 4: out.append(0)
    v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}
    if target: v['target'] = target
    out.extend(data); views.append(v); return len(views) - 1
def acc(arr, typ, target=None, minmax=False):
    a = {'bufferView': put(arr.tobytes(), target), 'componentType': {v: k for k, v in CT.items()}[arr.dtype.type], 'count': len(arr), 'type': typ}
    if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
def sparse(delta):                      # só os pontos que a expressão mexe
    idx = np.nonzero(np.abs(delta).max(1) > 2e-5)[0]
    a = {'componentType': 5126, 'count': len(delta), 'type': 'VEC3', 'min': delta.min(0).tolist(), 'max': delta.max(0).tolist()}
    if len(idx):
        it = np.uint16 if len(delta) < 65535 else np.uint32
        a['sparse'] = {'count': int(len(idx)), 'indices': {'bufferView': put(idx.astype(it).tobytes()), 'componentType': 5123 if it is np.uint16 else 5125}, 'values': {'bufferView': put(delta[idx].astype(np.float32).tobytes())}}
    accs.append(a); return len(accs) - 1
mats = J['materials']; keepMesh = []
top = max(read(p['attributes']['POSITION'])[:, 1].max() for m in J['meshes'] for p in m['primitives'])
cut = top - 0.37
meshes = []; usedMat = set()
for mi, m in enumerate(J['meshes']):
    prims = []
    for p in m['primitives']:
        name = (mats[p['material']]['name'] if 'material' in p else m['name']).lower()
        if any(c in name for c in CLOTH): continue
        pos = read(p['attributes']['POSITION']); tri = read(p['indices']).reshape(-1, 3).astype(np.int64)
        keepTri = tri[(pos[tri][:, :, 1] > cut).any(1)]
        if not len(keepTri): continue
        vid = np.unique(keepTri); remap = -np.ones(len(pos), np.int64); remap[vid] = np.arange(len(vid)); tri2 = remap[keepTri]
        attrs = {}
        for k, ai in p['attributes'].items():
            arr = read(ai)[vid]; attrs[k] = acc(np.ascontiguousarray(arr), J['accessors'][ai]['type'], 34962, k == 'POSITION')
        it = np.uint16 if len(vid) < 65535 else np.uint32
        q = {'attributes': attrs, 'indices': acc(tri2.astype(it).reshape(-1, 1), 'SCALAR', 34963), 'mode': 4}
        if 'material' in p: q['material'] = p['material']; usedMat.add(p['material'])
        names = (m.get('extras') or {}).get('targetNames', [])
        if p.get('targets'):
            q['targets'] = [{'POSITION': sparse(read(p['targets'][names.index(nm)]['POSITION'])[vid].astype(np.float32))} for nm in USED if nm in names]
        prims.append(q)
    if prims:
        nm = {'name': m['name'], 'primitives': prims}; names = (m.get('extras') or {}).get('targetNames', [])
        if any('targets' in q for q in prims): nm['extras'] = {'targetNames': [x for x in USED if x in names]}; nm['weights'] = [0.0] * len(nm['extras']['targetNames'])
        meshes.append(nm); keepMesh.append(mi)
# texturas: só as dos materiais que ficaram, menores e em WebP
usedTex = set()
def walk(o):
    if isinstance(o, dict):
        if 'index' in o and isinstance(o['index'], int) and set(o) <= {'index', 'texCoord', 'scale', 'strength', 'extensions'}: usedTex.add(o['index'])
        for v in o.values(): walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
for i in usedMat: walk(mats[i])
imgMap = {}; images = []
for ti in sorted(usedTex):
    si = J['textures'][ti]['source']
    if si in imgMap: continue
    im = J['images'][si]; data, _ = view(im['bufferView']); pic = Image.open(io.BytesIO(data)); nm = (im.get('name') or '').lower()
    lim = next((v for k, v in SIZE.items() if k in nm), 512)
    if 'skin' in nm or 'diffuse' in nm and 'hair' not in nm and 'short' not in nm and 'long' not in nm and 'bob' not in nm and 'afro' not in nm and 'ponytail' not in nm and 'braid' not in nm and 'tongue' not in nm: lim = max(lim, 1024) if 'tongue' not in nm else lim
    if any(h in nm for h in ('short', 'long', 'bob', 'afro', 'ponytail', 'braid', 'hair')): lim = 1024
    alpha = pic.mode in ('RGBA', 'LA') and np.asarray(pic.convert('RGBA'))[:, :, 3].min() < 250
    pic = pic.convert('RGBA' if alpha else 'RGB')
    if max(pic.size) > lim: pic = pic.resize((max(1, pic.width * lim // max(pic.size)), max(1, pic.height * lim // max(pic.size))), Image.LANCZOS)
    buf = io.BytesIO(); pic.save(buf, 'WEBP', quality=86 if alpha else 82, method=6, exact=True)
    imgMap[si] = len(images); images.append({'name': im.get('name'), 'mimeType': 'image/webp', 'bufferView': put(buf.getvalue())})
texMap = {}; textures = []
for ti in sorted(usedTex):
    t = dict(J['textures'][ti]); t['source'] = imgMap[t['source']]; texMap[ti] = len(textures); textures.append(t)
def fix(o):
    if isinstance(o, dict):
        if 'index' in o and isinstance(o['index'], int) and o['index'] in texMap and set(o) <= {'index', 'texCoord', 'scale', 'strength', 'extensions'}: o['index'] = texMap[o['index']]
        for v in o.values(): fix(v)
    elif isinstance(o, list):
        for v in o: fix(v)
matMap = {}; newMats = []
for i in sorted(usedMat): mm = json.loads(json.dumps(mats[i])); fix(mm); matMap[i] = len(newMats); newMats.append(mm)
for m in meshes:
    for q in m['primitives']:
        if 'material' in q: q['material'] = matMap[q['material']]
meshMap = {old: i for i, old in enumerate(keepMesh)}
nodes = []; nodeMap = {}
for ni, nd in enumerate(J['nodes']):
    if 'mesh' in nd and nd['mesh'] not in meshMap: continue
    c = {k: v for k, v in nd.items() if k not in ('children', 'skin')}
    if 'mesh' in c: c['mesh'] = meshMap[c['mesh']]
    nodeMap[ni] = len(nodes); nodes.append((c, nd.get('children', [])))
final = []
for c, ch in nodes:
    kids = [nodeMap[k] for k in ch if k in nodeMap]
    if kids: c['children'] = kids
    final.append(c)
scene = {'nodes': [nodeMap[n] for n in J['scenes'][J.get('scene', 0)]['nodes'] if n in nodeMap]}
while len(out) % 4: out.append(0)
G = {'asset': {'version': '2.0', 'generator': 'brains slim'}, 'scene': 0, 'scenes': [scene], 'nodes': final, 'meshes': meshes, 'materials': newMats, 'textures': textures, 'images': images, 'samplers': J.get('samplers', []),
     'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
js = json.dumps(G, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
with open(dst, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack('<II', len(out), 0x004E4942)); f.write(out)
print(dst.split('/')[-1], 'KB', (20 + len(js) + 8 + len(out)) // 1024, '| malhas', [(m['name'], accs[m['primitives'][0]['attributes']['POSITION']]['count'], len(m['primitives'][0].get('targets', []))) for m in meshes], '| imagens KB', [views[i['bufferView']]['byteLength'] // 1024 for i in images])
