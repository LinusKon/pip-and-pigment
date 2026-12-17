import { Forms, V, randomStream, tau } from './forms.js'
import { receiverLayer, ReflectedForms } from './reflection.js'
import { centre, lerp } from './route.js'

// The ceiling, the swaying crowns and the glints must not blot out the lane
// in the static shadow atlas. Mirror children share the same displacement.
function hang(group, forms, material, motion = 0) {
  const mesh = forms.mesh(material)
  mesh.userData.noShadow = true
  if (!(forms instanceof ReflectedForms)) mesh.layers.set(receiverLayer)
  if (motion) mesh.traverse(part => {
    part.geometry.computeBoundingSphere()
    part.geometry.boundingSphere.radius += motion
  })
  group.add(mesh)
}

// A fracture runs right through the rock, including buried crystal roots.
// Tilt and shear the lattice before cutting it into blocks. Each block has
// a different optical axis; the flash is a change of view, not a timer.
const labradorite=`
  vec2 rockUV=vec2(objectP.z+.53*objectP.x,objectP.y-.34*objectP.x)*vec2(.142,.217);
  rockUV.x+=.42*rockUV.y+.48*abs(fract(.81*rockUV.y)-.5);
  rockUV.y+=.61*abs(fract(.69*rockUV.x)-.5)-.23*rockUV.x;
  rockUV+=.082*(grain(rockUV*2.81)-.5);
  vec2 slab=floor(rockUV);
  vec2 fault=fract(rockUV)-.5;
  float tilt=fract(dot(slab,vec2(.618,.374)));
  float joint=.5-max(abs(fault.x),abs(fault.y));
  float crack=abs(fault.x+.66*fault.y-.31*tilt);
  float fissure=min(joint,crack+.045*smoothstep(.46,.51,tilt));
  float splitAA=max(.0001,.57*length(fwidth(rockUV)));
  float foil=vein(fissure,.009+.008*tilt,splitAA);
  float border=vein(fissure,.037,splitAA);
  float glintAxis=dot(V,stoneNormal)+.33*tilt+.19*V.x-.14*V.y;
  float flash=smoothstep(.24,.84,glintAxis)*(1.-smoothstep(.85,1.25,glintAxis));
  float shard=.5+.5*cos(8.3*glintAxis+3.1*fault.x-1.7*fault.y);
  vec3 schiller=mix(vec3(.161,.027,.361),vec3(.019,.334,.818),smoothstep(.11,.62,flash));
  schiller=mix(schiller,vec3(.024,1.034,.907),smoothstep(.51,.95,flash+.25*shard));
  float streamGold=.5+.5*sin(rockUV.x*3.2+rockUV.y*5.74-2.21*clock);
  vec3 inlay=mix(vec3(.856,.343,.056),vec3(1.22,.909,.346),.29+.67*streamGold);
  inlay+=vec3(.41,.52,.71)*smoothstep(.89,1.,streamGold);
  vec3 stone=schiller*(.58+.35*tilt+.22*shard)+.22*col;
  stone*=1.-.51*border;
  stone=mix(stone,inlay,foil);
  stone+=vec3(.21,.071,.012)*border*streamGold;
  col=mix(col,stone,stoneWeight);
`

const geode = `
  vec2 p=vec2(st.x,st.y+.26*sin(st.x*.42+st.y*.2));
  float bed=wash(p*vec2(.24,.57));
  float hair=brush(p*vec2(.31,.69));
  float fold=p.y*.66+bed*.56+.061*hair+.36*sin(.4*p.x+.48*p.y);
  float aa=max(.0001,fwidth(fold)*.56);
  float veinLight=.5+.5*sin(.46*p.x+.17*p.y-1.48*clock+bed);
  float geodeEdge=abs(fract(fold)-.5);
  float layer=grain(vec2(p.x*.12,floor(fold)*6.));
  n=relief(P,n,.12*bed+.023*hair+.048*sin(fold*6.283));
  float light=.5+.5*dot(n,normalize(vec3(.63,-.21,.55)));
  col=mix(vec3(.048,.029,.164),vec3(.31,.136,.525),.47*light+.41*layer+.25*hair);
  col*=.62+.52*bed+.29*veinLight;
  col+=vec3(.084,.038,.171)*vein(geodeEdge,.205,aa);
  col+=mix(vec3(.4,.075,.41),vec3(.21,.55,.75),ink.r)*
    (vein(geodeEdge,.036,aa)+.39*vein(geodeEdge-.119,.013,aa))*veinLight*(.21+.56*layer);
  col+=vec3(.06,.225,.36)*ink.r*(.36+bed)*veinLight;
  col+=vec3(.32,.19,.45)*varnish(V,n,normalize(vec3(.7,-.48,-.29)),.46);
  col+=vec3(.14,.59,.64)*smoothstep(0.,1.,ink.g)*(.48+bed);
  vec3 stoneNormal=n;
  float stoneWeight=.86-.28*ink.g;
  ${labradorite}
  col+=paintLight(P,n);
`

// The socket of each crystal is sampled on the same fluted vault as the
// visible wall. Angle zero is the bottom of the chamber, pi is the apex.
function span(s) {
  return 23.6+2.1*Math.sin(.098*s)+1.25*Math.cos(.286*s)
}

function vault(s, angle, p) {
  centre(s,p)
  const high=.5-.5*Math.cos(angle)
  const flute=Math.sin(8*angle+.153*s)+.49*Math.sin(17*angle-.324*s)
  p.x+=span(s)*Math.sin(angle)
  p.y+=-6.8+high*(26+2.9*Math.cos(.116*s))+flute*(.69+.81*high)
}

function chamber(group,paint,from,to) {
  const wall=new ReflectedForms(), p=V()
  // Fold the last rows back over the lips: the silhouette seen from the
  // caldera is massive, while the far mouth flares into the aqua light.
  wall.grid(60,112,(u,v,i,j)=>{
    const a=u*tau
    const lip=Math.max(0,4-Math.min(j,112-j))*.25
    const s=lerp(from+3,to-3,Math.max(0,Math.min(1,(j-4)/104)))+
      (j<56?-1:1)*Math.sin(lip*2.58)*(3.9+1.3*Math.sin(5*a)+Math.cos(3*a))
    vault(s,a,p)
    const rim=9*lip*lip*(1+.17*Math.sin(7*a))
    const x=p.x+rim*Math.sin(a), y=p.y-rim*Math.cos(a)
    const bottom=Math.round(255*(.5+.5*Math.cos(a)))
    const light=Math.round(255*Math.max(0,1-Math.abs(to-s)/19)**2)
    wall.point(x,y,-s,s,16*a+1.18*Math.sin(.187*s+4*a)+rim,(bottom<<16)|(light<<8))
  },true)
  hang(group,wall,paint(geode))
}

const prism = `
  // Keep the cuts planar even on narrow bevels. Inside the cut, offset
  // a second, inverted band of colour like a reflection in the back face.
  vec3 face=normalize(cross(dFdx(P),dFdy(P)));
  if(dot(face,V)<0.) face=-face;
  float rim=1.-clamp(dot(face,V),0.,1.);
  float lift=st.y;
  float edge=min(st.x,1.-st.x);
  float aa=max(.0001,.62*fwidth(st.x));
  vec2 q=vec2(15.*lift+objectP.z*.37,st.x*2.2+.43*lift);
  float silk=brush(q*vec2(.42,.9));
  float pool=wash(q*vec2(.32,1.04));
  // Parallax inside the stone: refract into the opposite facet and fold
  // its reflection about an off-axis growth plane. The centre of the cut
  // has a longer optical path and a more saturated shadow than the bevel.
  vec3 ray=refract(-V,face,.68);
  vec3 bounce=reflect(-V,face);
  float depth=.31+edge*1.32;
  vec2 back=vec2(st.x,4.7*lift)+depth*vec2(ray.x-.47*ray.z,ray.y);
  float cut=back.y+.29*face.x+.079*pool;
  float split=abs(back.x-.53+.18*bounce.x);
  float upper=cut-.98*split;
  float lower=cut+.63*back.x;
  float cleave=fract(upper*1.43+.12*silk);
  float plate=band(upper,1.43,2.87)+.54*band(lower,3.17,3.94);
  float ghost=smoothstep(.11,.78,cleave)*(.47+.53*pool);
  float stria=vein(cleave-.12,.031,max(.001,.87*fwidth(upper)));
  float glint=line(lower-3.17,.024)+line(upper-2.87,.012);
  float light=.5+.5*dot(face,normalize(vec3(-.86,.42,.28)));
  float blue=smoothstep(.36,.8,ink.g);
  vec3 core=mix(vec3(.093,.015,.197),vec3(.029,.106,.319),blue);
  vec3 fire=mix(vec3(1.,.51,.94),vec3(.41,1.,.98),blue);
  vec3 returnRay=mix(vec3(.236,.537,.93),vec3(.78,.279,.812),blue);
  float clarity=smoothstep(.07,.9,lift)*(.42+.46*light+.29*pool+.26*silk);
  col=mix(core,ink,.12+clarity*(.71+.28*ghost));
  col*=.67+.24*light+.19*pool-.32*depth*(1.-ghost);
  col+=ink*(.21*plate+.14*ghost)+returnRay*(.09+.29*rim+.21*plate)*ghost;
  float pulse=.5+.5*cos(1.2*clock+.163*objectP.z+1.51*face.x+lift*4.7);
  float bevel=vein(edge,.019,aa);
  col+=fire*(.32+.64*pulse)*(.57*bevel+.47*glint+.41*stria+.21*vein(edge,.072,aa));
  col+=returnRay*(.25+.75*pool)*smoothstep(.58,.91,bounce.y)*(.4+.52*rim);
  col+=fire*pow(pulse,11.)*(.19+glint+.61*bevel)*(.51+.61*pool);
  col+=vec3(.78,.77,.95)*smoothstep(.79,.99,lift)*(.46+.61*pulse);
  col+=vec3(.66,.98,1.)*varnish(V,face,normalize(vec3(.72,.51,-.39)),.18);
  // Opposed colours on the return ray and the front coating. The cut
  // stays fixed while the turquoise and violet exchange sides on a bend.
  float incidence=1.-rim+.21*bounce.y+.14*ray.x;
  vec3 coating=.5+.5*cos(vec3(.93,1.17,1.42)*(8.6*incidence+1.9*depth)+vec3(1.1,3.7,5.6));
  float dichroic=(.25+.49*ghost+.19*plate)*smoothstep(.1,.65,lift);
  col=mix(col,coating*(.82+.37*light)+.34*col,dichroic*.72);
  col+=coating*(.45*bevel+.29*glint);
  vec3 stoneNormal=face;
  float stoneWeight=.9*(1.-smoothstep(.18,.63,lift+.076*(pool-.5)));
  ${labradorite}
  col+=.79*paintLight(P,face);
`

const rising=[0x36e9ed,0x4ac4f9,0x45ffda,0x8087fb,0x35d4e8]
const hanging=[0x9a61ea,0xc06cf1,0x7661e9,0x995cef,0x6b9ffa]

function crystals(group,paint,from,to) {
  const rand=randomStream(8136), chips=randomStream(4390)
  const gems=new ReflectedForms(), flashes=new Forms(), root=V(), apex=V()
  function spire(s,x,down,tipX,tipY,radius,drift) {
    const angle=Math.asin(x/span(s))
    vault(s,down?Math.PI-angle:angle,root)
    root.y+=(down?1:-1)*(1.1+radius)
    centre(s+drift,apex)
    apex.x+=tipX
    apex.y+=tipY
    const tint=(down?hanging:rising)[Math.floor(rand()*5)]
    const turn=tau*rand(), shoulder=.51+.27*rand(), depth=.62+.57*rand()
    const cuts=[0,.14,shoulder-.047,shoulder,shoulder+.025,.89,1]
    const scales=[.65,.96,1,.99,.95,.107/(1-shoulder),0]
    gems.grid(12,6,(u,v,i,j)=>{
      // Two vertices straddle each of six ridges. Alternating UVs keep a
      // full-width polished face between every pair of hairline bevels.
      const a=turn+tau*Math.floor(i/2)/6+(i%2?1:-1)*.025
      const r=radius*scales[j]*(1+.095*Math.sin(a*2+turn))
      const t=cuts[j]+(j>=2&&j<=4?.079*Math.cos(a):0)
      gems.point(lerp(root.x,apex.x,t)+r*Math.cos(a),lerp(root.y,apex.y,t),
        lerp(root.z,apex.z,t)+r*depth*Math.sin(a),i%2,t,tint)
    },true)
    if (radius<.68) return
    const size=.18+.33*radius
    flashes.grid(1,1,(u,v)=>flashes.point(apex.x+(2*u-1)*size,apex.y+(2*v-1)*size,
      apex.z+.07,u,v,tint))
  }

  // A tall opening, a low, narrow comb on the descent, then broken teeth
  // above the return bend. The last few metres reveal the entire next grove.
  for (const [s,count,low] of [[from+16,7,12.7],[884,9,10.7],[928,6,13],[961,8,11.4],[to-16,7,12.2]]) {
    for (let i=0;i<count;i++) {
      const x=(i-(count-1)*.5)*2.62
      spire(s+rand()*4,x,true,x*.72+rand()*2-1,low+rand()*3.4-.022*x*x,
        1.23+rand()*.94,rand()*3-1.8)
    }
  }
  for (const side of [-1,1]) {
    for (let k=0;k<20;k++) {
      const s=lerp(from+7,to-8,k/19)+(rand()-.5)*3
      const spine=side*(10.1+4.2*rand())
      const height=7+rand()*7.1
      spire(s,spine,false,side*(7.3+rand()*4),height,1.35+.82*rand(),rand()*5-2.5)
      for (let j=0;j<5;j++) {
        const foot=side*(7.9+rand()*5.3)
        spire(s+rand()*6-3,foot,false,side*(6.7+rand()*8.6),
          -1.8+rand()*.76*height,.32+.67*rand(),rand()*4-2)
      }
      // Larger, more distant needles stand behind the small fans. Their
      // parallax reverses on the outside of each bend.
      spire(s+1,side*(16+rand()*2),false,side*(12.2+rand()*5),
        11+rand()*6,1.9+rand(),rand()*6-3)
      for (let j=0;j<3;j++) {
        spire(s+rand()*6-3,side*(9.4+rand()*7.1),true,side*(7.6+rand()*6),
          3.6+rand()*7.2,.82+rand()*1.1,rand()*5-2.5)
      }
    }
    for (const [s,h] of [[870,14.6],[915,15.2],[975,14.8]]) {
      spire(s+side*1.8,side*12.8,false,side*7.8,h,2.53,side*2.4)
      spire(s-side*2.3,side*10.7,true,side*7.2,1.2,1.5,-side*2.8)
    }
  }
  // Small druses break the straight contact line at the foot of the
  // spires. Their six cuts need no bevel or separate reflected mesh.
  for (const side of [-1,1]) {
    for (let k=0;k<23;k++) {
      const base=lerp(from+5,to-5,(k+chips())/23), x=7.54+chips()*1.95
      const height=1.8+chips()*3.9
      for (let j=0;j<6;j++) {
        const s=base+chips()*3-1.5, turn=j*2.4, lateral=x+.88*Math.cos(turn)
        vault(s,Math.asin(side*lateral/span(s)),root)
        const radius=.23+chips()*.49, rise=height*(.39+chips()*.72)
        const tint=(j%3?rising:hanging)[Math.floor(chips()*5)]
        gems.grid(6,3,(u,v,i,l)=>{
          const a=turn+tau*u, r=l===3?0:radius*(1-.09*l)
          gems.point(root.x+side*.61*v*Math.cos(turn)+r*Math.cos(a),
            root.y-.91+v*(rise+.91),root.z+v*Math.sin(turn)+r*Math.sin(a),i%2,v,tint)
        },true)
      }
    }
  }
  hang(group,gems,paint(prism))
  hang(group,flashes,paint(`
    vec2 d=abs(st*2.-1.);
    float pulse=.5+.5*sin(2.8*clock+objectP.z*1.8+objectP.x);
    float star=max(0.,1.-d.x-d.y-25.*d.x*d.y);
    float halo=max(0.,1.-dot(d,d));
    col=ink+vec3(.93,.86,.97);
    opacity=(.12+.94*pulse*pulse*pulse)*(star+.22*halo*halo)*smoothstep(2.,7.,dist);
  `,{translucent:true}))
}

export function buildHollows(group,paint,from,to) {
  crystals(group,paint,from,to)
  chamber(group,paint,from,to)
}

// Project the same two moving wave trains onto the sand and the branches.
// Folding the fields about their zero crossings gives thin caustic nets
// without a ray march, lookup atlas or an additional transparent light pass.
const caustics = `
  vec2 pool=objectP.xz+objectP.y*vec2(.32,-.28);
  vec2 wave=pool*1.13+.74*sin(pool.yx*1.47+clock*vec2(.86,-.74));
  wave+=.37*cos(wave.yx*1.53-clock*.81);
  vec2 folds=sin(wave+vec2(.58,-.76)*clock)+.58*cos(wave.yx*1.81+clock*.52);
  float focus=min(abs(folds.x),abs(folds.y));
  float shine=vein(focus,.071,max(.001,fwidth(focus)*.72))+.24*(1.-smoothstep(.03,.39,focus));
  float dapple=grain(pool*.29+vec2(.16,-.22)*clock);
  shine*=.17+.83*dapple;
`

const reef = caustics+`
  vec2 p=vec2(st.x*.54,st.y+.76*sin(.29*st.x+st.y*.53));
  float comb=brush(p*vec2(.37,.73));
  float bed=wash(p*vec2(.34,.59));
  float ridges=.5+.5*sin(p.y*3.1+2.7*bed+comb);
  n=relief(P,n,.09*bed+.066*ridges+.027*comb);
  float water=.26+.38*dot(n,sun)+.34*bed+.31*comb;
  float sand=grain(p*vec2(4.6,8.1));
  col=mix(vec3(.022,.092,.247),vec3(.012,.625,.661),water);
  col*=.65+.26*ridges+.28*dapple+.12*sand;
  col+=vec3(.32,.72,.59)*shine*(.21+.65*max(n.y,0.));
  col+=vec3(.176,.284,.167)*smoothstep(.72,.97,ridges)*bed;
  col+=vec3(.12,.58,.64)*varnish(V,n,sun,.51);
  col=mix(vec3(.041,.047,.179),col,ink.r);
`

function bed(s,x) {
  const shelf=Math.min(1,Math.max(0,(Math.abs(x)-6)/25))
  return -4.5+.52*Math.sin(.28*s+.59*x)+.43*Math.cos(.54*s-.31*x)+
    shelf*(6.7+2.3*Math.sin(.65*x+.138*s)+1.84*Math.cos(.19*s))
}

function seabed(group,paint,from,to,roots) {
  const bank=new ReflectedForms(), p=V()
  const cols=80, rows=136, stepX=85/cols, stepS=(to-from+9)/rows
  // Bake the diffuse footprint of each colony into nearby sand vertices.
  // This stays below the moving crowns and never darkens the road.
  const shade=new Uint8Array((cols+1)*(rows+1))
  for (const [station,x,r] of roots) {
    const col=(x+42.5)/stepX, row=(station-from+5)/stepS
    for (let j=Math.max(0,Math.ceil(row-r/stepS));j<=Math.min(rows,row+r/stepS);j++) {
      for (let i=Math.max(0,Math.ceil(col-r/stepX));i<=Math.min(cols,col+r/stepX);i++) {
        const d=((i-col)*stepX)**2+((j-row)*stepS)**2
        const k=j*(cols+1)+i
        shade[k]=Math.max(shade[k],218*(1-d/(r*r)))
      }
    }
  }
  bank.grid(cols,rows,(u,v,i,j)=>{
    const s=lerp(from-5,to+4,v), x=(u-.5)*85
    centre(s,p)
    const drop=Math.max(0,1-Math.min(v,1-v)*16)
    const y=bed(s,x)-drop*drop*17
    bank.point(p.x+x,p.y+y,-s,s,x+.7*y,(255-shade[j*(cols+1)+i])<<16)
  })
  hang(group,bank,paint(reef))
}

const antler = caustics+`
  float height=ink.r;
  float bud=ink.b;
  vec2 q=vec2(objectP.y+.42*objectP.x,objectP.z+.38*objectP.x);
  q.y+=.23*sin(.85*q.x)+.12*sin(q.x*1.53+q.y);
  float silk=brush(q*vec2(.62,.59));
  float cloud=wash(q*vec2(.66,1.87));
  float flute=sin(13.*q.y+3.6*cloud+silk);
  // Staggered coral cups have a recessed mouth, a mineral lip and a
  // raised sunward edge. Fade to the broader fluting on distant branches.
  vec2 cells=q*vec2(4.8,5.4)+vec2(cloud,silk)*.38;
  cells.y+=.48*cells.x;
  float pore=length(fract(cells)-.5);
  float aa=max(.001,.56*length(fwidth(cells)));
  float collar=vein(pore-.29,.067,aa)*smoothstep(.29,.72,cloud+.21*silk);
  float polyp=(1.-smoothstep(.05,.24,pore))*(1.-smoothstep(.08,.39,aa));
  n=relief(P,n,.044*cloud+.019*flute+.014*collar-.013*polyp+.015*silk);
  float side=.5+.5*dot(n,normalize(vec3(-.57,.68,.45)));
  float edge=pow(1.-clamp(dot(n,V),0.,1.),2.8);
  vec3 base=mix(vec3(.372,.025,.228),vec3(1.04,.099,.316),smoothstep(.0,.52,height));
  vec3 crown=mix(vec3(1.13,.364,.174),vec3(1.18,.76,.274),smoothstep(.63,1.,height));
  base=mix(base,crown,smoothstep(.34,.89,height+.21*(ink.g-.5)+.13*silk));
  float exposure=.17+.69*side+.21*dapple+.25*cloud+.21*silk+.067*flute;
  col=mix(vec3(.071,.067,.276),base,exposure);
  col*=.57+.43*smoothstep(.01,.32,height);
  col+=vec3(.57,.18,.104)*edge*(.42+.67*height);
  col*=1.-.32*polyp;
  col+=vec3(.48,.27,.112)*collar*(.31+.46*height);
  col+=vec3(.45,.41,.22)*shine*(.31+.54*side);
  col+=vec3(.77,.6,.42)*varnish(V,n,normalize(vec3(.36,.75,.54)),.34);
  col+=vec3(.49,.53,.22)*bud*(.71+.48*dapple);
`

// A fan is grown in its own across/up/depth coordinates. Only the upper
// forks turn in over the lane; the low colonies spread along the banks.
function fan(forms,rand,s,side,lateral,h,reach,hero,roots) {
  roots.push([s,side*lateral,2+h*.132])
  const buds=randomStream(Math.round(s*51)+side)
  const bottom=bed(s,side*lateral), turn=rand()*.68-.34, warm=Math.floor(rand()*256)
  const p=V(), thickness=h*(.054+rand()*.019)
  function node(x,y,z) {
    const station=s+reach*(turn*x+z)
    centre(station,p)
    return [p.x+side*(lateral-reach*x),p.y+bottom+h*y,-station,y]
  }
  function grow(a,b,r,t,cols,rows,end=false) {
    const curl=(rand()-.5)*r*1.43, bend=(rand()-.5)*r*1.68
    const path=(u,w)=>[lerp(a[0],b[0],u)+curl*Math.sin(Math.PI*u),lerp(a[1],b[1],u),
      lerp(a[2],b[2],u)+bend*Math.sin(Math.PI*u),w]
    const controls=[path(-.072,r*1.13),path(.22,r),path(.56,lerp(r,t,.64)),path(.88,t)]
    if (end) controls.push(path(.99,t*1.21),path(1.06,0))
    else controls.push(path(1.045,t*1.09))
    forms.stroke(controls,v=>{
      const level=Math.round(255*Math.max(0,Math.min(1,lerp(a[3],b[3],v))))
      const tip=end?Math.round(255*Math.max(0,4*v-3)):0
      return (level<<16)|(warm<<8)|tip
    },{sides:cols,steps:rows,depth:.87})
    if (!hero || r<thickness*.65) return
    // Short antler combs grow from the actual centreline of the trunk
    // and both elbows. Their smaller, closer tips catch the moving light.
    for (let j=1;j<=2;j++) {
      const [x,y,z,size]=controls[j]
      const angle=buds()*tau, level=lerp(a[3],b[3],j*.31)
      const color=(Math.round(255*level)<<16)|(warm<<8)
      for (let k=-1;k<=1;k++) {
        const az=angle+k*.44, dx=Math.cos(az)*size, dz=Math.sin(az)*size
        const hh=(.69+buds()*.64)*size, out=1.49+buds()*.49
        forms.stroke([[x,y,z,size*.28],[x+dx*1.34,y+.27*hh,z+dz*1.34,size*.19],
          [x+dx*out,y+hh,z+dz*out,size*.151],[x+dx*out,y+hh+size*.24,z+dz*out,0]],
          v=>color+Math.round(224*v*v),{sides:5,steps:5})
      }
    }
  }
  const foot=node(0,-.08,0), fork=node(.07+.08*rand(),.32+.078*rand(),.08*rand()-.04)
  grow(foot,fork,thickness*1.35,thickness*.69,hero?12:8,hero?12:7)
  for (const dir of [-1,1]) {
    const inside=dir===1
    const elbow=node(inside?.21+rand()*.075:-.31+rand()*.11,inside?.64+rand()*.036:.49+rand()*.11,
      (rand()-.5)*.32)
    grow(fork,elbow,thickness*.73,thickness*.42,hero?9:7,hero?9:6)
    for (const branch of [-1,1]) {
      const x=(inside?.518:-.348)+branch*(inside?.283:.217)+rand()*.098
      const y=(inside?.806:.684)+rand()*.096
      const z=(rand()-.5)*.43
      const split=node(x,y,z)
      const twigs=hero || (h>12 && rand()>.52)
      grow(elbow,split,thickness*.46,thickness*.257,hero?8:6,hero?7:6,!twigs)
      if (!twigs) continue
      for (const finger of [-1,1]) {
        const tip=node(x+.088*branch+finger*(.109+.117*rand()),y+.112+.098*rand(),z+.24*(rand()-.5))
        grow(split,tip,thickness*.284,thickness*.158,hero?6:5,hero?6:5,true)
      }
    }
  }
}

// Lobed, cupped plates overlap like shingles below the taller fans. Each
// grows out of a single buried point and rolls over a brighter mineral rim.
function plates(forms,from,to,roots) {
  const rand=randomStream(7114), p=V()
  for (const side of [-1,1]) {
    for (let i=0;i<19;i++) {
      const s=lerp(from+9,to-9,(i+rand())/19), x=side*(8.76+rand()*5.31)
      const bottom=bed(s,x), scale=.82+rand()*1.39
      roots.push([s,x,scale*1.69])
      for (let k=0;k<4;k++) {
        const turn=k*2.4+s, r=scale*(1-.126*k), rise=scale*(.52+.32*k)
        const warm=Math.floor(rand()*256)<<8
        forms.grid(12,4,(u,v,j,l)=>{
          const a=u*tau+turn, wave=.097*Math.sin(a*5+turn)+.116*Math.cos(a*3)
          const radius=r*(v+wave*v+(l===3?.29:l===4?-.044:0))
          const station=s+radius*Math.sin(a)+v*.51*r*Math.sin(turn)
          const lateral=x+radius*Math.cos(a)+v*.51*r*Math.cos(turn)
          const y=bottom+rise*v+(l===0?-.96:l===3?.24:0)+r*v*(wave+.14*Math.sin(a))
          const tint=(Math.round(46+110*v)<<16)|warm|(l===3?202:0)
          forms.point(centre(station,p).x+lateral,p.y+y,-station,u,v,tint)
        },true)
      }
    }
  }
}

function grove(group,paint,rand,from,to,roots) {
  const branches=new ReflectedForms()
  // Paired crowns clasp over the first descent, split to expose the long
  // turquoise turn, then interleave in a lower arch before the launch.
  for (const [s,side,h,reach] of [
    [1013,-1,22,13],[1018,1,23,14],[1027,1,21,9],[1033,-1,24,14],
    [1045,1,24,14],[1049,-1,22,12],[1059,1,22,11],[1066,-1,21,10],
    [1081,1,22,9],[1092,-1,23,13],[1099,1,24,14],[1105,-1,21,12],
    [1117,1,21,13],[1122,-1,22,14],[1133,1,23,12],[1136,-1,21,11],
    [1147,-1,24,13],[1153,1,22,12],[1162,-1,20,9],
  ]) fan(branches,rand,s,side,12.2+rand()*.91,h,reach,true,roots)
  for (const side of [-1,1]) {
    for (let i=0;i<16;i++) {
      const s=lerp(from+7,to-8,i/15)+rand()*4-2
      fan(branches,rand,s,side,20+rand()*9,13+rand()*13,7+rand()*6,false,roots)
    }
    for (let i=0;i<19;i++) {
      const s=lerp(from+6,to-7,i/18)+rand()*4-2
      fan(branches,rand,s,side,9.3+rand()*1.6,4.9+rand()*5.4,2.1+rand()*1.24,false,roots)
    }
  }
  plates(branches,from,to,roots)
  hang(group,branches,paint(antler,{move:`
    float tide=smoothstep(-1.,17.,position.y);
    float current=.97*clock+.171*position.z+.128*position.y;
    P.x+=tide*(.44*sin(current)+.21*sin(current*1.57+.24*position.x));
    P.z+=tide*.29*cos(current*.84+.18*position.x);
  `}),.74)
}

function bubbles(group,paint,rand,from,to) {
  const foam=new Forms(), p=V()
  for (const side of [-1,1]) {
    for (let i=0;i<23;i++) {
      const base=lerp(from+1,to-3,(i+rand())/23)
      const x=side*(7.45+rand()**2*9), speed=Math.floor(rand()*256)
      for (let k=0;k<14;k++) {
        const s=base+rand()*2-1, lateral=x+rand()-.5
        centre(s,p)
        const size=Math.round(10+rand()**2*95), phase=Math.floor(rand()*256)
        const r=size/255
        foam.grid(1,1,(u,v)=>foam.point(p.x+lateral+(2*u-1)*r,p.y+6.5+(2*v-1)*r,
          -s,u,v,(speed<<16)|(size<<8)|phase))
      }
    }
  }
  hang(group,foam,paint(`
    vec2 d=2.*st-1.;
    float r=length(d);
    float aa=max(.0001,fwidth(r)*.55);
    float rim=vein(r-.85,.066,aa);
    float glint=1.-smoothstep(.055,.26,length(d-vec2(-.38,.51)));
    float low=vein(r-.73,.08,aa)*smoothstep(.16,.7,d.x-d.y);
    col=mix(vec3(.15,.68,.93),vec3(.68,1.08,1.),.5+.5*d.y);
    col+=vec3(.66,.53,.39)*(rim+glint)+vec3(.96,.38,.31)*low;
    opacity=(.062*(1.-smoothstep(.6,.97,r))+.64*rim+.85*glint+.55*low)*
      smoothstep(.0,.09,ink.b)*(1.-smoothstep(.74,1.,ink.b))*smoothstep(2.,6.,dist);
  `,{move:`
    vec2 offset=(uv*2.-1.)*pigment.g;
    P.xy-=offset;
    ink.b=fract(pigment.b+clock*(.066+.047*pigment.r+.046*pigment.g));
    float drift=ink.b*11.+clock*.69+.43*P.z;
    P+=vec3(.48*sin(drift),20.*ink.b-10.,.41*cos(drift*.81));
    P+=(vec4(offset*(.77+.52*ink.b),0.,0.)*viewMatrix).xyz;
  `,translucent:true}),11.5)
}

export function buildCoral(group,paint,from,to) {
  const rand=randomStream(3029), roots=[]
  grove(group,paint,rand,from,to,roots)
  seabed(group,paint,from,to,roots)
  bubbles(group,paint,rand,from,to)
}
