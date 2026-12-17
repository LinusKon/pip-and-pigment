import { CatmullRomCurve3 } from 'three'
import { Forms, V, randomStream, tau } from './forms.js'
import { ReflectedForms } from './reflection.js'

const sea = -3.55
// [centre x, station, radii, crown height]. The same outlines cut the surf,
// the turquoise shallows, and the stepped, foil-edged shelves above them.
const shelves = [
  [24,383,10,8,.4], [-21,391,13,8,.6], [20,406,11.5,12,.35],
  [-35,421,21,15,1.2], [-19,436,9,8,.5], [46,431,20,14,1.4],
  [-11,449,9,8,1.1], [23,450,10,9,1.2], [-31,469,17,13,.8],
  [29,474,14,10,.4], [-38,495,21,12,1.5], [14,501,11,8,.7],
  [15.6,432,7.1,6.7,.54],
]

function add(group, forms, material, casts = true) {
  const mesh = forms.mesh(material)
  if (!casts) mesh.userData.noShadow = true
  group.add(mesh)
}

const waterPaint = `
  vec2 p = st;
  vec2 drift = vec2(.43,-.17)*clock;
  float swell = grain(p*vec2(.048,.094)+drift*.06);
  p.y += .76*sin(p.x*.18+swell)+.38*sin(p.y*.42+clock*.29)+1.4*swell;
  float cut = grain(p*vec2(.13,1.7)+drift*.39);
  float body = grain(p*vec2(.069,.35)+drift*.16);
  float bristle = brush((p+drift)*vec2(.38,.22));
  float reef = ink.r + .35*(swell-.5) + .18*(cut-.5);
  float wave = .4*swell+.6*body+.22*bristle;
  float surgeLine=sin(.37*p.x+.58*p.y+clock*.77+swell*2.8);
  float chop=grain((p+drift)*vec2(.33,3.7));
  vec3 waterNormal = relief(P,n,.26*body+.068*cut+.17*surgeLine+.031*chop);
  vec3 blue = mix(vec3(.065,.124,.333),vec3(.121,.354,.613),smoothstep(.22,.65,wave));
  blue = mix(blue,vec3(.069,.564,.693),smoothstep(.535,.6,wave));
  vec3 lagoon = mix(vec3(.04,.531,.639),vec3(.31,.91,.872),smoothstep(.33,.69,wave));
  col = mix(blue,lagoon,smoothstep(.09,.89,reef));
  col += bristle*vec3(.18,.24,.26) + .075*(cut-.5);
  float light = worldShadow(P,n);
  col = mix(col*vec3(.55,.52,.76)+vec3(.012,.018,.096),col,light);
  // Low, broken horizontal mirror strokes, widening towards the sun.
  float glancing = 1.-clamp(dot(V,waterNormal),0.,1.);
  float path = abs(V.x-.36*V.z + .14*(swell-.5)+.16*(cut-.5));
  float sunway = (1.-smoothstep(.005,.26,path))*glancing*light;
  float shard = grain(p*vec2(.48,6.8)+drift);
  float glint = smoothstep(.65,.82,.62*shard+.38*cut+.21*bristle);
  col += vec3(1.,.74,.41)*sunway*(.17+1.56*glint+.34*smoothstep(.62,.71,cut));
  col += vec3(.59,.79,.82)*glint*(.19+.45*reef)*light;
  vec3 skyward=reflect(-V,waterNormal);
  float crest=smoothstep(.48,.93,surgeLine)*smoothstep(.32,.74,cut+.31*bristle);
  col+=vec3(.16,.38,.36)*crest*(.28+.63*reef)*light;
  col+=vec3(.23,.246,.29)*smoothstep(.39,.91,skyward.y+.19*chop)*(.41+.59*light);
  col += vec3(1.,.876,.667)*varnish(V,waterNormal,sun,.126)*light;
  col = mix(col,vec3(.66,.846,.916),.52*pow(glancing,12.));
  // Pink reflections precede the first petals at the mouth of the lagoon.
  float fog = smoothstep(496.,525.,st.y + 13.*(swell-.5) + 7.*(body-.5));
  vec3 haze = mix(vec3(.206,.39,.673),vec3(.986,.567,.733),smoothstep(.18,.72,body+.18*bristle));
  col = mix(col,haze,fog);
`

function ocean(group, paint, rand) {
  const water = new ReflectedForms(), breakers = new ReflectedForms()
  // Keep the vertices close together near the banks. The deep ends of the
  // sheet dip under the preceding gorge and the lagoon.
  water.grid(48,66,(u,v) => {
    const q = u*2-1
    const x = q*53 + 143*q**7
    const s = 343 + v*193 + 91*v**16
    const y = sea - .018*Math.max(0,373-s)**2 - .008*Math.max(0,s-510)**2
    let shore = 0
    for (const [cx,cs,rx,rz] of shelves) {
      const d = ((x-cx)/rx)**2 + ((s-cs)/rz)**2
      shore = Math.max(shore,1.42-.43*d)
    }
    water.point(x,y,-s,x,s,Math.round(255*Math.min(1,shore)) << 16)
  })
  add(group,water,paint(waterPaint),false)

  for (let i=0; i<152; i++) {
    const x = (rand()-.5)*108, s = 375+rand()*134, len = .8+rand()**2*8
    const yaw = rand()*.85-.425, size = .054+rand()*.18
    breakers.grid(6,1,(u,v) => {
      const dx = len*(u-.5), arch = Math.sin(u*Math.PI)
      breakers.point(x+dx,sea+.043+v*.087*arch,-s+yaw*dx+size*arch*(v+1),u,v)
    })
  }
  add(group,breakers,paint(`
    float fleck = grain(vec2(st.x*13.+clock*.2,objectP.z));
    float flicker = .5+.5*sin(clock*1.7+objectP.z*4.+st.x*2.);
    col = vec3(.82,.978,1.);
    opacity = (.22+.73*flicker)*smoothstep(.27,.6,fleck)*sin(st.x*3.14159);
  `,{ translucent:true, move:`P.x += .39*sin(clock*.8+position.z);` }),false)
}

// Gold leaf sits proud of a dark bole. Broad highlights turn to individual
// torn flakes on the shadow side, instead of tinting the whole wall yellow.
const leaf = `
  float blade = brush(uv*vec2(.48,.78));
  float scuff = grain(uv*vec2(1.65,4.2));
  float leafNoise = grain(uv*vec2(5.4,17.));
  float facing = max(0.,dot(n,normalize(V+sun)));
  float edge = pow(max(0.,1.-dot(n,V)),3.);
  float light = smoothstep(-.53,.77,dot(n,sun));
  float glint = pow(facing,9.)+.39*edge+.23*(scuff-.5)+.27*blade;
  vec3 gold = mix(vec3(.391,.178,.137),vec3(1.,.666,.229),clamp(.1+.68*light+glint,0.,1.));
  gold += vec3(.48,.57,.65)*smoothstep(.41,.95,glint+.24*leafNoise);
  gold += .21*(leafNoise-.5)+.25*blade;
  float intact = smoothstep(.18,.33,scuff+.43*leafNoise+.24*blade);
`

const shelfPaint = `
  vec2 uv = stream(vec2(st.x,st.y*6.),.23);
  ${leaf}
  float h = uv.y/6.+.014*(scuff-.5)+.012*blade;
  float splitRock=grain(vec2(st.x*1.45+.13*sin(8.*st.y),st.y*1.68));
  float terrace=sin(st.y*32.+.32*sin(st.x*.78));
  n=relief(P,n,.082*splitRock+.044*terrace+.027*blade);
  float split = grain(vec2(uv.x*.73,2.));
  vec3 cliff = mix(vec3(.32,.163,.188),vec3(.91,.56,.321),.42+.52*split);
  cliff = mix(cliff,vec3(.12,.194,.34),smoothstep(.38,.41,h));
  cliff = mix(cliff,vec3(.92,.108,.333),band(h,.54,.625));
  cliff = mix(cliff,vec3(.032,.704,.731),band(h,.65,.92));
  cliff = mix(cliff,mix(vec3(.163,.266,.17),vec3(.728,.721,.27),scuff),smoothstep(.97,1.01,h));
  cliff += .21*blade+.11*(leafNoise-.5);
  col = cliff*(.59+.47*light)+edge*.1;
  float foil = band(h,.386,.46)+band(h,.91,.974)+line(h-.648,.009);
  col = mix(col,gold,clamp(foil*intact,0.,1.));
  float lit=worldShadow(P,n);
  float soaked=1.-smoothstep(-3.55,-2.41,P.y+.42*splitRock);
  col*=.76+.21*splitRock+.09*terrace;
  col*=(.58+.42*lit);
  col+=vec3(.073,.185,.24)*soaked;
  col+=vec3(.92,.722,.455)*varnish(V,n,sun,.24)*lit;
  col+=vec3(.41,.58,.78)*varnish(V,n,normalize(vec3(.26,-.37,.89)),.24)*soaked;
`

function islands(group, paint, rand) {
  const land = new ReflectedForms(), surf = new ReflectedForms(), rubble = new ReflectedForms()
  const ledges = [[1.025,-.21],[1,0],[.97,.33],[.977,.4],[.962,.45],[.925,.48],
    [.922,.59],[.908,.63],[.916,.68],[.895,.9],[.889,.97],[.867,1],[.73,1.03],[0,1.2]]
  for (const [cx,s,rx,rz,top] of shelves) {
    const phase = rand()*tau, perimeter = Math.PI*(rx+rz)
    const contour = a => 1+.053*Math.sin(3*a+phase)+.038*Math.cos(5*a-2*phase)+.021*Math.sin(9*a)
      +.021*Math.cos(13*a+phase)-.021*Math.max(0,Math.sin(7*a-phase))**4
    const cols = rx>15 ? 52 : 38
    land.grid(cols,ledges.length-1,(u,v,i,j) => {
      const a = u*tau, [r,h] = ledges[j]
      const radius = r*(contour(a)+.012*Math.sin(a*16+h*13)+.017*Math.cos(a*12+h*3.4))
      const y = sea + h*(top-sea) + .25*r*Math.sin(4*a+phase)+.1*r*Math.sin(a*9+h)
      land.point(cx+rx*radius*Math.cos(a),y,-s+rz*radius*Math.sin(a),u*perimeter,h)
    })
    surf.grid(cols,6,(u,v) => {
      const a = u*tau, radius = contour(a)-.052 + v*(.217+.076*Math.cos(6*a+phase))
      const crest=.19*Math.sin(Math.PI*v)*(.71+.45*Math.sin(9*a+phase))
      surf.point(cx+rx*radius*Math.cos(a),sea+.17-.13*v+crest,-s+rz*radius*Math.sin(a),u*perimeter,v)
    })
    for (let i=0; i<8; i++) {
      const a = rand()*tau, r = contour(a)+.02+rand()*.24, size = .28+rand()**3*1.14
      const x=cx+rx*r*Math.cos(a), z=-s+rz*r*Math.sin(a)
      for (let k=0;k<3;k++) {
        const scale=size/(1+k), dx=x+1.27*size*Math.sin(k*3.9), dz=z+size*k*.7
        rubble.grid(6,3,(u,v)=>{
          const b=tau*u+phase+k
          const w=scale*(1-v)*(.97+v)*(.98+.19*Math.sin(b*3+k))
          rubble.point(dx+w*Math.sin(b)+.41*scale*v,sea+scale*(v*1.26-.34)+.21*w*Math.sin(b+phase),
            dz+w*Math.cos(b),u,v,(i+k)%3 ? 0x50405b : 0x976454)
        },true)
      }
      surf.grid(8,3,(u,v)=>{
        const a=(u-.5)*3.67, w=size*(.89+.88*v)
        const y=.36*size*Math.sin(u*Math.PI)*(1-v)**2
        surf.point(x+w*Math.sin(a),sea+.08+y,z+w*Math.cos(a),u*size*4,v)
      })
    }
  }
  add(group,land,paint(shelfPaint))
  add(group,surf,paint(`
    float ripple = grain(vec2(st.x*.63,st.y*5.+clock*.45));
    float d = st.y+.27*(ripple-.5)+.066*sin(st.x*2.1+clock*1.6);
    float lace = grain(vec2(st.x*2.4,st.y*12.-clock*.78));
    float fingers=grain(vec2(st.x*4.75,st.y*1.6+clock*.75));
    d+=.098*(fingers-.5);
    float foam = 1.-smoothstep(.21,.42,d)+band(d,.5,.615)+band(d,.79,.836);
    foam+=.46*smoothstep(.51,.82,lace+.21*fingers);
    col = mix(vec3(.24,.923,.864),vec3(1.,.995,.926),smoothstep(.26,.66,foam+.34*lace));
    opacity = clamp(.46+foam*.7+.31*(lace-.5),0.,1.)*(1.-smoothstep(.63,1.,st.y));
  `,{translucent:true,move:`
    P.y+=.068*sin(uv.x*1.4+clock*1.98)*(1.-uv.y);
  `}),false)
  add(group,rubble,paint(`
    n=relief(P,n,.044*wash(objectP.xy*3.4));
    col = ink*(.55+.59*max(0.,dot(n,sun)))+.077*brush(objectP.xy);
    col+=vec3(.55,.78,.89)*varnish(V,n,sun,.23);
    col += vec3(.42,.26,.13)*smoothstep(.55,.88,n.y);
    col += vec3(.16,.34,.43)*(1.-smoothstep(-3.56,-3.25,P.y));
  `))
}

const foldPaint = `
  vec2 uv = stream(vec2(st.x,st.y*16.),.61);
  ${leaf}
  float h = uv.y/16.+.008*blade+.004*(scuff-.5)+.005*grain(uv*.59);
  vec3 stripe = mix(vec3(.148,.174,.372),vec3(.055,.317,.461),ink.r);
  stripe = mix(stripe,vec3(.131,.628,.674),band(h,.08,.265));
  stripe = mix(stripe,vec3(.61,.126,.317),band(h,.276,.321));
  stripe = mix(stripe,vec3(.079,.144,.274),band(h,.343,.51));
  stripe = mix(stripe,vec3(.035,.52,.566),band(h,.517,.706));
  stripe = mix(stripe,vec3(.927,.176,.406),band(h,.735,.798));
  stripe = mix(stripe,vec3(.071,.17,.291),band(h,.822,.88));
  stripe = mix(stripe,vec3(.13,.42,.554),band(h,.908,1.2));
  stripe += vec3(.18,.38,.39)*(line(h-.642,.008)+line(h-.229,.014)+line(h-.93,.004));
  stripe += .18*blade+.14*(grain(uv*vec2(.21,2.1))-.5);
  float foil = band(h,.393,.481)+band(h,.708,.722)+band(h,.798,.824)+band(h,.945,.981);
  col = stripe*(.55+.57*light)+vec3(.048,.075,.14)*edge;
  col = mix(col,gold,clamp(foil*intact,0.,1.));
  float rib=sin(uv.y*3.1+scuff*.62);
  n=relief(P,n,.076*rib+.023*blade+.034*scuff);
  col*=.86+.145*scuff+.09*rib;
  col+=vec3(.81,.725,.573)*varnish(V,n,sun,.21);
  col+=vec3(.14,.214,.32)*smoothstep(.38,.91,reflect(-V,n).y);
  col *= (.76+.24*worldShadow(P,n))*(.72+.28*smoothstep(-2.,3.,P.y));
`

function folds(group, paint) {
  const hills = new ReflectedForms(), horizon = new ReflectedForms()
  // Every section has a windward and a lee slope. Pigment follows the folded
  // surface rather than horizontal lines through a height field.
  function crest(batch, cx, s, rx, rz, peaks, phase, cols=46, rows=18) {
    batch.grid(cols,rows,(u,v) => {
      const a = v*Math.PI, rise = Math.sin(a), q = 2*u-1
      const x = cx + q*rx, taper = Math.sqrt(1-q*q)
      let height = 7.2+1.3*Math.sin(9*u+phase)
      for (const [offset,span,h] of peaks) height += h*Math.exp(-(((x-cx-offset)/span)**2))
      const layer = rise+.043*Math.sin(u*14+2*rise+phase)+.027*Math.cos(u*23-5*rise)
      const lip = .29*Math.sin(42*layer)+.18*Math.sin(17*layer)+.27*Math.sin(u*46+phase+layer*8)
      const z = -s + taper*(rz*Math.cos(a)+1.4*Math.sin(u*10+phase)+lip)
      const y = -4.6 + rise*taper*(height+lip)
      batch.point(x,y,z,x,layer,phase>2 ? 0xff0000 : 0x330000)
    })
  }
  crest(hills,-36,422,24,10,[[-14,7,7],[1,6.1,21],[11,3,10],[19,2.1,6]],.6,86,30)
  crest(hills,-19,437,8,5,[[.7,3.3,8],[4,1.6,4]],3,34)
  crest(hills,46,432,27,11,[[-12,10,5],[5,15,11],[17,6,5]],3.7)
  crest(hills,-32,471,19,10,[[-6,10,4],[9,5,8]],1.1)
  crest(hills,35,478,22,9,[[-9,9,6],[6,5,11],[13,3,7]],4.3)
  crest(horizon,-82,447,39,16,[[1,18,15],[24,5,14]],2.1)
  crest(horizon,85,468,41,17,[[-19,7,17],[0,14,19],[16,8,10]],1.4)
  crest(horizon,-48,500,35,11,[[-13,7,17],[3,8,11],[14,5,16],[22,5,7]],3.2,58)
  crest(horizon,56,505,40,12,[[-18,5,8],[-6,8,20],[7,13,13]],.8)
  const material = paint(foldPaint)
  add(group,hills,material)
  add(group,horizon,material)
}

// The gate is a masonry arch, not a torus. Sweep a bevelled rectangular
// section, then fold the last two rows inwards to close each fracture face.
const coralPaint = `
  vec2 uv = stream(st,.19);
  ${leaf}
  float r = length(objectP.xy-vec2(5.,7.3));
  float peel = grain(uv*vec2(.63,.47));
  float chisel = brush(uv.yx*vec2(.41,.26));
  float chips = grain(uv*vec2(2.2,2.7))+.21*blade+.14*chisel;
  float pores=wash(objectP.xy*1.53+objectP.z*.34);
  float crack=smoothstep(.55,.8,peel+.24*chisel)*smoothstep(.51,.74,pores);
  n=relief(P,n,.044*pores+.024*chisel-.093*crack+.028*peel);
  float warm = smoothstep(-.24,.72,-n.x*.53+n.y*.84-.22*n.z);
  vec3 coral = mix(vec3(.546,.112,.176),vec3(1.,.381,.241),warm);
  coral += vec3(.145,.072,.022)*smoothstep(2.,23.,P.y);
  coral *= ink;
  coral += .087*(peel-.5)+.12*blade+.132*chisel;
  float worn = smoothstep(.71,.85,chips)*smoothstep(.45,.68,peel);
  coral = mix(coral,vec3(.373,.18,.246),worn*.55);
  float margin = 1.-smoothstep(.08,.36,min(abs(r-13.6),abs(r-17.7))+.19*blade);
  float resin = r-14.34+.24*sin(.71*uv.x)+.29*sin(.29*uv.x+1.6*blade);
  coral += vec3(.361,.188,.075)*line(resin,.114);
  coral += vec3(.27,.14,.029)*line(resin-.22,.054);
  col = coral + vec3(.22,.149,.128)*edge + vec3(.36,.24,.16)*pow(facing,14.);
  col = mix(col,gold,margin*intact*smoothstep(.49,.74,chips));
  col += vec3(.17,.076,.044)*margin;
  col=mix(col,vec3(.267,.078,.147),crack*.28);
  col+=vec3(.86,.547,.293)*varnish(V,n,sun,.32);
  col+=vec3(.27,.307,.418)*varnish(V,n,normalize(vec3(.45,-.22,.84)),.26);
  col *= (.54+.46*worldShadow(P,n))*(.55+.45*smoothstep(-1.,8.,P.y));
`

function gate(group, paint, rand) {
  const arch = new ReflectedForms(), spalls = new Forms()
  const profile = [[13.6,1.55],[13.69,1.76],[13.97,1.89],[14.19,1.91],[16.93,1.91],
    [17.41,1.86],[17.65,1.63],[17.7,1.34],[17.7,-1.44],[17.44,-1.86],[17,-1.91],
    [14,-1.91],[13.69,-1.68],[13.6,-1.36],[13.6,1.55]]
  function stone(start,end,offset,depth,tint) {
    const count = 5+Math.ceil((end-start)*.34), skew = rand()-.5
    arch.grid(profile.length-1,count,(u,v,i,j) => {
      const [radius,z] = profile[i], k = Math.min(j,count-j)
      const bevel = k===0 ? 0 : k===1 ? .87 : k===2 ? .985 : 1
      const along = Math.max(0,Math.min(1,(j-2.28)/(count-4.56)))
      const a = (start+(end-start)*along)*tau/360
      const corner = i%(profile.length-1)
      const hack = .083*Math.sin(a*43+corner*3)+.05*Math.cos(a*69+corner)
      const r = 15.65+offset + (radius-15.65+hack)*bevel
      const cut = k<3 ? (j<count/2 ? 1 : -1)*(.008*k+.009*hack*bevel) : 0
      const theta = a+cut+.011*skew*bevel*(radius-15.65)
      const d = z*bevel+.11*Math.cos(a*11)+bevel*hack
      arch.point(5+r*Math.cos(theta),7.3+r*Math.sin(theta),-449-depth+d,theta*15.65,16*u,tint)
    })
  }
  stone(-45,-7,0,0,0xf8ebf7)
  stone(-6.7,17,0,.13,0xf3dcf9)
  stone(17.4,40.4,.08,-.04,0xeac9e0)
  stone(46.5,66,-.12,.12,0xf2dfdb)
  stone(66.3,89.6,0,0,0xf5dada)
  stone(90.2,121,.08,-.12,0xfff9f0)
  stone(121.2,141.1,0,0,0xfff7ef)
  stone(141.7,166,.06,.07,0xffe9e1)
  stone(166.4,188,0,-.05,0xffede6)
  stone(188.2,226,0,0,0xf1e2f9)
  stone(-26,30,3.38,4.8,0xffdb9b)
  for (let i=0; i<19; i++) {
    const a = (.114+rand()*.015)*tau, r = 13.8+rand()*3.7, size = .065+rand()**3*.52
    spalls.oval([5+r*Math.cos(a),7.3+r*Math.sin(a),-447.8-rand()*2.7],
      [size*.64,size,size*.73],i%4 ? 0xed5436 : 0xffbd4f,rand()*tau,5)
  }
  add(group,arch,paint(coralPaint))
  add(group,spalls,paint(`
    col = ink*(.66+.46*max(0.,dot(n,sun)))+.18*pow(max(0.,1.-dot(n,V)),2.);
  `,{move:`P.y += .119*sin(1.4*clock+position.x*4.);`}),false)
}

function whorl(group, paint) {
  const curl = new ReflectedForms()
  // An inclined conch: the seaward lip sinks in the water, the far tip sweeps
  // up into the skyline. Walk around it and the two turns visibly separate.
  const shell = [[-1,.01],[-.98,.095],[-.88,.16],[-.72,.2],[.18,.245],[.84,.188],
    [.97,.12],[1,.04],[1,-.12],[.91,-.47],[.72,-.65],[-.81,-.64],[-.99,-.48],[-1,-.18],[-1,.01]]
  curl.grid(shell.length-1,164,(u,t,i) => {
    const a = .84-12.75*(1-t), [across,h] = shell[i]
    const tail = Math.max(0,(t-.895)/.105)
    const width = (.17+3.21*t)*(1-tail**3)
    const r = .42+13*t+width*across*(1+.033*Math.sin(a*7+across))
    const x = 11.2+r*Math.cos(a)+6*tail**2
    const s = 488+r*Math.sin(a)
    const y = 2.75+2.35*t+.63*(s-488)+width*h*2.24+2.8*tail**2
    curl.point(x,y,-s,86*t*t,i)
  })
  add(group,curl,paint(`
    vec2 uv = stream(st,.44);
    ${leaf}
    float h = uv.y+.046*blade+.03*(scuff-.5);
    vec3 side = mix(vec3(.059,.171,.344),vec3(.114,.544,.639),smoothstep(8.,10.,h));
    side = mix(side,vec3(.902,.13,.361),band(h,7.4,8.26)+band(h,12.84,13.65));
    side += vec3(.061,.174,.19)*line(h-11.9,.11);
    vec3 crest = mix(vec3(.145,.723,.692),vec3(.836,.971,.234),smoothstep(2.,44.,st.x));
    float pour = h-2.86+.62*sin(.29*uv.x-1.43*clock)+.28*sin(.51*uv.x);
    crest = mix(crest,vec3(.049,.769,.771),.72*band(pour,-.39,.53));
    crest += .1*sin(h*2.12)+.15*blade+vec3(.41,.38,.173)*line(pour-.63,.059);
    col = mix(side,crest,band(h,.76,6.4))*(.65+.5*light);
    col = mix(col,gold,intact*(band(h,.26,.92)+band(h,6.19,7.09)+band(h,12.47,12.71)));
    col += .19*blade + vec3(.13,.16,.15)*edge;
    n=relief(P,n,.042*sin(h*4.3+.29*uv.x)+.033*blade+.02*scuff);
    col+=vec3(.78,.843,.635)*varnish(V,n,sun,.19);
    col+=vec3(.146,.245,.354)*smoothstep(.4,.91,reflect(-V,n).y);
    col *= .7+.3*worldShadow(P,n);
  `))
}

const plumePaint = `
  float rib = st.x;
  vec2 uv = stream(vec2(st.y*12.,rib+.09*sin(7.*st.y)),.128);
  float streak = brush(uv);
  float chip = grain(uv*vec2(1.5,17.));
  // Short diagonal cuts along the outer vane leave ragged, pointed barbs.
  float cut=st.y*22.-.88*abs(rib)+.11*streak;
  float split=fract(cut);
  float lip=smoothstep(.61,.98,abs(rib))*smoothstep(.39,.68,st.y);
  n=relief(P,n,.019*sin(6.283*cut)+.017*streak+.031*abs(rib));
  float rim = pow(max(0.,1.-dot(n,V)),2.);
  float side = smoothstep(-.64,.63,dot(n,sun)+.19*streak);
  float fold = smoothstep(.02,.68,abs(rib));
  float face = .19+.55*side+.27*st.y+.17*fold+.31*streak;
  col = mix(vec3(.248,.027,.167),ink,clamp(face,0.,1.));
  col += vec3(.24,.29,.19)*smoothstep(.64,1.,face)*(.45+.71*chip);
  col += vec3(.32,.157,.19)*(rim+.32*line(rib,.046)+.6*lip*line(split-.28,.07));
  col+=vec3(.97,.477,.422)*varnish(V,n,sun,.27);
  col+=vec3(.481,.147,.283)*varnish(V,n,normalize(vec3(.34,.75,.51)),.28);
  col *= (.46+.54*smoothstep(0.,.34,st.y))*(.68+.32*worldShadow(P,n));
`

function plumes(group, paint, rand) {
  const leaves = new ReflectedForms(), scrub = new ReflectedForms()
  // Each brush starts as a tapered stem. Different curl radii, returns and
  // depth offsets let the underpainting show through the fan in motion.
  const fronds = [
    [[0,0,.21],[.8,2,.83],[2,5,1.15],[2.4,8,.91],[1,9.2,.84],[-.6,8.7,.63],[-1.1,7.4,.33],[-.3,7.2,.02]],
    [[0,0,.22],[1.8,2.4,.84],[4,4.1,1.19],[6.2,3.6,.74],[6.8,2.2,.38],[6.2,1.9,.018]],
    [[0,0,.23],[.15,2.3,.77],[-.8,5.4,1.01],[-2.4,6.5,.76],[-3.9,6.2,.44],[-4.6,5.65,.01]],
    [[0,0,.19],[3,2.8,.57],[5.8,4.7,.78],[7,6.8,.61],[6.2,7.9,.55],[5.2,7.4,.26],[5.23,6.9,.01]],
    [[0,0,.19],[-.66,1.7,.49],[-2.1,3.5,.62],[-3.5,3.55,.38],[-3.82,2.85,.21],[-3.42,2.64,.018]],
    [[0,0,.23],[1.7,1.5,.54],[3,1.88,.63],[3.93,1.31,.38],[3.21,.67,.02]],
    [[0,0,.17],[-1.6,1.1,.32],[-2.8,2.3,.48],[-3.91,2.09,.33],[-3.93,1.39,.01]],
  ]
  const pigments = [0xff3276,0xff2265,0xff588c,0xd81262,0xfb3376,0xc91f56,0xff5194]
  // A cupped blade with a heavy central rib and two swept-back, fraying
  // edges. Separate slivers peel away along the outside of the turn.
  function vane(path,tint,hero) {
    const curve=new CatmullRomCurve3(path.map(([x,y,z])=>V(x,y,z)))
    const p=V(), t=V()
    const profile=[[-1,0],[-.71,.08],[-.33,.31],[0,.48],[.37,.27],[.78,.12],[1,.08],[.45,-.15],[0,-.24],[-.5,-.16]]
    const steps=hero?36:22
    let radius
    leaves.grid(profile.length,steps,(u,v,i,j)=>{
      if (!i) {
        curve.getPoint(v,p)
        curve.getTangent(v,t)
        const step=v*(path.length-1), k=Math.min(path.length-2,Math.floor(step))
        radius=path[k][3]+(path[k+1][3]-path[k][3])*(step-k)
      }
      const [b,h]=profile[i]
      const fray=b*b*Math.sin(j*2.7+i)*v
      const w=b*radius*(1+.16*fray)
      const lean=radius*(.28*b*b+.079*fray)
      leaves.point(p.x-w*t.y-lean*t.x,p.y+w*t.x-lean*t.y,p.z+radius*(h+.28*b*b),b,v,tint)
    },true)
    for (const sign of [-1,1]) {
      for (let j=0;j<(hero?6:3);j++) {
        const a=.31+j*(hero ? .097 : .18)
        leaves.grid(2,5,(u,v,i)=>{
          const f=a+.126*v
          if (!i) {
            curve.getPoint(f,p)
            curve.getTangent(f,t)
            const step=f*(path.length-1), k=Math.floor(step)
            radius=path[k][3]+(path[k+1][3]-path[k][3])*(step-k)
          }
          const edge=sign*(.59+.69*v+(u-.5)*.53*(1-v))
          const w=radius*edge
          leaves.point(p.x-t.y*w,p.y+t.x*w,p.z+radius*(.29+.073*Math.sin(u*Math.PI)),edge,f,tint)
        })
      }
    }
  }
  function fan(x,y,s,scale,side,hero=false) {
    for (let i=0; i<(hero ? fronds.length : 5); i++) {
      const depth = (i%3-1)*.91, height = scale*(.83+rand()*.28)
      const path = fronds[i].map(([dx,dy,r],j) => [
        x+side*dx*scale,y+dy*height,-s+scale*(depth+.21*dx+.22*j),r*scale,
      ])
      vane(path,pigments[i],hero)
    }
    for (let i=0; i<23; i++) {
      const dx = (rand()-.5)*8, size = (.34+rand()*.89)*scale
      const tint = [0x301638,0xab224a,0x6b3442,0xa5a747,0x475337][i%5]
      const px=x+dx*scale, z=-s+(rand()*3-.84)*scale
      for (let k=-1;k<=1;k++) {
        const dx=size*(k*.51+.27*Math.sin(i))
        scrub.stroke([[px,y-.24,z,.16*size],[px+.17*dx,y+size*.51,z+.34*dx,size*.33],
          [px+dx,y+size*(1-.19*k*k),z+.5*dx,size*.21],[px+dx*1.46,y+size*.78,z+.41*size,0]],
          tint,{steps:5,sides:4,depth:.56})
      }
    }
  }
  fan(17,.29,404,1.14,1,true)
  fan(-15.8,.56,436,.58,-1)
  fan(19.7,1.04,445,.55,1)
  fan(15.8,.5,432,1.03,-1,true)
  fan(12.6,.51,430,.42,1)
  fan(-20.2,.81,468,.86,-1)
  fan(10,.61,500,.78,1)
  add(group,leaves,paint(plumePaint,{move:`
    P.x += uv.y*uv.y*.121*sin(clock*1.73+position.y*.5+position.z*.29);
  `}),false)
  add(group,scrub,paint(`
    float fleck = brush(objectP.xy*.58);
    col = ink*(.63+.59*max(0.,dot(n,sun))+.27*fleck);
    col += vec3(.34,.138,.061)*pow(max(0.,1.-dot(n,V)),3.);
  `))
}

export function buildCoast(group, paint) {
  const rand = randomStream(4891)
  ocean(group,paint,rand)
  islands(group,paint,rand)
  folds(group,paint)
  gate(group,paint,rand)
  whorl(group,paint)
  plumes(group,paint,rand)
}
