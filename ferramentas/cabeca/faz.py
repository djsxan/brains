# Pele e cabelo de perto, para js/pele.js. Entrada: peles e cabelos CC0 do MakeHuman/MPFB em tamanho original, e as cabeças
# de avatars/. Uso: python3 faz.py anciao diplomata   -> pele/<cabeça>.webp (cor do rosto), -r.webp (relevo e oclusão),
# zona.webp (lábio, pele fina, oleosidade), poro.webp (azulejo), <cabelo>.webp, <cabelo>-d.webp (direção do fio), <cabeça>.fios
import json, struct, sys, glob, io, numpy as np, cv2
from scipy.spatial import cKDTree
R='/home/claude/brains/'; D='/root/.config/blender/5.3/extensions/.user/user_default/mpfb/data/'; T='/root/.config/blender/5.3/extensions/user_default/mpfb/data/textures/'
U0,V0,UL,VL=.635,.17,.365,.69; rnd=np.random.default_rng(7); G=cv2.GaussianBlur
def webp(n,im,q): cv2.imwrite(R+'pele/'+n+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q]); import os; print(n,im.shape,os.path.getsize(R+'pele/'+n+'.webp')//1024,'KB')
def le(h):
    b=open(R+f'avatars/{h}.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); o=20+n+8
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; d=np.dtype({5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']]); k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; st=v.get('byteStride') or d.itemsize*k; s=o+v.get('byteOffset',0)+a.get('byteOffset',0)
        return np.ndarray((a['count'],k),d,b,s,(st,d.itemsize)).copy()
    M={}
    for m in j['meshes']: p=m['primitives'][0]; M[m['name']]=dict(P=acc(p['attributes']['POSITION']),N=acc(p['attributes']['NORMAL']),U=acc(p['attributes']['TEXCOORD_0']),F=acc(p['indices']).reshape(-1,3).astype(int))
    return j,M
def recorta(im): h,w=im.shape[:2]; return im[round(V0*h):round((V0+VL)*h),round(U0*w):round((U0+UL)*w)]
def oclusao(M,raio=.07,n=96):
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
    P,N,F=[M['base'][k] for k in 'PNF']; arv=BVHTree.FromPolygons(P.tolist(),F.tolist()); out=np.ones(len(P)); z=rnd.random(n); a=rnd.random(n)*6.2832; s=np.sqrt(z)
    H=np.stack([s*np.cos(a),s*np.sin(a),np.sqrt(1-z)],1)      # cosseno
    for i in range(len(P)):
        q=N[i]/(np.linalg.norm(N[i])+1e-9); t=np.cross(q,[0,1,0] if abs(q[1])<.9 else [1,0,0]); t/=np.linalg.norm(t); b=np.cross(q,t); d=H@np.stack([t,b,q]); o=Vector(P[i]+q*.0012); s_=0
        for k in range(n):
            h=arv.ray_cast(o,Vector(d[k]),raio)
            if h[0] is not None: s_+=1-h[3]/raio*.6
        out[i]=1-s_/n
    return out
def pinta(val,Uv,F,w,h):
    im=np.full((h,w),-1,np.float32); X=np.stack([(Uv[:,0]-U0)/UL*w,(Uv[:,1]-V0)/VL*h],1)
    for f in F:
        q=X[f]; x0,y0=np.floor(q.min(0)).astype(int)-1; x1,y1=np.ceil(q.max(0)).astype(int)+1
        if x1<0 or y1<0 or x0>=w or y0>=h or x1-x0>90 or y1-y0>90: continue
        x0,y0=max(x0,0),max(y0,0); x1,y1=min(x1,w-1),min(y1,h-1); gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); (ax,ay),(bx,by),(cx,cy)=q; d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
        if abs(d)<1e-9: continue
        a=((by-cy)*(gx-cx)+(cx-bx)*(gy-cy))/d; b=((cy-ay)*(gx-cx)+(ax-cx)*(gy-cy))/d; c=1-a-b; m=(a>-.15)&(b>-.15)&(c>-.15); v=a*val[f[0]]+b*val[f[1]]+c*val[f[2]]; r=im[y0:y1+1,x0:x1+1]; r[m]=v[m]
    m=(im<0).astype(np.uint8); return cv2.inpaint((np.clip(im,0,1)*255).astype(np.uint8),m,3,cv2.INPAINT_TELEA).astype(np.float32)/255 if m.mean()<.7 else np.where(im<0,1,im)
def pele(h,j,M):
    nome=[i['name'] for i in j['images'] if 'skinned' in i['name']][0]; im=cv2.imread(glob.glob(D+f'skins/*/{nome}.png')[0])[...,:3]; c=recorta(im); H,W=c.shape[:2]; bo,ol=[cv2.resize(recorta(cv2.imread(T+f'mpfb_{n_}.jpg',0)),(W,H)).astype(np.float32)/255 for n_ in ('lips','eyelids')]
    # a foto traz um olho pintado onde a malha tem pálpebra: fechada, ela esticava essa mancha. Sai, e fica só um tom de pálpebra
    perto=G(cv2.dilate(ol,np.ones((15,15))),(0,0),3); lum=c.astype(np.float32).mean(2); med=np.median(lum[perto>.3]); furo=(((perto>.25)&(lum<med*.86))|((perto>.35)&(lum>med*1.13))).astype(np.uint8); furo=cv2.dilate(furo,np.ones((5,5)),iterations=2); lisa=cv2.inpaint(c,furo,7,cv2.INPAINT_TELEA).astype(np.float32); lisa=G(lisa,(0,0),1.5)+(rnd.normal(0,1,(H,W,1))*2.2).astype(np.float32); m_=G(furo.astype(np.float32),(0,0),2.5)[...,None]; c=np.clip(c*(1-m_)+lisa*np.array([.93,.93,.97])*m_,0,255).astype(np.uint8); webp(h,c,86)
    ref=np.median(c[round(.40*H):round(.60*H),round(.42*W):round(.78*W)].mean(2)); L=c[...,1].astype(np.float32)/255; L=np.log(L+.06); esc=G(c.astype(np.float32).mean(2),(0,0),14); couro=np.clip((G(c.astype(np.float32).mean(2),(0,0),5)-ref*.66)/(ref*.24),0,1)      # onde é cabelo raspado o relevo é menor
    alt=(G(L,(0,0),.7)-G(L,(0,0),3))*1.0+(G(L,(0,0),2)-G(L,(0,0),9))*1.5; alt=np.clip(alt,-.35,.25)*(.35+.65*couro)
    alt*=1-np.clip(G(bo,(0,0),2)*.75+G(ol,(0,0),5)*.8,0,.9)
    alt=alt.astype(np.float32); gx=cv2.Sobel(alt,cv2.CV_32F,1,0,ksize=3)/8; gy=cv2.Sobel(alt,cv2.CV_32F,0,1,ksize=3)/8; n=lambda g:np.clip(.5-g*4.2,0,1)
    ao=cv2.resize(pinta(oclusao(M),M['base']['U'],M['base']['F'],W//2,H//2),(W,H)); ao=G(ao,(0,0),2); ao=np.maximum(ao,np.clip(G(ol,(0,0),4)*1.6,0,1)*.86); cav=np.clip(1+np.minimum(alt,0)*1.4,.55,1)
    webp(h+'-r',(np.dstack([ao*cav,n(gy),n(gx)])*255).round().astype(np.uint8),88)
def zona():
    H,W=706,374; f=lambda n:cv2.resize(recorta(cv2.imread(T+f'mpfb_{n}.jpg',0)),(W,H)).astype(np.float32)/255; y,x=np.mgrid[0:H,0:W]; u=U0+(x+.5)/W*UL; v=V0+(y+.5)/H*VL
    b=lambda cu,cv_,ru,rv,k: k*np.exp(-((u-cu)/ru)**2-((v-cv_)/rv)**2)
    oleo=b(.868,.515,.030,.014,1)+b(.800,.515,.030,.055,.75)+b(.944,.515,.014,.022,.55)+b(.865,.470,.022,.020,.35)+b(.865,.560,.022,.020,.35)
    fina=np.maximum(G(cv2.erode(f('ears'),np.ones((9,9))),(0,0),6),b(.879,.505,.007,.006,.45)+b(.879,.528,.007,.006,.45)); webp('zona',(np.dstack([np.clip(oleo,0,1),fina,G(f('lips'),(0,0),1.5)])*255).round().astype(np.uint8),85)
def poro(n=512):
    # poros: células irregulares com um furinho em cada encontro; sulcos bem rasos entre elas. Repete sem emenda.
    k=1050; p=rnd.random((k,2))*n; 
    for _ in range(3):      # afasta os pontos
        t=cKDTree(p,boxsize=n); d,i=t.query(p,4); q=p[:,None]-p[i[:,1:]]; q-=np.round(q/n)*n; p=(p+(q*np.clip(9-d[:,1:],0,9)[...,None]/9*.35).sum(1))%n
    t=cKDTree(p,boxsize=n); g=np.stack(np.meshgrid(np.arange(n)+.5,np.arange(n)+.5),-1).reshape(-1,2); d,i=t.query(g,2); r=rnd.uniform(1.6,3.4,k)[i[:,0]]; f=rnd.uniform(.35,1,k)[i[:,0]]
    furo=-np.exp(-(d[:,0]/r)**2)*f; sulco=-np.exp(-((d[:,1]-d[:,0])/1.6)**2)*.22; h=(furo+sulco).reshape(n,n).astype(np.float32); e=np.pad(h,16,mode='wrap'); e=G(e,(0,0),.8)
    gx=(cv2.Sobel(e,cv2.CV_32F,1,0,ksize=3)/8)[16:-16,16:-16]; gy=(cv2.Sobel(e,cv2.CV_32F,0,1,ksize=3)/8)[16:-16,16:-16]; N=lambda g:np.clip(.5-g*1.6,0,1); webp('poro',(np.dstack([1+np.clip(e[16:-16,16:-16],-1,0)*.9,N(gy),N(gx)])*255).round().astype(np.uint8),84)
COMP={'long01':(.05,.16),'ponytail01':(.03,.09),'braid01':(.02,.06),'short02':(.010,.028),'short03':(.014,.045),'short04':(.012,.034)}      # comprimento dos fios, em metros
def cabelo(h,j,M):
    hs=[m for m in M if glob.glob(D+f'hair/{m}/')];
    if not hs: return
    hn=hs[0]; im=cv2.imread(glob.glob(D+f'hair/{hn}/*diffuse*.png')[0],-1); a=im[...,3].astype(np.float32)/255; c=im[...,:3].astype(np.float32); m0=M[hn]; cob=np.zeros(a.shape,np.uint8); [cv2.fillConvexPoly(cob,np.round(t_*a.shape[0]).astype(np.int32),1) for t_ in m0['U'][m0['F']]]; w=((a>.3)&(cv2.dilate(cob,np.ones((7,7)))>0)).astype(np.float32)
    bb=G(c*w[...,None],(0,0),8); ww=G(w,(0,0),8)[...,None]; c=np.where(w[...,None]>0,c,bb/np.maximum(ww,1e-3)); webp(hn,cv2.resize(np.dstack([np.clip(c,0,255),a*255]).round().astype(np.uint8),(1536,1536),interpolation=cv2.INTER_AREA),82)
    L=c.mean(2)/255; gx=cv2.Sobel(G(L,(0,0),1.2),cv2.CV_32F,1,0); gy=cv2.Sobel(G(L,(0,0),1.2),cv2.CV_32F,0,1); w2=cv2.erode(w,np.ones((11,11))); w2=np.where(G(w2,(0,0),14)>.02,w2,w); J=[G(x*w2,(0,0),14) for x in (gx*gx,gy*gy,gx*gy)]; cs,sn=-(J[0]-J[1]),-2*J[2]; m=np.sqrt(cs*cs+sn*sn)+1e-9; cs,sn=cs/m,sn/m      # ao longo do fio
    fio=np.clip(.5+(L-G(L,(0,0),5))*3.2,0,1); k=(1024,1024); q=lambda x:cv2.resize(x.astype(np.float32),k,interpolation=cv2.INTER_AREA); webp(hn+'-d',(np.dstack([q(fio),q(sn)*.5+.5,q(cs)*.5+.5])*255).round().astype(np.uint8),84)
    m_=M[hn]; P,N,Uv,F=[m_[k_] for k_ in 'PNUF']; S=im.shape[0]; CMIN,CMAX=COMP.get(hn,(.025,.095))
    if hn=='short03':      # a mesma aparada de franja que rosto.js faz ao carregar
        O=M['high-poly']['P']; b0,b1=O.min(0),O.max(0); eR=(b1[1]-b0[1])/2; eY=(b1[1]+b0[1])/2; eX=(b1[0]-b0[0])/2-eR; sv=lambda x:(lambda q:q*q*(3-2*q))(np.clip(x,0,1)); d_=eY+eR+.014-P[:,1]; k_=sv((P[:,2]-(b1[2]-.035))/.02)*sv((eX+.045-abs(P[:,0]))/.015); d_=np.where((k_>0)&(d_>0),d_*k_,0); P[:,1]+=d_*1.1; P[:,2]-=d_*.15
    e1,e2=P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]; u1,u2=Uv[F[:,1]]-Uv[F[:,0]],Uv[F[:,2]]-Uv[F[:,0]]; det=u1[:,0]*u2[:,1]-u2[:,0]*u1[:,1]; det=np.where(abs(det)<1e-12,1e-12,det); du=(e1*u2[:,1:]-e2*u1[:,1:])/det[:,None]; dv=(e2*u1[:,:1]-e1*u2[:,:1])/det[:,None]
    ar=np.linalg.norm(np.cross(e1,e2),axis=1); ar=ar/ar.sum(); X=60000; t=rnd.choice(len(F),X,p=ar); r1,r2=np.sqrt(rnd.random(X)),rnd.random(X); b=np.stack([1-r1,r1*(1-r2),r1*r2],1)[...,None]
    ip=lambda A:(A[F[t]]*b).sum(1); p,n,uv=ip(P),ip(N),ip(Uv); cf=c[np.clip((uv[:,1]*S).astype(int),0,S-1),np.clip((uv[:,0]*S).astype(int),0,S-1)][:,::-1]; n/=np.linalg.norm(n,axis=1)[:,None]+1e-9; ix=np.clip((uv*S).astype(int),0,S-1); al=a[ix[:,1],ix[:,0]]; an=np.arctan2(sn[ix[:,1],ix[:,0]],cs[ix[:,1],ix[:,0]])/2
    tg=du[t]*np.cos(an)[:,None]+dv[t]*np.sin(an)[:,None]; tg/=np.linalg.norm(tg,axis=1)[:,None]+1e-9; tg*=np.where(tg[:,1:2]>0,-1,1); ctr=np.array([0,P[:,1].min()*.35+P[:,1].max()*.65,P[:,2].mean()]); fora=((p-ctr)*n).sum(1); n*=np.where(fora<0,-1,1)[:,None]
    ok=al>.6; p,n,tg,cf=p[ok],n[ok],tg[ok],cf[ok]; tr=cKDTree(p); viz=tg[tr.query(p,24)[1]].mean(1); junto=(viz*tg).sum(1); viz/=np.linalg.norm(viz,axis=1)[:,None]+1e-9; tg=viz; K,PT=5200,8; s=rnd.choice(np.nonzero(junto>.80)[0],K);      # só nasce fio onde os vizinhos concordam na direção
    out=np.zeros((K,PT,3)); q=p[s].copy(); d=tg[s].copy(); no=n[s].copy(); comp=rnd.uniform(CMIN,CMAX,K); levanta=np.where(rnd.random(K)<.16,rnd.gamma(2,.0022,K),rnd.gamma(1.5,.0007,K)).clip(.0003,.012); out[:,0]=q+no*.0003; vento=rnd.normal(0,1,(K,3))*.10
    for i in range(1,PT):
        q=q+d*(comp/(PT-1)*np.where(tr.query(q)[0]<.006,1,.22))[:,None]; dd,ii=tr.query(q,6); perto=dd[:,0]<.007; nn=n[ii].mean(1); nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9; tt=tg[ii].mean(1); tt/=np.linalg.norm(tt,axis=1)[:,None]+1e-9
        no=np.where(perto[:,None],nn,no); q=np.where(perto[:,None],q-nn*(((q-p[ii[:,0]])*nn).sum(1))[:,None],q); d=np.where(perto[:,None],d*.55+tt*.45,d+np.array([0,-.12,0])); d+=vento*.22; d/=np.linalg.norm(d,axis=1)[:,None]; out[:,i]=q+no*(.0003+levanta*(i/(PT-1))**1.6)[:,None]
    ns=n[s]; lo=out.reshape(-1,3).min(0); hi=out.reshape(-1,3).max(0); Q=np.round((out-lo)/(hi-lo)*65535).astype('<u2'); open(R+f'pele/{h}.fios','wb').write(struct.pack('<II6f',K,PT,*lo,*(hi-lo))+Q.tobytes()+np.round(ns*127).astype('i1').tobytes()+np.clip(cf[s],0,255).astype('u1').tobytes()); print('fios',K)
if __name__=='__main__':
    zona(); poro()
    o=cv2.imread(D+'eyes/materials/brown_eye.png',-1); webp('olho',cv2.resize(o,(512,512),interpolation=cv2.INTER_AREA),86)
    for h in sys.argv[1:]: j,M=le(h); pele(h,j,M); cabelo(h,j,M)
