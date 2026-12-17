import { CatmullRomCurve3 } from 'three'
import { Forms, V, randomStream, tau } from './forms.js'
import { centre, lerp, smoothstep } from './route.js'
import { receiverLayer, ReflectedForms } from './reflection.js'

const { sin, cos, PI } = Math

// The moving paint is absent from the baked shadow atlas. Both levels of
// detail use the same displaced vertices, including at the lap boundary.
function hang(group,batch,material,travel) {
  const mesh=batch.mesh(material)
  mesh.layers.set(receiverLayer)
  mesh.userData.noShadow=true
  mesh.geometry.computeBoundingSphere()
  const bounds=mesh.geometry.boundingSphere
  bounds.radius+=travel
  for (const mirror of mesh.children) mirror.geometry.boundingSphere=bounds
  group.add(mesh)
  return mesh
}

function lights(group,paint,rand,from,to,tint) {
  const motes=new Forms(), road=V()
  for (let i=0;i<265;i++) {
    const s=from+(to-from)*rand(), side=i%2 ? 1 : -1
    const x=centre(s,road).x+side*(7.5+rand()**2*29), y=road.y-6+rand()*28
    const phase=rand(), size=.036+.137*rand()**3
    motes.grid(4,2,(u,v)=>{
      const r=v===.5 ? size : .015*size
      motes.point(x+r*cos(tau*u),y+3*size*(v-.5),-s+r*sin(tau*u),phase,v,i%3 ? tint : 0xffde87)
    },true)
  }
  hang(group,motes,paint(`
    float flare=.5+.5*sin(3.31*clock+st.x*51.);
    col=ink*(.72+.89*flare)+.56*smoothstep(.83,.99,flare);
  `,{move:`
    float t=clock*(.6+uv.x*.71)+uv.x*37.;
    P+=vec3(.78*cos(t),1.67*sin(t),.82*cos(t*.61));
  `}),2.1)
}

// Paired shoals roll along the same wave. At rest the inner fish cross
// above the jumping line; they can dive only once they clear the banks.
// One soft, tapered stroke per fish, no second pass for the glow.
function murmuration(group,paint,rand,from,to) {
  const school=new Forms(), road=V()
  for (let i=0;i<12;i++) {
    const middle=lerp(from+7,to-7,(i+rand()*.38)/11.38)
    const beat=rand()*tau, bank=i%3===1
    for (const side of [-1,1]) {
      for (let j=0;j<27;j++) {
        const u=(j+rand())/27, span=sin(u*PI)
        const station=middle+13*(u-.5)+side*.7
        const across=(bank ? 6.6 : .39)+span*(1.7+2.1*rand())+1.13*u
        const x=centre(station,road).x+side*across
        const y=road.y+2.37+1.32*sin(beat+3*u+side*.31)+span*1.42*rand()
        const phase=beat+3.67*u+.48*rand()
        const packed=(Math.round(phase*22)<<16)|(Math.round(128+side*across*10)<<8)|Math.floor(rand()*255)
        school.grid(1,1,(a,b)=>school.point(x,y,-station,2*a-1,2*b-1,packed))
      }
    }
  }
  hang(group,school,paint(`
    vec2 q=st;
    q.y*=1.29-.41*q.x;
    float d=dot(q,q);
    float halo=max(0.,1.-d);
    float core=1.-smoothstep(.01,.31,d);
    col=ink+vec3(.89,.83,.49)*core;
    opacity=halo*(.47*halo+.53*core)*smoothstep(1.4,4.,dist)*(1.-smoothstep(47.,87.,dist));
  `,{translucent:true,move:`
    float lateral=(ink.g*255.-128.)*.1;
    float side=sign(lateral);
    float wave=1.84*clock+ink.r*(255./22.);
    float swim=sin(wave), roll=cos(wave);
    float ahead=feet.z-P.z;
    float split=smoothstep(-11.,-1.,ahead)*(1.-smoothstep(5.,24.,ahead));
    float dodge=1.-smoothstep(1.,11.,abs(P.x-feet.x));
    float spread=abs(lateral)+.64*swim+.37*sin(2.3*wave);
    spread+=split*(max(1.2,6.1-spread)+1.49*dodge+.53*roll);
    P.x+=side*spread-lateral;
    P.y+=.89*roll+.34*sin(2.*wave)+5.6*(1.-smoothstep(3.8,7.3,spread));
    P.z+=.94*sin(wave+.81*side);
    P+=.27*gust(P);
    float tip=side*(.48*roll+.58*split);
    vec2 axis=normalize(vec2(side,tip));
    float size=.131+.122*ink.b;
    P.xy+=size*(1.51*uv.x*axis+.67*uv.y*vec2(-axis.y,axis.x));
    N=vec3(0.,0.,1.);
    float pulse=.5+.5*cos(2.*wave-2.8*ink.b);
    ink=mix(vec3(.13,1.,.72),vec3(.95,.49,.87),smoothstep(.54,.97,ink.b));
    ink*=.71+.65*pulse+.41*split;
  `}),10)
}

// A trough below the road, rising into long diagonal swells at the sides.
// Carry the crest height into the wet coat so the light breaks on the same
// folds as the silhouette. The ends dive under the adjoining reach.
function basin(group,paint,from,to,depth,rise,pigment) {
  const sea=new ReflectedForms(), road=V()
  sea.grid(54,108,(u,v)=>{
    const s=lerp(from-12,to+12,v), t=2*u-1, x=t*(27+43*t*t)
    const bank=smoothstep(Math.abs(x),5,28)
    const end=1-smoothstep(v,0,.112)+smoothstep(v,.89,1)
    const roll=.21*x+.093*s+.91*sin(.16*s-.08*x)
    const swell=.52*sin(roll)+.28*sin(2.2*roll-.17*s)+.2*cos(.64*x+.24*s)
    const h=(1-end)*(1.12*swell+rise*bank*(.43+.57*swell))
    const tint=(Math.round(127*(1+swell))<<16)|(Math.round(255*bank)<<8)|Math.round(255*end)
    sea.point(centre(s,road).x+x,road.y-depth+h-end*16,-s,x,s-from,tint)
  })
  hang(group,sea,paint(`
    vec2 p=stream(vec2(st.x*.91+.28*st.y,st.y*.57+.8*sin(.43*st.x+.19*st.y)),.54);
    float pool=wash(p*vec2(.17,.43)), drag=brush(p*vec2(.68,.37));
    float ripple=grain(p*vec2(.94,4.7))-.5;
    n=relief(P,n,.31*pool+.068*ripple+.029*drag);
    vec3 sky=reflect(-V,n);
    float sheen=smoothstep(-.16,.72,sky.y), rim=fresnel(V,n);
    float ridge=.54*ink.r+.46*pool+.21*drag+.13*ripple;
    ${pigment}
    float flash=varnish(V,n,sun,.22);
    col+=vec3(.91,.87,.72)*(1.26*flash+.21*rim+.14*smoothstep(.76,.91,ridge));
    col=mix(col,hazeColor(),ink.b*.84);
  `,{move:`
    float roll=.45*uv.x+.17*uv.y-clock*1.71;
    P.y+=.47*sin(roll)+.23*cos(1.71*roll+.49*uv.y);
  `}),.71)
}

// Lantern sea. The bell rolls back on itself to expose a luminous medusa
// underneath. A whole family shares one pulse, delayed down each filament.
const bell=[
  [.001,.84],[.31,.811],[.55,.73],[.74,.602],[.89,.409],[.963,.212],
  [1,.063],[.99,-.043],[.915,-.13],[.747,-.155],[.48,-.119],[.001,-.18],
]

function jelly(batch,rand,s,offset,h,r,detail) {
  const road=centre(s,V()), x=road.x+offset, y=road.y+h
  const phase=rand()*tau, arms=detail ? 7 : 5
  const tint=(Math.floor(255*rand())<<16)|(Math.round(r*28)<<8)|Math.floor(255*rand())
  const aspect=.87+.27*sin(phase*2)
  batch.grid((detail ? 6 : 4)*arms,bell.length-1,(u,v,i,j)=>{
    const [radius,lift]=bell[j], a=tau*u+phase
    const edge=smoothstep(v,.14,.62), flute=cos(arms*tau*u+.62*sin(4*v))
    const curl=.69*flute+.24*cos(arms*2*tau*u)+.28*sin(a*3+phase)
    const w=r*radius*(1+edge*(.071*curl+.041*cos(2*a)))
    batch.point(x+w*cos(a),y+r*aspect*(lift-.124*curl*edge)+.092*w*cos(a+phase),
      -s+w*sin(a),arms*u,v,tint)
  })
  for (let k=0;k<arms;k++) {
    const start=k*tau/arms+phase, length=r*(1.54+1.34*rand())
    const turn=.95+1.24*rand(), frill=detail && k%3===0
    // Broad pleated oral arms inside a finer, longer outer fringe.
    batch.grid(frill ? 7 : 4,detail ? 17 : 9,(u,t)=>{
      const a=start+turn*t+.34*sin(7*t+start), spread=r*((frill ? .37 : .71)-.26*t+.127*sin(t*8+start))
      const wave=sin(t*21+start), angle=tau*u, twist=a+4*t+.45*wave
      const thick=r*(.031-.025*t+.02*smoothstep(t,.89,1))
      const wide=frill ? r*(.139+.052*wave)*(1-t*t) : thick
      const dx=wide*cos(angle), dz=thick*sin(angle)
      batch.point(x+spread*cos(a)+dx*cos(twist)-dz*sin(twist),y-length*t*(frill ? .68 : 1),
        -s+spread*sin(a)+dz*cos(twist)+dx*sin(twist),start,-.01-t,tint)
    },true)
  }
}

const breathe=`
  float t=1.84*clock+ink.r*15.;
  float d=max(0.,-uv.y-.01);
  float beat=sin(t-3.1*d);
  P.y+=.89*sin(t*.57)+ink.g*(.48*beat+.19*cos(2.*t-4.*d));
  P.x+=.56*sin(t*.69);
  if (uv.y<0.) {
    float swirl=uv.x+t*1.1-7.2*d;
    P.xz+=ink.g*d*vec2(1.58*sin(swirl)+.79*cos(t-3.*d),1.82*cos(swirl));
    P+=d*(.41+.63*d)*gust(P);
  } else {
    float hem=smoothstep(.06,.61,uv.y);
    P.y+=ink.g*hem*(.53*beat+.17*cos(6.283185*uv.x-t));
  }
`
const phosphor=`
  float beat=.5+.5*sin(1.84*clock+ink.r*15.+min(0.,st.y)*3.1);
  float diffuse=.5+.5*dot(n,sun);
  if (st.y<0.) {
    float current=st.y*16.+clock*5.52+ink.r*45.+.76*sin(st.y*6.+st.x);
    float dash=.5+.5*cos(current);
    float pulse=.21+.42*beat+.24*dash+.26*diffuse;
    col=mix(vec3(.047,.076,.37),vec3(.12,.91,.89),pulse);
    col=mix(col,vec3(.67,.31,.92),.51*smoothstep(.37,.87,sin(3.*st.x))*(1.-beat));
    float streak=smoothstep(.86,.997,dash)*smoothstep(.0,.19,-st.y);
    col+=vec3(.66,.89,.62)*(.83*streak+smoothstep(.9,1.,-st.y));
  } else {
    vec2 q=vec2(st.y*11.-.42*clock,st.x*2.+ink.b*7.);
    float cloud=wash(q*vec2(.61,1.74)), rib=brush(q*vec2(.81,.44));
    float veinPhase=st.x*6.283185+.62*sin(4.*st.y)+.47*(cloud-.5);
    float flute=.5+.5*cos(veinPhase);
    float h=st.y+.044*flute+.072*(cloud-.5)+.025*rib;
    n=relief(P,n,.091*cloud+.084*flute+.027*rib);
    float glow=.22*beat+.27*cloud+.32*flute+.38*diffuse;
    vec3 plum=mix(vec3(.232,.024,.255),vec3(.102,.091,.412),ink.b);
    vec3 rose=mix(vec3(.96,.059,.277),vec3(.987,.246,.662),ink.b);
    col=mix(plum,rose,smoothstep(.12,.86,glow+.27-.41*h));
    col=mix(col,vec3(1.28,.74,.184),1.-smoothstep(.09,.47,h-.087*glow));
    col=mix(col,plum,smoothstep(.51,.78,h));
    col=mix(col,vec3(.041,.76,.86),smoothstep(.73,.98,h));
    float nerve=abs(sin(veinPhase+.55*sin(24.*h)));
    float lace=(line(nerve,.075)+.29*line(nerve,.32))*smoothstep(.21,.43,h);
    col+=vec3(1.,.68,.36)*(.33*lace+line(h-.64,.012)+.38*line(h-.59,.006))*(.38+.7*beat);
    col+=vec3(.19,.69,.68)*smoothstep(.81,.98,h)*(.37+beat);
    col+=vec3(.64,.37,.21)*smoothstep(.77,.92,cloud+.22*flute)*smoothstep(.31,.48,h);
    col+=.112*rib+.25*pow(max(0.,dot(n,normalize(V+sun))),11.);
  }
  float rim=fresnel(V,n), sheen=varnish(V,n,sun,.21);
  col+=vec3(.93,.97,.93)*(1.27*sheen+.62*rim);
  col+=vec3(.19,.36,.47)*smoothstep(.28,.78,reflect(-V,n).y);
`

export function buildLanterns(group,paint,from,to) {
  const rand=randomStream(13421), fleet=new ReflectedForms()
  // Offset is measured from the moving centre line. Low bells let the camera
  // see their crowns; the high pair float right across the runner's path.
  for (const args of [
    [1349,-10,4,3.1],[1357,13,9,5.7],[1369,-14,7,6.1],[1377,10,3,3.3],
    [1389,-11,3,4.2],[1397,15,8,7.4],[1406,0,19,2.8],[1416,-15,11,7.6],
    [1422,11,6,4.3],[1435,-10,3,3.2],[1446,14,8,6.5],[1456,-16,8,8.1],
    [1467,1,20,3.4],[1474,10,3,3.2],[1485,-12,6,4.9],[1497,15,10,7.2],
    [1506,-11,4,4],[1514,10,5,3.6],
  ]) jelly(fleet,rand,...args,true)
  for (let i=0;i<34;i++) {
    const s=lerp(from,to,(i+rand())/34), side=i%2 ? -1 : 1
    jelly(fleet,rand,s,side*(19+rand()*26),rand()*23-4,2.1+rand()*4.5,false)
  }
  hang(group,fleet,paint(phosphor,{move:breathe}),5.7)
  basin(group,paint,from,to,6.6,13,`
    float shaft=.5+.5*cos(.39*st.x+.22*st.y+.89*sin(.41*st.y)+2.4*pool+.61*ripple);
    vec3 indigo=vec3(.028,.061,.253), jade=vec3(.032,.69,.741);
    col=mix(indigo,jade,smoothstep(.14,.86,ridge+.15*sheen));
    col+=vec3(.08,.49,.34)*smoothstep(.53,.81,shaft)*(.24+ridge);
    col+=vec3(.61,.18,.38)*smoothstep(.69,1.,shaft)*smoothstep(.46,.77,pool+.28*ripple);
    float caustic=abs(sin(2.7*p.y+3.6*pool)+cos(.84*p.x+.89*pool));
    col+=vec3(.29,.72,.58)*line(caustic,.084)*smoothstep(.35,.78,ridge);
    col*=.68+.36*smoothstep(2.,11.,abs(st.x));
  `)
  murmuration(group,paint,rand,from,to)
}

// Vermilion breakers. Each stroke is an elliptical section swept from the
// seabed around a hollow barrel. The third control coordinate is thickness.
const breaker=new CatmullRomCurve3([
  V(1.08,-.45,.28),V(.93,.082,.247),V(.807,.54,.191),V(.653,.805,.145),
  V(.41,.964,.122),V(.179,.927,.102),V(.037,.769,.089),V(.022,.574,.071),
  V(.14,.451,.062),V(.277,.471,.05),V(.324,.58,.034),V(.273,.654,.008),
],false,'catmullrom')

function roller(batch,spray,rand,side,s,offset,size,span) {
  const road=V(), point=V(), tangent=V(), phase=rand(), level=centre(s,road).y
  const tint=(Math.floor(255*phase)<<16)|(side>0 ? 0xff00 : 0)
  const rake=phase*tau
  function section(t) {
    breaker.getPoint(t,point)
    breaker.getTangent(t,tangent)
  }
  function put(form,t,a,u,v,colour,r=0,b=0,dy=0) {
    const edge=smoothstep(t,.16,.46), drift=sin(a)
    const sweep=.51*sin(5*a+4*t+rake)+.31*cos(8*a-7*t)+.18*cos(13*a+9*t+rake)
    const cross=cos(a)*point.z*(1+.36*sweep)
    const station=s+span*(drift*(1-.39*t*t)+.34*t+.084*sin(7*t+rake)+.091*edge*sweep)
    const curl=.064*edge*sin(3*a+rake+4*t)
    const x=centre(station,road).x+side*(offset+size*(point.x+cross*tangent.y+curl))
    const y=lerp(road.y,level,.47)+size*(point.y-cross*tangent.x-.31-.164*drift**2
      +edge*(.121*sweep+.087*drift*sin(rake)))
    form.point(x+r*cos(b),y+dy,-station+r*sin(b),u,v,colour)
  }
  // Open the UV seam on the back of the barrel, not down its bright face.
  const cols=offset<20 ? 36 : 24
  batch.grid(cols,33,(u,t,i)=>{
    if (!i) section(t)
    put(batch,t,(u-.5)*tau,t,u,tint)
  })
  // The liquid lip forks into narrow tongues which lift off the curl.
  for (let k=0;k<6;k++) {
    const angle=(k-2.5)*.44+.13*sin(k+rake), start=.27+.17*rand()
    const reach=.18+.17*rand(), lift=.052+.148*rand()
    batch.grid(6,9,(u,v,i)=>{
      const t=start+v*reach
      if (!i) section(t)
      const a=angle+.117*sin(4*v+rake)+(.138-.126*v)*cos(u*tau)
      const height=size*(lift*v*(1.37-v)+(.032-.028*v)*sin(u*tau)-.017)
      put(batch,t,a,t,.5+a/tau,tint|255,0,0,height)
    },true)
  }
  // The spray follows the moving outer lip even at the crest of each arc.
  for (let i=0;i<27;i++) {
    const t=.279+.43*rand(), a=2.48*(rand()-.5)
    section(t)
    const r=size*(.003+.016*rand()**2), seed=rand()
    spray.grid(5,3,(u,v)=>{
      put(spray,t,a,t,seed,tint,r*sin(PI*v),tau*u,(1.25+seed*1.6)*r*cos(PI*v))
    },true)
  }
}

const billow=`
  float side=2.*ink.g-1.;
  float t=2.07*clock+ink.r*19.+.122*position.z;
  float crest=smoothstep(.14,.5,uv.x);
  P.x+=side*crest*(.69*cos(t)+.32*sin(18.*uv.x-t*1.6));
  P.y+=crest*(.82*sin(t)+.29*cos(11.*uv.x-t));
  P.z+=.53*crest*cos(t*.73);
`
const cinnabar=`
  vec2 q=stream(vec2(st.x*58.,st.y*41.+ink.r*17.),.57);
  float hair=brush(q*vec2(.53,.84)), tide=wash(q*vec2(.17,.59));
  float eddy=q.y+.69*sin(.23*q.x+.6*q.y)+.54*tide+.19*hair;
  float fold=.5+.5*cos(eddy*2.34+.21*q.x);
  float strand=grain(vec2(q.x*.36,eddy*6.8));
  float swell=.5+.5*sin(eddy*.61+sin(.27*q.x)+3.*ink.r);
  float lift=smoothstep(.15,.41,st.x)*(1.-smoothstep(.47,.76,st.x));
  n=relief(P,n,.24*tide+.097*fold+.053*strand+.042*hair);
  float facing=dot(n,sun);
  float luster=.24+.28*swell+.43*tide+.21*hair+.12*fold;
  float backwash=smoothstep(.5,.72,st.x)*(1.-smoothstep(.82,.97,st.x));
  float light=.53+.34*facing+.23*n.y+.19*lift-.24*backwash;
  vec3 wine=vec3(.216,.013,.138), pigment=mix(vec3(.796,.034,.158),vec3(1.08,.274,.051),luster);
  col=mix(wine,pigment,smoothstep(.03,.91,light+.31*luster));
  col+=vec3(.17,.063,.119)*(1.-smoothstep(-.56,.45,n.y));
  float froth=.35*tide+.24*strand+.12*hair+.19*fold+.19*swell;
  float lip=ink.b;
  float lace=smoothstep(.69,.84,froth+.094*lift+.23*lip);
  float foam=max(.62*lip,smoothstep(.82,1.,st.x+.24*(tide-.5)+.19*strand));
  vec3 honey=mix(vec3(.971,.319,.052),vec3(1.21,.878,.431),tide);
  col=mix(col,honey,.64*smoothstep(.79,1.03,luster)*(.54+.41*lift));
  col=mix(col,vec3(1.25,.898,.683),max(foam,lace)*(.51+.42*tide));
  col*=.69+.33*light+.23*strand;
  vec3 sky=reflect(-V,n);
  float glint=varnish(V,n,sun,.21), rim=fresnel(V,n);
  col+=vec3(.41,.227,.27)*smoothstep(.28,.94,sky.y)*(.44+.56*fold);
  col+=vec3(.79,.39,.265)*rim+vec3(1.,.92,.71)*(glint+.22*line(froth-.67,.017));
  col+=vec3(.33,.21,.22)*pow(max(0.,dot(n,normalize(V+sun))),11.);
`

export function buildSurf(group,paint,from,to) {
  const rand=randomStream(15207), waves=new ReflectedForms(), foam=new Forms()
  for (const side of [-1,1]) {
    for (const [s,h,span] of [[1533,13,13],[1559,20,17],[1586,23,17],[1612,15,14],
      [1638,19,17],[1661,15,14],[1687,11,12]]) {
      const roll=sin(s*.19+side*1.4)
      roller(waves,foam,rand,side,s+side*(4.6+3.8*roll),10.8+roll,h*(1+.21*roll),span)
    }
    for (const s of [1544,1596,1642,1677]) roller(waves,foam,rand,side,s+side*5,26,28+rand()*9,25)
  }
  basin(group,paint,from,to,6.4,5.8,`
    float shadow=smoothstep(4.,18.,abs(st.x))*(.74+.26*sin(.23*st.y+.24*st.x));
    float light=ridge+.19*sheen-.24*shadow;
    col=mix(vec3(.231,.015,.148),vec3(.986,.192,.089),smoothstep(.08,.69,light));
    col+=vec3(.47,.47,.18)*smoothstep(.53,.86,light);
    float foam=pool+.38*ripple+.11*drag+.22*ink.g;
    col+=vec3(.53,.52,.42)*smoothstep(.78,.94,foam)*smoothstep(.32,.69,ridge);
    col+=vec3(.23,.129,.217)*smoothstep(.23,.92,sky.y);
  `)
  hang(group,waves,paint(cinnabar,{move:billow}),1.7)
  hang(group,foam,paint(`
    vec3 milk=mix(vec3(1.,.66,.21),vec3(1.,.96,.78),st.y);
    col=mix(vec3(.781,.142,.083),milk,.54+.41*dot(n,sun))+.57*fresnel(V,n);
    col+=vec3(1.,.94,.82)*varnish(V,n,sun,.26);
  `,{move:billow+`
    float flight=fract(uv.y+clock*(.61+.51*uv.y));
    float arc=4.*flight*(1.-flight);
    P.y+=arc*(2.75+2.*sin(41.*uv.y));
    P.x-=side*arc*(.67+.39*cos(17.*uv.y));
    P.z+=1.13*arc*sin(51.*uv.y);
  `}),7)
}

// Sonnenwerk. Rings are built flat in the local equatorial plane. Spinning
// before inclination moves the planets along their rails; the slower turn
// after inclination precesses the entire tilted plane, normals included.
const precess=`
  float a=clock*(.34+.56*ink.r)*(ink.b>.5 ? 1. : -1.);
  float b=ink.r*1.1, c=ink.g*6.283185+clock*(ink.b>.5 ? -.19 : .14);
  mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
  mat2 tilt=mat2(cos(b),sin(b),-sin(b),cos(b));
  mat2 node=mat2(cos(c),sin(c),-sin(c),cos(c));
  vec3 p=position;
  p.xy=spin*p.xy; p.yz=tilt*p.yz; p.xy=node*p.xy;
  N.xy=spin*N.xy; N.yz=tilt*N.yz; N.xy=node*N.xy;
  P+=p-position;
`
const enamel=`
  bool planet=st.y>=2.;
  vec2 q=planet ? vec2(12.*st.x,18.*st.y) : vec2(118.*st.y,st.x*1.9);
  float hairs=brush(q), foil=grain(q*vec2(1.8,3.));
  float metal=ink.b;
  float channel;
  if (planet) {
    float storm=wash(q*vec2(.31,1.21));
    float equator=abs(st.y-2.5+.042*(storm-.5)+.027*sin(q.x+q.y));
    channel=band(equator,.056,.111)+line(equator-.153,.009);
    metal=mix(metal,1.-metal,channel);
    hairs+=.38*sin(equator*87.+storm*5.)+.54*(storm-.5);
  } else {
    float notch=abs(fract(72.*st.y)-.5);
    channel=line(st.x,.24)+.57*line(notch,.052);
  }
  n=relief(P,n,.013*hairs+.009*foil+.026*channel);
  float light=.5+.5*dot(n,sun), rim=fresnel(V,n);
  vec3 ray=reflect(-V,n);
  float glint=.5+.5*sin(31.416*st.y+6.1*ink.g-2.8*clock);
  float shine=.47*light+.21*glint+.24*foil+.28*hairs+.18*ray.y;
  vec3 brass=leafGold(q,shine+.29*rim)*vec3(1.,.84,.61);
  vec3 teal=mix(vec3(.033,.075,.215),vec3(.087,.912,.823),shine+.12);
  col=mix(teal,brass,metal)*(.48+.47*light+.21*glint);
  col+=vec3(.87,.45,.154)*metal*(.28*channel+.26*glint);
  col+=vec3(.41,.36,.29)*smoothstep(.21,.81,ray.y);
  col+=vec3(.61,.27,.43)*smoothstep(.65,.92,-ray.y);
  float flash=varnish(V,n,sun,.19)+.54*line(ray.y-.07,.081);
  col+=vec3(1.,.87,.68)*(flash+.63*rim+.23*smoothstep(.89,1.,glint));
`

function armillary(group,material,s,height,rings) {
  const batch=new ReflectedForms()
  for (const [r,tilt,node,brass,size] of rings) {
    const tint=(Math.round(255*tilt/1.1)<<16)|(Math.round(node*255)<<8)|(brass ? 255 : 0)
    const thick=brass ? .314 : .235
    batch.grid(12,96,(u,v)=>{
      const a=tau*v, b=tau*u, boss=.5+.5*cos(6*a+node*tau)
      const section=thick*(1+.24*boss**6-.136*cos(4*b))
      const w=r+section*cos(b)
      batch.point(w*cos(a),w*sin(a),section*1.13*sin(b),cos(b),v,tint)
    },true)
    for (let k=0;k<3;k++) {
      const a=tau*(k/3+node), radius=k ? .47*size : size
      batch.grid(18,12,(u,v)=>{
        const b=tau*u, lat=PI*(v-.5), w=radius*cos(lat)*(1+.067*cos(6*lat))
        batch.point(r*cos(a)+w*cos(b),r*sin(a)+w*sin(b),radius*sin(lat),cos(b),2+v,tint)
      },true)
    }
  }
  const mesh=hang(group,batch,material,0)
  centre(s,mesh.position).y+=height
  // The orbit preserves radius about the pivot, not the AABB centre.
  const bounds=mesh.geometry.boundingSphere
  bounds.radius+=bounds.center.length()
  bounds.center.set(0,0,0)
}

const corona=`
  float radius=st.y;
  vec2 flow=stream(vec2(9.*radius,47.*st.x-.79*clock),.48);
  float flame=wash(flow), silk=brush(flow*vec2(.69,.48));
  float edge=radius+.024*silk+.067*(flame-.5);
  n=relief(P,n,.09*flame+.034*silk);
  vec3 night=mix(vec3(.023,.009,.083),vec3(.253,.054,.331),.46*flame+.41*radius+.27*silk);
  night+=vec3(.38,.13,.164)*pow(max(0.,radius),8.);
  night+=vec3(.37,.35,.51)*(.34*max(0.,n.y)+varnish(V,n,sun,.27)+.42*fresnel(V,n));
  float blaze=1.-smoothstep(1.,1.32,edge);
  vec3 fire=mix(vec3(.838,.112,.179),vec3(1.47,.998,.241),blaze+.47*silk+.31*(flame-.5));
  col=mix(night,fire,smoothstep(.93,.993,edge));
  col+=vec3(.76,.62,.43)*(line(edge-1.,.033)+line(edge-1.17,.008));
`

// Nested folds of solar wind. The near turn dives under the machine and
// fans up at the bends; the far turn lifts behind the moving brass.
function solarWind(group,paint,from,to) {
  const folds=new ReflectedForms(), road=V()
  for (const side of [-1,1]) {
    for (let turn=0;turn<3;turn++) {
      folds.grid(126,15,(u,v)=>{
        const s=lerp(from-11,to+11,u), d=s-from
        const phase=side*1.75+turn*2.3
        const bow=.073*d+phase+.82*sin(.117*d+side)
        const rise=.62*sin(bow)+.29*cos(2.34*bow+phase)+.09*sin(.61*d)
        const crest=turn*8.4-2.4+(8+3*turn)*rise
        const edge=1-smoothstep(u,0,.117)+smoothstep(u,.87,1)
        const sweep=sin(v*6.1+.96*bow)+.58*sin(v*11.1+.38*bow+phase)
        const rim=17+turn*13.6+5.1*cos(bow+v*2.54)+2.43*sweep
        const x=turn ? rim : lerp(0,rim,v)
        const y=lerp(-15.1-3*turn,crest,v)+(1.6*sweep+1.9*cos(1.37*bow+3*v))*v*(1-v)
        const tint=(Math.round(turn*127)<<16)|(Math.round(127*(1+rise))<<8)|Math.round(255*edge)
        folds.point(centre(s,road).x+side*x,road.y+y-24*edge,-s,d,v,tint)
      })
    }
  }
  hang(group,folds,paint(`
    float arc=st.y;
    vec2 q=stream(vec2(st.x*.66,arc*13.+4.*ink.r),.47);
    float cloud=wash(q*vec2(.16,.67)), silk=brush(q*vec2(.61,.57));
    float plume=.5+.5*sin(2.9*q.y+3.*cloud+sin(q.x*.12+q.y));
    float height=arc+.11*(cloud-.5)+.026*silk;
    n=relief(P,n,.29*cloud+.099*plume+.047*silk);
    float light=.31*ink.g+.33*cloud+.19*plume+.24*arc+.19*dot(n,sun)+.21*silk;
    vec3 violet=mix(vec3(.049,.042,.21),vec3(.274,.067,.393),ink.r);
    vec3 purple=mix(vec3(.23,.209,.589),vec3(.853,.21,.453),ink.r+.21);
    col=mix(violet,purple,smoothstep(.06,.84,light));
    vec3 blush=mix(vec3(.409,.51,.956),vec3(1.11,.47,.402),ink.g);
    col=mix(col,blush,.66*smoothstep(.42,.91,height+.15*plume));
    col+=vec3(.59,.311,.182)*smoothstep(.78,1.,height)*(.53+cloud);
    col+=vec3(.84,.736,.43)*(line(height-.949,.013)+.57*line(height-.913,.006));
    col+=vec3(.4,.28,.51)*(.31*fresnel(V,n)+varnish(V,n,sun,.27)+.36*smoothstep(.79,.96,light));
    col=mix(col,hazeColor(),.81*ink.b);
  `,{move:`
    P.y+=uv.y*.89*sin(uv.x*.24+uv.y*5.-clock*.89);
  `}),.9)
}

export function buildOrrery(group,paint,from,to) {
  const rand=randomStream(17003), wheel=paint(enamel,{move:precess})
  const disc=new ReflectedForms(), s=1808, road=centre(s,V()), height=17.1
  solarWind(group,paint,from,to)
  disc.grid(120,21,(u,v)=>{
    const a=tau*u, r=1.19*v+v**7*(.14+.073*cos(7*a)+.061*sin(17*a)+.051*cos(32*a))
    const z=3.6*Math.sqrt(Math.max(0,1-r*r))
    disc.point(road.x+7.1*r*cos(a),road.y+height+7.1*r*sin(a),-s+z,u,r)
  })
  hang(group,disc,paint(corona,{move:`
    float t=uv.x*6.283185;
    P.xy+=vec2(cos(t),sin(t))*smoothstep(1.06,1.4,uv.y)*.48*sin(12.*t-3.1*clock);
  `}),.5)
  // Keep the umbra in the next depth plane, clear of the great wheel's
  // farthest orbit. Only the small solar satellites cross its face.
  armillary(group,wheel,1731,1.5,[[14,.49,.02,true,1.07],[18,.71,.37,false,1.3]])
  armillary(group,wheel,1775,2,[[16,.56,.03,true,1.24],[21,.756,.34,false,1.61],
    [26,.779,.62,true,1.85],[31,.52,.11,false,1.3],[35,.87,.88,true,2.35]])
  armillary(group,wheel,s,height,[[8.93,.78,.18,false,.65]])
  armillary(group,wheel,1846,2,[[14,.53,.51,false,1.28],[18,.79,.06,true,1.6],
    [23,.91,.82,false,1.11]])
  lights(group,paint,rand,from,to,0xffbd4c)
}

// Inkfalls. Adjacent lobes overlap above the hem, then pull apart into
// rounded, fluted points. Each hanging point feeds a succession of tears.
const hem=[
  [.006,0],[.083,.041],[.114,.131],[.105,.244],[.19,.431],[.37,.56],
  [.64,.74],[.86,.94],[.975,1.24],[1,1.63],[1.079,2.16],[1.11,3],[1.15,4.2],
  [1.21,6],[1.24,9],[1.29,13],[1.3,17],
]

function curtain(batch,tears,rand,side,s,offset,h,r,far) {
  const road=centre(s,V()), y=road.y+h, phase=rand(), colour=rand()
  const tint=(Math.floor(255*phase)<<16)|(Math.floor(255*colour)<<8)|(far ? 255 : 0)
  const reach=.54+1.23*colour, roll=phase*tau
  batch.grid(far ? 15 : 25,hem.length-1,(u,v,i,j)=>{
    const [radius,height]=hem[j], a=tau*u
    const pleat=5*a+roll+.34*height+.48*sin(2*a+.53*height)
    const rib=.13*cos(pleat)+.052*sin(2*pleat)+.092*cos(3*a+.58*height)
    const w=r*radius*(1+rib), station=s+w*sin(a)
    const trail=(reach-1)*Math.min(height,1.31)
    const h=r*(height+trail+radius*(.149*sin(3*a+roll)+.091*cos(pleat)))
    const bow=.23*sin(.97*height+roll)-.23*sin(roll)
    const x=centre(station,road).x+side*(offset+w*cos(a)+r*(.112*height+bow))
    batch.point(x,y+h,-station,r*(a-PI),h,tint)
  })
  for (let i=0;i<(far ? 2 : 4);i++) {
    const size=r*(i ? .036+.071*rand() : .133+.073*colour)
    const spread=i ? .38+.35*rand() : 0, station=s+(i ? (rand()-.5)*r : 0)
    const x=centre(station,road).x+side*(offset-spread*r)
    const seed=Math.floor(255*phase)/255+i, pigment=colour+.21*i
    const hue=pigment<.46 ? 0xffad31 : pigment<.99 ? 0xed437d : 0x53d8e9
    const tail=1.34+2.57*rand()
    const origin=y+(i ? reach*r*1.1 : 0)
    tears.grid(i ? 6 : 10,i ? 5 : 8,(u,v)=>{
      const a=tau*u, w=size*sin(PI*v)*(.87+.59*cos(PI*v))
      tears.point(x+w*cos(a),origin+size*(tail*v-1),-station+w*sin(a),seed,v,hue)
    },true)
  }
}

// Use the same travelling bulge on the lip and on the tear while it
// hangs there. Once released the drop keeps its own ballistic motion.
const inkFlow=`
  float t=clock*2.41+phase*31.;
  float wave=t+.42*height;
  float hem=1.-smoothstep(.1,7.,height);
  vec3 flow=vec3(.29*sin(wave),hem*(.71*sin(t)+.29*sin(2.*t)),.18*hem*cos(wave));
  if (hem>0.) flow+=.81*hem*gust(P);
`

const ebony=`
  vec2 q=vec2(st.y+(4.1+2.7*ink.r)*clock,st.x+13.*ink.r);
  q.y+=.34*sin(.23*q.x+ink.r*13.)+.16*cos(.51*q.x+.48*st.x);
  float wet=wash(q*vec2(.099,.84)), drag=brush(q*vec2(.19,.48));
  float h=q.y+.231*(wet-.5)+.076*drag;
  float ridge=.5+.5*sin(3.21*h+.121*q.x+.82*sin(h*1.74));
  float film=grain(vec2(.23*q.x,h*6.1));
  n=relief(P,n,.211*wet+.091*ridge+.057*film+.044*drag);
  vec3 ray=reflect(-V,n);
  float lip=1.-smoothstep(.1,4.6,st.y);
  float face=.33+.32*dot(n,sun)+.26*wet+.26*drag+.24*ridge;
  vec3 night=mix(vec3(.024,.011,.109),vec3(.132,.024,.182),ink.g);
  vec3 stain=mix(vec3(.123,.103,.418),vec3(.478,.068,.326),ink.g);
  col=mix(night,stain,smoothstep(.09,.97,face))+.076*ink.b;
  float gutter=sin(1.24*h+ink.r*21.+.12*q.x+.76*sin(h*.53));
  float streak=line(gutter,.073)+.49*line(gutter-.19,.029);
  float sweep=smoothstep(.32,.86,wet+.24*drag+.21*film);
  vec3 gold=leafGold(q*.48,.23+ridge)+vec3(.27,.137,.036)*sweep;
  vec3 inlay=mix(gold,vec3(1.13,.072,.394),step(.46,ink.g));
  col=mix(col,inlay,streak*(.29+.68*sweep));
  col+=vec3(.194,.046,.247)*(lip+.53*sweep);
  col+=vec3(.147,.243,.53)*smoothstep(.26,.89,ray.y)*(.56+.56*ridge);
  col+=vec3(.263,.119,.093)*smoothstep(.25,.81,-ray.y)*sweep;
  float reflection=line(ray.x+.34*ray.y-.2,.074)*(.41+film);
  float glint=varnish(V,n,sun,.19)+.31*pow(max(0.,dot(n,normalize(V+sun))),11.);
  col=mix(col,inlay,1.-smoothstep(.04,.96,st.y+.19*wet));
  col+=vec3(.97,.81,.69)*glint+vec3(.62,.44,.71)*(.68*reflection+.79*fresnel(V,n));
`

export function buildFalls(group,paint,from,to) {
  const rand=randomStream(18804), curtains=new ReflectedForms(), drops=new Forms()
  for (const side of [-1,1]) {
    for (let s=from+2;s<to-5;s+=10.5) {
      curtain(curtains,drops,rand,side,s,29+6*rand(),-15+12*rand(),6.4+rand()*2,true)
    }
    // Draw back the curtains at the lip, close them around the descent,
    // then open two tall windows over the bends at the bottom.
    for (const [s,span,offset,high] of [[1887,3,13,6],[1912,6,11,2],[1952,4,14,-2],
      [1988,4,12,4],[2021,3,15,1],[2048,3,12,5]]) {
      for (let k=0;k<span;k++) {
        const station=s+5.7*k+side*2.2
        const lift=high+3.7*sin(1.57*k+side*.83)+3*rand()
        curtain(curtains,drops,rand,side,station,offset+rand()*2.8,lift,3.19+rand()*.91,false)
      }
    }
  }
  hang(group,curtains,paint(ebony,{move:`
    float phase=ink.r, height=uv.y;
    ${inkFlow}
    P+=flow;
    P+=N*(.11*hem*sin(2.*wave)*smoothstep(.1,1.1,height));
  `}),2.5)
  hang(group,drops,paint(`
    float lobe=pow(max(0.,dot(n,normalize(sun+V))),13.);
    vec3 sky=reflect(-V,n);
    col=ink*(.57+.37*dot(n,sun)+.18*st.y)+vec3(.093,.029,.154);
    col+=ink*.67*(1.-smoothstep(.07,.43,st.y));
    col+=vec3(.26,.34,.49)*smoothstep(.08,.63,sky.y);
    col+=vec3(.99,.84,.71)*(lobe+.64*fresnel(V,n)+varnish(V,n,sun,.23));
  `,{move:`
    float phase=fract(uv.x), height=0.;
    ${inkFlow}
    float seed=phase+.263*floor(uv.x);
    float fall=fract(seed+clock*(.34+.19*seed));
    float loose=smoothstep(.08,.37,fall);
    float trail=sin(11.*seed+5.*fall);
    P+=flow*(1.-loose);
    P.y+=1.27-38.*fall*fall+uv.y*(.42+2.76*fall);
    P.x+=.28*trail*loose+.54*fall*sin(41.*seed);
    P.z+=fall*.49*cos(27.*seed);
  `}),37)
  basin(group,paint,from,to,10.2,7.7,`
    vec2 cell=vec2((abs(st.x)-11.)*.132,st.y*.176);
    float radius=length(fract(cell+.5)-.5);
    float ring=sin(35.*radius-7.6*clock+.79*ripple+.42*drag);
    float spread=(1.-smoothstep(.26,.49,radius))*smoothstep(6.,10.,abs(st.x));
    float lineLight=smoothstep(.78,1.,ring)*spread;
    vec3 velvet=mix(vec3(.042,.017,.163),vec3(.212,.073,.414),ridge+.24*sheen);
    float column=sin(.61*st.y+.34*st.x+2.7*pool+.76*ripple);
    vec3 glow=mix(vec3(.736,.121,.394),vec3(1.,.543,.17),smoothstep(.11,.92,column));
    col=velvet+glow*smoothstep(.42,.93,abs(column))*(.11+.53*ridge+.19*ripple);
    col+=vec3(.283,.292,.57)*(sheen*.47+lineLight*(.56+ridge));
  `)
}
