// Local dimensions in mm. Output landmarks use the same moving torso frame
// as the sleeve, +x right, +y down and +z toward the audience.
export type Vector = [number, number, number];
type Pivot = { sx: number; sy: number; ex: number; ey: number };
type Hit = { age: number; voice: string; power: number; offset: number; force: number };
type Arm = {
  shoulderX: number; shoulderY: number; roll: number; x: number; y: number;
  angle: number; length: number; dx: number; dy: number;
  spring: number; ring: number; trail: number; pinch: number;
};
export const drumScale = .316;
const rad = Math.PI / 180;
const dot = (a: Vector, b: Vector) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross3 = (a: Vector, b: Vector): Vector =>
  [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const add = (a: Vector, b: Vector, u = 1): Vector =>
  [a[0]+u*b[0], a[1]+u*b[1], a[2]+u*b[2]];
const unit = (a: Vector): Vector => {
  const n = 1 / Math.sqrt(dot(a, a));
  return [a[0]*n, a[1]*n, a[2]*n];
};
function smooth(t: number) {
  const x = Math.min(1, Math.max(t, 0));
  return x*x*(3-2*x);
}
function mix(a: number, b: number, t: number) { return a+(b-a)*t; }

// Pickup, impact, and the release into the next voice. Relative to the
// note, never the song clock. Offsets refer to the fixed kit. Columns
// are 60 Hz sample, bead x/y, hinge, flexion, pronation, deviation, sleeve.
const strokeArc = [
  [-20,420,333,47,0,17,0,-25],[-18,419,321,49,-4,14,-1,-23],
  [-15,448,287,51,-8,12,-2,-20],[-12,497,239,52,-11,16,-4,-18],
  [-9,548,202,53,-11,21,-6,-17],[-7,583,196,52,-9,24,-8,-14],
  [-5,615,214,50,-5,28,-9,-8],[-3,639,250,47,0,38,-9,-3],
  [-1,650,294,42,5,48,-8,1],[0,649.55,322.1,40,7,55,-8,3],
  [1,646,313,43,8,45,-7,4],[3,632,290,48,6,32,-6,5.5],
  [6,609,265,50,3,28,-4,6.5],[9,600,258,49,2,27,-4,7],
  [12,617,270,47,1,32,-5,7],[16,646,314,41,8,54,-7,7],
];
const slopes = strokeArc.map((r, i) => r.map((v,k) => {
  const a = strokeArc[i-1], b = strokeArc[i+1];
  if (!a || !b) return 0;
  const u = (v-a[k])/(r[0]-a[0]), w = (b[k]-v)/(b[0]-r[0]);
  return u*w > 0 ? 2*u*w/(u+w) : 0;
}));
function arcAt(f: number) {
  let i = 0;
  while (i+2 < strokeArc.length && strokeArc[i+1][0] < f) ++i;
  const a = strokeArc[i], b = strokeArc[i+1], h = b[0]-a[0];
  const u = Math.min(1, Math.max(0, (f-a[0])/h));
  return a.map((x,j) => mix(x,b[j],smooth(u)) + h*u*(1-u)*((1-u)*slopes[i][j]-u*slopes[i+1][j]));
}

// Rotate the local elbow-to-tip ray onto a point at the required depth.
// The remaining degree of freedom is the player's roll about that ray.
function frame(axis: Vector, guide: Vector, angle = 0): Vector[] {
  const z = unit(axis), y = unit(cross3(z, guide)), x = cross3(y,z);
  const c = Math.cos(angle), s = Math.sin(angle);
  return [x.map((v,i)=>c*v+s*y[i]) as Vector, y.map((v,i)=>c*v-s*x[i]) as Vector,z];
}
export function solveDrumArm(a: Arm, hand: number, pivot: Pivot, lean: number, chest: number,
  window: { last?: Hit; next?: Hit }, cross: number, lead: number) {
  const side = hand ? 1 : -1;
  const { sx, sy, ex, ey } = pivot;
  const shoulder: Vector = [sx+a.shoulderX, sy+a.shoulderY, 0];
  const c = Math.cos(lean), s = Math.sin(lean);
  let tx = ex+a.x+a.dx+a.length*Math.cos(a.angle);
  let ty = ey+a.y+a.dy+a.length*Math.sin(a.angle);
  const carry = .49*a.spring+.32*a.ring+.19*a.trail;
  let hinge = 47-6*a.pinch+5*carry;
  let flex = 1+6*a.pinch-5*carry;
  let deviation = -3-4*a.pinch;
  let roll = a.roll;
  const across = smooth((side*(tx-ex)+90)/188);
  let twist = hand ? mix(100,34,across) : mix(89,104,across);
  twist += hand ? 18*a.pinch*across : 11*a.pinch;
  // Catch the butt above the tom, then let the fingers open into the lift.
  const { last, next } = window;
  const tom = (hit?: Hit) => hit && (hit.voice === "tom" || hit.voice === "floor")
    ? smooth(1-Math.abs(hit.age)/.142) : 0;
  twist += Math.max(tom(last),tom(next))*(hand ? 45 : 29);
  // Two crashes can overlap. Releasing the first one must not erase
  // the pickup of the next or cause a pop at the look-ahead boundary.
  for (const crash of [last, next]) {
    if (!hand || crash?.voice !== "crash") continue;
    const f = crash.age*60;
    // Keep the previous and following hits authoritative in fast fills.
    const fadeIn = Math.min(smooth((f+19)/7), last && last!==crash ? smooth(last.age/Math.min(.086,last.age-crash.age)) : 1);
    const fadeOut = Math.min(smooth((16-f)/7), next && next!==crash ? smooth(-next.age/Math.min(.09,crash.age-next.age)) : 1);
    const w = fadeIn*fadeOut*(1-cross);
    if (w>0) {
      const [,x,y,h,b,t,d,r] = arcAt(f);
      const travel = .74+.26*crash.power;
      const u = 651 + crash.offset*3 + crash.force - 386 + (x-649.55)*travel;
      const v = 320 + 3*crash.force - 411 - chest + (y-322.1)*travel;
      tx = mix(tx,386+c*u+s*v,w);
      ty = mix(ty,411-s*u+c*v,w);
      hinge = mix(hinge,h,w);
      flex = mix(flex,b,w);
      twist = mix(twist,t,w);
      deviation = mix(deviation,d,w);
      roll = mix(roll,r*rad,w);
    }
  }
  const dx = (ex-sx)*Math.cos(roll)-(ey-sy)*Math.sin(roll);
  const dy = (ex-sx)*Math.sin(roll)+(ey-sy)*Math.cos(roll);
  const elbow: Vector = [shoulder[0]+dx,shoulder[1]+dy,Math.sqrt((300*drumScale)**2-dx*dx-dy*dy)];
  const flexR = flex*rad, devR = deviation*rad;
  const fore: Vector = [-Math.sin(flexR)*Math.cos(devR),Math.cos(flexR)*Math.cos(devR),Math.sin(devR)];
  const shaft: Vector = [0, Math.cos(hinge*rad), Math.sin(hinge*rad)];
  const pivotLocal: Vector = [26,104,27];
  const ray = add(add(pivotLocal,fore,244),shaft,294);
  const reach2 = dot(ray,ray)*drumScale**2;
  const u = (tx-elbow[0])*side, v = elbow[1]-ty;
  const distance = Math.hypot(u,v), reach = Math.sqrt(reach2);
  // Keep the bend continuous near full extension, even on a hard accent.
  const k = distance > reach-6 ? (reach-6+5*Math.tanh((distance-reach+6)/5))/distance : 1;
  const aim: Vector = [k*u,k*v,Math.sqrt(Math.max(0,reach2-(k*distance)**2))];
  const from = frame(ray,[1,0,0]);
  // Idle hands rest in the torso frame. Only borrow the fixed kit's
  // vertical while striking. Fade at both ends of the note window.
  const active = Math.max(last ? smooth((.5-last.age)/.07) : 0,
    next ? smooth((lead+next.age)/.045) : 0);
  const tilt = active*lean;
  const to = frame(aim,[-Math.sin(tilt)*side,-Math.cos(tilt),0],twist*rad);
  const axis = (i: number): Vector => {
    const m = to.map((_,j)=>from.reduce((sum,p,l)=>sum+p[i]*to[l][j],0));
    return [m[0]*side,-m[1],m[2]];
  };
  const X = axis(0), Y = axis(1), Z = axis(2);
  const apply = (p: Vector) => add(add(add([0,0,0],X,p[0]),Y,p[1]),Z,p[2]);
  const wrist = add(elbow,apply(fore),244*drumScale);
  const grip = add(wrist,apply(pivotLocal),drumScale);
  const stick = apply(shaft);
  const tip = add(grip,stick,294*drumScale);
  const butt = add(grip,stick,-110*drumScale);
  return { shoulder,elbow,wrist,grip,tip,butt,roll,X,Y,Z,fore,hinge,carry };
}
export type DrumSkeleton = ReturnType<typeof solveDrumArm>;
