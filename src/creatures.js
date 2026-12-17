import { Euler, Matrix4 } from 'three'
import { Forms, tau, V } from './forms.js'
import { centre, smoothstep } from './route.js'

// Both faces look back up the road. Recessed sockets, cream eyeballs and the
// two separate catchlights keep the expression legible even in the caverns.
function eyes(f, y, z) {
  for (const side of [-1,1]) {
    const x = side*.246, roll = -.117*side
    f.oval([x,y,z-.034],[.247,.292,.142],0x331342,roll,14)
    f.oval([x,y,z],[.221,.262,.156],0xfff4d7,roll,16)
    const pupil = x-side*.031
    f.oval([pupil,y+.019,z+.138],[.11,.156,.063],0x170c32,roll,14)
    f.oval([pupil-.033,y+.081,z+.193],[.039,.047,.013],0xffffff,roll,8)
    f.oval([pupil+.046,y-.036,z+.192],[.016,.018,.009],0xeffffc,0,6)
  }
}

function puff() {
  const f = new Forms()
  f.oval([0,0,0],[.665,.664,.585],0xa667ec,0,26)
  // Overlap uneven lobes around the edge and leave the cheeks unbroken.
  for (let i=0; i<10; i++) {
    const a = tau*(i+.29)/10, r = .231+.044*Math.cos(3*a)
    f.oval([.52*Math.sin(a),.474*Math.cos(a),.087*Math.sin(a*4)],
      [r,r*.94,r*1.18],i%3===0?0xe998ff:0xbd7eff,-a,14)
  }
  f.oval([-.126,.52,.138],[.311,.25,.308],0xd093fa,-.27,16)
  f.oval([.256,.486,.149],[.223,.207,.245],0xbe7cfa,.27,14)
  f.oval([-.527,-.202,.264],[.21,.196,.201],0xaf6aff,.18,12)
  f.oval([.491,-.166,.282],[.223,.207,.203],0xc36efa,.18,12)
  eyes(f,.278,.47)
  return f
}

function glider() {
  const f = new Forms()
  f.oval([0,0,0],[.657,.452,.534],0x05c8ba,0,24)
  // Swept fins with a fat leading edge and scalloped membranes. The free
  // tips lag behind the shoulders; uv.x encodes the closed cross section.
  for (const side of [-1,1]) {
    f.grid(16,17,(u,t) => {
      const a = u*tau, c = Math.cos(a), h = Math.sin(a)
      const breadth = (.321+.13*Math.sin(4*t))*(1-t**3)
      const ripple = .059*Math.sin(16*t)*t*(1-c)*(1-t**4)
      const x = side*(.436+t*.928)
      const y = -.064+.423*t*t+.084*t+.117*h*(1-t*t)+c*breadth*.38+ripple
      const z = -.045-.317*t*t+c*breadth
      f.point(x,y,z,2+u,t,c>.9?0xf598ff:t>.88?0xb057f6:t>.3?0x8839d4:0x4d2387)
    },true)
  }
  eyes(f,.032,.436)
  return f
}

const drift = `
  vec3 q = position;
  vec3 norm = normal;
  if (uv.x>1.5) {
    float reach = uv.y;
    float beat = clock*9.4-2.17*reach+q.z*1.64+instanceMatrix[3].x*.35;
    float flap = .41*sin(beat);
    q.y += reach*reach*flap;
    q.x *= 1.-.056*reach*flap;
    norm.x -= sign(q.x)*normal.y*reach*(2.*flap-.89*reach*cos(beat));
  }
  // The crown and the skirt lag the soft middle. Undo the bend and the
  // non-uniform scale on the normals so the pearl highlight rolls with it.
  float lag = instanceMatrix[1].w;
  q.x += lag*(q.y*q.y-.16);
  norm.y = (norm.y-2.*lag*q.y*norm.x)*instanceMatrix[0].w;
  N = mat3(instanceMatrix)*norm;
  P = (instanceMatrix*vec4(q,1.)).xyz;
  objectP.z = instanceMatrix[3].w;
`
const pearl = `
  float key = smoothstep(-.57,.87,dot(n,sun));
  float rim = 1.-clamp(dot(n,V),0.,1.);
  float gloss = varnish(V,n,sun,.245);
  float glint = varnish(V,n,normalize(vec3(.53,.5,.75)),.19);
  if (ink.r>.91 && ink.g>.85) {
    col = ink*(.92+.18*key)+.27*gloss;
  } else if (ink.b<.3) {
    col = ink + vec3(.16,.077,.35)*rim*rim+.48*glint;
  } else {
    bool fin = st.x>1.5;
    vec2 flow = fin ? vec2(st.y*4.,st.x*5.) : objectP.xy*vec2(3.4,4.6);
    flow.y += .21*sin(flow.x*2.+clock*.84)+.14*wash(flow);
    float stria = brush(flow);
    float light = smoothstep(-.57,.53,objectP.y+.16*stria+.2*key);
    vec3 shadow = ink.g>.64 ? vec3(.026,.092,.255) : vec3(.21,.033,.349);
    col = mix(shadow,ink,light)*(.79+.34*key+.37*stria);
    col += vec3(.26,.13,.19)*smoothstep(.35,.78,objectP.y);
    col += mix(vec3(.37,.138,.55),vec3(.48,.97,1.),key)*rim*rim*.71;
    if (fin) {
      float rib = fract(st.y*6.+.3*sin(6.283*st.x));
      col += vec3(.26,.12,.3)*vein(rib-.5,.071,max(.02,fwidth(st.y)*4.));
      col += vec3(.37,.18,.18)*smoothstep(.81,1.,st.y);
    }
    col += vec3(.65,.59,.46)*gloss+vec3(.43,.74,.9)*glint;
  }
  col = mix(col,vec3(1.,.87,.38),objectP.z*.79);
`

// Local origins are at the body centres, also the pivots for the tumble.
export function buildFliers(batch) {
  const clouds = batch(puff(),pearl,drift,16)
  const rays = batch(glider(),pearl,drift,16)
  const rot = new Euler(0,0,0,'YXZ'), size = V(), matrix = new Matrix4(), back = V()
  return function pose(species,point,lift,roll,age=0,side=0) {
    const cloud = species==='puff', mesh = cloud ? clouds : rays
    const yaw = Math.atan2(centre(-point.z-6,back).x-point.x,6)
    // Squash at touchdown, stretch on the fast part of the arc. Keep the
    // footprint planted and preserve volume by sharing expansion across x/z.
    const ground = cloud ? 1-smoothstep(lift,0,.16) : 0
    const bounce = cloud ? .115*smoothstep(lift,.04,.32)*(1-smoothstep(lift,.43,.78))-.18*ground
      : .046*Math.sin(roll*14)
    // A collision and a jet hit have the same soft rebound, but only the jet
    // actually throws and removes the creature.
    const jolt = age>0 && age<.42 ? Math.sin(age*31)*(.43*(1-age/.42)**2) : 0
    const height = 1+bounce-jolt, breadth = 1/Math.sqrt(height)
    const flight = side ? age : 0
    const spin = side*flight
    rot.set(-.13-flight*4.1,yaw+spin*3.62,roll-spin*11.4)
    size.set(breadth,height,breadth).multiplyScalar(1-smoothstep(flight,.245,.53))
    matrix.makeRotationFromEuler(rot).scale(size).setPosition(point)
    matrix.elements[13] -= ground*.118*(1-smoothstep(flight,0,.08))
    matrix.elements[3] = (breadth/height)**2
    matrix.elements[7] = roll*.71+(side || 1)*jolt*.68
    matrix.elements[15] = side ? 1-smoothstep(age,.012,.119) : 0
    mesh.setMatrixAt(mesh.count++,matrix)
  }
}
