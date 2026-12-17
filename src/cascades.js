import { Forms, V, randomStream, tau } from './forms.js'
import { centre, width } from './route.js'
import { ReflectedForms } from './reflection.js'
import { Drips } from './drips.js'

const { sin, cos, PI } = Math

// Cut leaf is warm in the shade, cool and almost white where a facet catches
// the light. Both the island edges and the taller folds expose this deposit.
const mineral = `
  vec2 q = stream(st,.24);
  q += vec2(.33*sin(q.y*.51),.047*sin(q.x*1.3));
  float drag = brush(q*vec2(.49,1.16));
  float daub = wash(q*vec2(.32,1.4));
  float grit = grain(q*vec2(3.4,13.));
  float h = q.y + .053*drag+.074*(daub-.5);
  float fold = sin(st.y*4.3+.73*daub+.17*st.x);
  n = relief(P,n,.032*daub+.038*fold+.024*drag);
  float light = clamp(.47+.58*dot(n,sun),0.,1.);
  float crest = pow(max(0.,1.-dot(n,V)),3.);
  float glint = pow(max(0.,dot(n,normalize(sun+V))),11.);
  float gleam = .37*light+.21*sin(q.x*.36)+.32*daub+.46*grit+.34*glint;
  vec3 leaf = mix(vec3(.512,.205,.151),vec3(1.,.797,.378),smoothstep(.14,.73,gleam));
  leaf += vec3(.34,.47,.59)*smoothstep(.77,1.07,gleam);
  vec3 blue = vec3(.058,.104,.254), lapis = vec3(.138,.306,.535);
  vec3 jade = ink*(.84+.32*daub+.28*drag);
  vec3 cherry = mix(vec3(.62,.074,.275),vec3(1.,.234,.452),daub);
`

const wallsPaint = mineral + `
  vec2 joint=vec2(st.x+.12*sin(.68*st.y),st.y*.12);
  float cut=grain(joint*vec2(.83,.77));
  float flake=grain(joint*vec2(5.3,1.61));
  float seam=smoothstep(.67,.82,cut+.14*flake);
  float plane=.54+.44*light+.18*cut+.15*flake;
  col = mix(blue,lapis,.27+.43*daub+.16*sin(h*2.1)+.29*drag);
  col = mix(col,jade,band(h,-.2,.43));
  col = mix(col,blue,band(h,.58,1.25));
  col = mix(col,cherry,band(h,1.28,1.69));
  col = mix(col,jade,band(h,1.82,1.93));
  col = mix(col,leaf,band(h,2.11,2.48));
  col += line(h-2.42,.022)*vec3(.33,.21,.062);
  col = mix(col,blue,band(h,2.53,2.81));
  col = mix(col,lapis,band(h,2.85,3.63)*.83);
  col = mix(col,jade,band(h,3.79,3.92)*.53);
  col *= plane*(1.-.34*smoothstep(3.81,6.4,h));
  col += vec3(.19,.275,.29)*(line(h-.091,.052)+crest*.65);
  col=mix(col,vec3(.049,.039,.178),seam*(.11+.42*smoothstep(.35,2.1,h)));
  // Damp seams interrupt the cliff without turning the entire edge into
  // regularly spaced white icicles. The lower shale stays cool in shadow.
  float tongue=grain(vec2(st.x*1.76+.11*sin(h*1.36+st.x),.12*h));
  float tip=.37+1.66*cut*cut+.16*sin(st.x*1.17+clock*1.4);
  float wet=smoothstep(.59,.89,tongue)*(1.-smoothstep(tip-.29,tip,h));
  float shine=varnish(V,n,normalize(vec3(-.64,.18,.74)),.27);
  col=mix(col,jade*(.62+.31*light)+.14*shine,.71*wet);
  col+=vec3(.54,.82,.84)*(.42*line(tip-h-.1,.046)*wet+shine*(.24+.76*wet));
  col*=.7+.3*worldShadow(P,n);
  col+=paintLight(P,n);
  col+=vec3(.27,.29,.32)*smoothstep(.63,.95,fold)*light*smoothstep(.51,.91,grit);
  col = mix(col,vec3(.41,.543,.757),.88*(1.-smoothstep(-28.,-5.,P.y)));
`

const peakPaint = mineral + `
  float b = h+.38*sin(h*.72+q.x*.22-clock*.6);
  float seam = band(b,1.22,1.91)+band(b,6.24,6.46)+band(b,12.34,13.58)+line(b-17.14,.076);
  col = mix(blue,lapis,.35+.48*daub+.34*drag);
  col = mix(col,jade,band(b,2.1,5.42)+band(b,8.05,11.38)*.83);
  col = mix(col,cherry,band(b,5.52,6.16)+band(b,14.3,15.04));
  col = mix(col,leaf,seam);
  col += vec3(.21,.147,.03)*(line(b-1.78,.075)+line(b-13.3,.064));
  col *= .59+.52*light+.28*drag+.1*daub;
  col += vec3(.176,.235,.219)*(glint+.45*crest);
  col *= .81+.17*smoothstep(-.77,.24,fold)+.14*daub;
  col += vec3(.52,.43,.29)*varnish(V,n,sun,.24);
  col += vec3(.23,.107,.15)*smoothstep(2.,18.,P.y)*max(0.,-n.x);
  col = mix(col,vec3(.404,.518,.736),.85*(1.-smoothstep(-24.,-5.,P.y)));
`

const capPaint = mineral + `
  vec2 flow = stream(objectP.xz,.46);
  flow += vec2(.34*sin(flow.y*.78),clock*.57);
  float glaze = wash(flow*vec2(.48,1.2));
  float ripple = brush(flow*vec2(1.13,.75));
  float lake = smoothstep(1.11,1.94,h+glaze*.6);
  col = mix(jade,vec3(.049,.435,.589),lake*(.55+.27*glaze));
  col = mix(col,blue,band(h,.27,.35));
  col = mix(col,leaf,band(h,.49,.91));
  col = mix(col,vec3(.453,.986,.932),line(h-1.17,.089));
  col += vec3(.42,.36,.27)*smoothstep(.53,.81,glaze+ripple*.64)*lake;
  col += vec3(.41,.35,.24)*(line(h-.085,.07)+.82*glint);
  col += vec3(.145,.213,.246)*crest + .13*ripple;
  vec3 waterNormal = relief(P,n,.124*glaze+.026*sin(flow.y*4.+flow.x));
  col += lake*vec3(.88,.925,1.)*varnish(V,waterNormal,sun,.144);
  col += vec3(.42,.56,.69)*smoothstep(.54,.99,reflect(-V,waterNormal).y)*lake;
  col += vec3(.29,.34,.27)*line(h-.12-.07*ripple,.029);
  col *= .61+.39*worldShadow(P,n);
  col+=paintLight(P,waterNormal);
`

// Each ridge is a drape with an irregular, asymmetric skyline. The strata
// follow the crest more tightly than the rock at the bottom of the canyon.
function ridges(group,paint) {
  const peaks = new ReflectedForms()
  for (const [side,s,inset,height,phase] of [
    [-1,209,17,25,1.6], [1,223,21,21,3.2], [-1,252,20,17,4.1], [1,266,21,20,1.9],
    [-1,291,14,16,.2], [1,312,28,13,2.7], [-1,326,24,21,2.3], [-1,366,16,14,5.1],
    [-1,269,32,25,.67], [1,286,30,21,4.5], [-1,345,37,23,3.2], [1,358,23,19,5.2],
  ]) {
    peaks.grid(48,16,(u,v) => {
      const t = u*61, h = v*42
      const crest = 14+5*sin(phase)
      const knob = (x,w) => Math.exp(-((t-x)**2)/(w*w))
      const top = -5 + height*(knob(crest,6.2)+.52*knob(crest+10,4.8)+.68*knob(crest+23,11))
        + 1.14*sin(t*.41+phase) + .48*sin(t*1.17) + 2.7*u
      const fold = 1.72*sin(phase+t*.22+h*.13)+.53*cos(t*.56-h*.25)+.44*sin(t*.41+h*.98)
      const x = side*(inset+t+fold+2.7*sin(v*4+phase))
      const y = top*(1-.46*v)-h+fold*.23
      const station = s+5*sin(t*.14+phase)+.26*t-10*(1-Math.exp(-h*.21))+.65*cos(h*.98)+fold
      peaks.point(x,y,-station,t+phase*35,h*(.83+.1*sin(.18*t+phase)),side>0?0x35aab4:0x3eb8bf)
    })
  }
  group.add(peaks.mesh(paint(peakPaint)))
}

const waterPaint = `
  float fall = ink.g;
  float widthMarks=st.x*ink.r*2.4+ink.b*19.;
  float rapid=clock*(2.8+ink.b*1.7);
  float t=st.y-rapid;
  vec2 q=vec2(t,widthMarks+.047*sin(t*1.32+ink.b*32.)+.031*sin(st.y*1.8+st.x*5.));
  // Streaks fork around a projecting lip. The dry wedge closes as the
  // water rejoins below it, while the two wet edges keep their highlights.
  float shoulder=st.x-.39*sin(ink.b*27.);
  float notch=smoothstep(.0,.14,fall)*(1.-smoothstep(.14,.49,fall));
  float channel=abs(shoulder)-.23*notch;
  q.y-=.52*notch*shoulder*inversesqrt(shoulder*shoulder+.007);
  float stripes=grain(q*vec2(.24,19.));
  float ripples=brush(q*vec2(.56,.88));
  float patches=wash(q*vec2(.8,2.9));
  float bubbles=grain(q*vec2(2.4,5.1));
  float roll=smoothstep(.001,.11,fall);
  float swell=sin(q.y*8.12+.68*sin(t*1.46)+patches);
  float comb=smoothstep(.41,.82,.42*patches+.38*stripes+.36*ripples+.14*bubbles+.12*swell);
  float froth=smoothstep(.34,.85,patches+.38*bubbles+.34*ripples)*(.29+.71*roll);
  n=relief(P,n,.035*swell+.041*patches+.013*stripes+.026*froth);
  float pearl=fresnel(V,n);
  vec3 torrent=mix(vec3(.023,.48,.633),vec3(.244,.502,.755),roll);
  vec3 ice=mix(vec3(.637,.897,.972),vec3(1.04,1.016,.989),froth);
  float veil=clamp(.14+.31*stripes+.56*comb+.23*froth+.18*roll,0.,1.);
  col=mix(torrent,ice,veil);
  col=mix(col,torrent*.63,(1.-smoothstep(-.08,.11,channel))*notch);
  col+=vec3(.31,.37,.42)*line(channel,.039)*notch;
  col*=.77+.16*dot(n,sun)+.14*stripes+.08*bubbles;
  col+=vec3(.21,.19,.143)*(pearl+.42*line(abs(st.x)-.955,.034));
  col+=vec3(.76,.92,1.)*(varnish(V,n,sun,.153)+.26*comb*froth);
  col+=vec3(.38,.42,.49)*smoothstep(.62,.98,reflect(-V,n).y)*(.34+.66*stripes);
  col=mix(col,vec3(.45,.628,.859),.81*smoothstep(.33,1.,fall));
`

// Perforate only the main sheet. The narrow spray at each side and the
// counter-current above the pools stay whole, with no extra blend pass.
const brokenWater = waterPaint + `
  vec2 blister=vec2(3.1*shoulder+.14*sin(t*2.1),t*.61);
  float pull=smoothstep(.31,.71,fall)*(.61+.18*sin(ink.b*17.+t*1.08));
  vec2 hole=fract(blister+.5)-.5;
  float gap=length(hole*vec2(1.17,.76))-pull;
  float ribbon=abs(hole.x)-.043;
  float pearlEdge=length(vec2(hole.x,.49*hole.y))-.138;
  float edge=max(gap,-min(ribbon,pearlEdge));
  float bead=vein(edge,.042,max(.001,.57*length(fwidth(blister))));
  if (edge<0.) discard;
  col+=vec3(.41,.39,.28)*bead*pull;
`

const fringePaint = waterPaint + `
  opacity = (1.-smoothstep(.26,1.,abs(st.x)))*(.08+.46*froth+.36*comb+.13*stripes);
  opacity *= smoothstep(-26.,-9.,P.y);
`

function islands(group,paint,rnd) {
  const walls = new ReflectedForms(), pools = new Forms(), water = new ReflectedForms(), fringe = new ReflectedForms()
  const spray = new ReflectedForms(), vapour = new ReflectedForms()
  const road = V(), p = V()
  const drips = new Drips()
  const rings = [0,.46,.72,.84,.95,.985,1]
  // Normalised radius and exposed strata in metres, then a torn, tapering keel.
  const cuts = [[1,0],[1.01,.11],[1,.44],[.97,.56],[.987,1.21],[.979,1.72],
    [.948,1.9],[.96,2.14],[.96,2.47],[.92,2.57],[.92,3.68],[.866,4.1]]

  function plume(x,y,z,scale) {
    vapour.oval([x,y,z],[scale,scale*.67,scale*.94],0xeef9ff,0,6)
  }

  function mesa(x,s,y,rx,rz,depth,falls) {
    const side = Math.sign(x), seed = rnd()*tau, size = Math.min(rx,rz)
    const pigment = [0x33b7b9,0x369fb7,0x5adbc7,0x68ccd7][Math.floor(rnd()*4)]
    const scale = Math.min(.59+size*.084,depth*.136)
    const cols = size>6 ? 44 : 34
    function bank(a,k) {
      const edge = 1+.081*sin(3*a+seed)+.046*cos(5*a-2*seed)+.032*sin(8*a+1)+.019*cos(15*a+seed)
      const r = k*edge
      const station = s-cos(a)*rz*r
      // Narrow the shelf on the inside of bends. The lip, the top and the
      // falling river all sample this same outline, including its notches.
      const room = side*(x-centre(station,road).x)-width(station)-.91
      const dx = sin(a)*Math.min(rx,room/1.19)*r
      const bevel = k*(.12*sin(a*3+seed)+.21*cos(2*a-seed)+.071*sin(8*a))+.086*sin(21*k+seed)*k*(1-k)
      p.set(x+dx,y+bevel,-station)
    }
    pools.grid(cols,rings.length-1,(u,v,i,j) => {
      const k = rings[j]
      bank(tau*u,k)
      pools.point(p.x,p.y,p.z,u*tau*size+seed*13,(1-k)*size,pigment)
    })
    walls.grid(cols,cuts.length+4,(u,v,i,j) => {
      const a = tau*u
      const keel = .93+.115*sin(a*4+seed)+.084*cos(a*7)
      let k, h
      if (j<cuts.length) {
        k = cuts[j][0]
        h = cuts[j][1]
      } else {
        const t = (j-cuts.length+1)/5
        const flute=.061*sin(5*a+seed)+.068*cos(11*a+seed)
        k = (1-t**1.8)*(.79+flute+.037*sin(7*a+t*9))
        h = 4.1+(depth/scale-4.1)*t*(keel+(1-keel)*t)
      }
      // A vertical split bites through successive deposits; the next plate
      // breaks at another depth, leaving narrow shaded facets under the lip.
      const split=Math.max(0,sin(9*a+seed)+.37*cos(a*14-seed))**3
      k*=1-.033*split*Math.min(1,h*1.2)
      bank(a,k)
      const fault = (.17*Math.sin(a*6+seed)-.12*split)*Math.min(1,h)*k
      walls.point(p.x,p.y-h*scale+fault,p.z,u*tau*size+seed*13,h,pigment)
    })

    // Sample actual rim columns, not a circular approximation. Alternating
    // lengths leave the gold seam visible through the scalloped overhang.
    for (let i=-1;i<=4;i++) {
      const a=-side*tau*Math.round(cols*i*.067)/cols
      bank(a,1.009)
      const radius=.092+.041*cos(seed+3*i)
      const length=scale*(.84+.57*sin(seed+i*2.4))
      const tint=i===1?0xffbf37:i===3?0xff427d:0x2fe0d4
      drips.hang(p.x,p.y,p.z,radius,length,tint)
      if (i%2) drips.shed(p.x,p.y,p.z,.21+radius,7+size*.54,i===1?0xffc452:0x47fff1)
    }
    for (const [angle,half] of falls) {
      const speed = Math.floor(rnd()*255)
      const layers = (Math.min(255,Math.round(half*126))<<16)|speed
      const drop = y+26
      // Travel starts in the pool. As the sheet tips past the bevel, a
      // parabolic fall stretches the same set of bristles into long threads.
      function stream(batch,offset,span,spread,cols,approach=7) {
        batch.grid(cols,approach+15,(u,v,i,j) => {
          const across = 2*u-1
          const r = approach ? Math.min(1,j/approach) : 1
          const t = Math.max(0,(j-approach)/15)
          const q = across*span*(1-.17*sin(t*4.7))+offset
          const k = .13+r*.883
          const wiggle = (1-r)*sin(6*r+seed)*.47
          const w = half*(.14+.86*Math.min(1,r*3.4))
          const a = angle+wiggle+q*w/Math.max(k*size,1.8)
          bank(a,k)
          const jet=.21*sin(q*7+seed)+.14*cos(q*14-seed)
          const out=.077*r+(1.78+2.9*spread+jet)*t+.96*(1-Math.exp(-t*6))
          const flare=t*(spread*q+.22*sin(seed+q*5)+.31*q*t)
          p.x+=sin(a)*out+cos(a)*flare
          p.z+=cos(a)*out-sin(a)*flare
          p.y+=.057+.099*r+.055*sin(q*5+seed)+.15*jet*t-drop*t*t
          const station = -p.z
          p.x = side*Math.max(side*p.x,side*centre(station,road).x+Math.max(4.92,width(station)+.7))
          // Texture distance is proportional to flight time: streaks speed
          // up and stretch out as the sheet drops into the gorge.
          const distance=r*.91*size+t*(8.45+1.98*spread)
          batch.point(p.x,p.y,p.z,across,distance,layers|(Math.round(t*255)<<8))
        })
      }
      stream(water,0,1,0,11)
      stream(fringe,-.98,.39,.29,4,0)
      stream(fringe,.98,.44,.43,4,0)
      stream(fringe,.42*sin(seed),.14,.28,2,0)
      stream(fringe,-.64*cos(seed),.076,.57,2,0)
      bank(angle,1)
      const lipX = p.x, lipY = p.y, lipZ = p.z
      const foamEdge = side*centre(-lipZ,road).x+width(-lipZ)+.7+half*.86
      for (let j=-1;j<=1;j++) {
        const dx=lipX+.57*j*half*cos(angle)
        plume(side*Math.max(side*dx,foamEdge-half*.32),lipY+.12,lipZ-.57*j*half*sin(angle),half*(.42+.13*sin(seed+j)))
      }
      plume(lipX+sin(angle)*2,-17+rnd()*3,lipZ+cos(angle)*2,3.8+half*1.84)
      for (let i=0; i<24; i++) {
        const t = rnd(), a = angle+(rnd()-.5)*1.58
        const r = half*(.52+rnd()*.95)+t*1.05
        const dx = sin(a)*r, dz = cos(a)*r
        const size = .017+rnd()*.044, phase = rnd(), lift = .14+rnd()*.71
        const falling=i>=13
        const baseY = lipY-(falling?6*t*t:0)
        const station = -lipZ-dz
        const edge = side*centre(station,road).x+Math.max(5.05,width(station)+1.03)
        const baseX = side*Math.max(side*(lipX+dx),edge)
        spray.grid(3,2,(u,v) => {
          const w = v===.5 ? size : 0
          spray.point(baseX+sin(u*tau)*w,baseY+(v-.5)*size*(falling?5.7:2.6),lipZ+dz+cos(u*tau)*w,phase,lift,falling?0x00ffff:0xffffff)
        },true)
      }
    }
  }

  // Front faces alternate across the chasm. The last terraces descend around
  // the far rim of the storm so that falling water still catches the backlight.
  mesa(-12,192,2.3,7.1,9,29,[[.86,1.24]])
  mesa(18,200,3.6,8,10,17,[[-.79,1.51]])
  mesa(-9,205,1.35,5.6,6.4,10,[[.48,.72],[1.05,.46]])
  mesa(-24,213,4.6,10,11,32,[[.32,1.4]])
  mesa(19,215,6.1,7.2,7.4,24,[[-.81,1.26]])
  mesa(6.7,223,2.4,5.5,6.2,12,[[-.53,.76]])
  mesa(-22,233,3.15,8.2,10.3,16,[[.92,1.52]])
  mesa(13,240,11.3,5.5,5.2,6.9,[[-.29,.85]])
  mesa(-28,249,6.1,10,8,26,[[1.03,.92]])
  mesa(-14.2,254,4.95,6.6,7.2,11,[[.29,.82],[.94,.63]])
  mesa(22.2,257,5.4,9.8,10,27,[[-.93,1.36]])
  mesa(-6.1,268,3.7,8.9,8,16,[[.61,1.29]])
  mesa(24.3,278,6.8,8,8.2,19,[[-.7,.95]])
  mesa(-14.1,283,4.35,9.7,10,29,[[.95,1.26]])
  mesa(19.5,296,1.8,8,9.4,22,[[-.47,1.21]])
  mesa(-24,300,2.1,11,9,25,[[1.07,.96]])
  mesa(-30,316,.3,9.7,11,24,[[.8,1.28]])
  mesa(-35,334,1.17,13,12,29,[[1.28,.72]])
  mesa(-30,352,2.5,10,12,26,[[.67,1.05]])
  mesa(-19.6,365,3.3,8.5,9.7,21,[[1.22,.88]])

  // A counter-current climbs from the low pool into a suspended island.
  water.grid(12,37,(u,t) => {
    const q = (2*u-1)*(.88+.27*cos(6*t))
    const x = 6.7-5.75*sin(t*PI)+6.3*t**3+q
    const y = 2.62+8.79*t*t+.51*sin(t*PI)+.17*cos(q*2.1)
    water.point(x,y,-223-17*t+.22*q,2*u-1,19*t,0xb34cff)
  })
  plume(6.67,2.75,-223,1.42)
  plume(13,11.55,-240,1.04)

  group.add(walls.mesh(paint(wallsPaint)),pools.mesh(paint(capPaint)))
  drips.addTo(group,paint)
  function moving(batch,shader,options,reach) {
    const mesh = batch.mesh(paint(shader,options))
    mesh.userData.noShadow = true
    if (reach) mesh.traverse(part=>{
      part.geometry.computeBoundingSphere()
      part.geometry.boundingSphere.radius+=reach
    })
    group.add(mesh)
  }
  const flow = `
    float wave=sin(st.y*1.9-clock*(5.32+ink.b*3.23)+st.x*3.);
    float swell=smoothstep(.01,.24,ink.g);
    P.y+=(.043+.12*swell)*wave;
    P.x+=swell*(.15*sin(st.y*.57-clock*3.+st.x)+.11*wave*st.x);
    P.z+=swell*.11*wave;
    P+=.36*swell*gust(P);
  `
  moving(water,brokenWater,{move:flow},.9)
  moving(fringe,fringePaint,{move:flow,translucent:true},.9)
  moving(spray,`
    col=vec3(.79,.939,1.)+.21*max(0.,dot(n,sun));
    opacity=smoothstep(0.,.12,st.x)*(1.-smoothstep(.57,.99,st.x));
  `,{translucent:true,move:`
    float t=fract(st.x+clock*(.67+.51*st.y));
    P.y+=mix(-t*(5.+7.*t),st.y*t*(1.-t)*4.-.18,ink.r);
    P.x+=.43*t*sin(st.x*13.);
    P.z+=t*(.74+.21*cos(8.*st.x));
    P+=t*gust(P);
    st.x=t;
  `},14)
  moving(vapour,`
    vec2 uvMist = objectP.xy*.76 + vec2(objectP.z*.48+clock*.26,-clock*.68);
    float soft = pow(max(0.,dot(n,V)),1.76);
    float puff = smoothstep(.22,.68,wash(uvMist)+.11*grain(uvMist*8.));
    col = mix(vec3(.57,.715,.91),vec3(1.,.986,.955),smoothstep(-19.,4.,P.y));
    opacity = puff*soft*.41;
  `,{translucent:true})
}

function chasm(group,paint) {
  const deep = new Forms()
  deep.grid(30,56,(u,v) => {
    const x = (u-.5)*132, s = 176+199*v
    const y = -24+2.8*sin(.26*x+.12*s)+1.2*cos(s*.44-.31*x)+.09*Math.abs(x)
    deep.point(x,y,-s,x,s)
  })
  const mesh = deep.mesh(paint(`
    float cloud = wash(st*.16+vec2(clock*.031,0.));
    float milk = smoothstep(-27.,-16.,P.y+4.1*cloud);
    col = mix(vec3(.157,.243,.47),vec3(.634,.755,.92),milk);
    col += vec3(.089,.093,.11)*smoothstep(.42,.68,cloud);
  `))
  mesh.userData.noShadow = true
  group.add(mesh)
}

export function buildCascades(group,paint) {
  ridges(group,paint)
  islands(group,paint,randomStream(71395))
  chasm(group,paint)
}
