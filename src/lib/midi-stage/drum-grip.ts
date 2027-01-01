import { loadHandMesh } from "./hand-mesh";
import { drumScale, type DrumSkeleton, type Vector } from "./drum-skeleton";
import type { DrumPerformance } from "./drum-performance";
import type { PlayerLight } from "./performance-light";

type Arm = ReturnType<DrumPerformance["pose"]>[number];
type Context = CanvasRenderingContext2D;
const sub = (a: Vector, b: Vector): Vector => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
function norm(v: Vector): Vector {
  const n = 1/Math.hypot(...v);
  return [v[0]*n,v[1]*n,v[2]*n];
}
const normal = (u: Vector,v: Vector) => norm([u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]);
const clamp = (x: number) => x<0 ? 0 : x>1 ? 1 : x;
const segments = 20;
const circle = Array.from({length:segments}, (_,i) => [Math.cos(i*2*Math.PI/segments),Math.sin(i*2*Math.PI/segments)]);
// Shaft stations along the stick from the grip. Taper to a short turned bead.
const woodProfile = [
  [-110,0],[-109,5.6],[-107,7.12],[-97,7.12],[-96,7.12],[-94,7.12],[-93,7.12],
  [-68,7.12],[-43,7.12],[0,7.12],[43,7.12],[75,7.12],[202,7.12],[229,6.3],
  [266,4.07],[284,3.5],[288,4.3],[294,5.35],[299,4.15],[301,2.5],[302,0],
];
// Width, depth and position along the radius, measured from the wrist.
const sections = [
  [10,15,23],[20,19.8,28.7],[32,23.8,30.9],[44,25.5,31.3],[58,27,32.1],[85,31.1,33.3],
  [128,36.7,37.8],[168,41.9,42.1],[195,43.6,43.7],[214,43.4,43.4],
];
const stride = 6;
// Rasterise the outline once in each sleeve's rest frame. This stencil
// is used only for the elbow and upper arm, never for the passing stick.
const stencils = new WeakMap<Path2D, Uint8ClampedArray>();
function cuffMask(sleeve: Path2D, hand: number) {
  const cached = stencils.get(sleeve);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ink = canvas.getContext("2d")!;
  ink.setTransform(3,0,0,3,128-(hand ? 489 : 255)*3,128-(hand ? 345 : 332)*3);
  ink.fill(sleeve);
  const pixels = ink.getImageData(0,0,256,256).data;
  stencils.set(sleeve,pixels);
  return pixels;
}

let mesh: ReturnType<typeof loadHandMesh> | undefined;

// Each triangle is shaded in the same space, including the wood inside
// the fingers. The shared depth buffer decides which surfaces are visible.
function triangle(ink: Uint8ClampedArray, depth: Float32Array, width: number,
  v: Float32Array, a: number, b: number, c: number, winding: number) {
  const x = v[a], y = v[a+1], u = v[b]-x, w = v[c]-x, p = v[b+1]-y, q = v[c+1]-y;
  const area = u*q-w*p;
  if (Math.abs(area)<.0001 || area*winding<0) return;
  const x0 = Math.ceil(x+Math.min(0,u,w)), x1 = Math.floor(x+Math.max(0,u,w));
  const y0 = Math.ceil(y+Math.min(0,p,q)), y1 = Math.floor(y+Math.max(0,p,q));
  const du = q/area, dw = -p/area, dv = -w/area, dt = u/area;
  const za = v[a+2], zb = v[b+2]-za, zc = v[c+2]-za;
  for (let j=y0; j<=y1; ++j) {
    let f = (x0-x)*du + (j-y)*dv, g = (x0-x)*dw + (j-y)*dt;
    let i = j*width+x0;
    for (let px=x0; px<=x1; ++px,++i,f+=du,g+=dw) {
      if (f<-.0001 || g<-.0001 || f+g>1.0001) continue;
      const z = za+zb*f+zc*g;
      if (depth[i]>=z) continue;
      depth[i]=z;
      const k=i*4, h=1-f-g;
      ink[k]=h*v[a+3]+f*v[b+3]+g*v[c+3];
      ink[k+1]=h*v[a+4]+f*v[b+4]+g*v[c+4];
      ink[k+2]=h*v[a+5]+f*v[b+5]+g*v[c+5];
      ink[k+3]=255;
    }
  }
}

function makeSurface() {
  const hand = mesh ??= loadHandMesh();
  const points = new Float32Array(stride*(hand.occlusion.length + 48*segments));
  const tile = document.createElement("canvas");
  const brush = tile.getContext("2d", { willReadFrequently: true });
  if (!brush) throw Error("A 2D canvas is required for the drum kit");
  const ctx = brush;
  let image = ctx.createImageData(1,1);
  let depth = new Float32Array(1);
  let width = 1, res = 1, ox = 0, oy = 0;
  let key = 0, flash = 0, direction = 0;
  const put = (i: number,x: number,y: number,z: number,nx: number,ny: number,nz: number,
    ao: number, nail: number, wood: boolean) => {
    const ndl = (-.42+direction)*nx-.775*ny+.445*nz;
    let t = clamp((ndl+.44)*.7353);
    t = t*t*(3-2*t);
    const rim = clamp(.56*nx-.61*ny-.555*nz);
    const white = clamp(-.24*nx-.45*ny+.86*nz);
    const w2 = white*white, w4 = w2*w2, w8 = w4*w4;
    const gloss = w8*w8*w8*(.7+flash);
    const edge = (.74+.26*clamp(Math.abs(nz)*3.3))*ao;
    const bounce = (1-ny)*.5;
    const reflection = rim*rim*rim*57 + gloss*20 + key;
    points[i]=x*res-ox;
    points[i+1]=y*res-oy;
    points[i+2]=z;
    if (wood) {
      points[i+3]=(141+114*t+reflection)*edge;
      points[i+4]=(100+119*t+reflection)*edge;
      points[i+5]=(56+97*t+reflection)*edge;
    } else {
      points[i+3]=(149+73*t+23*bounce+reflection+24*nail)*edge;
      points[i+4]=(78+68*t+11*bounce+reflection+26*nail)*edge*(.7+.3*ao);
      points[i+5]=(54+38*t+6*bounce+1.18*reflection+30*nail)*edge*(.62+.38*ao);
    }
  };

  function draw(out: Context, arm: DrumSkeleton, index: number, light?: PlayerLight, sleeve?: Path2D) {
    const { X,Y,Z,fore,hinge,wrist,elbow,butt,tip,grip,shoulder }=arm;
    const transform=out.getTransform();
    res = Math.max(1, Math.min(2.5, Math.hypot(transform.a,transform.b)*1.25));
    const x0=Math.min(elbow[0]-47,wrist[0]-20,grip[0]-24,butt[0]-6,tip[0]-6);
    const y0=Math.min(elbow[1]-47,wrist[1]-20,grip[1]-24,butt[1]-6,tip[1]-6);
    const x1=Math.max(elbow[0]+47,wrist[0]+20,grip[0]+24,butt[0]+6,tip[0]+6);
    const y1=Math.max(elbow[1]+47,wrist[1]+20,grip[1]+24,butt[1]+6,tip[1]+6);
    ox=Math.floor(res*x0); oy=Math.floor(res*y0);
    const w=Math.ceil(res*x1)-ox+1, h=Math.ceil(res*y1)-oy+1;
    if (w+1>width || h+1>image.height) {
      tile.width=width=Math.ceil(Math.max(w+1,width)/128)*128;
      tile.height=Math.ceil(Math.max(h+1,image.height)/128)*128;
      image=ctx.createImageData(width,tile.height);
      depth=new Float32Array(width*tile.height);
    }
    const ink = image.data;
    // Clear the filtering border as well so a seek cannot sample the preceding stick.
    ink.fill(0,0,(h+1)*width*4);
    depth.fill(-Infinity,0,h*width);
    key=light ? 7*light.key + 3*light.tungsten : 0;
    flash=light ? .95*light.glint : 0;
    direction=light ? .11*light.direction : 0;
    const { positions, normals, delta, occlusion, nails, triangles } = hand;
    const theta=hinge-46, fx=fore[0]/fore[1], fz=fore[2]/fore[1];
    const scale=drumScale;
    for (let j=0,l=0;j<occlusion.length;j++,l+=3) {
      const y=positions[l+1]+delta[l+1]*theta;
      const u=Math.max(0,1-Math.abs(y)/42);
      const shift=Math.min(0,y)-10.5*u*u;
      const x=positions[l]+delta[l]*theta+shift*fx;
      const z=positions[l+2]+delta[l+2]*theta+shift*fz;
      const a=normals[l],d=normals[l+2];
      const b=normals[l+1]-clamp(.5-y/42)*(a*fx+d*fz);
      put(j*stride,
        wrist[0]+scale*(X[0]*x+Y[0]*y+Z[0]*z),
        wrist[1]+scale*(X[1]*x+Y[1]*y+Z[1]*z),
        wrist[2]+scale*(X[2]*x+Y[2]*y+Z[2]*z),
        X[0]*a+Y[0]*b+Z[0]*d,X[1]*a+Y[1]*b+Z[1]*d,X[2]*a+Y[2]*b+Z[2]*d,
        1-(1-occlusion[j])*clamp((y+22)/52),nails[j],false);
    }
    const winding=index ? -1 : 1;
    for (let i=0;i<triangles.length;i+=3) {
      triangle(ink,depth,width,points,triangles[i]*stride,triangles[i+1]*stride,triangles[i+2]*stride,winding);
    }
    let count=occlusion.length*stride;
    function ring(center: Vector, axis: Vector, first: Vector, second: Vector, rx: number, ry: number,
      slope: number, ao: number, wood: boolean, start: boolean) {
      const offset = count;
      const l=1/Math.sqrt(1+slope*slope);
      for (let i=0;i<segments;++i) {
        const u=circle[i][0],v=circle[i][1];
        const x=u*rx*scale,y=v*ry*scale;
        put(count, center[0]+first[0]*x+second[0]*y,center[1]+first[1]*x+second[1]*y,center[2]+first[2]*x+second[2]*y,
          (first[0]*u+second[0]*v-axis[0]*slope)*l,(first[1]*u+second[1]*v-axis[1]*slope)*l,
          (first[2]*u+second[2]*v-axis[2]*slope)*l,ao,0,wood);
        count+=stride;
      }
      if(start) return;
      for (let i=0;i<segments;i++) {
        const a=offset+i*stride, b=offset+(i+1)%segments*stride, d=segments*stride;
        triangle(ink,depth,width,points,a,b,b-d,-1);
        triangle(ink,depth,width,points,a,b-d,a-d,-1);
      }
    }
    const axis = norm(sub(tip,butt)), side=normal(axis,X);
    const at = (p: Vector,d: Vector,length: number):Vector =>
      [p[0]+scale*d[0]*length,p[1]+scale*d[1]*length,p[2]+scale*d[2]*length];
    for (let i=0;i<woodProfile.length;i++) {
      const [d,r]=woodProfile[i], a=woodProfile[Math.max(0,i-1)],b=woodProfile[Math.min(woodProfile.length-1,i+1)];
      const ao=(d>=-96 && d<=-94) ? .35 : d===0 ? .35 : d===43 || d===-43 ? .79 : 1;
      ring(at(grip,axis,d),axis,X,side,r,r,(b[1]-a[1])/(b[0]-a[0]),ao,true,i===0);
    }
    const down=norm(sub(elbow,wrist)), up=norm(sub(shoulder,elbow));
    const wide=normal(down,X), flat=normal(wide,down);
    for(let i=0;i<sections.length;++i) {
      const [d,x,y]=sections[i];
      ring(at(wrist,down,d),down,flat,wide,x,y,i<5 ? .16 : i<8 ? .12 : 0,1,false,!i);
    }
    // A nearer wrist can pass in front of the shirt. Lock covered
    // fragments before filling the elbow to avoid a duplicate sleeve edge.
    if (sleeve) {
      const pixels=cuffMask(sleeve,index);
      const c=Math.cos(arm.roll)*3/res, s=Math.sin(arm.roll)*3/res;
      const cx=elbow[0]*res-ox,cy=elbow[1]*res-oy;
      const radius=38*res;
      const first=Math.ceil(cx-radius), last=Math.floor(cx+radius);
      for(let y=Math.ceil(cy-radius);y<=cy+radius;y++) {
        let px=128+c*(first-cx)+s*(y-cy), py=128-s*(first-cx)+c*(y-cy);
        for(let x=first;x<=last;x++,px+=c,py-=s) {
          if(px<0||py<0||px>=256||py>=256) continue;
          if(pixels[4*((py|0)*256+(px|0))+3]>=128) depth[y*width+x]=Infinity;
        }
      }
    }
    // Blend tangent and radius through the elbow under the shirt.
    let along=flat;
    for(let k=0;k<=8;k++) {
      const t=k/8;
      const tangent=norm(down.map((v,i)=>v*(1-t)+up[i]*t) as Vector);
      const b=normal(tangent,along),a=normal(b,tangent);
      along=a;
      const centre=at(at(elbow,down,-24*(1-t)**2),up,24*t*t);
      ring(centre,tangent,a,b,43,43,0,1,false,false);
    }
    const b=normal(up,along),a=normal(b,up);
    ring(at(elbow,up,52),up,a,b,43,43,0,.91,false,false);
    ring(at(elbow,up,78),up,a,b,38,38,-.15,.72,false,false);

    const left=ox/res-elbow[0], top=oy/res-elbow[1];
    ctx.putImageData(image,0,0,0,0,w+1,h+1);
    out.drawImage(tile,0,0,w,h,left,top,w/res,h/res);
  }
  return draw;
}

// Shared brush, no cached song time. Portrait and full-stage cameras
// can sample the same pose in either order, including after a seek.
let paint: ReturnType<typeof makeSurface> | undefined;
export function makeDrumGrip(_ctx: Context) {
  return { draw: (paint ??= makeSurface()) };
}
export function paintDrumGrip(ctx: Context, g: ReturnType<typeof makeDrumGrip>, a: Arm,
  hand: number, light?: PlayerLight, sleeve?: Path2D) {
  g.draw(ctx,a.rig,hand,light,sleeve);
}
