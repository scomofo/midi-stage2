import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DrumPerformance } from "./drum-performance.ts";
import { drumScale, type Vector } from "./drum-skeleton.ts";
import { makeCopperWire } from "./band-songs.ts";

const song = makeCopperWire("expert");
const notes = song.parts.find(p => p.type === "drums")!.notes;
const crash = song.sections.find(s => s.name === "DOUBLE TIME")!.time;
const distance = (a: Vector,b: Vector) => Math.hypot(...a.map((v,i)=>v-b[i]));
const approx = (a: number, b: number) => assert.ok(Math.abs(a-b)<1e-6, a+" differs from "+b);
function frame(t: number, speed = 1) {
  const d = new DrumPerformance();
  notes.forEach((n,i) => {
    const strength = n.velocity / 127;
    d.note((t-n.time)/speed,n.pitch,i+1,.76+.24*strength,strength);
  });
  return d.pose(.065*Math.sin(t*7),.5,0,5*Math.sin(2*t),Math.sin(t));
}

describe("Dex’s articulated matched grip", () => {
  it("keeps both bone chains, the pivot and both ends of the stick attached through the fill", () => {
    for (const speed of [.75,1,1.25]) {
      for (let i=-240;i<120;++i) {
        for (const { rig:r } of frame(crash+i/60,speed)) {
          approx(distance(r.shoulder,r.elbow),300*drumScale);
          approx(distance(r.elbow,r.wrist),244*drumScale);
          approx(distance(r.wrist,r.grip),Math.hypot(26,104,27)*drumScale);
          approx(distance(r.grip,r.butt),110*drumScale);
          approx(distance(r.grip,r.tip),294*drumScale);
          approx(distance(r.tip,r.butt),404*drumScale);
          assert.ok(r.hinge>=40 && r.hinge<=53);
          assert.ok(r.fore[1] > Math.cos(14*Math.PI/180));
          approx(Math.hypot(...r.X),1);
          approx(Math.hypot(...r.Y),1);
          approx(Math.hypot(...r.Z),1);
          r.grip.forEach((v,k)=>approx(v,r.wrist[k]+drumScale*(26*r.X[k]+104*r.Y[k]+27*r.Z[k])));
        }
      }
    }
  });
  it("lands both hands in the kit frame at either body lean", () => {
    for (const [pitch,hand,x,y] of [[42,0,141,318],[38,1,435,433],[43,0,249,440],[47,1,485,373],[51,1,644,323],[49,1,652,323]]) {
      for (const lean of [-.075,.075]) {
        const d=new DrumPerformance();
        d.note(0,pitch,25,1,1);
        const {tip}=d.pose(lean,.72,0,8,-.68)[hand].rig;
        const u=tip[0]-386, v=tip[1]-411;
        assert.ok(Math.abs(386+u*Math.cos(lean)-v*Math.sin(lean)-x)<=3.001);
        approx(419+v*Math.cos(lean)+u*Math.sin(lean),y);
      }
    }
  });
  it("carries the elbow down while the crash rebounds around the thumb and index finger", () => {
    const strike = (age: number) => {
      const drum = new DrumPerformance();
      drum.note(age,49,5,.94,1);
      return drum.pose(0,0)[1].rig;
    };
    const hit=strike(0), spring=strike(.05);
    assert.ok(hit.X[2]<-.3);
    assert.ok(hit.tip[1]-spring.tip[1]>22);
    assert.ok(Math.abs(hit.grip[1]-spring.grip[1])<9);
    assert.ok(spring.elbow[1]>hit.elbow[1]);
    assert.ok(spring.hinge>hit.hinge);
    for (let i=-350;i<=290;i++) {
      const a=strike(i/1000), b=strike((i+1)/1000);
      assert.ok(distance(a.grip,b.grip)<3);
      assert.ok(distance(a.X,b.X)<.08);
    }
    assert.deepEqual(strike(0),hit);
  });
  it("does not jump when a second crash enters the preparation window", () => {
    const at = (time: number) => {
      const drum = new DrumPerformance();
      drum.note(time,49,1,.9,.92);
      drum.note(time-.38,49,2,.9,.89);
      return drum.pose(0,0)[1].rig;
    };
    for (const t of [0,.06,.38]) assert.ok(distance(at(t-.00001).grip,at(t+.00001).grip)<.1);
  });
});
