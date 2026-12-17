import { CatmullRomCurve3 } from 'three'
import { Forms, V, randomStream, tau } from './forms.js'
import { centre, smoothstep, width } from './route.js'
import { receiverLayer, ReflectedForms } from './reflection.js'

const { sin, cos, PI } = Math

// The mirror child shares the vertex buffer and the deformation of its parent.
// Pollen and spatter use plain Forms: too small to resolve in the reflection.
function place(group, batch, material, travel) {
  const mesh = batch.mesh(material)
  mesh.layers.set(receiverLayer)
  if (travel !== undefined) mesh.userData.noShadow = true
  if (travel) {
    mesh.geometry.computeBoundingSphere()
    const bounds = mesh.geometry.boundingSphere
    bounds.radius += travel
    for (const child of mesh.children) child.geometry.boundingSphere = bounds
  }
  group.add(mesh)
}

// The sign of the excursion separates suspended pollen from ballistic gold.
// Entire motes move together, including through the reset below the liquid.
function mote(batch,x,y,s,size,phase,excursion,tint) {
  batch.grid(4,2,(u,v) => {
    const a = tau*(u+.17*phase), r = size*(v===.5 ? 1 : .13)
    batch.point(x+r*cos(a),y+(v-.5)*size*(excursion>0 ? 3.55 : 2.1),-s+r*sin(a),phase,excursion,tint)
  },true)
}

const flecks = `
  float pulse = .5+.5*sin(clock*3.3+31.*st.x);
  col = ink*(.91+.49*pulse)+vec3(.34,.29,.18)*max(0.,dot(n,sun));
  col += vec3(.51,.38,.23)*smoothstep(.83,.99,pulse);
`
const flight = `
  float seed = 37.*st.x;
  if (st.y<0.) {
    float t = seed+clock*(.6+.48*st.x);
    P += vec3(1.08*cos(t)+.39*sin(t*2.),st.y*sin(t*.86),.77*sin(t))+.78*gust(P);
  } else {
    float t = fract(st.x+clock*2.22*inversesqrt(st.y));
    P.y += 4.*st.y*t*(1.-t);
    P.xz += vec2(sin(seed),cos(seed))*t*(1.3+.17*st.y);
  }
`

// Stone cups are turned in sections. The inside catches the pool light, the
// outside breaks into two shelves with a thin seam of foil under each lip.
const profile = [
  [.65,-.44],[.685,.08],[.69,.34],[.735,.38],[.745,.44],[.755,.94],
  [.768,1],[.85,1],[.865,.96],[.875,.76],[.906,.71],[.964,.69],
  [.98,.65],[.98,.55],[.955,.52],[.951,.31],[.979,.22],[1,.19],[.972,.08],[1,-.57],
]

function rim(batch,rand,side,s,offset,rx,rz,base,height,count,heat) {
  const road = V(), phase = rand()*tau
  // A split rim runs down either side of the lane. Small cups turn a full
  // circle away from the lane. Bend the footprint, not just the centre point.
  const span = offset ? PI : Math.acos(7.6/(rx*.65))
  for (let k=0;k<count;k++) {
    const rise = height*(.83+.23*rand()+.1*sin(k*1.64+phase))
    const tint = (Math.round(heat*255)<<16) | (Math.round(174+81*rand())<<8) | Math.round(rand()*255)
    batch.grid(9,profile.length-1,(u,v,i,j) => {
      const [radius,h] = profile[j]
      const end = i===0 || i===9
      const bevel = i===1 || i===8 ? .96 : 1
      const along = Math.max(.011,Math.min(.989,(i-.84)/7.32))
      const a = ((k+along)/count*2-1)*span
      const cut = .016*sin(7*a+phase)+.008*cos(16*a-h*1.7)
      const r = end ? .82 : .82+(radius-.82)*bevel+cut+.013*sin(a*37+h*4+phase)
      const station = s+rz*r*sin(a)
      const x = centre(station,road).x+side*(offset+rx*r*cos(a))
      const lip = .043*sin(5*a+phase)+.019*cos(21*a)+.012*sin(45*a+phase)
      const y = offset && j===profile.length-1 ? -14.6 : base+rise*(end ? .22 : h*bevel+lip)
      batch.point(x,y,-station,a*(rx+rz)*.5,j,tint)
    })
  }
}

const mineral = `
  vec2 q = st;
  q.y += .08*sin(st.x*.69)+.044*sin(1.29*st.x);
  float bristle = brush(q*vec2(.48,1.1));
  float plate = wash(q*vec2(.18,.68));
  float grainCut = grain(st.yx*vec2(.46,2.3));
  float h = q.y+.13*bristle+.11*(plate-.5);
  // Broken column joints run through the softer, horizontal deposits. The
  // rock stays fixed while the gold in the fissures waxes and cools.
  float strata = objectP.y*.84+.43*plate+.15*sin(q.x*1.41)+.084*grainCut;
  float joint = q.x*.41+.07*strata+.12*plate+.043*abs(fract(strata)-.5);
  float crack = vein(fract(joint)-.5,.031,max(.001,fwidth(joint)*.63));
  float ledge = vein(fract(strata)-.5,.074,max(.001,fwidth(strata)*.61));
  n = relief(P,n,.139*plate+.027*sin(q.y*3.+sin(q.x*.32))-.051*crack-.024*ledge);
  float light = smoothstep(-.61,.82,dot(n,sun));
  float shine = varnish(V,n,sun,.22);
  float rim = fresnel(V,n);
  float inner = 1.-smoothstep(5.66,6.29,h);
  float pulse = .5+.5*sin(.81*q.x+plate*3.-clock*.91);
  float molten = ink.r*inner*(.52+.25*grainCut+.28*pulse);
  float face = .27+.39*light+.28*plate+.24*bristle;
  vec3 lapis = mix(vec3(.041,.024,.135),vec3(.105,.346,.59),face*ink.g);
  lapis *= .62+.37*light+.22*ink.b+.12*grainCut;
  lapis = mix(lapis,vec3(.073,.735,.755),band(h,8.82,9.13)*(.57+.36*plate));
  lapis = mix(lapis,vec3(.91,.12,.369),band(h,9.25,9.86)*(.62+.43*bristle));
  lapis *= (1.-.24*crack-.15*ledge)*(.58+.42*smoothstep(14.1,15.3,h)+.42*(1.-smoothstep(13.,14.1,h)));
  float trim = band(h,3.06,3.64)+band(h,5.82,6.08)+band(h,12.78,13.65)+band(h,16.9,17.27);
  vec3 foil = leafGold(q,light*.49+shine+rim);
  col = mix(lapis,foil,trim*smoothstep(.17,.54,plate+.45*grainCut));
  col += vec3(.079,.223,.26)*(rim+.42*line(h-7.71,.17));
  col += .17*bristle+vec3(.87,.69,.47)*shine;
  col *= .68+.32*worldShadow(P,n);
  float ember = smoothstep(.31,.78,plate+.19*grainCut+.14*bristle);
  float seam = crack*(.43+.94*ember)+ledge*ember*.54;
  col += vec3(1.08,.298,.048)*molten*(1.08-.119*h)*(.56+.75*ember);
  col += vec3(1.22,.613,.107)*ink.r*(.44+.56*pulse)*(seam+.24*band(h,15.8,16.9));
  col += vec3(.61,.147,.022)*ink.r*smoothstep(17.,19.,h);
`

const lagoon = `
  vec2 q = st;
  float ring = length(vec2(q.x,.47*(q.y-577.)));
  float bank = abs(st.x);
  float wake = sin(2.24*ring-1.82*clock+.73*sin(q.x*.46));
  q.y += wake*.21+.63*sin(q.x*.37+clock*.42)+.41*cos(q.y*.84-.67*clock);
  q.x += .38*clock;
  float pool = wash(q*vec2(.14,.63));
  float skim = grain(q*vec2(.69,5.4));
  float drag = brush(q*vec2(.32,.72));
  float ripple = .38*pool+.28*skim+.34*grain(q*vec2(.21,2.34))+.23*drag;
  vec3 water = mix(vec3(.026,.157,.384),vec3(.041,.762,.748),smoothstep(.21,.68,pool+.3*drag));
  float shallow = 1.-smoothstep(7.,17.,abs(st.x)+4.*(pool-.5));
  water = mix(water,vec3(.58,.938,.398),shallow*smoothstep(.38,.82,ripple+.18*wake));
  float rose = smoothstep(.45,.79,pool+.39*drag+.21*skim)*(1.-.68*shallow);
  col = mix(water,vec3(.81,.138,.49),rose*.76);
  n = relief(P,n,.053*wake+.18*pool+.037*skim);
  // The lower curls throw a broken reflection into the sheltered shallows.
  float cover = smoothstep(6.,14.,bank+1.6*wake+5.*(pool-.5));
  float glade = smoothstep(510.,536.,st.y)*(1.-smoothstep(610.,667.,st.y));
  col = mix(col,vec3(.095,.04,.225)+vec3(.53,.082,.236)*ripple,cover*(.34+.51*glade));
  col += .17*drag+vec3(.46,.78,.76)*smoothstep(.73,.88,ripple+.17*wake);
  col += vec3(.97,.774,.54)*varnish(V,n,sun,.21);
  col *= .61+.39*worldShadow(P,n);
  col = mix(col,vec3(1.,.67,.794),.55*fresnel(V,n))+paintLight(P,n);
`

const rose = `
  float t = st.y, x = st.x;
  float phase = 5.*ink.g+2.*ink.b;
  // The midrib divides into paired side veins. The smaller forks leave
  // each parent at a shallower angle, tapering into the translucent edge.
  float axis = x+.032*sin(8.*t+phase);
  float wing = abs(axis);
  vec2 q = vec2(19.*t+phase,6.*axis*(.59+.41*t));
  q.y += .19*sin(4.*x+phase+5.*t)+.13*sin(7.*x-6.*t);
  float drag = brush(q*vec2(.46,.86));
  float dye = wash(q*vec2(.27,1.37));
  float silk = grain(q*vec2(.49,8.1));
  float fork = t*12.-wing*(3.54-1.34*wing)+.27*dye+.16*sin(8.*t+phase);
  float rib = vein(fract(fork)-.5,.036,max(.001,.56*fwidth(fork)));
  float capillary = 3.*fork+1.22*wing+.26*silk;
  rib = (rib+.41*vein(fract(capillary)-.5,.061,max(.001,.59*fwidth(capillary))))*
    (1.-smoothstep(.47,.98,wing))*smoothstep(.04,.21,t);
  float mid = 1.-smoothstep(.009,.078-.038*t,wing);
  float pleat = sin(q.y*2.18+q.x*.23+.83*dye);
  float edge = min(1.-abs(x),1.85*(1.-t));
  float thin = 1.-smoothstep(.008,.23,edge+.041*drag);
  float throat = 1.-smoothstep(.13,.49,t+.19*wing+.06*pleat);
  float freckles = smoothstep(.73,.92,grain(q*vec2(2.6,5.8))+.18*drag)*throat;
  n = relief(P,n,.071*dye+.018*rib+.068*mid+.072*pleat-.018*freckles);
  float light = .5+.5*dot(n,sun);
  float sheen = pow(max(0.,dot(n,normalize(sun+V))),12.);
  float blush = .53*light+.29*dye+.16*silk+.23*thin+.14*pleat+.25*drag;
  vec3 velvet = mix(vec3(.179,.015,.126),ink,smoothstep(.11,.75,blush));
  velvet = mix(velvet,vec3(1.18,.55,.692),smoothstep(.69,1.18,blush)*.76);
  velvet = mix(velvet,vec3(1.08,.397,.153),throat*(.29+.39*dye+.23*mid));
  col = velvet*(.5+.55*smoothstep(.0,.49,t))*(.78+.22*smoothstep(-2.8,-.4,P.y));
  col = mix(col,vec3(.29,.008,.137),.85*freckles);
  col += vec3(.22,.12,.096)*(rib+.9*mid)*(.47+.75*dye);
  col += vec3(.36,.151,.098)*thin+vec3(.34,.33,.24)*line(edge,.013);
  col += vec3(.45,.26,.29)*(sheen+.47*fresnel(V,n));
  col += vec3(.98,.73,.57)*varnish(V,n,sun,.154);
`
// Lead the runner by a bend so the opening reads before the petals pass.
const flowering = `
  float ahead = feet.z-P.z;
  float bloom = smoothstep(-24.,-3.,ahead)*(1.-smoothstep(10.,42.,ahead));
`
const unfold = flowering + `
  float t = uv.y;
  float az = ink.b*6.283185;
  vec2 outwards = vec2(cos(az),sin(az));
  ink.b = .235+.58*ink.g+.114*ink.r;
  float phase = .87*clock+position.z*.086+ink.g*4.9;
  float lift = sin(phase)+.32*sin(2.21*phase+uv.x*1.4);
  float flex = smoothstep(.03,.8,t);
  float turn = flex*(.32*bloom-.076+.025*lift);
  float lever = clamp(P.y+3.25,0.,11.);
  vec3 push = gust(P);
  P.xz += outwards*(lever*turn);
  P.y += .34*t*t*lift-turn*(1.8+.29*lever);
  P += flex*.69*push;
  // Rotate the midrib normal with the blade.
  float radial = dot(N.xz,outwards);
  N.xz += outwards*(turn*N.y);
  N.y -= turn*radial;
`

const bow = flowering + `
  // Use the same continuous field on the two pollen sacs and their
  // filament, not the local latitude of each separate oval.
  float flex = smoothstep(-3.22,5.4,P.y);
  vec3 push = gust(P);
  push.x += .76*bloom*clamp((P.x-feet.x)*.22,-1.,1.);
  P += .78*flex*push;
`

// Cross section of a petal, from the buried stem through the cupped blade
// and over the rolled tip. Radius, elevation and angular breadth are coupled.
const curl = new CatmullRomCurve3([
  V(.32,0,.19),V(.42,.16,.38),V(.46,.39,.69),V(.51,.65,.88),V(.61,.86,1),
  V(.75,.99,1.02),V(.91,1,.92),V(1,.914,.77),V(1.025,.801,.55),V(.98,.73,.24),V(.92,.746,.012),
],false,'catmullrom')
// Blue follows the red/green dye mix. Its byte carries the opening axis
// instead, so the whole petal turns together without another attribute.
const pinks = [0xf22b00,0xff5200,0xd21900,0xff4000,0xff6600,0xeb2400]

function blossom(batch,rand,side,s,offset,rx,rz,height,count,layer) {
  const road = V(), section = V(), whole = offset!==0
  const span = whole ? PI : 1.21
  const turn = 2*span/count
  for (let k=0;k<count;k++) {
    const az = (k+.5)*turn-span+.12*turn*(rand()-.5)+layer*.26*turn
    const scale = (.84+.28*rand())*(whole ? 1+.43*sin(az) : 1+.16*cos(az*3+s))
    const angle = Math.atan2(-sin(az)*(whole ? 1 : .34),side*(whole ? cos(az) : 1))
    const tint = pinks[Math.floor(rand()*pinks.length)] | Math.round((1+angle/tau)%1*255)
    const sweep = (.36+.31*rand())*turn, ripple = rand()*tau
    const rows = whole ? 20 : 30
    batch.grid(whole ? 10 : 15,rows,(u,t,i) => {
      if (!i) curl.getPoint(t,section)
      const x = 2*u-1, {x:reach,y:lift,z:breadth} = section
      const theta = az+sweep*(t-.5)+x*breadth*turn*.76
      const margin = x*x*x*x*(.042*sin(27*t+ripple)+.021*cos(43*t-3*x))
      const fold = .056*Math.exp(-58*x*x)+.052*sin(5*x+3*t+ripple)+.021*cos(x*10-6*t)
      // Leave room for the inward-facing petals to open beside the road.
      const r = (reach+breadth*(.095*x-.11*x*x+fold+margin))*(whole ? .83 : 1)
      const station = s+rz*r*sin(theta)
      const lateral = whole ? offset+rx*r*cos(theta) : width(station)+3.45+rx*r*Math.max(0,cos(theta))
      const h = lift+breadth*(.072*x-.21*x*x+.48*fold-margin+.022*sin(13*x+7*t+ripple))
      batch.point(centre(station,road).x+side*lateral,-3.25+height*h*scale,-station,x,t,tint)
    })
  }
}

// Curved filaments lean out of the petal whorls. Keep their anthers paired
// and off-centre; farther around the pool only the tips clear the blades.
function stamens(batch,rand,s,side,offset,height,count) {
  const road = V()
  for (let i=0;i<count;i++) {
    const a = i*2.4+s, reach = 1.2+rand()*2.4, h = height*(.71+.46*rand())
    const size = .18+.17*rand(), lean = reach*cos(a), drift = reach*sin(a)
    const controls = []
    for (let j=0;j<=3;j++) {
      const t = j/3, station = s+drift*t*t
      const x = centre(station,road).x+side*(offset+lean*t*t)
      controls.push([x,-3.22+h*t,-station,size*(.41-.23*t)])
    }
    batch.stroke(controls,0xff8958,{sides:5,steps:7})
    const [x,y,z] = controls[3]
    for (const lobe of [-1,1]) {
      batch.oval([x+lobe*size*.44,y,z],[size*.58,size*1.45,size*.74],
        0xffc449,-.19*lean-lobe*.23,6)
    }
  }
}

const anther = `
  float dust = grain(objectP.xy*22.+objectP.z*11.);
  n = relief(P,n,.012*dust);
  float light = .46+.54*dot(n,sun);
  col = mix(vec3(.53,.088,.168),ink,.31+.64*light+.28*dust);
  col += vec3(.39,.28,.12)*(fresnel(V,n)+smoothstep(.63,.94,dust));
  col += vec3(.99,.93,.72)*varnish(V,n,sun,.21);
`

export function buildBloom(group,paint,from,to) {
  const rand = randomStream(5289), road = V()
  const water = new ReflectedForms(), petals = new ReflectedForms(), banks = new ReflectedForms()
  const pollen = new Forms(), filaments = new Forms(), seeds = randomStream(751)
  water.grid(32,58,(u,v) => {
    const s = from-3+(to-from+6)*v, x = (u-.5)*124
    const depth = 1-smoothstep(s,from-3,from+9)+smoothstep(s,to-13,to+3)
    water.point(centre(s,road).x+x,-2.81-depth*4.7,-s,x,s)
  })
  // A single immense split blossom cups the low crossing. Its spiral of
  // guard petals rises behind the shorter leaves that skim the lagoon.
  for (const side of [-1,1]) {
    rim(banks,rand,side,577,0,50,68,-3.6,11,10,0)
    rim(banks,rand,side,579,0,38,60,-3.3,5,8,0)
    blossom(petals,rand,side,574+side*3,0,23,54,18,8,0)
    blossom(petals,rand,side,575-side*2,0,14,48,12.8,7,1)
    blossom(petals,rand,side,578+side*5,0,8.2,39,7.8,5,0)
    for (let i=0;i<6;i++) {
      stamens(filaments,seeds,536+14*i+side*4,side,10.3+seeds()*2,6.3+seeds()*4,6)
    }
  }
  for (const [side,s,r,h] of [[-1,524,9,12],[1,533,7,11],[-1,610,8,15],[1,627,13,18],
    [-1,643,11,16],[1,660,8,13],[-1,667,5.2,10.5]]) {
    const offset = 7.8+r*1.13
    blossom(petals,rand,side,s,offset,r,r,h,8,0)
    blossom(petals,rand,side,s,offset,r*.64,r*.64,h*.83,6,1)
    stamens(filaments,seeds,s,side,offset,h*1.12,10)
  }
  for (let i=0;i<340;i++) {
    const s = from+rand()*(to-from), side = i%2 ? -1 : 1
    const x = centre(s,road).x+side*(width(s)+4.1+rand()**2*16)
    mote(pollen,x,road.y+.42+rand()*13,s,.028+.117*rand()**2,rand(),-.52-rand()*1.77,i%4 ? 0xffdf85 : 0xffb7d1)
  }
  place(group,water,paint(lagoon),0)
  place(group,banks,paint(mineral))
  place(group,petals,paint(rose,{move:unfold}),4.8)
  place(group,filaments,paint(anther,{move:bow}),1.8)
  place(group,pollen,paint(flecks,{move:flight}),4)
}

const crucible = `
  vec2 p = st;
  float r = length(p);
  float phase = 1.27*r-clock*1.93;
  float twist = 2.37/(1.+.047*r*r)+.22*sin(.63*r-.74*clock);
  vec2 swirl = mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*p;
  float eddy = wash(swirl*vec2(.47,.91)+clock*.23);
  float ripple = sin(phase+2.31*eddy+.38*sin(swirl.y*1.42));
  float scum = brush(vec2(swirl.x,r+.21*ripple));
  float seam = .5+.5*sin(phase*2.57+1.42*eddy+1.36*ripple);
  float fire = .51*eddy+.24*ripple+.39*seam+.52*scum;
  n = relief(P,n,.22*eddy+.065*ripple+.036*seam);
  vec3 coal = mix(vec3(.065,.039,.136),vec3(.516,.131,.125),smoothstep(.21,.93,fire));
  vec3 honey = mix(vec3(.84,.181,.028),vec3(1.43,.924,.17),smoothstep(.04,.77,fire));
  honey += vec3(.59,.58,.47)*smoothstep(.82,1.,seam)*(.51+.6*eddy);
  float split = vein(seam-.5,.094,max(.001,fwidth(seam)*.56));
  coal += vec3(.84,.19,.031)*split*smoothstep(.28,.76,eddy+.36*ripple);
  col = mix(coal,honey,ink.r);
  col += vec3(.57,.43,.27)*smoothstep(.81,.96,fire);
  col += vec3(1.,.93,.62)*varnish(V,n,sun,.18);
  col += ink.r*vec3(.56,.64,.46)*(1.-smoothstep(.28,2.81,r));
`

const molten = `
  vec2 q = vec2(31.*st.x-6.7*clock,st.y*2.1+.29*sin(st.x*14.-clock*2.3));
  float streak = brush(q*vec2(.56,1.1));
  float pigment = wash(q*vec2(.29,1.68));
  float fleck = grain(q*vec2(1.1,11.));
  float pulse = sin(.83*q.x+2.67*q.y+pigment*1.44);
  n = relief(P,n,.065*pigment+.031*pulse);
  float sheen = .56+.39*dot(n,sun)+.53*streak+.22*pulse+.14*fleck;
  float rim = fresnel(V,n);
  float channel = smoothstep(.12,.54,pigment+.31*pulse+.24*streak);
  col = mix(vec3(.607,.092,.044),ink,smoothstep(.06,.96,sheen)*(.52+.48*channel));
  col += vec3(.46,.37,.19)*(.11+.73*pigment+.33*streak);
  col += vec3(.49,.48,.61)*(smoothstep(.78,1.22,sheen)+.42*rim);
  col += vec3(.79,.436,.095)*line(pulse-.81,.052)*channel;
  col += vec3(1.,.92,.81)*varnish(V,n,sun,.16);
`
const jet = `
  float t = uv.x;
  float wave = sin(19.*t-5.7*clock+ink.b*8.);
  float rise = t*(1.-t)*4.;
  P.y += rise*(.76*sin(2.26*clock+position.z*.39)+.22*wave);
  P.x += rise*(.33*sin(1.84*clock+position.y*.71)+.11*wave);
  P.z += .27*rise*cos(2.12*clock+position.x*.57);
`

// A flattened jet follows a parabola. Its transverse frame turns with the
// flight direction, including over the summit where the tangent is level.
function pour(batch,s,side,start,end,base,height,reach,radius,steps,tint) {
  const road = V(), length = end-start, spread = Math.hypot(length,reach)
  const dx = length/spread, ds = reach/spread
  batch.grid(10,steps,(u,t) => {
    const a = u*tau, arch = 4*t*(1-t)
    const pitch = Math.atan2(4*height*(1-2*t),spread)
    const size = radius*(1-.59*t+.11*sin(t*19)+.067*sin(3*a+t*11))
    const cross = size*cos(a), thick = size*.82*sin(a)
    const station = s+t*reach+dx*cross-ds*thick*sin(pitch)
    const x = start+length*t-ds*cross-dx*thick*sin(pitch)
    const y = base+height*arch+thick*cos(pitch)
    batch.point(centre(station,road).x+side*x,y,-station,t,cos(a),tint)
  },true)
}

// Clusters of basalt step down from each well to the lower melt. Reuse
// the cup's shelf coordinates for the broken gold seams on their caps.
const column = [[1.17,0,19],[.87,-1.83,15],[.99,-1.61,13.8],[1,-.31,12.5],[.82,0,7],[0,.19,6]]
function scree(batch,rand,s,side,offset,r,y) {
  const road = V()
  for (let k=0;k<13;k++) {
    const a = PI+1.48*sin(k*2.4), d = r*(.91+.26*rand())
    const radius = .61+rand()*1.52, height = y+rand()*4.2-2.65
    const x = Math.max(6.4+radius,offset+d*cos(a)), station = s+d*sin(a)
    const tint = 0xa2da00+Math.floor(rand()*256)
    batch.grid(7,5,(u,v,i,j) => {
      const turn = u*tau+a, [scale,lip,seam] = column[j]
      const ds = station+sin(turn)*radius*scale
      const across = x+cos(turn)*radius*scale+.41*(1-v)*sin(a)
      const h = j ? height+lip : -14.6
      batch.point(centre(ds,road).x+side*across,h+.27*sin(turn)*scale,-ds,
        station+radius*cos(turn),seam,tint)
    },true)
  }
}

export function buildCaldera(group,paint,from,to) {
  const rand = randomStream(24491), road = V()
  const basalt = new ReflectedForms(), pools = new ReflectedForms(), jets = new ReflectedForms()
  const sparks = new Forms(), chips = randomStream(791)
  pools.grid(24,48,(u,v) => {
    const s = from-3+v*(to-from+6), x = (u-.5)*140
    const dip = 1-smoothstep(s,from,from+14)+smoothstep(s,to-14,to)
    pools.point(centre(s,road).x+x,-6.4-8*dip,-s,x,s-753,0x220000)
  })
  for (const side of [-1,1]) {
    rim(basalt,rand,side,753,0,54,86,-6.6,29,12,.52)
    rim(basalt,rand,side,750,0,39,79,-6.7,18,10,.76)
  }
  // Separate hot wells interrupt the long climb. Opposite wells share a
  // crown of pouring gold high above the apex of the turn.
  for (const [side,s,r,y,h] of [[1,691,9,1,12],[-1,710,10,3,17],[1,726,12,4,14],
    [-1,750,9,4,12],[1,757,9,4,10],[-1,786,12,.6,15],[1,805,10,.4,13],
    [-1,820,8,-.6,9],[1,825,5,-.6,7]]) {
    const offset = 7.5+r*1.05
    rim(basalt,rand,side,s,offset,r,r,y-.54,3.25+r*.19,10,1)
    scree(basalt,chips,s,side,offset,r,y)
    pools.grid(44,7,(u,v) => {
      const a = tau*u, dx = r*.736*v*cos(a), ds = r*.736*v*sin(a)
      pools.point(centre(s+ds,road).x+side*(offset+dx),y+.24*(1-v)**2,-s-ds,dx,ds)
    },true)
    for (let i=0;i<7;i++) {
      const a = i*tau/7+rand()*.34, d = i ? (.28+.31*rand())*r : 1.4
      const lift = i ? h*(.33+.58*rand()) : h
      pour(jets,s,side,offset,offset+d*cos(a),y-.58,lift,d*sin(a),i ? .16+.34*rand() : .94,i ? 21 : 27,i%2 ? 0xffbb21 : 0xffea69)
    }
    const x = centre(s,road).x+side*offset
    for (let i=0;i<106;i++) {
      const a = rand()*tau, d = rand()*1.53, excursion = 1.9+rand()**1.67*h*1.34
      mote(sparks,x+d*cos(a),y-.57,s+d*sin(a),.026+rand()**2*.145,rand(),excursion,i%3 ? 0xffce38 : 0xfff9a2)
    }
  }
  for (const [shift,height,radius,tint] of [[0,25,.78,0xffd337],[.92,27,.31,0xffef87],[-.76,23.8,.23,0xffae18]]) {
    pour(jets,750+shift,1,-16.95,16.95,3.48,height,7,radius,48,tint)
  }
  pour(jets,820,1,-15.9,12.75,-1.12,19,5,.36,40,0xffec83)
  place(group,basalt,paint(mineral))
  place(group,pools,paint(crucible),0)
  place(group,jets,paint(molten,{move:jet}),1.2)
  place(group,sparks,paint(flecks,{move:flight}),26)
}

const satin = `
  float x = st.y;
  vec2 q = vec2(st.x,x*3.1);
  q.y += .089*sin(.55*q.x+x*4.)+.05*sin(1.3*q.x-x*5.);
  float stroke = brush(q*vec2(.58,1.27));
  float drag = wash(q*vec2(.28,2.27));
  float toothMark = grain(q*vec2(1.38,18.));
  float bend = .59*sin(.32*q.x+q.y*1.24)+.29*sin(.94*q.x-.67*q.y);
  float flank = abs(x+.052*bend*(1.-x*x)+.023*stroke);
  float rib = sin(q.y*6.2+bend+1.61*drag);
  // Tangled yarns align in the middle and knot into a double selvedge.
  // Attenuate the fine diagonal weave before it turns to moiré.
  vec2 yarn = vec2(st.x*4.1,q.y*5.2);
  float twill = sin(6.283*(yarn.x+yarn.y))*(1.-smoothstep(.16,.55,fwidth(yarn.x+yarn.y)));
  float cord = line(flank-.877,.039)+.54*line(flank-.747,.023);
  float seam = line(flank-.812,.019);
  n = relief(P,n,.029*rib+.054*drag+.009*twill+.028*cord-.031*seam+.034*sin(q.y*2.6+.19*q.x));
  float light = smoothstep(-.74,.83,dot(n,sun));
  float gloss = pow(max(0.,dot(n,normalize(V+sun))),12.);
  float rim = fresnel(V,n);
  vec3 bounce = reflect(-V,n);
  float gleam = smoothstep(.24,.76,bounce.y)*(.46+.54*drag);
  float lacquer = .22+.59*light+.45*drag+.26*stroke+.093*rib+.057*twill;
  vec3 silk = mix(vec3(.12,.037,.292),ink,clamp(lacquer,0.,1.));
  float tuck = smoothstep(.57,.79,flank+.11*drag);
  silk = mix(silk,mix(vec3(.051,.073,.274),vec3(.248,.146,.493),drag),tuck);
  float pool = .25*x+.14*bend+.076*drag;
  silk = mix(silk,vec3(.97,.409,.718),band(pool,.059,.12)*.47);
  col = silk*(.69+.35*light+.19*stroke+.12*toothMark);
  col += vec3(.24,.23,.35)*(rim+.49*gloss+gleam);
  col += vec3(.23,.36,.29)*smoothstep(.7,.93,rib)*smoothstep(.57,.91,drag+.48*stroke);
  col += vec3(.21,.57,.63)*(line(flank-.733,.024)+.43*line(flank-.551,.01));
  float thread = .5+.5*sin(.63*st.x-3.46*clock+2.6*x+1.71*bend);
  float hem = smoothstep(.816,.853,flank+.047*stroke)+line(flank-.784,.014);
  vec3 foil = leafGold(q,gloss+.73*thread+.21*light)+vec3(.23,.091,.031);
  col = mix(col,foil,clamp(hem,0.,1.));
  col *= 1.-.38*seam;
  col += vec3(.51,.47,.29)*thread*(.75*cord+line(flank-.954,.017));
  col += vec3(.38,.23,.21)*smoothstep(.85,.975,flank)*smoothstep(.28,.79,twill);
  col += vec3(.95,.87,.74)*varnish(V,n,sun,.18);
`
const waft = `
  float a = position.z*.123+position.x*.073-clock*1.13;
  float b = position.y*.31+position.z*.082-clock*1.72;
  P.x += .63*sin(a)+.23*sin(b);
  P.y += .79*cos(a)+.31*sin(b+uv.y);
  P.z += .45*sin(a+b);
  N.z += .077*(N.y*sin(a)-N.x*cos(a));
`

// Wind two flattened strands around a common spine. The first normal faces
// the viewer, then rolls out of plane; half a turn later the strands trade
// depth. Thin profiles and contrasting undersides keep the road unambiguous.
function braid(batch,path,steps,breadth,pitch,twist,colors) {
  const road = V(), p = V(), prev = V(), next = V(), tangent = V(), across = V(), normal = V()
  const sample = (t,out) => {
    path(t,out)
    centre(out.z,road)
    return out.set(road.x+out.x,road.y+out.y,-out.z)
  }
  // A fine free yarn describes the space between ribbons and curls back
  // into the weave as the pair turns edge-on.
  for (let k=0;k<3;k++) {
    const yarn = k===2
    let distance = 0, radius, lateral, depth
    batch.grid(yarn ? 5 : 16,steps,(u,t,i,j) => {
      if (!i) {
        prev.copy(p)
        sample(t,p)
        if (j) distance += prev.distanceTo(p)
        sample(t+.001,next)
        sample(t-.001,prev)
        tangent.subVectors(next,prev).normalize()
        across.set(-tangent.y,tangent.x,0).normalize()
        const winding = t*twist+(yarn ? .91+1.36*sin(11*t+pitch) : k*PI)
        const tail = smoothstep(Math.min(t,1-t),0,.105)
        const fullness = breadth*tail*(.91+.13*sin(t*17+pitch))
        radius = fullness*(yarn ? .069 : k ? .54 : 1)
        lateral = fullness*(yarn ? 1.64 : .97)*cos(winding)
        depth = fullness*(yarn ? 1.38 : .76)*sin(winding)
        across.applyAxisAngle(tangent,.94*sin(.67*t*twist+pitch)+.19*cos(19*t))
        normal.crossVectors(tangent,across)
      }
      const x = cos(tau*u), y = sin(tau*u)
      const roll = radius*(yarn ? y : .145*y+.21*x*x+.066*cos(6*x+12*t)+.052*y*cos(x*14))
      const a = lateral+radius*x, b = depth+roll
      batch.point(p.x+a*across.x+b*normal.x,p.y+a*across.y+b*normal.y,
        p.z+a*across.z+b*normal.z,distance,yarn ? .92+.064*x : x,yarn ? 0xffc66c : colors[k])
    },true)
  }
}

export function buildLoom(group,paint,from,to) {
  const silk = new ReflectedForms()
  // Three great turns rise from beneath the deck. Leave a high window
  // between the first and second loops and reverse the last one on descent.
  const berry = 0xf32981, jade = 0x14d6bc, violet = 0x8856f9, flame = 0xff643e
  for (const [start,end,phase,turns,rx,ry,tint,trim] of [
    [from,1238,-.46,1.19,19,21,berry,jade],
    [1220,1296,.62,1.34,23,19,violet,flame],
    [1277,to,.03,-1.17,19,20,jade,berry],
  ]) {
    braid(silk,(t,p) => {
      const a = tau*(phase+turns*t)
      return p.set((rx+2.1*sin(7*t))*cos(a),1.4+ry*sin(a),start+(end-start)*t)
    },184,2.05,phase,5.4*PI,[tint,trim])
  }
  // Tilted open curls in the gaps between turns. They carry their own
  // counter-strands below the horizon before climbing back into the light.
  for (const [side,s,rx,ry,lift,tint,trim] of [
    [-1,1197,10,14,1,violet,flame],[1,1220,13,18,5,jade,berry],
    [-1,1251,16,19,2,flame,berry],[1,1273,9,12,-1,berry,violet],
    [-1,1295,11,16,4,jade,violet],[1,1320,14,15,3,violet,flame],
  ]) {
    braid(silk,(t,p) => {
      const a = tau*(1.36*t-.34), r = .63+.44*t
      return p.set(side*(11.8+rx*(1+r*cos(a))),lift+ry*r*sin(a)+7.4*(t-.5),s+39*(t-.5)+3.2*cos(a))
    },122,1.86,side*1.7,4.6*PI,[tint,trim])
  }
  // Low half twists surface out of the cloud deck in the open intervals
  // between great turns. Each vignettes just one side of the crossing.
  for (const [side,s,tint,trim] of [[1,1191,flame,jade],[-1,1233,berry,violet],
    [1,1259,jade,violet],[-1,1280,violet,berry],[1,1307,berry,jade],[-1,1325,jade,flame]]) {
    braid(silk,(t,p) => p.set(side*(9.8+7.6*t+1.85*sin(t*tau)),
      -9+15.4*sin(PI*t)+2.72*sin(2.5*PI*t+side),s+32*(t-.5)),
      52,1.07,side,2.6*PI,[tint,trim])
  }
  // Draw the final pair across the descending sightline, above the lane
  // rather than parallel to the road as the mountain ridges come into view.
  braid(silk,(t,p) => p.set(32-59*t,13.8+17*(t-.58)**2+1.1*sin(t*tau),to-16+17*t),
    94,1.38,.28,4.2*PI,[berry,flame])
  place(group,silk,paint(satin,{move:waft}),1.6)
}
