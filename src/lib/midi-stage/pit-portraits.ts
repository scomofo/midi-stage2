type Context = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
type Portrait = {
  outline: string;
  lock: string;
  detail?: string;
  trim?: string;
  cut: "jacket" | "hood" | "tee" | "varsity";
  fabric: string;
  hair: string;
};

// Rear three-quarter views in 64 × 80 cells, with the stage to the right.
// The opposite bank mirrors the whole rig, including its light direction.
// Each contour carries a broad reflected highlight and finer lost edges.
export const pitPortraits: Portrait[] = [
  { // Tousled crop, leather jacket
    cut: "jacket", fabric: "#212034", hair: "#2e242c",
    outline: "M-8 9L-11 5V1L-14-3L-12-4L-14-10L-10-9L-11-15L-5-13L-3-18L0-14Q6-17 10-15L7-12L15-10L12-8L14-5L11 1L8 0L7 8L3 7L-1 11L-1 8L-4 10L-6 7Z",
    lock: "M-6-13Q-1-13 2-10L2-13L10-15L6-12Q10-11 13-8L6-9L10-4Q5-8 1-8Z",
    trim: "M-10-7L-6-4 M5-7Q10-5 10-1 M-5-11L-1-9",
  },
  { // Topknot and narrow ribbon
    cut: "tee", fabric: "#41243a", hair: "#392936",
    outline: "M-6 9Q-18 1-11-10L-7-13C-14-14-13-24-6-24Q-1-29 5-24Q11-20 4-13Q19-8 9 5L5 6Q3 11-6 9",
    lock: "M-5-24Q3-27 5-21Q1-24-5-22Q-8-21-9-17Q-11-21-5-24M-1-12Q11-11 11-3L8-6L8-2Q6-8-1-12",
    trim: "M-7-13Q-3-11 4-13M-8-20Q-7-23-3-22M6-1Q6 4 3 6",
  },
  { // Snapback with the cap strap over the nape
    cut: "varsity", fabric: "#172e40", hair: "#232338",
    outline: "M-9 7Q-12 5-11 2L-14 1Q-15-13-3-15Q-2-18 1-15Q12-15 14-6L22-3Q24-1 12-1L10 2L8 1L6 8L1 7L-2 9Z",
    lock: "M-11-10Q-3-17 4-14Q11-13 14-6L20-3L9-4Q9-11 3-13Q7-10 7-6L4-6Q2-14-3-13Z",
    detail: "M-14-2L-9-3Q-8-7-2-6Q2-6 3-4L14-6L22-3L12-2L-13 1Z",
    trim: "M-13-2L-9-3Q-7-8-1-6L2-4L13-6M-1-14Q-4-12-4-8",
  },
  { // Loose curls
    cut: "hood", fabric: "#322642", hair: "#291f30",
    outline: "M-9 11Q-17 13-15 7Q-21 5-17 0Q-21-3-17-7Q-18-14-11-13Q-12-18-6-16Q-2-22 3-17Q9-20 10-15Q17-16 15-10Q21-7 16-3Q21 2 15 4Q16 12 10 10L8 13Q4 16 1 12Q-6 16-9 11",
    lock: "M-9-13Q-11-17-6-16Q-2-20 3-16Q9-19 9-14Q14-16 15-11Q10-13 9-10Q6-16 2-13Q1-17-2-15Q-4-12-9-13M10-6Q12-11 16-7L15-3Q13-8 10-6",
    trim: "M-14-9Q-13-12-10-11M-2-10Q3-14 4-9M5-6Q7-9 10-6M12 2Q15 1 14-1",
  },
  { // Chin-length bob
    cut: "jacket", fabric: "#253245", hair: "#523635",
    outline: "M-17 12Q-14 7-14-1Q-14-19 2-16C18-15 9 5 17 11L13 10L15 14L8 12L10 16Q-1 13-7 16L-6 13L-11 15L-10 11Z",
    lock: "M-12-7Q-6-19 4-15Q12-12 12-1L8-7L9-3L5-9L4-7Q1-14-7-9L-6-11Z",
    trim: "M5-13Q12-9 11 1L13 8M-8-6Q-8 4-12 9M-6-1L-7 8M6 3L8 11",
  },
  { // Ponytail and club tee
    cut: "tee", fabric: "#303343", hair: "#382434",
    outline: "M-10 3Q-10 14-16 21L-15 16L-21 23Q-18 18-20 9Q-23-8-13-7Q-5-19 6-13Q17-9 11 1L8 0Q6 15-7 8Z",
    lock: "M-10-9Q2-19 10-9L12-4Q7-9 1-8L4-11Q-3-12-10-9M-18 12Q-19-5-14-4Q-17-1-16 4Z",
    detail: "M-14-6L-11-7L-9-1L-13 1Z",
    trim: "M-8-6Q-2-10 6-7 M-9-3Q1-6 5-3 M-14 2L-14 12",
  },
  { // Folded bandanna, long knot
    cut: "jacket", fabric: "#42272f", hair: "#242335",
    outline: "M-8 10L-12 7L-11 1L-16-1Q-14-9-10-12Q-9-16-6-13L-1-16L2-13L7-15L7-12Q13-11 13-6L15-4L12 1L9 0L8 9L5 7L1 11L-1 8L-5 10Z",
    lock: "M-10-9L-6-13L-4-11L-1-15L0-11L6-14L5-10L10-10L12-6Z",
    detail: "M-14-4L13-8L14-3L-13 1L-18 12L-18 5L-25 9L-16-1L-21-3L-19-6Z",
    trim: "M-12-4L12-8 M-7-1L-6-3L-4-2 M5-4L6-6L8-5",
  },
  { // Closely shaved
    cut: "hood", fabric: "#234047", hair: "#60413b",
    outline: "M-9 6C-17-9-6-16 2-15Q15-14 11 0L8 1L6 7Q0 12-9 6",
    lock: "M-11-6Q-7-17 6-13Q12-10 11-4Q6-15-8-7Z",
  },
  { // Ribbed watch cap
    cut: "varsity", fabric: "#392637", hair: "#342b3b",
    outline: "M-10 9L-12 3L-15 3L-15-4Q-16-16-10-16C-14-24-1-21 4-17Q13-14 13-7L15-6L14 0L11 0L7 8L1 7L-2 10Z",
    lock: "M-10-17Q-12-22 4-16Q12-12 13-6L8-6Q7-12-1-14L3-11Z",
    detail: "M-15-4L14-7L14 0L-15 3Z",
    trim: "M-15-4L14-7 M-10-3L-9 1 M-7-3L-6 1M-4-4L-3 0M0-4L1 0M4-5L5-1M8-5L9-1M11-6L12-2",
  },
  { // Twin buns
    cut: "tee", fabric: "#293950", hair: "#282538",
    outline: "M-7 9Q-13 4-11-6C-21-4-23-19-14-20Q-8-22-7-15Q-1-17 5-14C9-26 23-17 18-10L13-8Q15 2 6 9L2 8L-1 10Z",
    lock: "M-18-16Q-12-23-8-15Q-14-19-18-12M7-15Q14-23 18-14Q13-18 7-11M0-15Q11-13 12-6Q8-10 0-12",
    trim: "M-1-14L-2 1M6-11Q6-7 12-5M-14-8Q-9-8-8-12",
  },
  { // Mohawk
    cut: "hood", fabric: "#392332", hair: "#4a2739",
    outline: "M-9 6L-10 3Q-14-7-7-9L-8-17L-4-15L-5-23L0-20L4-26L5-20L10-23L7-13Q14-10 11 0L8 1L7 6L3 6L-2 13L-5 6Z",
    lock: "M-7-16L-3-13L-4-21L0-16L4-24L4-17L9-22L5-9L2-11L-3-7Z",
    trim: "M6-12L3 1L0 6M-5-10L-6-1M-9-5L-9-1",
  },
  { // Shoulder-length waves
    cut: "jacket", fabric: "#333240", hair: "#412a2f",
    outline: "M-20 22Q-13 19-15 8C-19-6-11-19 4-15C17-11 11 1 16 9Q20 15 16 23L13 17L11 27L6 23L3 28L0 25L-6 27L-5 22L-11 26L-10 21Z",
    lock: "M-15-3Q-10-19 5-14Q12-11 13-3L10-5L12 5Q7 1 7-6L5-5Q3-14-8-7L-7-10Z",
    trim: "M3-13Q9-8 8-2Q10 7 14 9 M5 2Q4 7 9 14L9 21M-11-4Q-13 4-10 8Q-8 13-13 20M-1 8L-2 19",
  },
];

const dark = "#070914";

function fill(ctx: Context, paint: Paint, path: string) {
  ctx.fillStyle = paint;
  ctx.fill(new Path2D(path));
}

function seam(ctx: Context, paint: Paint, path: string, width = 1) {
  ctx.strokeStyle = paint;
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(path));
}

// Built once in the audience atlas. The shoulder width matches the waist
// drawn beneath each sprite. Fade every garment into that solid silhouette.
export function paintPitPortrait(ctx: Context, index: number, tint: string, reflection: string) {
  const { outline, lock, detail, trim, cut, hair, fabric } = pitPortraits[index];
  const w = index % 2 ? 24 : 28;
  const jacket = `M-8 13Q-9 16 -${w - 9} 19Q-${w} 21 -${w - 1} 32L-${w} 50H${w}L${w - 1} 30Q${w} 21 ${w - 9} 18Q9 15 8 13Z`;
  const nap = ctx.createLinearGradient(8, 12, 4, 46);
  nap.addColorStop(0, tint + "7e");
  nap.addColorStop(.27, fabric);
  nap.addColorStop(1, dark);
  const edge = ctx.createLinearGradient(12, -11, -1, 44);
  edge.addColorStop(0, tint + "de");
  edge.addColorStop(.43, tint + "65");
  edge.addColorStop(.74, reflection + "43");
  edge.addColorStop(1, dark);
  const crown = ctx.createRadialGradient(7, -16, 0, 4, -8, 20);
  crown.addColorStop(0, tint + "95");
  crown.addColorStop(.3, hair);
  crown.addColorStop(1, dark);

  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  // Turned ears and nape, with a glimpse of warm skin between collar and hair.
  const nape = "M-9 15Q-6 10-8 7Q-13 6-13 0L-9-1L9-2Q16-4 11 4L7 8Q7 14 10 16L1 21Z";
  seam(ctx, tint + "70", nape, 1.5);
  fill(ctx, "#522e32", nape);
  fill(ctx, dark, "M-8 16L-7 8Q-1 11 5 8L7 13L-1 19Z");
  seam(ctx, edge, jacket, 2.7);
  // The shadows are opaque even where the rim is translucent.
  fill(ctx, dark, jacket);
  fill(ctx, nap, jacket);
  ctx.save();
  ctx.clip(new Path2D(jacket));
  fill(ctx, tint + "43", "M9 15Q27 18 27 34L21 26L20 29Q18 20 6 19Z");
  fill(ctx, reflection + "29", "M-26 39L-28 21L-13 15L-19 23L-18 26Q-23 27-26 39");
  fill(ctx, dark + "a0", "M-20 34L-16 24L-17 37L-10 42L-17 39V45ZM14 43Q20 32 17 24L22 40L19 37Z");
  seam(ctx, tint + "5b", "M10 17Q23 20 23 27 M20 32L22 35");
  if (cut === "hood") {
    fill(ctx, dark, "M-18 16C-19 26-13 29-7 32L0 38L7 34L17 23L13 16Z");
    fill(ctx, fabric, "M-16 17Q-19 25-1 35L8 30L15 19Q4 21-16 17");
    fill(ctx, dark + "aa", "M-14 20Q-4 21 11 19L0 23L7 23L-7 27L0 31Q-13 26-14 20");
    seam(ctx, tint + "6a", "M-12 16Q1 21 13 16Q19 21 7 29L11 23L3 26", 1.6);
    seam(ctx, reflection + "4d", "M-14 18Q-19 23-6 30");
  } else if (cut === "jacket") {
    fill(ctx, dark, "M-17 19Q0 14 17 20L14 29Q0 26-14 29Z");
    seam(ctx, tint + "5a", "M-16 28Q0 24 16 28L14 38M-16 23L-14 38");
    fill(ctx, fabric, "M-11 13L11 13L14 19L2 21L-14 19Z");
    seam(ctx, tint + "96", "M-9 13Q0 15 10 12L14 18L4 19");
    // Stitched wing patch.
    fill(ctx, tint + "69", "M-7 30L0 32L7 30L4 33L2 33L0 36L-2 33L-4 33Z");
  } else if (cut === "varsity") {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      fill(ctx, reflection + "39", "M14 16Q22 27 18 42L21 39L24 41L27 36L28 16Z");
      seam(ctx, tint + "85", "M17 19Q25 27 19 38 M20 29L28 27M21 33L29 31", 1.6);
      ctx.restore();
    }
    seam(ctx, "#fff5d772", "M-10 15Q0 21 10 15 M-10 17Q0 23 10 17");
  } else {
    seam(ctx, tint + "75", "M-9 15Q-2 23 10 15 M-17 21Q-14 25-15 30");
    // Stage logo, screen-printed on a dark tee.
    for (const [x, y] of [[-6, 5], [-2, 12], [2, 8], [6, 4]]) {
      seam(ctx, tint + "80", `M${x} ${30 - y / 2}v${y}`, 2.5);
    }
  }
  ctx.restore();

  seam(ctx, edge, outline, 2.2);
  fill(ctx, dark, outline);
  fill(ctx, crown, outline);
  ctx.save();
  ctx.clip(new Path2D(outline));
  fill(ctx, tint + "56", lock);
  fill(ctx, reflection + "1f", "M-17-13Q-9-8-10-4Q-14 6-10 14L-29 24Z");
  if (detail) fill(ctx, tint + "70", detail);
  if (trim) seam(ctx, "#fff3d556", trim, .88);
  ctx.restore();
  if (index === 0 || index === 1 || index === 5 || index === 7 || index === 10) {
    fill(ctx, "#553339", "M8 5Q9-2 12-2Q15-1 12 4L9 6Z");
    seam(ctx, tint + "b8", "M9 2Q11-3 13 0L11 4", 1.1);
    if (index % 2) seam(ctx, "#ffebc3ac", "M10 5C7 10 15 10 12 5", 1.3);
  }
  ctx.restore();
}
