import { DynamicDrawUsage, InstancedMesh, Matrix4 } from 'three'
import { Forms, V, randomStream, tau } from './forms.js'
import { centre, cycle, surface, width } from './route.js'
import { enemyLift, enemyX } from './encounters.js'
import { buildFliers } from './creatures.js'
import { buildSpray } from './spray.js'
import { receiverLayer } from './reflection.js'

// Cut each triangle separately. Its barycentrics are also the jeweller's bevel:
// the bevel stays sharp as the glints move from one facet to the next.
function crystal() {
  const f = new Forms()
  const cut = (a,b,c,tint) => {
    const i = f.positions.length / 3
    f.point(...a,0,0,tint)
    f.point(...b,1,0,tint)
    f.point(...c,0,1,tint)
    f.indices.push(i,i+1,i+2)
  }
  const ring = (i,r,y) => [r*Math.sin(i*tau/6),y,r*Math.cos(i*tau/6)]
  for (let i=0; i<6; i++) {
    const a = ring(i,.294,.042), b = ring(i+1,.294,.042)
    const c = ring(i,.29,.011), d = ring(i+1,.29,.011)
    const crown = ring(i+.5,.145,.255), keel = ring(i+.5,.148,-.23)
    cut(a,b,crown,i%2 ? 0x38f6ff : 0xa8ffff)
    cut(a,crown,ring(i-.5,.145,.255),i%2 ? 0x038ae2 : 0x05c8fa)
    cut(crown,[0,.406,0],ring(i-.5,.145,.255),0x7affff)
    cut(c,d,b,0x1871ef)
    cut(c,b,a,0x78faff)
    cut(d,c,keel,i%2 ? 0x5614e8 : 0x166af9)
    cut(keel,c,ring(i-.5,.148,-.23),i%2 ? 0x246efc : 0x912de8)
    cut([0,-.406,0],keel,ring(i-.5,.148,-.23),0x5016c1)
  }
  return f
}

const transform = `
  P = (instanceMatrix * vec4(position,1.)).xyz;
  N = mat3(instanceMatrix)*normal;
  // Project a second cut through the front facet in the spinning stone's
  // local frame. Each triangle has its own refraction and parallax.
  vec3 ray = normalize(P-cameraPosition)*mat3(instanceMatrix);
  objectP = position+.38*refract(ray,faceforward(normal,ray,normal),.68);
`
const glass = `
  vec3 r = reflect(-V,n);
  float bevel = min(min(st.x,st.y),1.-st.x-st.y);
  float edge = vein(bevel,.025,max(.008,.65*fwidth(bevel)));
  float facing = clamp(dot(n,V),0.,1.);
  float cut = abs(objectP.x)+.56*abs(objectP.z)+.83*abs(objectP.y);
  float reflected = .5+.5*sin(6.*r.x+4.*r.y+9.*objectP.y);
  // The reflected film walks from violet to lagoon to rose at glancing angles.
  // Keep the transmitted blue visible between the narrow bands of light.
  vec3 film = .5+.5*cos(8.1*facing+5.*cut+vec3(1.7,4.1,5.6));
  float split = cut-.34+.09*r.x;
  vec3 caustic = vec3(line(split-.022,.023),line(split,.026),line(split+.022,.023));
  float gleam = pow(max(0.,dot(r,normalize(vec3(-.28,.64,.69)))),16.);
  col = ink*(.66+.32*reflected) + vec3(.02,.11,.19)*reflected;
  col += film*vec3(.47,.36,.3)*(.96-.42*facing);
  col += caustic*(.26+.4*reflected)+vec3(.62,.91,1.)*gleam;
  col = mix(col,mix(vec3(.09,.13,.68),vec3(.93,1.,1.),reflected),edge*.76);
  col = mix(vec3(.035,.055,.31),col,smoothstep(.04,.36,facing));
`

function card() {
  const f = new Forms()
  f.grid(1,1,(u,v) => f.point(2*u-1,2*v-1,0,2*u-1,2*v-1))
  return f
}
const haloMove = `
  vec3 pivot = instanceMatrix[3].xyz;
  P = pivot + (vec4(position.xy*.62,0.,0.)*viewMatrix).xyz;
  N = normal;
  ink = vec3(.5+.5*sin(clock*5.7+pivot.x*2.+pivot.y));
`
const halo = `
  vec2 q = abs(st-vec2(.277,.405));
  float shine = ink.r*ink.r;
  float crosslight = (1.-smoothstep(.0,.033,q.x*q.y*5.+.07*dot(q,q)))*shine;
  float glow = pow(max(0.,1.-dot(st,st)),3.);
  col = mix(vec3(.13,.98,1.),vec3(1.),smoothstep(.02,.35,crosslight));
  opacity = .26*glow+crosslight;
`

// An ink drop under tension: the bristles pull the crown out of the round
// silhouette, but the lower lobes have already pooled against the road.
function blot() {
  const f = new Forms(), rand = randomStream(2186)
  const rings = [ // height, radii, forward offset
    [.008,0,0,0],[.025,.31,.29,0],[.09,.407,.35,.01],[.26,.508,.432,.03],
    [.49,.601,.518,.04],[.74,.657,.57,.04],[.98,.648,.573,.032],
    [1.16,.604,.522,.016],[1.315,.506,.446,0],[1.431,.378,.34,-.015],
    [1.509,.215,.187,-.035],[1.55,0,0,-.052],
  ]
  f.grid(32,rings.length-1,(u,v,i,j) => {
    const [y,w,d,z] = rings[j], a = tau*u
    const swell = 1+.043*Math.sin(5*a+y*3)*(1-v)+.018*Math.sin(8*a+4*y)
    f.point(Math.sin(a)*w*swell,y,z+Math.cos(a)*d*swell,u,v,0x361340)
  },true)

  // Two staggered crowns, with individual hooked tips and fluted cross sections.
  function thorn(a,reach,depth,radius,lean) {
    const dx = Math.sin(a), dy = Math.cos(a)
    const lift = .85 + Math.max(0,dy)*.22
    const rake = .18*(rand()-.45)
    f.grid(8,6,(u,v) => {
      const b = tau*u, l = .425+(reach-.425)*v
      const r = radius*(1-v*v)*Math.pow(1-v,.56)*(1+.12*Math.cos(3*b))
      const drift = lean*v*v+r*Math.sin(b)
      const x = dx*l+dy*drift
      const y = .823+lift*dy*l-dx*drift
      const z = depth*(.65+v*.67)+rake*v*v+r*Math.cos(b)
      f.point(x,y,z,2+u,v,v<.23?0x500d4d:v<.6?0xb90556:v<.98?0xf62566:0xff724c)
    },true)
  }
  for (let i=0; i<17; i++) {
    const a = tau*(i+.23*rand())/17, up = Math.cos(a)
    thorn(a,.782+.14*rand()+.095*Math.max(0,up),-.05+.16*rand(),.155+.057*rand(),.04+.14*rand())
    if (up>-.8) thorn(a+.17,.704+.135*rand(),-.304,.152,-.08)
  }
  thorn(-.43,.82,.29,.164,-.146)
  thorn(.05,.965,.255,.176,.157)
  thorn(.66,.704,.32,.142,.128)

  // The eye insets sit on the curved cheek, not on a flat mask. Their dark
  // upper rims bite farther into the amber on the inside of the scowl.
  for (const side of [-1,1]) {
    for (const rim of [true,false]) {
      f.grid(12,5,(u,v) => {
        const span = Math.pow(Math.sin(Math.PI*u),.51)
        const x = .064 + .402*u + (rim ? .052 : 0)*(u-.5)
        const y = .917+.155*u - span*(.164*v+(rim ? .049 : 0)*(v-.5))
        const z = .626-.705*x*x-.55*(y-.82)**2 + (rim?0:.015+.029*span*Math.sin(v*Math.PI))
        f.point(x*side,y,z,u,v,rim?0x180922:0xffc331)
      })
    }
    f.stroke([[side*.432,.715,.494,.001],[side*.483,.738,.452,.014],[side*.515,.764,.409,.001]],
      0xd42269,{steps:5,sides:5})
  }
  // Bevelled gold rim around a recessed enamel face. The shield tilts up
  // toward the camera, just below the scowl.
  const badge = [[0,.237],[.354,.127],[.296,-.117],[0,-.31],[-.296,-.117],[-.354,.127]]
  const bevel = [[1,.522],[1,.62],[.886,.671],[.679,.671],[.594,.622],[0,.653]]
  f.grid(6,bevel.length-1,(u,v,i,j) => {
    const [x,y] = badge[i], [r,z] = bevel[j]
    f.point(x*r,.473+y*r,z-.17*y*r,4+u,v,0xffb229)
  },true)
  // Viscous beads caught around the outline.
  for (let i=0; i<11; i++) {
    const a = tau*(i+.4)/11, r = .021+.036*rand()
    f.oval([.7*Math.sin(a),.837+.73*Math.cos(a),.22+.136*rand()],[r,1.2*r,r],0xef2264,-a,7)
  }
  return f
}
const blotMove = `
  N = mat3(instanceMatrix)*normal;
  float pulse = sin(clock*4.9 + 2.63*instanceMatrix[3].x);
  vec3 q = position;
  q.xz *= 1.-.027*pulse;
  q.y *= 1.+.034*pulse;
  if (uv.x>3.5) {
    objectP.z = instanceMatrix[3].w;
  } else if (uv.x>1.5) {
    // Raise the front bristles first. The roots stay buried and the tips
    // stop at their original reach well before the collision row.
    float rise = 1.-smoothstep(7.,21.,instanceMatrix[0].w-5.*position.z);
    float flick = sin(clock*6.6+position.x*5.+position.z*6.);
    q.xy -= (position.xy-vec2(0.,.823))*(.27*(1.-rise)*uv.y);
    q.xy += uv.y*uv.y*vec2(.053*flick+.023*pulse,.032*flick);
    objectP.z = rise;
  }
  P = (instanceMatrix*vec4(q,1.)).xyz;
`
const lacquer = `
  float spike = step(1.5,st.x);
  float key = smoothstep(-.63,.82,dot(n,sun));
  float rim = pow(1.-clamp(dot(n,V),0.,1.),2.5);
  vec3 r = reflect(-V,n);
  float gloss = max(0.,dot(r,normalize(vec3(-.56,.76,.32))));
  float streak = brush(mix(objectP.xy*vec2(5.,4.),st.yx*vec2(3.,1.3),spike));
  vec3 coat = mix(vec3(.073,.03,.153),ink,smoothstep(.2,1.47,objectP.y));
  coat = mix(coat,ink,spike);
  col = coat*(.75+.48*key+streak*.33);
  col += vec3(.28,.015,.084)*smoothstep(.95,1.65,objectP.y);
  col += vec3(.34,.025,.164)*key*key;
  col += mix(vec3(.095,.17,.42),vec3(1.,.285,.206),key)*rim*.79;
  col += vec3(.45,.085,.23)*pow(gloss,9.) + vec3(.89,.65,.68)*smoothstep(.939,.99,gloss+.04*streak);
  col += vec3(.113,.19,.32)*pow(max(0.,dot(r,normalize(vec3(.86,.35,.37)))),18.);
  vec2 eye = vec2(abs(objectP.x)-.26,objectP.y-.913);
  eye.y -= eye.x*.39;
  col += vec3(.4,.081,.012)*max(0.,1.-length(eye*vec2(3.,5.)))*smoothstep(.38,.54,objectP.z);
  if (ink.g>.65) {
    col = ink.b>.5 ? vec3(1.,.87,.69)*(.87+.18*key) :
      mix(vec3(1.,.44,.045),vec3(1.,1.,.56),smoothstep(.02,.46,st.y));
  }
  col *= .57+.43*smoothstep(.0,.32,objectP.y);
  if (st.x>1.5 && st.x<3.5) {
    // A moving reflected horizon pinches around the hooked metal tips.
    float arc = r.y+.36*r.x+.14*r.z+.31*st.y+.09*streak;
    float pool = smoothstep(-.12,.005,arc)-smoothstep(.32,.59,arc);
    float seam = line(arc-.09,.062)+.58*line(arc+.46,.045);
    float draw = line(st.y-1.45*objectP.z+.18,.094);
    col *= .56+.41*key;
    col += vec3(.66,.085,.17)*pool+vec3(.45,.57,.86)*seam;
    col += vec3(.87,.39,.24)*(draw+.63*smoothstep(.69,.98,st.y));
  } else if (st.x>3.5) {
    float glint = .5+.5*sin(11.*objectP.x+4.*objectP.y-clock*4.);
    vec3 gold = mix(vec3(.97,.407,.024),vec3(1.21,1.08,.47),.3+.53*glint+.17*key);
    col = mix(gold,vec3(.21,.045,.158),smoothstep(.69,.79,st.y));
    col += vec3(.42,.5,.62)*line(st.y-.4,.046);
    col += vec3(1.,.76,.24)*objectP.z;
  }
`

// Section through a folded ribbon of wet paint, from the foot up the jump
// face, around the rolled lip and down the back. v is distance on the face.
function breaker() {
  const f = new Forms()
  const profile = [ // height, forward, v, paint
    [-.024,.34,-.34,0x36153b],[.034,.584,-.29,0x520a38],[.08,.623,-.215,0xe51a4b],
    [.121,.6,-.16,0xff6a47],[.158,.522,-.12,0xff2863],[.181,.46,-.063,0x780b42],
    [.206,.4,0,0x360d3a],[.282,.222,.17,0x26123d],[.397,.042,.42,0x301338],
    [.535,-.099,.71,0x400e3c],[.67,-.157,1,0x630e42],[.703,-.154,1.06,0xd51250],
    [.745,-.115,1.13,0xff354e],[.782,-.028,1.21,0xff6d44],[.818,.004,1.26,0xff255a],
    [.849,-.082,1.33,0xff7190],[.852,-.221,1.45,0xe7124e],[.756,-.358,1.65,0xad114c],
    [.504,-.455,1.84,0x731044],[.297,-.478,2,0xff255d],[.238,-.516,2.08,0xfb7a32],
    [.167,-.549,2.19,0x651544],[-.025,-.584,2.4,0x260d31],
  ]
  f.grid(88,profile.length-1,(u,v,i,j) => {
    const [h,z,t,tint] = profile[j], x = (u-.5)*6.51
    const curl = Math.sin(2.9*x+.4)*.034+.026*Math.cos(x*5.4)+.011*Math.sin(x*22)
    const end = Math.abs(2*u-1)**16
    const lip = Math.max(0,h-.65)*5
    const height = h*(1+curl+.039*x-.097*end) + lip*.018*Math.sin(39*x)
    const forward = z+.055*Math.cos(1.83*x)+curl*lip*1.8+.085*end
    f.point(x,(i===0||i===88)?-.024:height,forward,x,t,tint)
  })
  return f
}
const enamel = `
  vec2 flow = stream(st*vec2(3.,2.4),.071);
  float bristle = brush(flow);
  float chip = grain(flow*vec2(2.67,14.17));
  float t = flow.y/2.4+.043*bristle+.01*(chip-.5);
  float key = smoothstep(-.55,.84,dot(n,sun));
  float gleam = pow(max(0.,dot(n,normalize(V+sun))),19.);
  col = ink*(.83+.32*key+.39*bristle) + vec3(.32,.12,.13)*gleam;
  col += vec3(.166,.03,.073)*line(t-.968,.021);
  float foil = line(t-1.226,.04)+line(t+.169,.027)+line(t-2.083,.028);
  foil *= smoothstep(.08,.37,chip+bristle);
  vec3 gold = mix(vec3(.75,.265,.07),vec3(1.,.925,.48),clamp(.46+.37*sin(flow.x*1.67)+.53*chip+gleam,0.,1.));
  col = mix(col,gold,foil);
  col += vec3(.4,.29,.18)*line(t-1.296,.009);
  // Three brush-cut inlays with a dark recessed edge and a warm luminous core.
  float x = abs(st.x);
  vec2 p = vec2(abs(x-1.32*step(.66,x)),st.y*.62);
  vec2 arm = vec2(.4,-.287);
  p.y -= .47;
  float d = length(p-arm*clamp(dot(p,arm)/dot(arm,arm),0.,1.))+.028*bristle;
  col += vec3(.38,.092,.024)*max(0.,1.-4.*d);
  col = mix(col,vec3(.153,.05,.11),line(d,.099));
  col = mix(col,gold,line(d,.079));
  col = mix(col,vec3(1.,.978,.674),line(d,.06));
`

// Fit a short patch of the curved, banked deck in road coordinates. The three
// unused w components store the quadratic height terms (xx, xz, zz). The same
// patch bends both the fold and its contact shadow, including across the seam.
function roadFrame(m,s,x,p) {
  surface(s,x,p)
  const { x:cx, y:cy, z:cz } = p
  const left = surface(s,x-1,p).y, right = surface(s,x+1,p).y
  const near = surface(s-1,x,p).y, nx = p.x
  const far = surface(s+1,x,p).y, fx = p.x
  const twist = (surface(s-1,x+1,p).y-near)-(surface(s+1,x+1,p).y-far)
  m.set(1,0,(nx-fx)*.5,cx,
    (right-left)*.5,1,(near-far)*.5,cy,
    0,0,1,cz,
    (left+right)*.5-cy,twist*.5,(near+far)*.5-cy,1)
  p.set(cx,cy,cz)
}
const onRoad = `
  P = (instanceMatrix*vec4(q,1.)).xyz;
  vec3 bend = vec3(instanceMatrix[0].w,instanceMatrix[1].w,instanceMatrix[2].w);
  P.y += dot(bend, vec3(q.x*q.x,q.x*q.z,q.z*q.z));
`
const foldMove = `
  vec3 q = position;
  q.z += .019*sin(q.x*4.-clock*3.)*q.y;
  ${onRoad}
  float dx = instanceMatrix[0].y + 2.*q.x*bend.x + q.z*bend.y;
  float dz = instanceMatrix[2].y + q.x*bend.y + 2.*q.z*bend.z;
  N = normal;
  N.x -= normal.y*dx;
  N.z -= N.x*instanceMatrix[2].x + normal.y*dz;
`
const contactMove = `
  float kind = instanceMatrix[3].w;
  vec2 extent = kind<.5 ? vec2(.385,.334) : kind<1.5 ? vec2(1.17,.91) :
                kind<2.5 ? vec2(3.48,.96) : vec2(.91,1.04);
  vec3 q = vec3(position.x*extent.x,0.,position.y*extent.y);
  ${onRoad}
  P.y += kind>2.5 ? .034 : .022;
  N = vec3(0.,1.,0.);
  ink = vec3(kind,q.x+instanceMatrix[1].x,instanceMatrix[1].z);
  objectP.z = instanceMatrix[1].y;
`
const contact = `
  vec2 p = abs(st);
  float radius = length(p);
  float penumbra = 1.-smoothstep(.51,1.,radius);
  float core = 1.-smoothstep(.2,.67,radius);
  col = vec3(.11,.036,.234);
  opacity = .31*penumbra+.51*core;
  if (ink.r<.5) {
    opacity *= .42;
    col = mix(vec3(.105,.145,.427),vec3(.18,.92,1.),core*.67);
  } else if (ink.r>2.5) {
    float x = (ink.r>3.5 ? 1. : -1.)*st.x;
    float edge = x+.283*p.y-.134;
    float chevron = min(abs(edge),abs(abs(edge)-.437));
    float tip = 1.-smoothstep(.51,.67,p.y);
    float stripe = line(chevron,.082)*tip;
    float pulse = .5+.5*sin(clock*9.-x*5.);
    col = mix(vec3(.105,.028,.231),vec3(1.19,.85+.24*pulse,.25),stripe);
    opacity = max(.78*penumbra,line(chevron,.146)*tip);
  } else if (ink.r>1.5) {
    opacity = .71*(1.-smoothstep(.41,1.,p.y))*(1.-smoothstep(.86,.979,p.x));
  } else {
    opacity *= 1.-objectP.z*.51;
  }
  opacity *= 1.-smoothstep(ink.b-.16,ink.b-.035,abs(ink.g));
`

// Every burst is a single instance. Vertices on a sprite share the same
// launch vector; its z channel chooses flash, flying chips or returning stars.
function splinters() {
  const f = new Forms(), rand = randomStream(544)
  for (let i=0; i<30; i++) {
    const a = i*2.4, r = .55+rand()*.77, kind = i===0?0:i<20?1:2
    f.grid(1,1,(u,v) => f.point(Math.cos(a)*r,Math.sin(a)*r,kind,2*u-1,2*v-1))
  }
  return f
}
const splinterMove = `
  float age = instanceMatrix[0].x;
  float hit = instanceMatrix[0].y;
  float seed = fract(abs(position.x*7.+position.y*5.));
  vec3 origin = instanceMatrix[3].xyz;
  vec3 rider = feet + vec3(0.,air+1.,0.);
  if (hit>.5) origin.x = rider.x;
  vec3 velocity = vec3(position.xy,seed*1.6-.57);
  vec2 quad = uv;
  float radius;
  float fade;
  if (position.z<.5) {
    radius = (.12+smoothstep(.0,.58,age))*(.98+hit);
    fade = 1.-smoothstep(.0,.49,age);
    P = origin;
  } else if (position.z<1.5) {
    float t = min(1.,age*(1.+seed*.77));
    P = origin + velocity*(2.6+hit)*(t-.44*t*t);
    P.y += t*(1.19-1.82*t);
    P.z += (rider.z-origin.z)*t*.7;
    vec2 axis = normalize(velocity.xy);
    quad = mat2(axis,vec2(-axis.y,axis.x))*(vec2(2.2,1.)*uv);
    radius = (.036+.056*seed)*(1.+hit*.65)*(1.-t);
    fade = 1.-t*t;
  } else {
    float t = clamp((age-.19*seed)*1.29,0.,1.);
    P = mix(origin,rider,smoothstep(.0,1.,t)) + velocity*sin(3.14159*t)*.8;
    P.y += .38*sin(3.14159*t);
    radius = (.08+.108*seed)*(1.-t*t);
    fade = 1.-smoothstep(.65,1.,t);
  }
  P += (vec4(quad*radius,0.,0.)*viewMatrix).xyz;
  N = vec3(0.,0.,1.);
  ink = vec3(fade,hit,seed);
`
const splinterPaint = `
  vec2 p = abs(st);
  col = ink.g>.5 ? mix(vec3(.99,.03,.27),vec3(1.,.86,.43),ink.b) :
                    mix(vec3(.21,.65,1.),vec3(.74,1.,1.),ink.b);
  if (objectP.z<.5) {
    float r = length(st);
    opacity = .9*line(r-.81,.037)+.49*(1.-smoothstep(.15,.8,r));
  } else if (objectP.z<1.5) {
    float d = p.x+p.y;
    col += vec3(.38,.27,.15)*(1.-d);
    opacity = 1.-smoothstep(.69,1.,d);
  } else {
    col += .34;
    opacity = 1.-smoothstep(.008,.12,p.x*p.y+.12*dot(p,p));
  }
  opacity *= ink.r;
`

export function buildRelics(scene,paint) {
  const batches = []
  function batch(forms,fragment,move,capacity,translucent=false) {
    const material = paint(fragment,{move,translucent})
    const mesh = new InstancedMesh(forms.mesh(material).geometry,material,capacity)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.userData.noShadow = true
    mesh.count = 0
    scene.add(mesh)
    batches.push(mesh)
    return mesh
  }
  const jewels = batch(crystal(),glass,transform,64)
  const glints = batch(card(),halo,haloMove,64,true)
  const beasts = batch(blot(),lacquer,blotMove,16)
  const pose = buildFliers(batch)
  const spray = buildSpray(batch,card,pose)
  const folds = batch(breaker(),enamel,foldMove,8)
  const pads = new Forms()
  pads.grid(8,4,(u,v) => pads.point(2*u-1,2*v-1,0,2*u-1,2*v-1))
  const contacts = batch(pads,contact,contactMove,88,true)
  contacts.renderOrder = -1
  contacts.layers.set(receiverLayer)
  const sparks = batch(splinters(),splinterPaint,splinterMove,16,true)
  sparks.renderOrder = 1

  const bursts = Array.from({length:sparks.instanceMatrix.count},() => ({start:-Infinity}))
  let next = 0, collision = null
  function burst(item,s,clock,hit) {
    const event = bursts[next]
    next = (next+1)%bursts.length
    if (hit) {
      collision = event
      event.id = item.id
    }
    const enemy = item.kind==='ink'
    surface(s%cycle+(item.s-s),enemy ? enemyX(item,s) : item.x,point)
    event.start = clock
    event.s = item.s
    event.x = point.x
    event.y = point.y+(hit ? .83 : item.y)+(enemy ? enemyLift(item,s) : 0)
    event.hit = hit
  }
  function reset() {
    for (const e of bursts) e.start = -Infinity
    for (const mesh of batches) mesh.count = 0
    next = 0
    collision = null
  }

  const point = V(), approach = V(), matrix = new Matrix4()
  function update(items,s,clock,shot,seconds,nozzle) {
    for (const mesh of batches) mesh.count = 0
    const here = s%cycle
    for (const item of items) {
      const ahead = item.s-s
      if (item.taken || item.kind==='hand' || ahead < -4 || ahead > 62) continue
      const at = here+ahead
      const enemy = item.kind==='ink'
      const x = enemy ? enemyX(item,s) : item.x, lift = enemy ? enemyLift(item,s) : 0
      roadFrame(matrix,at,x,point)
      if (item.kind==='fold') folds.setMatrixAt(folds.count++,matrix)
      // A flat pad has no local y: reuse that matrix column for masking and lift.
      matrix.elements[4] = x
      matrix.elements[5] = lift
      matrix.elements[6] = width(at)
      matrix.elements[15] = item.kind==='gem'?0:item.kind==='ink'?1:2
      contacts.setMatrixAt(contacts.count++,matrix)
      if (item.kind==='gem') {
        const turn = clock*2.39+item.id*1.83
        point.y += item.y+.039*Math.sin(turn*1.6)
        matrix.makeRotationY(turn).setPosition(point)
        jewels.setMatrixAt(jewels.count++,matrix)
        glints.setMatrixAt(glints.count++,matrix)
      } else if (enemy && item.species==='thorn') {
        centre(at-6,approach)
        const angle = Math.atan2(approach.x-point.x,6)
        matrix.makeRotationY(angle).setPosition(point)
        const hit = shot?.hit
        matrix.elements[3] = ahead
        matrix.elements[15] = hit?.s===item.s && hit.x===x ? Math.max(0,1-(seconds-hit.time)*3.7) : 0
        beasts.setMatrixAt(beasts.count++,matrix)
      } else if (enemy) {
        const ray = item.species==='glider'
        point.y += lift+(ray ? .77 : .72)
        const roll = ray ? .097*Math.sin(clock*5.8)+.071*(x-item.x) : .061*Math.sin(ahead*1.216)
        pose(item.species,point,lift,roll,collision?.id===item.id ? clock-collision.start : 0)
        if (ray && x!==item.x) {
          roadFrame(matrix,at,item.x,point)
          matrix.elements[4] = item.x
          matrix.elements[6] = width(at)
          matrix.elements[15] = item.x>x ? 4 : 3
          contacts.setMatrixAt(contacts.count++,matrix)
        }
      }
    }
    if (shot) spray(s,shot,seconds,nozzle)
    for (const event of bursts) {
      const age = (clock-event.start)/(event.hit ? .78 : .55)
      if (age>=1 || age<0) continue
      matrix.makeTranslation(event.x,event.y,-(here+(event.s-s)))
      matrix.elements[0] = age
      matrix.elements[1] = event.hit?1:0
      sparks.setMatrixAt(sparks.count++,matrix)
    }
    for (const mesh of batches) {
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true
    }
  }
  return {
    update, reset,
    pickup: (item,s,clock) => burst(item,s,clock,false),
    impact: (item,s,clock) => burst(item,s,clock,true),
  }
}
