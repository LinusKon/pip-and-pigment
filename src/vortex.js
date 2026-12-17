import { Forms, V, randomStream, tau } from './forms.js'
import { ReflectedForms } from './reflection.js'

const cx = 9, cz = -336
const { sin, cos, pow, PI } = Math

// Work on a distorted surface of revolution. The paint leaves it along its
// normal: sideways at the neck and down into the light under the storm roof.
function skin(batch, angle, h, relief, u, v, color) {
  const d = h - 4
  const r = 4.5 + .022*d*d + .000194*d**4
  const slope = .044*d + .000776*d**3
  const fluting = .46*sin(3*angle-.76*h) + .27*cos(5*angle-.91*h) + .16*sin(8*angle-.72*h)
    +.12*sin(13*angle-1.28*h+.6*cos(5*angle-.4*h))
  const shift = (relief + fluting * (1 + .039*r)) / Math.sqrt(1+slope*slope)
  const radius = r + shift + r*.056*cos(2*angle-.34*h)
  const y = h - shift*slope + (.13+.023*r)*sin(angle*2+.17*h)
  batch.point(cx + radius*sin(angle), y, cz + radius*cos(angle), u, v, color)
}

// Geometry and normals turn together about the bent spine. The glowing side
// of the eye stays sunward even as the impasto revolves through it.
function spin(speed) {
  return `
    float turn = clock * ${speed};
    mat2 whirl = mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
    vec2 radial = position.xz - vec2(9.,-336.);
    P.xz += whirl * radial - radial;
    N.xz = whirl * N.xz;
    float h = P.y;
    P.x += 1.8*sin(h*.238-.6) + .075*h;
    P.z += 1.12*sin(h*.236+clock*.39);
    P += gust(P)*(.15+.34*smoothstep(3.,16.,h));
    N.y -= (.4284*cos(h*.238-.6)+.075)*N.x+.26432*cos(h*.236+clock*.39)*N.z;
  `
}

const stormPaint = `
  float h = P.y;
  float cap = smoothstep(9.,24.,h);
  float underside = smoothstep(2.,12.,h);
  // A pair of slipping layers wraps the throat and continues down each
  // leaf. The repeated roll goes to rest before the next one takes over.
  vec2 q = stream(st,.27);
  float ridge=q.y+.19*sin(.47*q.x+.74*clock);
  vec2 vortex=fract(vec2(.092*q.x,ridge*.53)+.5)-.5;
  float curl=max(0.,1.-4.*dot(vortex,vortex));
  float spin=(6.6+1.45*sin(.36*q.x+1.68*clock))*curl*curl;
  vec2 eddy=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*vortex;
  q+=(eddy-vortex)*vec2(10.87,1.887);
  q.y+=.044*grain(q*vec2(.28,2.));
  // A gold front fans out into a pair of finer fingers at its tip.
  float tide=.46*q.y+.074*sin(q.x*.62+.76*clock);
  float fork=smoothstep(.26,.69,fract(tide));
  float rakeX=abs(fract(q.x*.193-.179*clock+.23*tide)-.5);
  float tongueWidth=abs(rakeX-.177*fork);
  float split=1.-smoothstep(.021,.19-.083*fork,tongueWidth);
  float flow=tide-.31*split*smoothstep(.0,.18,fract(tide))*(1.-smoothstep(.71,.99,fract(tide)));
  float washEdge=abs(fract(flow)-.27);
  float enamel=vein(washEdge,.107,max(.001,.59*fwidth(flow)));
  float goldLip=vein(washEdge-.109,.017,max(.001,.59*fwidth(flow)));
  q.y-=.31*enamel;
  float daub = wash(q*vec2(.23,3.1));
  float toothMark = brush(q*vec2(.62,1.76));
  float chips = grain(q*vec2(1.36,18.));
  float drag = .63*daub + .37*chips + toothMark*.59;
  float scrape = smoothstep(.66,.8,drag);
  float groove = 1.-smoothstep(.12,.37,drag);
  float fluting=q.y*3.1+.17*q.x+.46*sin(q.x*.56-clock);
  float rake=sin(fluting*2.7+.41*sin(q.x*.21)+.68*daub);
  float furrow=smoothstep(.36,.95,-rake)*(.23+.77*daub);
  n = relief(P,n,.046*daub+.097*sin(fluting)-.058*furrow+.024*toothMark+.039*enamel);
  float rim = pow(max(0.,1.-dot(n,V)),2.5);
  float light = dot(n,sun)*.5+.5;
  float value = .6+.27*light+.29*daub+.36*toothMark-.29*groove;
  vec3 slurry = ink * vec3(.89,.77,.99) * value;
  slurry=mix(slurry,vec3(.144,.051,.216),.46*furrow+.18*cap);
  slurry += vec3(.18,.044,.12)*scrape + vec3(.113,.049,.145)*rim;
  slurry += vec3(.21,.07,.016)*max(0.,-n.y)*underside;
  // A column of radiance seen between the folds: hot white in the throat,
  // then yellow, tangerine and fluorescent pink as it reflects off the roof.
  float spine = 9.+1.8*sin(h*.238-.6)+.075*h;
  float dx = P.x-spine;
  float side = dx/(4.3+cap*17.);
  float banding = .14*cos(q.y*6.+.14*q.x)+.24*(drag-.5)-.13*furrow;
  float tongue = .72 - abs(side+.48+.27*sin(h*.48+.3))*.69;
  float radiance = tongue + banding + .26*max(0.,-n.x) - cap*.69;
  radiance += .19*(1.-smoothstep(-4.,3.,h)) + .11*surge;
  float rose = smoothstep(.06,.62,radiance);
  float gold = smoothstep(.52,.93,radiance);
  float white = smoothstep(.83,1.14,radiance);
  vec3 incandescent = mix(vec3(1.13,.245,.232),vec3(1.23,.754,.212),gold);
  incandescent = mix(incandescent,vec3(1.25,1.17,.794),white);
  col = mix(slurry,incandescent,rose*(.26+.74*gold));
  vec3 molten=mix(vec3(.922,.067,.364),vec3(1.19,.634,.125),.34+.53*rose+.13*daub);
  col=mix(col,molten,enamel*(.58+.29*curl)*(1.-.62*white));
  col+=vec3(.59,.417,.169)*goldLip*(.39+.61*daub);
  col += vec3(.216,.049,.032)*rose + (.07+.23*rose)*scrape*vec3(1.,.54,.23);
  col += vec3(.127,.066,.134)*smoothstep(34.,67.,abs(dx));
  float streamers=cos(fluting);
  col+=vec3(.253,.046,.075)*smoothstep(.55,.97,streamers)*(.31+.69*daub);
  col+=vec3(.27,.15,.062)*smoothstep(.94,.998,streamers)*smoothstep(.39,.71,daub);
  col+=vec3(.973,.687,.374)*varnish(V,n,sun,.193)*(.37+.79*daub);
  vec3 reflected=reflect(-V,n);
  float bounce=smoothstep(.37,.96,-reflected.y+.21*toothMark);
  col+=vec3(.384,.149,.202)*bounce*(.35+.65*rose);
  col+=vec3(.71,.235,.114)*varnish(V,n,normalize(vec3(-side,-.7,.45)),.23)*underside;
  col+=vec3(.67,.335,.294)*rim*smoothstep(.48,.83,drag)*(.24+.76*gold);
  col = mist(col,dist*(.73+.27*smoothstep(132.,177.,dist)));
`

const leafPaint = `
  vec2 p = vec2(st.x-clock*.82,st.y*2.1);
  float foil = wash(p*vec2(.53,3.3)) + .71*brush(p);
  n=relief(P,n,.025*foil);
  float glint=varnish(V,n,sun,.25)+.44*varnish(V,n,normalize(vec3(-.38,-.57,.61)),.29);
  float embers = smoothstep(.47,.63,foil);
  float hot = 1.-smoothstep(6.,24.,P.y);
  col = mix(ink*vec3(.86,.67,.74),ink+vec3(.19,.27,.2),embers);
  col += vec3(.35,.224,.062)*(glint+hot*.79);
  col += vec3(.28,.39,.52)*smoothstep(.79,.89,foil);
  col = mist(col,dist*(.71+.29*smoothstep(132.,177.,dist)));
`

function storm(add, rnd) {
  const heart = new ReflectedForms(), petals = new ReflectedForms(), wisps = new ReflectedForms(), veins = new ReflectedForms()
  const shadows = [0x532147,0x642558,0x461e46,0x8c3468,0x723159]
  const petalsPink = [0xad285b,0xcd3160,0x961952,0xed4381,0x642453,0xa63073]
  const gold = [0xffb42e,0xffd96a,0xff8848,0xffefa1]
  const pick = palette => palette[Math.floor(rnd()*palette.length)]
  const curl = h => .245*h+.0045*h*h+.205*sin(h*.57)

  heart.grid(56,56,(u,v) => {
    const a = u*tau+PI
    const h = -7.6+v*(32.75+v**9*(.62*sin(7*a)+.59*cos(4*a)+.22*sin(13*a)))
    const billow = .42*sin(a*4+.32*h)+.22*sin(a*9-.17*h)
    skin(heart, a+curl(h), h, billow, h*1.7, a*2.4,
      h<6 ? 0xf75c32 : h<12 ? 0xbb335d : h<19 ? 0x84205c : 0x59264e)
  })
  add(heart,stormPaint,{move:spin(.26)})

  // A loaded brush has a convex belly, two pinched edges and a torn tail.
  // Broad leaves interlock; narrower strands escape from the same wet stroke.
  function leaf(batch, h0, h1, start, turn, breadth, lift, color, steps, sides) {
    const phase = rnd()*tau, tilt = .18+rnd()*.19
    const hook = .28+.22*sin(phase)
    const length = (h1-h0) + turn*(4+Math.max(0,h1-12)*.55)
    const seed = rnd()*106
    batch.grid(sides,steps,(u,t) => {
      const section = u*tau
      const taper = pow(Math.max(0,sin(PI*t)),.65)
      const shoulder = taper*(1.12-.37*t+.12*sin(12*t+phase)+.046*sin(32*t+phase))
      const across = cos(section)*breadth*shoulder
      const upturn = t**5*hook
      const h = h0+(h1-h0)*t + .38*sin(phase+t*7)*taper + upturn*2.4
      const a = start + turn*(t-.47*upturn) + .13*sin(t*7.6+phase) - tilt*across
      const bulge = (sin(section)*(.11+.24*breadth)+.33*breadth*cos(section)**2)*taper
      const crest = lift*(.67+.51*sin(t*PI+.24))+bulge+.08*sin(42*t+3*section)*taper+.51*upturn
      skin(batch,a,h+across,crest,seed+t*length,cos(section),color)
    },true)
  }

  for (let i=0; i<15; i++) {
    const h = -8+i*1.86+rnd()*.78
    const upper = h>11
    const turn = 2.87+rnd()*2.56
    const angle = i*2.4+curl(h)
    const end = Math.min(25.3,h+6.6+rnd()*4.1)
    leaf(petals,h,end,angle,turn,1.43+rnd()*.91,.42,pick(upper?shadows:petalsPink),33,10)
    leaf(wisps,h+.4,end+.29,angle+.28,turn,.53+rnd()*.61,1.21,pick(petalsPink),24,8)
    // A discontinuous edge of liquid leaf, rather than a continuous wire.
    const type = h<11 || rnd()<.4 ? gold : [0xfa4c97,0xd85680,0xb54f84]
    leaf(veins,h+.6,end-.6,angle+.38,turn*.78,.085+rnd()*.23,1.84,pick(type),23,5)
    leaf(veins,h+1.1,end-1.9,angle+.57,turn*.61,.048+rnd()*.076,1.94,pick(type),17,4)
  }
  for (let i=0; i<30; i++) {
    const h = -6+rnd()*26
    const end = Math.min(26.4,h+3.5+rnd()*5.65)
    const outer = i%3===0
    const tint = pick(h>12||outer ? shadows : petalsPink)
    const angle = rnd()*tau, turn = 1.23+rnd()*2.4
    const lift = outer ? 2.7+rnd()*1.56 : .93+rnd()*.73
    leaf(wisps,h,end,angle,turn,.26+rnd()*.94,lift,tint,23,7)
    if (outer) leaf(wisps,h+.64,end+.17,angle-.03,turn+.26,.13,lift+.38,tint,18,5)
  }
  // Small brush ends tear away from the broad canopy. They start in the
  // same fold, so they never orbit as disconnected wires around the neck.
  for (let i=0;i<11;i++) {
    const h=12.6+5.1*rnd(), angle=i*2.4
    const rise=4.2+1.5*rnd(), turn=1.12+.84*rnd()
    leaf(wisps,h,h+rise,angle,turn,.71,1.92,pick(shadows),21,7)
    leaf(wisps,h+.19,h+rise+.32,angle+.12,turn,.21,2.51,pick(petalsPink),16,5)
  }
  add(petals,stormPaint,{move:spin(.29)})
  add(wisps,stormPaint,{move:spin(.33)})
  add(veins,leafPaint,{move:spin(.33)})
}

const poolPaint = `
  vec2 radial = objectP.xz - vec2(9.,-336.);
  float r = length(radial);
  float a = atan(radial.x,radial.y);
  float phase = a - clock*.23;
  float ring = r+.39*sin(3.*phase-.17*r)+.32*sin(5.*phase+.19*r);
  vec2 q = vec2(phase*8.,ring);
  float scratch = brush(q*vec2(.68,1.2));
  float daub = wash(q*vec2(.23,1.83));
  // The toroidal wake moves with the basin. Eight wave crests close
  // exactly around the polar seam, each folding the gilded rings inward.
  vec2 cell=vec2(fract(phase*1.27323954+.5)-.5,(ring-23.)*.088);
  float whirl=max(0.,1.-4.*dot(cell,cell));
  float spin=whirl*whirl*(5.8+1.7*sin(5.*phase+clock*1.6));
  float fold=dot(cell,vec2(sin(spin),cos(spin)-1.));
  float edge = ring + 11.36*fold + .27*scratch + .23*(daub-.5);
  float sweep = .5+.5*cos(.63*edge-3.*phase+.42*daub);
  float shine = smoothstep(.49,.77,daub+.33*scratch);
  float rake=sin(2.7*edge-4.*phase+.82*daub+.39*sin(7.*phase+.62*r));
  n=relief(P,n,.15*rake+.034*scratch+.063*daub);
  float grazing=fresnel(V,n);
  float rim = smoothstep(23.,39.,edge);
  col = mix(vec3(.541,.124,.249),vec3(.996,.374,.229),sweep);
  col = mix(col,vec3(.077,.107,.253),rim);
  col = mix(col,vec3(.168,.185,.405),band(edge,30.1,32.7));
  col = mix(col,vec3(.956,.156,.379),band(edge,20.8,23.7)*(.67+.31*sweep));
  col = mix(col,vec3(.32,.72,.8),band(edge,31.9,32.24));
  col += vec3(.18,.07,.064)*line(edge-24.9,.14);
  col+=.57*paintLight(P,n);
  vec3 gilded = mix(vec3(.73,.29,.133),vec3(1.18,.955,.584),.29+.42*shine+.28*sweep);
  float metal = band(edge,25.7,27.) + band(edge,17.6,18.1)+line(edge-33.,.09);
  col = mix(col,gilded,metal);
  col += (.13*scratch+.21*shine*sweep+.14*grazing)*vec3(1.,.73,.52);
  float glow = 1.-smoothstep(7.,21.,r+2.13*sweep);
  col = mix(col,vec3(1.14,.733,.33)+.42*shine,glow);
  col += vec3(.53,.48,.33)*smoothstep(.9,.99,sweep)*glow;
  col*=.83+.14*smoothstep(-.71,.32,rake)+.066*daub;
  vec3 reflected=reflect(-V,n);
  float fire=smoothstep(.25,.98,dot(reflected,normalize(vec3(-radial.x,9.,-radial.y))));
  col+=vec3(1.,.597,.289)*fire*(.18+.42*shine+.32*glow);
  col+=vec3(1.,.834,.574)*varnish(V,n,sun,.22);
  col *= .63+.37*smoothstep(-13.,-6.,P.y);
`

function basin(add, rnd) {
  const bowl = new Forms(), waves = new ReflectedForms(), lace = new ReflectedForms()
  const rim = [[0,-5.8],[7,-4.2],[10,-5],[13,-6.7],[17,-7.6],[21,-7.4],
    [24,-7.6],[27,-7.2],[30,-7.3],[33,-6.4],[36,-6.65],[37,-7.25],[37.4,-9],[35,-29]]
  bowl.grid(92,rim.length-1,(u,v,i,j) => {
    const a = u*tau, [r,h] = rim[j]
    const noise = .34*sin(3*a+r*.6)+.19*cos(7*a-r*.4)
    const d = r*(1+.013*noise)
    bowl.point(cx+sin(a)*d,h+noise*r/32,cz+cos(a)*d,u,v)
  },true)
  add(bowl,poolPaint)

  // Hooks thrown up where the rising paint rips away from the basin.
  for (let i=0; i<21; i++) {
    const a = i*2.4, start = 8+rnd()*7, turn = .55+rnd()*1.48
    const height = 2.1+rnd()*6.3, weight = .56+rnd()*.95
    const tint = [0xffdfa7,0xe73c63,0xff8132,0x912258,0xffefd5][i%5]
    // Scoop a fan of liquid up the outside of the wave, then roll the
    // narrowing crest back in towards the eye. A ridge follows its rim.
    function hook(batch,edge) {
      batch.grid(edge?4:8,23,(u,t)=>{
        const up=t**2.6, back=t**6
        const theta=a+t*turn-.34*turn*back
        const r=start-1.54*t-1.76*up+.47*sin(t*5)
        const y=-7.55+2.25*sin(t*2.6)+height*up-1.31*back**2
        const thick=weight*pow(Math.max(0,sin(t*PI)),.71)*(1.54-t)
        const w=edge ? .91+.089*cos(u*tau) : cos(u*tau)
        const curl=sin(tau*u)*(edge ? .09 : .37)+.29*w*w
        const roll=1.46*t*t
        const radius=r+thick*(w*sin(roll)+curl*cos(roll))
        const h=y+thick*(w*cos(roll)-curl*sin(roll))
        batch.point(cx+radius*sin(theta),h,cz+radius*cos(theta),w,t,edge?0xffd486:tint)
      },true)
    }
    hook(waves,false)
    hook(lace,true)
  }
  const comb = `
    vec2 flow=stream(vec2(st.y*14.,st.x*2.7),.12);
    float scratch=brush(flow);
    float washout=wash(flow*vec2(.54,3.8));
    float foam=smoothstep(.5,.84,washout+.39*scratch)*smoothstep(-.67,.91,st.x);
    n=relief(P,n,.042*washout+.019*scratch);
    col=mix(vec3(.324,.048,.185),ink,.52+.41*max(0.,n.y)+.38*scratch);
    col+=vec3(.51,.29,.178)*foam+vec3(.36,.18,.11)*fresnel(V,n);
    col+=vec3(1.,.79,.47)*varnish(V,n,sun,.22);
    col+=vec3(.54,.221,.067)*smoothstep(.16,.92,st.x)*(.41+.59*washout);
  `
  add(waves,comb,{move:spin(.38)})
  add(lace,comb,{move:spin(.38)})
}

function updraft(add, rnd) {
  const sparks = new Forms(), glow = new Forms()
  const colors = [0xffee86,0xffac43,0xffeca3,0xff4e76,0x9a3162,0xfffae6]
  for (let i=0; i<340; i++) {
    const birth = rnd(), phase = rnd()*tau
    const radius = .037+.158*rnd()**3, length = radius*(1.5+rnd()*2.6)
    const tint = colors[Math.floor(rnd()*colors.length)]
    sparks.grid(4,2,(u,v) => {
      const size = v===.5 ? radius : 0
      const x = length*(v*2-1)
      sparks.point(cx+x, .45*x+size*cos(u*tau), cz+size*sin(u*tau),birth,phase,tint)
    },true)
  }
  const mesh = add(sparks,`
    col = ink*(.92+.24*max(0.,n.y)) + vec3(.13,.062,.02);
  `,{move:`
    float t = fract(st.x+clock*(.105+.032*sin(5.*st.y)));
    float a = st.y+t*5.1+clock*.22;
    float h = -5.9+25.*t;
    float r = 9.5+3.34*sin(4.*st.y)+.064*(h-4.)*(h-4.);
    mat2 turn = mat2(cos(a),-sin(a),sin(a),cos(a));
    vec3 local = position-vec3(9.,0.,-336.);
    P -= local;
    local.xz = turn*local.xz;
    P += local*(smoothstep(0.,.09,t)*(1.-smoothstep(.77,1.,t)));
    P += vec3(r*sin(a),h,r*cos(a));
    P += .83*gust(P);
    N.xz = turn*N.xz;
  `})
  mesh.geometry.computeBoundingSphere()
  mesh.geometry.boundingSphere.radius = 36

  // Small shells of illuminated vapour behind the airborne chips. These live
  // in the scene and disappear behind the wet blades and the running surface.
  glow.oval([cx-1,4,cz],[8.75,13,8.8],0xffaf62,0,28)
  glow.oval([cx,-4.9,cz],[14.2,4.5,14.2],0xffc578,0,28)
  add(glow,`
    float soft = pow(max(0.,dot(n,V)),2.1);
    float smoke = wash(objectP.xy*.39+vec2(-clock*.21,clock*.1));
    col = ink+vec3(.14,.086,.043);
    opacity = soft*(.064+.124*smoke);
  `,{translucent:true})
}

export function buildVortex(group,paint) {
  const rnd = randomStream(58137)
  function add(forms,shader,options) {
    const mesh = forms.mesh(paint(shader,options))
    mesh.userData.noShadow = true
    group.add(mesh)
    return mesh
  }
  storm((forms,shader,options) => add(forms,shader,{...options,fog:false}),rnd)
  basin(add,rnd)
  updraft(add,rnd)
}
