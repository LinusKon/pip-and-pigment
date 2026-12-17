import { MathUtils } from 'three'

export const { clamp, lerp, smoothstep } = MathUtils
export const cycle = 2080
export const stride = 4.52
export const limit = 2.52
export const regions = [
  [0,'Pigment Peaks'],[92,'Brushwood Forest'],[182,'Floating Cascades'],
  [277,'The Vortex'],[374,'Spiral Coast'],[510,'Bloom Basin'],
  [674,'Gilded Caldera'],[836,'Prism Hollows'],[1008,'Coral Canopy'],[1170,'Sky Loom'],
  [1342,'Lantern Sea'],[1520,'Vermilion Surf'],[1700,'Solar Orrery'],
  [1880,'Ink Falls'],[2070,'Pigment Peaks'],
]
export function regionAt(s) {
  const local=s%cycle
  for (let i=regions.length-1;i>0;i--) if (local>=regions[i][0]) return regions[i][1]
  return regions[0][1]
}

// Each knot is [forward metres, lateral offset, height]. A periodic Hermite
// tangent shares position AND velocity across the coast / mountain boundary.
const controls = [
  [0,0,0], [15,4.55,.62], [36,-3.4,1.4], [53,1.4,1.85], [75,-6.65,1.1],
  [85,-6.5,1.23], [96,-3,-.18], [108,1.8,-1.2], [124,-3.77,-1.8],
  [141,3.58,-.71], [154,3.05,.42], [165,0,0], [180,-1,2.4], [195,5,3.5],
  [213,-1,1.4], [232,-9,3], [252,0,6.2], [268,10,6.8], [288,5,3.8],
  [308,-8,1.4], [326,-14,.9], [342,-10,.6], [358,1,2.6], [377,6,4],
  [394,1.5,2.9], [414,-6.4,1.5], [430,-1,1.1], [449,5,2.1], [466,1,2.3],
  [482,-6,2.6], [503,-5,1.35],
  // A low crossing of the lily pool, then climb between the petals.
  [520,0,0], [538,5.4,.62], [560,1.9,-1.35], [581,-7.1,-1.07],
  [604,-9.4,1.45], [629,1.6,3.65], [647,6.1,2.6], [667,1.22,3.21],
  // Circle the bright rim and enter the caves from above.
  [688,-7.7,5.4], [712,-13.24,7.82], [733,-9.24,8.44], [754,.7,5.8],
  [779,10.36,3.14], [802,7.54,3.81], [821,-.71,2.52], [845,-4.8,.33],
  [866,1.27,-1.57], [886,9.84,-2.57], [910,8.55,-.68], [938,-2.36,1.79],
  [957,-6.81,1.44], [978,-2.73,2.12], [1000,5.04,4.38],
  // Slalom through coral crowns. The last bank launches the band into the sky.
  [1026,11.72,2.31], [1043,8.32,.41], [1068,-3.44,-.26], [1086,-6.7,1.82],
  [1107,-1.02,1.12], [1129,7.68,3.75], [1155,4.66,5.57], [1176,-4.42,8.21],
  [1198,-9.11,11.57], [1226,-3.53,14.04], [1249,6.8,12.38],
  [1271,9.58,9.43], [1294,.41,6.09], [1318,-6.4,2.81], [1335,-5,1.35],
  // Climb through suspended lanterns before the surf breaks over the bank.
  [1352,0,0], [1376,7.4,1.7], [1408,3.4,6.7], [1438,-8.6,8.1],
  [1466,-9.3,12.5], [1496,2.2,16.8], [1524,8.3,18.4], [1543,6.1,18.3],
  [1556,3.5,15.3], [1588,-2.1,1.1], [1604,-3.3,-1.7], [1628,-8.5,.4],
  [1655,1.9,3.7], [1680,8.3,2.1], [1706,3.8,1.6],
  // Thread the orrery, then drop between the curtains of ink.
  [1732,-5.8,4.7], [1768,-11.4,9.5], [1796,-3.2,13.5], [1828,9.3,12.2],
  [1856,10.1,15.7], [1882,3.1,19.4], [1901,-1.3,19.2], [1916,-3.4,14.8],
  [1948,-6.1,.8], [1966,-4.1,-1.2], [1998,7.1,1.3], [2028,2.4,3.1],
  [2063,-5,1.35],
]
const wave = Math.PI*2/cycle
const count = cycle*4
const path = new Float32Array(2*(count+1))
for (let i=0; i<controls.length; i++) {
  const a = controls.at(i-1), b = controls[i]
  const c = controls[(i+1)%controls.length], d = controls[(i+2)%controls.length]
  const span = (c[0]-b[0]+cycle)%cycle
  for (let k=0; k<span*4; k++) {
    const t = k/(span*4), u = 1-t
    for (let axis=1; axis<=2; axis++) {
      const m = (c[axis]-a[axis])*span/((c[0]-a[0]+cycle)%cycle)
      const n = (d[axis]-b[axis])*span/((d[0]-b[0]+cycle)%cycle)
      path[2*(b[0]*4+k)+axis-1] = b[axis]*u*u*(1+2*t)+c[axis]*t*t*(1+2*u)+t*u*(m*u-n*t)
    }
  }
}
path[2*count] = path[0]
path[2*count+1] = path[1]

// Only x and y wrap. Projecting nearby objects to the same local z frame
// avoids both a camera cut and increasing floating point error in long runs.
export function centre(s, out) {
  const sample = (s%cycle+(s%cycle<0 ? cycle : 0))*4
  const i = Math.floor(sample), t = sample-i, k = 2*i
  return out.set(lerp(path[k],path[k+2],t),lerp(path[k+1],path[k+3],t),-s)
}
// Each chute is a real descent. Ease in over the lip and release at the foot.
const chutes = [[268,307],[733,778],[1244,1318],[1543,1604],[1901,1966]]
export function slideAt(distance) {
  const s=distance%cycle
  for (const [from,to] of chutes) {
    if (s<from) break
    if (s<to) return smoothstep(s,from,from+9)*(1-smoothstep(s,to-11,to))
  }
  return 0
}
export const woods = s => smoothstep(s,87,102)*(1-smoothstep(s,165,186))
export const shade = s => smoothstep(s,68,77)*(1-smoothstep(s,87,98))
export const width = s => 3.74+.148*Math.sin(wave*49*s)+.128*Math.cos(wave*21*s)+1.23*woods(s%cycle)
export const bank = s => .056*Math.sin(wave*34*s-1.1)+.026*Math.cos(wave*18*s)

export function surface(s, x, out) {
  centre(s,out)
  out.x += x
  out.y += bank(s)*x-.0105*x*x
  return out
}

// Differentiate along world Z at a fixed world X, not a fixed lane. On a
// banked bend the road moves sideways under that point as well as uphill.
export function surfaceNormal(s, worldX, out) {
  const roll=bank(s)-.021*(worldX-centre(s,out).x)
  const back=surface(s-.5,worldX-centre(s-.5,out).x,out).y
  const front=surface(s+.5,worldX-centre(s+.5,out).x,out).y
  return out.set(-roll,1,front-back).normalize()
}
