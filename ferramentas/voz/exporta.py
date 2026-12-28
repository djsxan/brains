# yamnet.tflite -> voz.bin: só o que o motor usa (janela, mel, 27 camadas int8 e as 14 classes de voz da última)
import numpy as np, struct
from ai_edge_litert.interpreter import Interpreter, OpResolverType
I=Interpreter('yamnet.tflite',experimental_op_resolver_type=OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES,experimental_preserve_all_tensors=True); I.allocate_tensors(); T={t['index']:t for t in I.get_tensor_details()}; g=lambda k:I.get_tensor(k); q=lambda k:(T[k]['quantization_parameters']['scales'].astype(np.float64),T[k]['quantization_parameters']['zero_points'])
R=[l.strip() for l in open('rotulos.txt')]; N=('Speech','Child speech, kid speaking','Conversation','Narration, monologue','Singing','Choir','Yodeling','Chant','Child singing','Synthetic singing','Rapping','Humming','Vocal music','A capella'); V=[R.index(n) for n in N]
b=bytearray(); pad=lambda: b.extend(b'\0'*(-len(b)%16)); f32=lambda a:(b.extend(np.asarray(a,np.float32).tobytes()),pad())
s28,z28=q(28); f32(g(11)); f32(g(22)); f32(g(23)); f32([1/s28[0],z28[0]])
ops=[o for o in I._get_ops_details() if o['op_name'] in('CONV_2D','DEPTHWISE_CONV_2D')]; H=(96,64); print(len(ops),'camadas')
for o in ops:
    x,w,bi=map(int,o['inputs'][:3]); y=int(o['outputs'][0]); W=g(w); B=g(bi).astype(np.int64); (sx,zx),(sw,_),(sy,zy)=q(x),q(w),q(y); dw=o['op_name'][0]=='D'; hi,wi=T[x]['shape'][1:3]; ho,wo=T[y]['shape'][1:3]; ci=T[x]['shape'][3]; co=T[y]['shape'][3]
    soma=W.reshape(-1,co).sum(0,dtype=np.int64) if dw else W.reshape(co,-1).sum(1,dtype=np.int64); B=B-zx[0]*soma; k=W.shape[1]; m=sx[0]*sw/sy[0]
    b.extend(struct.pack('<8i',1 if dw else (2 if k==1 else 0),hi,wi,ci,co,hi//ho,int(zx[0]),int(zy[0]))); f32(np.broadcast_to(m,(co,))); b.extend(B.astype(np.int32).tobytes()); pad(); b.extend(W.astype(np.int8).tobytes()); pad()
(s0,z0),(s1,z1)=q(113),q(115); W=g(116)[V]; B=g(117)[V].astype(np.int64)-z1[0]*W.sum(1,dtype=np.int64); sw=q(116)[0]; sw=np.broadcast_to(sw,(521,))[V]
f32([s0[0]/s1[0]/6,z0[0],z1[0]]); f32(s1[0]*sw); b.extend(B.astype(np.int32).tobytes()); pad(); b.extend(W.tobytes()); pad(); open('voz.bin','wb').write(b); print(len(b)//1024,'KB')
