"""Dex • left matched grip. Distances in mm, angles in degrees.
Hand geometry carried over from the isolated grip study.
Axes before roll: +Y runs from left elbow to wrist, +X exits palm, +Z thumb side.
"""
import ctypes as ct, sys, subprocess, os
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation as Rot
from pathlib import Path
vec=lambda *a:np.asarray(a,float)
def rot(d,a):
    return Rot.from_rotvec(a*np.deg2rad(d)).as_matrix()
X,Y,Z=np.eye(3)
unit=lambda v:v/np.linalg.norm(v)
mix=lambda a,b,t:a+(b-a)*t
pivot=vec(26,104,27)
theta0=46
def axes(deg):
    S=rot(deg,X)@Y
    return S,np.cross(S,X)
S0,V0=axes(theta0)
def polar(u,v,s):
    return pivot+X*u+V0*v+S0*s
wrist=vec(0,0,0)
# MCPs in the metacarpal arc, PIP, DIP and distal centres around the shaft.
mcp=[vec(-6,88,30),vec(-8,91,9),vec(-5.5,86,-12),vec(1,74,-30)]
bend=[ [(-2.2,21.8,3),(18.1,6.5,1),(16,-10,0)],
       [(6,21,-19),(20,.5,-21),(13,-15,-23)],
       [(5,20.5,-40.5),(19.9,0,-41.5),(12.6,-14.3,-43)],
       [(3.8,19.2,-61.0),(18.7,1,-61.5),(13.6,-12.,-62)] ]
thumb=[vec(8,17,17),vec(31,49,25),polar(5,-16.55,-6),polar(-1,-16.6,22)]
rest=[[m]+[polar(*p) for p in b] for m,b in zip(mcp,bend)]+[thumb]
# Offsets produced by forward kinematics only; no bone scale or 2D skin warping.
def fingers(deg):
    bones=[]
    for k,b in enumerate(rest):
        joints=[b[0]]
        if k==4:
            gains=[0,-.025,.09]
        else:
            gains=[[.03,.09,.24],[.34,.44,.55],[.69,.71,.73],[1.87,.34,.24]][k]
        for i,(o,v) in enumerate(zip(b,b[1:])):
            d=deg-theta0
            R=rot(gains[i]*d,S0) if k!=4 else rot([0,.23,1.0][i]*d,X)
            joints.append(joints[-1]+R@(v-o))
        bones.append(joints)
    return bones
def skin(bones):
    capsules=[]
    def cap(a,b,r,s,k=2):
        capsules.append([*a,*b,r,s,k,0.])
    # Radial and ulnar styloid, subtle tendons over metacarpals, thenar and heel.
    cap(vec(-3,2,-20),vec(-3,14,-21),8,7,4)
    cap(vec(2,4,20),vec(2,10,21),8,7,4)
    cap(vec(12,25,13),vec(17,52,18),14,15,8)
    cap(vec(8,29,-16),vec(10,64,-21),11,12,7)
    for j,(a,b,c,d) in enumerate(bones[:4]):
        t=[1.,1.015,.954,.83][j]
        start=vec(-11,8,.49*a[2])
        cap(mix(start,a,.16),a,4.5,8.5*t,4)
        
        cap(a,mix(a,b,.55),11.9*t,10.55*t,10)
        cap(mix(a,b,.32),mix(a,b,.73),10.75*t,10.35*t,1.45)
        cap(mix(a,b,.71),b,10.31*t,10.1*t,1.7)
        cap(b,mix(b,c,.44),10.15*t,9.06*t,1.55)
        cap(mix(b,c,.4),c,9.2*t,8.4*t,.77)
        cap(c,d,8.45*t,7.92*t,1.)
    a,b,c,d=bones[4]
    cap(a,b,16,13,8)
    cap(b,mix(b,c,.63),12.9,10.8,4)
    cap(mix(b,c,.58),c,10.8,10.8,1)
    cap(c,mix(c,d,.4),10.7,9.8,1)
    cap(mix(c,d,.37),d,9.8,9.2,.72)
    # Opposed thumb & extensor sides. Fingernails sit flush with the outer skin.
    nails=[]
    for i,(_,b,c,d) in enumerate(bones):
        v=unit(d-c); n=(X+.15*S0 if i!=4 else -V0+X*.63)
        n=unit(n-v*n.dot(v))
        center=mix(c,d,.78)
        w=[5.1,5.15,4.84,4.35,6.92][i]
        nails.append([*center,*np.cross(v,n),*v,*n,w,w*1.13])
    for j,(a,b,c,d) in enumerate(bones[:4]):
        u,v=unit(b-a),unit(b-c)
        nails.append([*b,*unit(u+v),*unit(u-v),*unit(np.cross(u,v)),0.,0.])
    return capsules,nails
# Each section is sampled normal to the hand axis. Cross sections flatten at wrist.
def stations(w):
    rows=[[-320,4,36,-3,34],[-261,4,37,-3,35],[-212,3,38,-2,38.5],[-180,1,36,-1,38],
        [-130,-1,31,0,36],[-78,-1.2,27,0,32.7],[-32,0,21.8,0,29.9],[-12,.6,19.4,0,28.4],
        [0,.8,18.5,0,28.1],[16,-.2,17.5,.4,30],[39,-1.6,16.6,-.5,35.8],[61,-3.2,17.2,-.5,39.5],
        [76,-3.2,17.9,2,40.2],[86,-2,16.1,9.5,34],[93,0,12.5,13,26],[98,-2,2.7,18,12]]
    src=np.array(rows,float)
    ys=np.arange(638)*.72-288
    m=PchipInterpolator(src[:,0],src[:,1:])(np.clip(ys,-288,98))
    # Gradual blend from forearm to palm to avoid a step at the wrist.
    f=np.minimum(ys,0)-np.maximum(0.,1.-abs(ys)/42.)**2*10.5
    m[:,0]+=f*w[0]/w[1]
    m[:,2]+=f*w[2]/w[1]
    return np.column_stack((m,ys-98,ys*0))
lib=ct.CDLL(str(Path('field.so').resolve()))
ptr=ct.c_void_p
lib.build.argtypes=[ptr,ct.c_int,ptr,ptr];lib.render.argtypes=[ct.c_int,ct.c_int,ct.c_float,ptr,ptr,ptr,ptr]
ff=np.empty((234,638,226),np.float32)
floats=lambda a:np.ascontiguousarray(a,np.float32)
def prepare(f,deg,upper):
    S,_=axes(deg)
    bones=fingers(deg)
    cap,nails=skin(bones)
    caps,nails=floats(cap),floats(nails)
    params=floats(np.r_[pivot,S,stations(f).flatten(),f,upper])
    lib.build(caps.ctypes.data,len(cap),params.ctypes.data,ff.ctypes.data)
    from scipy.ndimage import gaussian_filter
    # A sheet of tissue over the metacarpals and wrist. No smoothing between fingertips.
    region=ff[45:190,350:562,42:112]
    z,y,x=np.ogrid[45:190,350:562,42:112]
    sm=np.clip((112.-x)/14.,0,1)*np.clip((562-y)/22.,0,1)*np.clip((y-350)/40.,0,1)
    region+=sm*(gaussian_filter(region,(3.6,3.6,3.6))-region)
    # Low extensor relief fans from the wrist to the four metacarpal heads.
    rx=x*.72-72
    ry=y*.72-288
    rz=z*.72-82
    for j,m in enumerate(mcp):
        t=np.clip((ry+4)/(m[1]+5),0,1)
        u=rz-(.38+.62*t)*m[2]+.75*np.sin(t*6.28)
        region-=.46*sm*np.clip((-rx-4)/8,0,1)*np.sin(np.pi*t)**1.7*np.exp(-.5*(u/(2.2+.8*t))**2)
    return nails
