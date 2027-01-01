"""Build the runtime neutral hand mesh, surface attributes and 1° finger derivatives.
Run bash compile.sh, then python bake.py. Units are local millimetres.
"""
import numpy as np
from scipy.ndimage import map_coordinates
import rig
from base64 import b64encode
from pathlib import Path

def sat(x):
    return np.clip(x,0.,1.)
def smooth(a,b,x):
    t=sat((x-a)/(b-a))
    return t*t*(3-2*t)
def unit(x):
    return x/np.maximum(1e-8,np.linalg.norm(x,axis=-1,keepdims=True))
def field(v):
    q=(v+[72,288,82])/.72
    return map_coordinates(rig.ff,np.moveaxis(q[...,::-1],-1,0),order=1,prefilter=False,mode='constant',cval=100.)
def normal(v,step=1.1):
    return unit(np.stack([(field(v+e)-field(v-e))/(2*step) for e in step*np.eye(3)],axis=1))
def net(step):
    # Taper grid sampling in the broad unbroken wrist and palm.
    axes=[
        np.r_[np.arange(-60,-32,step*1.27),np.arange(-32,41,step)],
        np.r_[np.arange(-146,-42,step*1.55),np.arange(-42,65,step)],
        np.r_[np.arange(-154,-68,step*1.65),np.arange(-68+.6*step,44,step)]]
    xyz=np.stack(np.meshgrid(*axes,indexing='ij'),-1) @ np.stack((rig.X,rig.V0,rig.S0))+rig.pivot
    f=field(xyz)
    f=np.maximum(f,-xyz[...,1]-40.)
    # Resolve diagonal ties where adjacent finger pads almost touch.
    # The sample nearest the true surface is the one we can move least.
    for _ in range(24):
        inside=f<0
        decisions=[]
        for i,j in [(0,1),(0,2),(1,2)]:
            h=inside.swapaxes(i,0).swapaxes(j,1)
            m=(h[:-1,:-1]==h[1:,1:]) & (h[1:,:-1]==h[:-1,1:]) & (h[:-1,:-1]!=h[1:,:-1])
            for u,w,x in zip(*np.nonzero(m)):
                g=f.swapaxes(i,0).swapaxes(j,1)
                a,b=np.unravel_index(np.argmin(np.abs(g[u:u+2,w:w+2,x])),(2,2))
                decisions.append((g,u+a,w+b,x))
        if not decisions:break
        for g,a,b,x in decisions:
            g[a,b,x]=np.copysign(.08,-g[a,b,x])
    else:raise ValueError('Ambiguous grid')
    inside=f<0
    points=np.zeros((f.size,3))
    weight=np.zeros(f.size)
    strides=np.array([1,1,1])
    strides[:-1]=np.cumprod(f.shape[::-1][:-1])[::-1]
    quads=[]
    for i in range(3):
        crossing=np.stack(np.nonzero(np.diff(inside,axis=i)),1)
        k=crossing@strides
        j=k+strides[i]
        p,q=xyz.reshape(-1,3)[k],xyz.reshape(-1,3)[j]
        a,b=f.flat[k],f.flat[j]
        pts=p+(q-p)*(a/(a-b))[:,None]
        u,w=strides[(i+1)%3],strides[(i+2)%3]
        quad=k[:,None]+[0,-u,-u-w,-w]
        quad[a>0]=quad[a>0,::-1]
        quads.append(quad)
        for e in quad.T:
            points[e]+=pts
            weight[e]+=1
    ids=np.cumsum(weight>0)-1
    q=ids[np.concatenate(quads)]
    v=points[weight>0]/weight[weight>0,None]
    # Move interior vertices onto the original smooth envelope.
    for _ in range(2):
        v-=normal(v)*field(v)[:,None]*smooth(-40,-37,v[:,1,None])
    a,b,c,d=v[q].transpose(1,0,2)
    flip=np.sum((a-c)**2,axis=1)>np.sum((b-d)**2,axis=1)
    q[flip]=q[flip][:,[1,2,3,0]]
    tr=q[:,[0,1,2,2,3,0]].reshape(-1,3)
    return v,tr

def motion(v):
    # Rotate each phalanx with the increments measured in the closed grip.
    # Blend along a finger and at the web, preserving distinct pad motion.
    pieces=[]
    influence=[]
    neutral=np.array(rig.rest)
    for k,chain in enumerate(neutral):
        for j,(a,b) in enumerate(zip(chain,chain[1:])):
            r=[1.,1.015,.954,.83,1.11][k]
            t=sat((v-a)@(b-a)/((b-a)@(b-a)))
            radius=(11.65-1.35*t if j==0 else 10.2-1.7*t if j==1 else 8.5-.6*t)*r
            residual=v-a-t[:,None]*(b-a)
            nearest=np.linalg.norm(residual,axis=1)-radius
            influence.append(np.exp(-np.clip(nearest,-4,60)/1.88))
            vel=[]
            for angle in [45.,47.]:
                chain2=rig.fingers(angle)[k]
                e,f=chain2[j:j+2]
                turn=[0,.23,1][j] if k==4 else [[.03,.09,.24],[.34,.44,.55],[.69,.71,.73],[1.87,.34,.24]][k][j]
                m=rig.rot(turn*(angle-46),rig.X if k==4 else rig.S0)
                vel.append(e+t[:,None]*(f-e)+residual@m.T)
            pieces.append((vel[1]-vel[0])*.5)
    weights=np.stack(influence,axis=1)
    palm=1-smooth(-6,8,v[:,0])
    total=np.sum(weights,axis=1)+.0035+1.1*palm
    return np.einsum("nki,nk->ni",np.stack(pieces,axis=1),weights/total[:,None])

def limit_travel(v,n,delta,tr):
    # The two sides of a tight crease share vertices. Remove only the
    # opposing part of their travel that would turn a face inside out.
    for _ in range(20):
        changed=False
        for d in (-6,-3,0,3,7):
            p=(np.rint(v*192)/192+d*np.rint(delta*128)/128)[tr]
            cross=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
            dot=(cross*(np.rint(n*127)/127)[tr].sum(axis=1)).sum(axis=1)
            for indices in tr[dot<.01]:
                delta[indices]=.8*delta[indices]+.2*delta[indices].mean(axis=0)
                changed=True
        if not changed:return
    raise ValueError('Check face orientation at hinge limits')

def attributes(v,n,nails):
    # Local contact shading includes the stick even though the shaft is
    # drawn separately by the live rig. The nail mask uses the tip frames.
    occ=np.zeros(len(v))
    for r in [2,5,11,22,41]:
        p=v+n*r
        q=p-rig.pivot
        wood=np.linalg.norm(q-(q@rig.S0)[:,None]*rig.S0,axis=1)-7.12
        occ+=sat(1-np.minimum(field(p),wood)/r)*.2
    ao=1.-.87*occ*smooth(-40,-35,v[:,1])
    nail=np.zeros(len(v))
    for a in nails[:5]:
        c=v-a[:3]
        x,y,z=c@a[3:6]/a[12],c@a[6:9]/a[13],c@a[9:12]
        b=np.abs(x)**3+np.abs(y)**3
        nail=np.maximum(nail,(z>2)*(z<11.5)*(1-smooth(.72,1.6,b))*smooth(.1,.52,n@a[9:12]))
    return ao,nail

def export(v,n,delta,occlusion,nails,tr):
    data=[]
    for val,denom,dtype in [(v,192,'<i2'),(n,127,'i1'),(delta,128,'i1'),(occlusion,255,'u1'),(nails,255,'u1'),(tr,1,'<u2')]:
        q=np.rint(val*denom)
        limits=np.iinfo(dtype)
        assert q.max()<=limits.max and q.min()>=limits.min, (denom,q.max(),q.min())
        data.append(q.astype(dtype).tobytes())
    raw=b64encode(b''.join(data)).decode('ascii')
    ts="""// Baked once from the Dex study. Coordinates are in wrist-local millimetres.
// A single indexed surface, normal, finger travel per degree of stick rotation,
// ambient light and nail mask are shared by both hands. Generated by bake.py.
export function loadHandMesh() {
  const count = $VERTS;
  const encoded =
$ENCODED;
  const bytes = atob(encoded);
  let cursor = 0;
  function word() {
    const lo = bytes.charCodeAt(cursor++);
    return lo + 256 * bytes.charCodeAt(cursor++);
  }
  function read(size: number, scale: number, bits = 8, signed = true) {
    const out = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const value = bits === 8 ? bytes.charCodeAt(cursor++) : word();
      const span = 1 << bits;
      out[i] = (signed && value >= span / 2 ? value - span : value) / scale;
    }
    return out;
  }
  const positions = read(count * 3, 192, 16);
  const normals = read(count * 3, 127);
  const delta = read(count * 3, 128);
  const occlusion = read(count, 255, 8, false);
  const nails = read(count, 255, 8, false);
  const triangles = new Uint16Array($INDICES);
  for (let i = 0; i < triangles.length; i++) triangles[i] = word();
  return { positions, normals, delta, occlusion, nails, triangles };
}
"""
    ts=ts.replace('$VERTS',str(len(v))).replace('$INDICES',str(tr.size)).replace('$ENCODED',' +\n'.join('    "'+raw[j:j+240]+'"' for j in range(0,len(raw),240)))
    Path('hand-mesh.ts').write_text(ts)
    print('TS bytes',len(ts))

if __name__=='__main__':
    nails=rig.prepare(rig.Y,46,rig.X)
    v,tr=net(3.6)
    n=normal(v)
    cap=smooth(-39.6,-40,v[:,1])[:,None]
    n=unit(n*(1-cap)-cap*rig.Y)
    delta=motion(v)
    limit_travel(v,n,delta,tr)
    ao,nail=attributes(v,n,nails)
    print('verts',len(v),'triangles',len(tr),'range',v.min(axis=0),v.max(axis=0))
    print('delta',delta.min(axis=0),delta.max(axis=0),'nails',np.sum(nail>.3),'occlusion',np.percentile(ao,[0,10,25,50,95,100]))
    export(v,n,delta,ao,nail,tr)
