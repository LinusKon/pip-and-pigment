import { CatmullRomCurve3 } from 'three'
import { V, tau } from './forms.js'
import { centre, cycle, lerp, smoothstep } from './route.js'
import { ReflectedForms } from './reflection.js'

const { sin,cos }=Math

// A crest rolls down the length of the stroke. Both filaments ride the same
// swell; shear the normals by the derivative of the displacement along Z.
const swell=`
  float a=.204*position.z+clock*2.42;
  float b=.351*position.z-clock*3.14+.68*sin(a);
  float c=.137*position.z+clock*1.57;
  float db=.351+.139*cos(a);
  P.x+=.62*sin(a)+.24*cos(b);
  P.y+=.92*cos(c)+.43*sin(b);
  vec3 wind=gust(P);
  P+=.34*wind;
  N.z-=N.x*(.1265*cos(a)-.24*db*sin(b))+N.y*(-.126*sin(c)+.43*db*cos(b));
`
// Combed marbling and soap-film optics, after Gökay Aydoğan's GLSL Studies.
// Use the flowing stroke as the comb's domain, and three wavelengths rather
// than a spectral integration. No extra scene samples or fullscreen pass.
const glaze=`
  // Sample backwards through a row of rolling wave crests. Rotation falls
  // to zero inside each cell, so a roll can cross the UV seam unbroken.
  vec2 q=stream(vec2(st.x,st.y*4.),.34);
  float wave=.69*q.x+.57*clock;
  vec2 eye=vec2(fract(q.x*.107)-.5,(q.y-.63*sin(wave))*.147);
  float rolloff=max(0.,1.-4.*dot(eye,eye));
  float turn=(5.8+1.35*cos(wave*.49+clock))*rolloff*rolloff;
  vec2 spin=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*eye;
  q+=(spin-eye)*vec2(9.346,6.8);
  // Split a tongue into two rounded tips, leaving a common stem at the
  // interface. The two sides of the comb run at different velocities.
  float reach=.5+.5*sin(.91*q.x+1.63*clock);
  float fork=smoothstep(-1.34,.91,q.y);
  float gap=abs(fract(.218*q.x+.076*clock+.068*q.y)-.5);
  float branch=abs(gap-.186*fork);
  float finger=1.-smoothstep(.028,.193-.087*fork,branch);
  float seam=q.y-(1.32+1.17*reach)*finger+.51;
  q.x+=1.17*smoothstep(-1.62,1.63,seam);
  float bristle=brush(q*vec2(.63,.76));
  float oil=grain(q*vec2(.22,1.52));
  seam+=.24*oil+.11*bristle+.22*sin(.49*q.x+.8*q.y);
  float detail=1.-smoothstep(.14,.75,fwidth(seam));
  float ridge=sin(seam*3.7+.43*sin(seam*8.));
  float roll=.5+.5*detail*ridge;
  float stripe=band(seam,-2.91,-2.3)+band(seam,1.2,1.43);
  float lip=line(seam+2.29,.047)+line(seam-.21,.066);
  float crest=smoothstep(.69,.98,abs(st.y));
  vec3 raised=relief(P,n,.0235*ridge+.052*oil+.026*bristle);
  n=normalize(mix(n,raised,detail));
  vec3 ray=reflect(-V,n);
  float light=.52+.44*dot(n,sun)+.19*n.y;
  float glint=smoothstep(.38,.92,ray.y+.28*oil);
  float pulse=.5+.5*sin(.61*q.x-3.5*clock+.79*seam);
  float wet=.29+.51*light+.29*oil+.14*roll+.26*bristle;
  col=mix(vec3(.055,.027,.17),ink,wet);
  col*=1.-.41*stripe*detail;
  vec3 dye=mix(vec3(.088,.862,.94),vec3(.951,.103,.402),smoothstep(.18,.64,ink.g-ink.r));
  col=mix(col,dye*(.71+.32*wet),band(seam,-1.32,.21)*(.64+.26*rolloff)*detail);
  col+=vec3(.37,.28,.22)*line(seam+.92,.052)*detail;
  float cosine=clamp(dot(V,n),0.,1.);
  float thickness=239.+142.*oil+67.*roll+101.*crest+36.*pulse;
  float path=2.*thickness*sqrt(.8225+cosine*cosine);
  vec3 film=.5-.5*cos(path*vec3(.00997,.01155,.01366));
  col+=mix(vec3(.5),film,detail)*(.09+.32*(1.-cosine)+.18*glint)*(.38+.62*oil);
  col+=vec3(.13,.21,.31)*glint+(.12+.18*oil)*fresnel(V,n);
  col=mix(col,vec3(1.,.62,.19)+vec3(.12,.32,.49)*pulse,lip*detail*(.42+.53*oil));
  col+=ink*crest*(.18+.39*pulse)+vec3(.081,.116,.15)*roll*glint;
  col+=vec3(.92,.91,.81)*(varnish(V,n,sun,.19)+.48*varnish(V,n,normalize(vec3(.65,.24,.81)),.24));
`

// A depth-writing membrane, not stacked transparent quads. The centre of
// each blister drains into its rim, leaving a neck and a chain of pearls.
// All distances are in sheet coordinates; the holes move with the cloth.
const silk=`
  float u=st.x, t=st.y;
  float run=t*3.42-clock*.51;
  float fold=u+.061*sin(run*4.3+u*3.2)+.033*cos(t*22.+clock);
  float tension=.5+.5*sin(t*9.6-clock*2.1+objectP.z*.32);
  vec2 holes=vec2(fold*2.,run+.16*sin(7.*fold+clock));
  holes.y+=.37*holes.x;
  vec2 local=fract(holes)-.5;
  float radius=.16+.34*tension+.13*smoothstep(.36,.94,t);
  float edge=length(local*vec2(1.,.84))-radius;
  float thread=abs(fold-.5-.048*sin(run*2.7))-.014;
  vec2 drop=vec2(thread+.014,.38*(fract(run*1.63)-.5));
  float bead=length(drop)-.051;
  float skin=max(edge,-min(thread,bead));
  float aa=max(.001,.55*fwidth(skin));
  float rim=vein(skin,.036,aa);
  float wet=grain(vec2(5.3*fold,run));
  n=relief(P,n,.057*cos(fold*19.+wet*3.)+.041*rim);
  if (skin<0.) discard;
  float facing=abs(dot(n,V));
  float film=fold*2.9+1.4*wet+.68*run+3.2*facing;
  vec3 iridescence=.5+.5*cos(film+vec3(.25,2.2,4.1));
  col=mix(ink,iridescence,.42)*(.72+.34*wet);
  col+=vec3(.24,.34,.46)*(1.-facing)+vec3(.49,.65,.76)*varnish(V,n,sun,.29);
  col=mix(col,vec3(1.09,.76,.32)+.31*iridescence,rim*.89);
  col+=vec3(.66,.74,.87)*(1.-smoothstep(.012,.048,length(drop-vec2(.021,-.016))));
`

// Curves are drawn relative to the winding road, not to a straight tunnel.
// Each knot is [sideways, height, forward]. Leave gaps between crests for
// the whirl, the coast gate and the eclipse. Only low wakes flank a slam.
const arch=[ [15,-9,-23],[8,1,-16],[9,7,-12],[5,11,-6],[-5,12,4],[-10,6,8],[-8,1,14],[-14,-9,27] ]
const curl=[ [19,-7,-22],[9,-1,-13],[8,5,-6],[13,10,5],[18,6,12],[15,1,13],[11,3,8],[13,6,5],[16,5,8] ]
const wake=[ [18,-7,-25],[11,-2,-17],[8,1,-9],[10,1,1],[9,-.7,9],[8,.6,17],[16,-6,27] ]
const plunge=[ [15,20,-26],[8,10,-16],[9,2,-8],[8,-2,-1],[4,-11,6],[-6,-11,11],[-10,-1,19],[-8,5,27],[-17,14,36] ]
const surge=[ [17,-11,-22],[11,-3,-16],[8,2,-7],[11,6,2],[8,9,8],[3,12,14],[-6,13,18],[-12,17,15],[-10,24,7] ]

const lagoon=[0x097fa5,0x35f5d3,0xffc960], foam=[0x29c9cd,0xd6fff1,0x3872ce]
const storm=[0xcf2159,0xff7e32,0xffdf83], petal=[0xba246a,0xff7a96,0xffbf35]
const lava=[0x91322a,0xff9816,0xffec80], brass=[0xe58b1f,0xffea7a,0x13d9bf]
const sky=[0x6030bd,0xff3979,0xffb854], midnight=[0x451887,0x179cb5,0xffbc5d]
const reaches=[
  [ [16,-1,curl,2.04,midnight],[34,1,plunge,1.83,lagoon],[51,-1,wake,1.55,petal] ],
  [ [170,-1,curl,1.65,lagoon],[188,1,wake,1.43,foam],[215,-1,wake,1.74,lagoon],
    [237,1,wake,1.31,foam],[264,-1,curl,2.15,foam] ],
  [ [291,-1,surge,1.81,storm],[317,1,plunge,1.84,storm],[335,-1,curl,2.35,lagoon],
    [359,1,arch,2.05,storm],[371,-1,wake,1.7,foam] ],
  [ [395,1,surge,2.21,lagoon],[407,-1,curl,1.81,foam],[432,-1,arch,2.42,lagoon],
    [447,1,plunge,1.64,petal],[472,-1,surge,2.03,lagoon],[501,1,curl,1.83,petal] ],
  [ [535,-1,arch,1.78,petal],[563,1,wake,1.48,petal],[609,-1,wake,1.48,petal],
    [648,1,curl,2.22,petal],[666,-1,surge,1.62,brass] ],
  [ [690,1,plunge,2.25,lava],[704,-1,curl,1.83,brass],[728,-1,arch,2.27,lava],
    [747,1,wake,1.69,brass],[767,1,surge,2.32,lava],[790,-1,plunge,1.71,brass],
    [810,1,arch,1.78,midnight] ],
  [ [1118,1,curl,1.72,petal],[1146,-1,surge,2.11,lagoon],[1177,1,arch,2.08,sky],
    [1191,-1,plunge,1.59,lagoon],[1215,1,curl,2.35,sky],[1234,-1,arch,2.58,lagoon] ],
  [ [1251,1,surge,1.53,sky],[1266,-1,plunge,1.88,petal],[1294,1,arch,2.12,sky],
    [1306,-1,curl,2.21,lagoon],[1329,-1,surge,1.94,midnight],[1357,1,plunge,1.67,lagoon] ],
  [ [1381,-1,wake,1.72,midnight],[1418,1,wake,1.54,lagoon],[1459,-1,wake,1.65,midnight],
    [1492,1,curl,2.19,lagoon],[1513,-1,arch,1.64,storm] ],
  [ [1544,1,surge,1.95,storm],[1577,-1,arch,1.66,lava],[1613,1,plunge,2.18,storm],
    [1652,-1,surge,1.78,lava],[1684,1,arch,2.32,storm] ],
  [ [1708,-1,curl,2.32,midnight],[1727,1,plunge,1.75,brass],[1749,-1,arch,2.03,midnight],
    [1769,1,curl,2.18,brass],[1783,-1,curl,1.85,midnight],[1816,1,wake,1.65,brass],
    [1855,-1,wake,1.72,midnight],[1886,1,wake,1.47,midnight] ],
  [ [1925,-1,plunge,1.56,midnight],[1971,1,curl,1.74,midnight],[2022,-1,arch,2.19,midnight],
    [2045,1,surge,1.77,lagoon] ],
]

const stretchAt=station=>.93+.17*sin(station*.37)

// Project the painted knots and the bridges between them onto the road
// once. Each stroke contributes its strongest nearby colour, not one light
// per knot. A plunge has two lit banks with a dark gap under the deck.
const lights=new Float32Array(cycle*4)
for (const reach of reaches) {
  for (const [station,,shape,size,[pigment,highlight]] of reach) {
    const stretch=stretchAt(station)
    const r=.8*(pigment>>16)+.2*(highlight>>16)
    const g=.8*((pigment>>8)&255)+.2*((highlight>>8)&255)
    const b=.8*(pigment&255)+.2*(highlight&255)
    const radius2=156+26*size, radius=Math.sqrt(radius2)
    let start=Infinity, end=-Infinity
    for (const knot of shape) {
      start=Math.min(start,knot[2]*stretch)
      end=Math.max(end,knot[2]*stretch)
    }
    for (let d=Math.ceil(start-radius);d<=end+radius;d++) {
      let weight=0
      for (let j=1;j<shape.length;j++) {
        const a=shape[j-1], c=shape[j]
        const dz=(c[2]-a[2])*stretch, dx=c[0]-a[0]
        const t=Math.max(0,Math.min(1,((d-a[2]*stretch)*dz-a[0]*dx)/(dz*dz+dx*dx)))
        const x=a[0]+t*dx, y=lerp(a[1],c[1],t), z=d-stretch*lerp(a[2],c[2],t)
        const light=smoothstep(y,-6,5)*(1-smoothstep(y,15,24))
        const falloff=1-smoothstep(x*x+z*z,9,radius2)
        weight=Math.max(weight,falloff*light)
      }
      const i=4*((station+d+cycle)%cycle)
      lights[i]+=r*weight
      lights[i+1]+=g*weight
      lights[i+2]+=b*weight
      lights[i+3]+=(1-lights[i+3])*weight
    }
  }
}

export function currentLight(s,out) {
  const meter=Math.floor(s), t=s-meter
  const i=4*meter, j=4*((meter+1)%cycle)
  const r=lerp(lights[i],lights[j],t), g=lerp(lights[i+1],lights[j+1],t), b=lerp(lights[i+2],lights[j+2],t)
  const peak=Math.max(r,g,b,.00001)
  return out.set(r/peak,g/peak,b/peak,lerp(lights[i+3],lights[j+3],t))
}

const sections=[16,9,5,9]
function sweep(batch,sails,station,side,shape,size,palette) {
  const curve=new CatmullRomCurve3(shape.map(([x,h,d])=>V(x*side,h,d)))
  const centreline=V(),tangent=V(),across=V(),normal=V(),road=V()
  const phase=station*.37, stretch=stretchAt(station)
  const steps=shape===wake ? 32 : 52
  let distance=0, breadth, turn
  const previous=V()
  // Stretch a film between the counter-twist and the trailing filament.
  // Only use the high or outboard part of a stroke, never the low wakes.
  const start=shape===curl ? 8 : shape===arch ? 16 : 22
  const end=shape===curl ? 32 : shape===arch ? 36 : 42
  const film=shape===arch || shape===curl || shape===surge
  for (let k=0;k<(film?4:3);k++) {
    distance=0
    const sheet=k===3
    const forms=sheet?sails:batch
    forms.grid(sections[k],sheet?end-start:steps,(u,v,i,j)=>{
      const t=sheet?(j+start)/steps:v
      if (!i) {
        curve.getPoint(t,centreline)
        curve.getTangent(t,tangent)
        if (!sheet) {
          if (j) distance+=previous.distanceTo(centreline)
          previous.copy(centreline)
        }
        turn=phase+side*t*(shape===curl ? 9 : 13)+.46*sin(17*t+phase)
        across.set(tangent.z,0,-tangent.x).normalize()
        across.applyAxisAngle(tangent,.68*sin(turn*.63)+.54*cos(5*t+phase))
        normal.crossVectors(tangent,across)
        breadth=size*smoothstep(Math.min(t,1-t),0,.19)*(.88+.14*cos(16*t+phase))
      }
      let w,h,x
      if (sheet) {
        const bow=4*u*(1-u)*(.76+.31*sin(12*t+phase))
        w=breadth*(1.21*lerp(cos(turn),cos(turn+2.2),u)+bow*cos(turn+1.1))
        h=breadth*(.78*lerp(sin(turn),sin(turn+2.2),u)+bow*sin(turn+1.1))
      } else {
        x=cos(tau*u)
        const y=sin(tau*u), a=turn+(k===2 ? 2.2 : 0)
        const flare=k===0 ? 1 : k===1 ? .41 : .076
        w=breadth*(flare*x+(k ? 1.21*cos(a) : 0))
        h=breadth*(flare*(.41*y+.24*x*x+.068*cos(10*x+9*t))+(k ? .78*sin(a) : 0))
      }
      const s=station+stretch*(centreline.z+w*across.z+h*normal.z)
      const dx=centreline.x+w*across.x+h*normal.x
      const dy=centreline.y+w*across.y+h*normal.y
      // Keep the whole moving profile outside the chase camera, even on
      // the outside lane. Ease the constraint off above and below the deck.
      const sidewall=smoothstep(dy,-8,-3)*(1-smoothstep(dy,5,9))
      const clearance=Math.max(0,7.05-Math.abs(dx))*sidewall
      centre(s,road)
      forms.point(road.x+dx+Math.sign(dx)*clearance,road.y+dy,-s,
        sheet?u:distance+phase,sheet?v:x,sheet?palette[1]:palette[k])
    },!sheet)
  }
}

export function buildCurrents(sector,paint) {
  const material=paint(glaze,{move:swell})
  const film=paint(silk,{move:swell+`
    float slack=4.*st.x*(1.-st.x);
    vec3 billow=.68*wind+.25*N*sin(12.*st.y-3.1*clock+position.z*.72);
    P+=slack*billow*vec3(.44,1.,.44);
  `})
  for (const reach of reaches) {
    const batch=new ReflectedForms(), sails=new ReflectedForms()
    for (const stroke of reach) sweep(batch,sails,...stroke)
    const mesh=batch.mesh(material)
    mesh.userData.noShadow=true
    mesh.geometry.computeBoundingSphere()
    const bounds=mesh.geometry.boundingSphere
    bounds.radius+=3.4
    mesh.renderOrder=-1
    for (const reflection of mesh.children) {
      reflection.geometry.boundingSphere=bounds
      reflection.renderOrder=-1
    }
    const veil=sails.mesh(film)
    veil.traverse(part=>{
      part.userData.noShadow=true
      part.geometry.boundingSphere=bounds
    })
    sector(-bounds.center.z-bounds.radius,-bounds.center.z+bounds.radius,group=>{group.add(mesh,veil)})
  }
}
