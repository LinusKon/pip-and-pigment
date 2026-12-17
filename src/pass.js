import { BufferAttribute, BufferGeometry, Mesh } from 'three'
import { Forms, V, randomStream, tau } from './forms.js'
import { cycle, surface, width } from './route.js'
import { pressRoad } from './pressure.js'
import { receiverLayer, ReflectedForms } from './reflection.js'

// Keep the centre within a centimetre of the physics surface. More viscous
// paint folds over itself along the two shoulders, outside the playable lanes.
const movePaint = `
  // Overlap two counter-rotating orbits. Their phases meander along the
  // road but neither travels down it. Interpolate this broad motion; only
  // the tight folds need per-pixel rotation.
  float left=clock*1.03+1.24*uv.x+.96*sin(uv.y*${(tau*157/cycle).toFixed(10)});
  float right=clock*1.37-.93*uv.x+1.13*sin(uv.y*${(tau*241/cycle).toFixed(10)}+.58*uv.x+1.32);
  vec2 stir=vec2(.153*sin(left)+.112*sin(right),.43*cos(left)-.31*cos(right));
  vec2 wet=uv+stir;
  float a=wet.y*${(tau*39/cycle).toFixed(10)}+.43*wet.x;
  float b=wet.y*${(tau*75/cycle).toFixed(10)}-.72*wet.x+.88*sin(a);
  float side=smoothstep(2.38,3.65,abs(uv.x));
  float ridge=6.9*wet.x+1.72*sin(a)+.79*sin(b);
  float fold=.5+.5*sin(ridge);
  P.y+=(.013+.118*side)*fold*fold-.007+.043*side*sin(b);
  N.x-=(.013+.118*side)*fold*cos(ridge)*(6.9+.74*cos(a)-.57*cos(b));
  N.z+=(.013+.118*side)*fold*cos(ridge)*(.31*cos(a)+.28*cos(b));
  ${pressRoad}
  st+=stir;
  // Streamlines split at the nose of the obstacle and rejoin downstream.
  // Only bend pigment coordinates and normals; the hit surface stays put.
  if (abs(P.z-feet.z)<26.) {
    for (int i=0;i<obstacleCount;i++) {
      vec4 block=obstacles[i];
      float dz=P.z-block.y;
      if (abs(dz)>4.5) continue;
      float dx=uv.x-block.x;
      float radius=block.z;
      float across=radius>0. ? dx/radius : 0.;
      float r2=across*across+.46*dz*dz;
      float split=block.w*exp(-.76*r2);
      st.x-=split*across*radius*.96;
      st.y+=split*(.64*dz+.22*sin(4.*dx-clock*6.));
      N.xz-=vec2(across,dz*.59)*(.26*split);
    }
  }
`

const paintRoad = `
  // Turn the whole stroke, gold threads included, around a local centre.
  // Offset the first fold just ahead of the start. Taper the rotation
  // to zero before the centre and spin change at each cell boundary.
  float cellY=st.y*(288./${cycle.toFixed(1)})+.24;
  float key=mod(floor(cellY),288.);
  float seed=textureLod(tooth,vec2(key+.5,5.5)/256.,0.).r;
  float phase=key*1.76+clock*(.78+.29*seed);
  vec2 swirlPos=vec2(st.x-2.37*sin(key*8.57+.91+.2*cos(phase)),(fract(cellY)-.5)*3.46);
  float r2=dot(swirlPos,swirlPos);
  float core=exp(-r2*(1.22+.89*seed))*(1.-smoothstep(1.55,2.96,r2))*(1.-smoothstep(15.,38.,dist));
  float spin=(2.79+1.04*sin(phase))*(seed<.5?-core:core);
  vec2 twist=(mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*swirlPos-swirlPos);
  float s=st.y+2.09*twist.y, x=st.x+twist.x;
  float edge=abs(2.*ink.x-1.+.236*twist.x);
  float woodland=smoothstep(84.,102.,s)*(1.-smoothstep(161.,188.,s));
  float water=smoothstep(169.,195.,s)*(1.-smoothstep(258.,282.,s));
  float fire=smoothstep(263.,305.,s)*(1.-smoothstep(343.,378.,s));
  float salt=smoothstep(373.,400.,s)*(1.-smoothstep(484.,518.,s));
  // Whole turns and whole noise tiles keep the currents continuous at the seam.
  float turn=s/${cycle.toFixed(1)};
  float theta=turn*6.28318530718;
  float bend=theta*39.+.43*x;
  float curlPhase=theta*75.-.72*x+.88*sin(bend);
  float wide=.66*sin(bend)+.34*sin(curlPhase);
  float fine=sin(theta*122.+.71*x+.72*sin(curlPhase));
  vec4 wake=wakeAt(P);
  float drift=.46*wide+.083*fine+.29*wake.y;
  float along=turn*1280.+.62*sin(x*1.92)+.43*wide;
  float rake=grain(vec2(along,x*1.78+drift))*.74+grain(vec2(along*2.,x*5.3+drift))*.26;
  vec2 sheet=vec2(along,x+drift+.092*rake);
  float bristle=.49*grain(sheet*vec2(1.,24.))+.27*grain(sheet*vec2(4.,75.))+.24*grain(sheet*vec2(1.,5.))-.5;
  float skiff=grain(sheet*vec2(1.,6.7));
  float oil=grain(sheet*vec2(3.,59.));
  float toothMark=grain(sheet*vec2(2.,27.));
  float streak=(bristle*.69+skiff*.25+toothMark*.16-.214);
  float flank=edge+.024*(rake-.5)+.024*streak+(.107*wide+.029*fine)*(1.-smoothstep(.72,1.,edge));
  float curl=sin(theta*29.+x*.24)+.58*cos(theta*78.-x*.45);
  float roll=.46+.21*curl+.47*streak+.32*(rake-.48)+.13*(oil-.42);
  vec3 lime=mix(vec3(.364,.62,.021),vec3(.993,.986,.19),roll);
  vec3 aqua=mix(vec3(.026,.373,.508),vec3(.396,.935,.772),roll);
  float emerald=.5+.5*sin(s*.136+sin(s*.33));
  float blue=mix(0.,smoothstep(-.34,.82,emerald),woodland);
  vec3 centerColor=mix(lime,aqua,clamp(blue+water*.96,0.,1.));
  centerColor=mix(centerColor,mix(vec3(.976,.562,.095),vec3(1.,.963,.315),roll),fire*.63);
  float flower=smoothstep(498.,538.,s)*(1.-smoothstep(651.,697.,s));
  float molten=smoothstep(651.,697.,s)*(1.-smoothstep(816.,852.,s));
  float prism=smoothstep(816.,852.,s)*(1.-smoothstep(982.,1024.,s));
  float reef=smoothstep(982.,1024.,s)*(1.-smoothstep(1144.,1189.,s));
  float loom=smoothstep(1144.,1189.,s)*(1.-smoothstep(1302.,1348.,s));
  centerColor=mix(centerColor,mix(vec3(.94,.23,.47),vec3(1.,.885,.595),roll),flower);
  centerColor=mix(centerColor,mix(vec3(.945,.359,.041),vec3(1.,.922,.31),roll),molten);
  centerColor=mix(centerColor,mix(vec3(.393,.26,.861),vec3(.809,.85,1.),roll),prism);
  centerColor=mix(centerColor,mix(lime,aqua,.33+.28*wide),reef);
  centerColor=mix(centerColor,mix(vec3(.15,.635,.977),vec3(.842,.986,.965),roll),loom);
  float lantern=smoothstep(1302.,1348.,s)*(1.-smoothstep(1492.,1534.,s));
  float breaker=smoothstep(1492.,1534.,s)*(1.-smoothstep(1668.,1722.,s));
  float orbit=smoothstep(1668.,1722.,s)*(1.-smoothstep(1850.,1902.,s));
  float night=smoothstep(1850.,1902.,s)*(1.-smoothstep(2021.,2070.,s));
  centerColor=mix(centerColor,mix(vec3(.07,.778,.725),vec3(.968,1.,.463),roll),lantern);
  centerColor=mix(centerColor,mix(vec3(.986,.357,.265),vec3(1.,.941,.456),roll),breaker);
  centerColor=mix(centerColor,mix(vec3(.321,.491,.994),vec3(.442,.996,.978),roll),orbit);
  centerColor=mix(centerColor,mix(vec3(.907,.384,.807),vec3(1.,.965,.61),roll),night);
  float ribbon=sin(theta*26.)*.87+sin(theta*68.)*.29;
  float pool=x-ribbon+.091*bristle;
  col=mix(centerColor,lime,(water*.96+woodland*.14)*(1.-smoothstep(.45,.83,abs(pool))));
  // Pigment thins into fine threads, then joins the next broad stroke.
  float sweep=theta*55.+1.19*sin(bend)+x*.31;
  float milk=.5+.5*sin(sweep+.38*sin(curlPhase));
  float seam=abs(sheet.y+.23*sin(sweep))*.26-.43+.071*sin(curlPhase);
  float body=.018+.092*milk+.029*rake;
  float river=band(seam,-body,body);
  float comb=line(seam+body+.022,.007)+line(seam-body-.033,.011);
  vec3 current=mix(vec3(.063,.828,.683),vec3(.813,1.,.283),min(1.,woodland+water));
  current=mix(current,vec3(1.,.309,.186),fire*.78);
  current=mix(current,vec3(.991,1.,.238),flower+loom);
  current=mix(current,vec3(.19,.967,.976),prism);
  current=mix(current,vec3(1.,.493,.265),reef);
  current=mix(current,vec3(1.,.763,.224),orbit+lantern);
  current=mix(current,vec3(.383,.992,1.),night+breaker);
  col=mix(col,current,(.21+.56*milk)*river);
  col+=vec3(.19,.22,.32)*(.16+.69*milk)*comb;
  float lens=theta*99.+3.1*sheet.y+1.23*sin(bend);
  float pearl=sin(lens)+.43*sin(curlPhase+sheet.y*4.);
  float swirl=.5+.5*sin(theta*31.+sheet.y*3.7);
  col+=vec3(.113,.099,.169)*smoothstep(.12,1.4,pearl)*swirl;
  col=mix(col,vec3(1.,1.,.76),.42*swirl*line(1.-pearl,.093));
  float trim=.852-woodland*.217-.106*water-.085*fire-.03*salt;
  float b=flank-trim+.022*sin(theta*88.+x);
  vec3 lapis=mix(vec3(.056,.117,.27),vec3(.135,.502,.611),roll+.23*skiff);
  col=mix(col,lapis,smoothstep(-.03,-.01,b));
  col=mix(col,mix(vec3(.631,.027,.253),vec3(.991,.23,.402),rake),band(b,-.024,.042));
  col=mix(col,vec3(.097,.555,.66)+.29*roll,band(b,.046,.127));
  col=mix(col,vec3(.105,.169,.361)+.27*roll,band(b,.113,.191));
  col=mix(col,vec3(.36,.105,.412),band(b,.18,.218));
  col=mix(col,vec3(.027,.188,.299)+.133*roll,band(b,.219,.34));
  col=mix(col,leafGold(sheet,roll),line(b-.028,.016)+.8*line(b-.127,.006));
  col=mix(col,vec3(.034,.657,.665),band(b,-.126,-.074)*(.22+.56*milk));
  col=mix(col,vec3(1.,.36,.344),line(b+.069,.018*milk+.004)*(.53+.46*milk));
  col+=line(b+.032,.007)*vec3(.35,.29,.268)+line(b-.092,.004)*vec3(.31,.23,.18);
  col+=.088*bristle+.111*(skiff-.5)+.066*(oil-.5);
  // Skips and long ridges in the paint catch the sky at grazing angles.
  float scratch=smoothstep(.747,.82,toothMark+.185*bristle)*smoothstep(.53,.78,rake+.16*skiff);
  col+=scratch*mix(vec3(.61,.513,.313),vec3(-.29,-.20,-.106),step(.59,oil));
  float broken=grain(sheet*vec2(1.,4.1))+.19*streak+.105*oil;
  float flashStroke=smoothstep(.825,.88,broken)*smoothstep(.1,.73,rake+.22*bristle);
  col=mix(col,mix(vec3(.94,1.,.796),vec3(.69,.978,.939),woodland+water),.49*flashStroke);
  col*=1.-.112*smoothstep(.62,.978,flank);
  // Adjacent streams have different thickness. High ridges carry a fine
  // translucent lip; a step pulls up the blue-violet paint underneath.
  float ridge=7.6*sheet.y+1.88*sin(sweep)+.45*pearl;
  float cord=.5+.5*sin(ridge);
  // Smooth height, unlike the sharp pigment boundary: differentiating the
  // discrete band or the individual brush hairs would shimmer in motion.
  float bankHeight=exp(-31.*seam*seam);
  float level=.006*cord*cord+.011*rake+.025*bankHeight-.052*core*core;
  float drag=smoothstep(.022,.59,wake.a*(.86+.27*bristle+.24*skiff)-ink.g*.58);
  float fold=smoothstep(.007,.121,ink.b+.28*abs(wake.y));
  vec3 lower=mix(vec3(.172,.045,.326),vec3(.018,.583,.598),smoothstep(.13,.86,skiff+bristle));
  float thread=sin(18.3*sheet.y+2.8*rake+4.6*wake.a);
  col=mix(col,lower,drag*(.783+.157*thread));
  col+=vec3(.23,.114,.058)*fold*(1.-drag);
  col+=vec3(.57,.72,.874)*line(wake.a-.27-.07*thread,.016)*fold;
  vec3 fluidNormal=normalize(n-vec3(wake.y,0.,wake.z));
  vec3 bumped=relief(P,fluidNormal,level);
  bumped=normalize(bumped+vec3(.047*streak+.016*pearl,0.,.012*fine));
  vec3 reflection=reflect(-V,bumped);
  float grazing=fresnel(V,bumped);
  float shadow=worldShadow(P,n);
  float sunPatch=.59+.27*wash(objectP.xz*.57)+.12*sin(s*.94+x*.76);
  float direct=shadow*(1.-.77*woodland*smoothstep(.677,.86,sunPatch));
  float sunDot=max(0.,dot(bumped,sun));
  float hollow=smoothstep(.008,.19,-ink.g);
  float occlusion=1.-.53*hollow;
  float contact=(1.-smoothstep(.06,.88,length(P.xz-feet.xz)))/(1.+1.59*air);
  float castShade=1.-sunlight(P);
  vec3 deep=mix(vec3(.297,.414,.64),vec3(.321,.287,.54),woodland);
  vec3 shade=mix(deep,vec3(1.04,1.018,.965)*(.51+.69*sunDot),direct);
  shade=max(shade,vec3(.68,.76,.985)*prism+vec3(.66,.889,.861)*reef);
  col*=shade*occlusion;
  col+=vec3(.013,.031,.092)*(1.-direct)+.048*fold;
  col=mix(col,col*vec3(.184,.109,.282)+vec3(.027,.024,.098),
          max(castShade*(.39+.49*direct),.71*contact));

  // Project along the actual reflected ray. Near the boot a short ray keeps
  // the reflection attached to the sole; further out ripples shear the sky.
  float reach=mix(.84,5.8,smoothstep(.54,5.2,length(P.xz-feet.xz)));
  vec4 pick=reflectionView*vec4(P+reflection*reach,1.);
  vec2 uv=pick.xy/max(.01,pick.w)*.5+.5;
  float border=1.-smoothstep(.408,.501,max(abs(uv.x-.5),abs(uv.y-.5)));
  float glaze=clamp(.34+.61*rake+.23*cord+.36*drag+.15*river,0.,1.);
  float roughness=1.36-1.33*glaze+1.37*smoothstep(9.,26.,dist);
  vec3 seen=textureLod(reflectionMap,uv,roughness).rgb;
  vec3 sky=mix(vec3(.216,.294,.531),hazeColor(),smoothstep(.026,.51,reflection.y));
  seen=mix(sky,seen,border*smoothstep(.1,1.,pick.w));
  float glassiness=.083+.19*glaze+.46*grazing+.22*drag+.12*fold;
  glassiness+=(.24+.16*glaze)*(1.-smoothstep(.53,1.95,length(P.xz-feet.xz)));
  glassiness*=1.-.81*smoothstep(9.,33.,dist);
  glassiness*=.54+.46*smoothstep(-.14,.14,reflection.y);
  // Dark objects attenuate the diffuse return; reflected light remains
  // visible in shadow. Bright glints on the clear coat retain their colour.
  col=mix(col,seen*vec3(.976,1.,1.032),clamp(glassiness,0.,.85));
  col+=max(vec3(0.),seen-.63)*vec3(.21,.238,.266)*glaze;
  float whitecap=varnish(V,bumped,sun,.166-.074*glaze);
  float window=varnish(V,bumped,normalize(vec3(-.19,.485,-.846)),.093);
  float ribbonLight=smoothstep(.54,.886,reflection.y+.052*bristle);
  float glint=whitecap*1.38+window*.58+.31*ribbonLight*(.37+.63*glaze);
  col+=vec3(1.,.952,.758)*glint*direct*(1.-.91*castShade);
  col+=vec3(.61,.86,.997)*fold*(.81*grazing+.32*ribbonLight+.12*sunDot);
  col+=vec3(.092,.121,.15)*grazing;
  float edgeLight=line(reflection.y-.56-.061*streak,.014);
  col+=vec3(.497,.588,.612)*edgeLight*glaze*(.21+.57*fold+.38*core)*(.27+.73*direct);
  // Tiny air pockets travel in the wet layer. Their shaded lower edge and
  // crescent catchlight are both resolved only in the foreground.
  vec2 beads=sheet*vec2(6.,3.);
  vec2 cell=floor(beads);
  vec2 jitter=textureLod(tooth,(cell+.5)/256.,0.).rr;
  jitter.y=textureLod(tooth,(cell+52.5)/256.,0.).r;
  vec2 bead=fract(beads)-.25-.5*jitter;
  float size=.057+.061*jitter.y;
  float ring=length(bead);
  float dots=smoothstep(.886,.986,jitter.x)*(1.-smoothstep(5.,10.,dist));
  col*=1.-.36*dots*(1.-smoothstep(.6*size,1.22*size,ring));
  col+=dots*vec3(.81,.95,1.)*(1.-smoothstep(.014,.062,length(bead+vec2(.031,.035))));
  // The opening pressure ridge lights first. After release the entrained
  // pigment follows the wave solver, not the current position of the boots.
  float foam=smoothstep(.026,.28,wake.a+.36*abs(wake.x)+ink.b*.72);
  float phosphor=foam*(.27+.73*smoothstep(.1,.63,skiff+.26*thread+.32*fold));
  vec3 luminous=mix(vec3(.07,1.,.93),vec3(1.,.24,.61),smoothstep(-.26,.41,thread-.49*ink.g));
  col+=phosphor*(.67*luminous+.46*fold)+paintLight(P,bumped)*(.53+.47*direct);
  // The same world-space impulse travels across the paint and the banks.
  if (palmWave.w>=0.) {
    float ringDistance=length(P.xz-palmWave.xz)-palmWave.w;
    float raised=1.-smoothstep(.03,.48,abs(ringDistance+.15*wide));
    col+=vec3(.52,.31,.107)*raised*(1.-smoothstep(4.,17.,palmWave.w));
  }
  if (dyeHit.w>=0.) {
    vec2 off=P.xz-dyeHit.xz;
    float age=dyeHit.w;
    float edge=length(off)+.19*(rake-.5)+.083*bristle-1.43*sqrt(age);
    float stain=(1.-smoothstep(.41,1.25,age))*smoothstep(.0,.058,age);
    vec3 dye=mix(vec3(.096,.26,.814),vec3(1.,.088,.52),smoothstep(-.36,.42,wide+streak));
    col=mix(col,dye,.39*stain*(1.-smoothstep(-.24,.0,edge)));
    col+=vec3(.13,.61,.61)*stain*(1.-smoothstep(.012,.12,abs(edge)));
  }
`

const stonePaint = `
  float size=.097+.218*ink.b;
  col=rock(st,size);
  vec2 film=stream(st,.61);
  float rough=brush(film*vec2(.36,1.07));
  float arch=film.y*size*6.28319;
  float depth=.22*sin(arch)+.081*cos(3.*arch+.4)+.071*wash(film*.49);
  n=relief(P,n,depth);
  float light=dot(n,sun);
  float glaze=pow(max(0.,dot(n,normalize(V+sun))),12.);
  float rim=pow(1.-clamp(dot(n,V),.0,1.),3.);
  float direct=worldShadow(P,n);
  float toothMark=grain(film*vec2(.37,13.));
  float face=(.61+.4*smoothstep(-.38,.71,light))*(.92+.15*wash(st*.19));
  col*=face*mix(.59,1.19,ink.r)*(.71+.34*direct);
  vec3 r=reflect(-V,n);
  float sheen=smoothstep(.18,.91,r.y)*(.67+.56*rough);
  float leaf=smoothstep(.33,.77,col.r+.24*toothMark+.19*rough);
  col*=.79+.28*smoothstep(-.54,.69,light)+.057*toothMark;
  col+=glaze*vec3(.32,.235,.19)*direct;
  col+=vec3(.139,.212,.298)*(rim+.81*sheen)*(.45+.67*direct);
  col+=vec3(.73,.633,.46)*varnish(V,n,sun,.21)*direct*(.56+.69*leaf);
  col+=vec3(.32,.393,.482)*smoothstep(.91,.995,dot(r,normalize(vec3(.32,.76,.48))))*(.39+.64*leaf);
  col+=vec3(.093,.131,.186)*(1.-smoothstep(-22.,-5.,P.y));
  col+=ink.g*vec3(.026,.082,.091);
  col=mix(col,vec3(.366,.449,.699),.37*(1.-smoothstep(-21.,-5.,P.y)));
`

// The twenty tiles share both index buffers and the across-road coordinate.
// Only position, normal and the longitudinal paint coordinates vary by tile.
export const tileLength=104
const rows=tileLength*6.5, cols=60, skip=6, vertices=(rows+1)*(cols+1)
function topology(step) {
  const indices=new Uint16Array(Math.ceil(rows/step)*cols*6)
  let k=0
  for (let j=0;j<rows;j+=step) {
    for (let i=0;i<cols;i++) {
      const a=j*(cols+1)+i, b=Math.min(rows,j+step)*(cols+1)+i
      indices[k++]=a; indices[k++]=a+1; indices[k++]=b
      indices[k++]=a+1; indices[k++]=b+1; indices[k++]=b
    }
  }
  return new BufferAttribute(indices,1)
}
const closeIndex=topology(1), farIndex=topology(skip)
const across=new BufferAttribute(new Uint8Array(vertices),1,true)
for (let i=0;i<vertices;i++) across.array[i]=Math.round((i%(cols+1))*255/cols)

export function buildRibbon(group,paint,from,to) {
  const cliff=new ReflectedForms(), fringes=new ReflectedForms()
  const p=V(), count=Math.round((to-from)*3.4)
  const at=u=>from+(to-from)*u
  const rand=randomStream(from*53+1629)
  const geometry=new BufferGeometry()
  const xyz=new BufferAttribute(new Float32Array(vertices*3),3)
  const uv=new BufferAttribute(new Float32Array(vertices*2),2)
  for (let j=0;j<=rows;j++) {
    const s=at(j/rows), w=width(s)
    for (let i=0;i<=cols;i++) {
      const u=i/cols, x=w*(2*u-1), k=j*(cols+1)+i
      surface(s,x,p)
      const ridges=Math.max(0,Math.abs(x)-2.83)*(.016+.029*Math.cos(u*107+s*.59))
      xyz.setXYZ(k,p.x,p.y+ridges,p.z)
      uv.setXY(k,x,s)
    }
  }
  geometry.setAttribute('position',xyz)
  geometry.setAttribute('uv',uv)
  geometry.setAttribute('pigment',across)
  geometry.setIndex(closeIndex)
  geometry.computeVertexNormals()
  const road=new Mesh(geometry,paint(paintRoad,{move:movePaint}))
  const far=new BufferGeometry()
  far.attributes=geometry.attributes
  far.setIndex(farIndex)
  const distant=new Mesh(far,road.material)
  for (const part of [road,distant]) {
    part.layers.set(receiverLayer)
    part.userData.noShadow=true
    group.add(part)
  }
  for (const side of [-1,1]) {
    cliff.grid(count,19,(u,v)=>{
      const s=at(u), x=width(s)
      surface(s,side*x,p)
      const depth=v*(6.16+1.24*Math.cos(s*.22)+1.6*Math.sin(s*.17))
      const cut=(.191+.104*Math.sin(s*.62))*Math.sin(v*16)-v*1.03
      cliff.point(p.x+side*cut,p.y-depth+.042,p.z,s,-depth-.44*v,0xff98eb)
    })
    // Dry ends stand free of the ribbon. Each stroke has a serrated end and a
    // thin return down the outside rather than a perfectly extruded rail.
    const palette=[0x94bad0,0xfa3f76,0xffb52d,0xf2ff87,0x42d9cc,0x203665,0xffef8a]
    for (let s=from+rand();s<to;s+=.34+rand()*.83) {
      const size=.58+rand()*2.18, spread=.057+.32*rand(), elevation=.065+.21*rand()
      const tint=palette[Math.floor(rand()*palette.length)]
      const skew=rand()*.23
      fringes.grid(3,7,(u,v)=>{
        const d=s+v*size, off=width(d)-.14+v*(.13+skew)+spread*u*(1-.9*v)
        surface(d,side*off,p)
        fringes.point(p.x,p.y+elevation*v*v+.026-.23*u*u*(1-v),p.z,d,u,tint)
      })
    }
  }
  group.add(cliff.mesh(paint(stonePaint)),fringes.mesh(paint(`
    vec2 wet=stream(st,.21);
    col=ink*(.69+.26*grain(wet*vec2(.56,12.))+.13*n.y);
    col+=.19*smoothstep(.42,.88,wet.y)*(.66+.34*sin(wet.x*1.41));
  `)))
  return s=>{
    const perMetre=rows/(to-from)
    const first=Math.max(0,Math.floor((s-11-from)*perMetre))
    const split=Math.max(0,Math.min(rows,Math.ceil((s+21-from)*perMetre/skip)*skip))
    const row=cols*6
    road.visible=first<split
    road.geometry.setDrawRange(first*row,Math.max(0,split-first)*row)
    distant.visible=split<rows
    far.setDrawRange(Math.ceil(split/skip)*row,Infinity)
  }
}

// The underside is a genuine opening. The neighbouring aperture shows the
// opposite ridge across the cloud layer, never a texture painted on the gate.
function arch(x,depth) {
  const tip=(dx,h,slope)=>h-slope*Math.sqrt(1.65+dx*dx)
  const a=tip(x+6.3-1.17*Math.cos(depth*.24),19.7,1.39)
  const b=tip(x-20.5,11.6,1.29), c=tip(x+38,13.5,1.62)
  // Round the cusps where adjacent streams of pigment have folded together.
  const join=(l,r)=>Math.max(l,r)+Math.max(0,6.2-Math.abs(l-r))**2/24.8
  return join(join(a,b),c)+1.02*Math.sin(x*.43+depth*.12)+1.08*Math.sin(x*.28)+.0036*(depth-80)**2
}
function faultZ(x,h) {
  const fold=h+.56*Math.sin(x*.35+h*.13)+.23*Math.cos(x*.71-h*.4)
  return (1-Math.exp(-h*.47))*(3.1+.84*Math.sin(x*.38))+.93*Math.sin(fold*.393+x*.02)
    +.32*Math.sin(fold*1.127)+.198*Math.cos(fold*2.14+x*.07)
}

// The separate strips of gold and the underlying face must be carried by
// exactly the same swell. Keep the opening itself fixed at road level.
const heave = `
  float weight=smoothstep(2.,12.,position.y);
  float a=position.x*.32-position.y*.21-clock*1.12;
  float b=.57*position.x+.43*position.y-clock*1.79+.52*sin(a);
  P.y+=weight*(.47*sin(a)+.23*sin(b));
  N.x-=N.y*weight*(.15*cos(a)+.23*(.57+.166*cos(a))*cos(b));
`

// The ledges are built up across the grain. Their overhangs trap a deep
// purple shadow; a fine edge of sky is reflected by the opposite bevel.
const mountainPaint=`
  vec2 q=stream(st,.32);
  float washout=wash(q*vec2(.23,.69));
  float drag=brush(q*vec2(.41,.86));
  float stratum=st.y+.39*sin(st.x*.28+st.y*.31)+.12*washout;
  float ledge=sin(stratum*1.61+.28*sin(stratum*3.2));
  float lip=smoothstep(.4,.97,ledge);
  float pooling=smoothstep(.35,.96,-ledge);
  float cleft=grain(vec2(q.x*.42,st.y*7.8));
  float raised=.115*ledge+.057*lip+.034*washout+.024*drag+.014*cleft;
  n=relief(P,n,raised);
  float sunlit=worldShadow(P,n);
  float incidence=smoothstep(-.52,.78,dot(n,sun));
  vec3 reflected=reflect(-V,n);
  float glaze=smoothstep(.35,.92,reflected.y+.21*drag);
  float edge=fresnel(V,n);
  float back=1.-ink.r;
  vec3 rockFace=rock(st,.097+.218*ink.b);
  float chiselled=smoothstep(.63,.89,cleft+drag*.28)*lip;
  col=rockFace*(.67+.38*incidence+.21*washout+.23*drag+.1*lip);
  col=mix(col,vec3(.046,.049,.168),.29*pooling+.13*back);
  col*=mix(.44,1.,ink.r)*(.66+.38*sunlit);
  col+=vec3(.19,.29,.46)*(.53*glaze+.64*edge+.21*chiselled)*(.42+.58*sunlit);
  float west=varnish(V,n,normalize(vec3(.57,.75,.38)),.24);
  col+=vec3(.73,.83,1.)*west*(.36+.49*lip);
  col+=vec3(1.,.751,.47)*varnish(V,n,sun,.186)*sunlit;
  col+=vec3(.13,.148,.263)*(1.-smoothstep(-16.,-2.,P.y));
  col+=paintLight(P,n);
`

function mountains(group,paint) {
  const peaks=new ReflectedForms(), leaves=new ReflectedForms(), material=paint(mountainPaint,{move:heave})
  const mouth=69, exit=91
  for (const [depth,direction] of [[mouth,-1],[exit,1]]) {
    peaks.grid(220,99,(u,v)=>{
      const x=u*152-76, h=v*(29+25*v)
      const y=arch(x,depth)+h*(1+.063*Math.cos(x*.213))
      peaks.point(x,y,-depth-direction*(faultZ(x,h)-faultZ(x,0)),x,h,0xf80000)
    })
  }
  peaks.grid(220,25,(u,v)=>{
    const x=u*152-76, depth=mouth+(exit-mouth)*v
    const tuck=Math.sin(v*Math.PI)
    const crease=tuck*(.57*Math.sin(x*.91+depth*.28)+.26*Math.cos(depth*1.25+x*.31))
    peaks.point(x,arch(x,depth)+crease,-depth,depth,x*.84+crease*.5,0x690000)
  })
  // Long, individually broken seams of metallic leaf and wet lacquer. They
  // follow the folds instead of reading as a periodic noise texture.
  for (const [rise,w,tint] of [[.65,.16,0x6b779c],[2.98,.24,0xffb550],[3.34,.067,0xffffa7],
    [6.38,.82,0xe9296e],[7.28,.055,0xfa7142],[8.9,.52,0x14cccc],[11.46,.091,0x79ebe7],
    [13.81,.36,0xffaf35],[16.71,.63,0x0b4866],[19.41,.66,0xfc3980],[21.5,.27,0xffc563]]) {
    leaves.grid(345,4,(u,v)=>{
      const x=u*132-66
      const loaded=.71+.52*Math.sin(x*.39+rise)+.24*Math.sin(x*.87-rise)
      const h=rise+.29*Math.sin(x*.22+rise)+.11*Math.cos(x*.61+rise)+w*v*(.68+loaded)
      const roll=.17+.16*loaded*Math.sin(v*Math.PI)-.22*v**5
      leaves.point(x,arch(x,mouth)+h*(1+.063*Math.cos(x*.213)),
        -mouth+faultZ(x,h)-faultZ(x,0)+roll,x,h,tint)
    })
  }
  group.add(peaks.mesh(material),leaves.mesh(paint(`
    vec2 stroke=stream(st,.26);
    float dry=grain(stroke*vec2(2.,24.))*.48+wash(stroke*.32);
    n=relief(P,n,.034*dry+.061*sin(st.y*5.+.35*st.x));
    float glint=varnish(V,n,sun,.31);
    float wave=.5+.5*sin(stroke.x*.55+stroke.y*2.+sin(.42*stroke.x));
    col=ink*(.53+.28*dry+.24*dot(n,sun)+.44*wave)+vec3(.39,.27,.14)*glint;
    if (ink.r>.92 && ink.g>.48) col=leafGold(stroke,glint+.68*wave);
    col+=vec3(.3,.224,.15)*smoothstep(.79,.98,wave)*smoothstep(.38,.71,dry);
    col+=vec3(.8,.73,.55)*varnish(V,n,normalize(vec3(.52,.81,.36)),.17);
    col*=.69+.28*worldShadow(P,n);
  `,{move:heave})))
  const ridges=new ReflectedForms()
  for (const side of [-1,1]) {
    for (let ridge=0;ridge<3;ridge++) {
      ridges.grid(136,52,(u,v)=>{
        const d=u*138-34, h=v*(27+21*v)
        const high=6+ridge*11+8.7*Math.sin(d*.103+side*1.48+ridge)+3.16*Math.sin(.231*d+side+ridge)
        const crest=high+1.51*Math.cos(d*.451+ridge)+.47*Math.sin(d*.82+side)
        const fold=h+.61*Math.cos(d*.35+h*.12)+.46*Math.sin(d*.23-h*.29)
        const x=19.5+ridge*12.1+5.1*Math.sin(.131*d-side+ridge)+2.3*Math.cos(fold*.39+side)
          +.63*Math.cos(fold*1.074)+.21*Math.sin(fold*2.21)+2.17*Math.exp(-h*.89)
        ridges.point(side*x,crest-h,-d,d,-fold,0xfa061a)
      })
    }
  }
  // Short overlapping spurs rise out of the clouds in front of the long
  // skyline. Their turnbacks are continuous, including the sunward face.
  for (const [side,s,inset,reach,height] of [
    [-1,14,12,13,12],[1,31,14,15,15],[-1,49,15,14,10],[1,57,16,11,8],
  ]) {
    ridges.grid(32,24,(u,v)=>{
      const t=2*u-1, d=s+t*reach
      const a=(v-.5)*Math.PI, crown=Math.cos(a)*(1-t*t)
      const x=inset+(3.5+.7*Math.sin(7*t+s))*Math.sin(a)+1.35*Math.sin(t*4+side)
      const h=crown*(height+2.7*Math.sin(t*5+s)+.67*Math.cos(t*11))
      ridges.point(side*(x+.26*Math.sin(h*1.91)),-7.2+h,-d,d,1.2*(h-height*crown)-6*crown,0xe90a3f)
    })
  }
  group.add(ridges.mesh(material))
}

export function buildSky(scene,paint) {
  const sky=new Forms()
  sky.grid(44,20,(u,v)=>{
    const az=tau*u, alt=(v-.5)*Math.PI, r=190*Math.cos(alt)
    sky.point(r*Math.sin(az),190*Math.sin(alt),r*Math.cos(az),u,v)
  },true)
  const dome=sky.mesh(paint(`
    vec3 ray=-V;
    vec3 haze=hazeColor();
    float high=smoothstep(.01,.72,ray.y);
    vec3 peach=mix(vec3(1.,.812,.694),vec3(1.,.706,.535),canopy);
    col=mix(haze,peach,smoothstep(-.04,.18,ray.y));
    col=mix(col,vec3(.298,.457,.834),high*.89);
    float flare=max(0.,dot(ray,normalize(vec3(-.38,.32,-1.))));
    vec2 field=ray.xz/max(.085,abs(ray.y));
    vec2 q=field*vec2(1.23,2.32)+vec2(clock*.015,41.);
    float cloud=wash(q)+.14*grain(q*4.3)+.045*brush(q);
    float puff=smoothstep(.46,.684,cloud+.09*grain(q*8.));
    vec3 cream=mix(vec3(.943,.714,.747),vec3(1.,.969,.817),smoothstep(.49,.809,cloud));
    col=mix(col,cream,puff*smoothstep(.035,.28,ray.y));
    col+=vec3(.308,.186,.071)*pow(flare,13.)+vec3(1.,.839,.581)*pow(flare,270.);
    vec3 sea=mix(vec3(.265,.344,.58),vec3(.814,.84,.924),puff);
    col=mix(col,sea,1.-smoothstep(-.39,.0,ray.y));
    vec3 sunset=mix(haze,vec3(.343,.076,.382),smoothstep(.0,.47,ray.y));
    float later=smoothstep(493.,549.,meter)*(1.-smoothstep(1112.,1189.,meter));
    float ocean=smoothstep(947.,1030.,meter);
    vec3 upper=mix(sunset,mix(haze,vec3(.014,.246,.376),smoothstep(.04,.68,ray.y)),ocean);
    col=mix(col,upper+.137*puff+.184*pow(flare,37.),later*.93);
    vec3 crown=mix(vec3(.047,.089,.298),vec3(.65,.082,.247),smoothstep(1472.,1533.,meter));
    crown=mix(crown,vec3(.135,.056,.311),smoothstep(1650.,1714.,meter));
    crown=mix(crown,vec3(.044,.012,.112),smoothstep(1828.,1890.,meter));
    float dusk=smoothstep(1294.,1360.,meter)*(1.-smoothstep(2006.,2070.,meter));
    col=mix(col,mix(haze,crown,smoothstep(-.06,.47,ray.y))+.084*puff,dusk);
    // Pleated veils over the lanterns and the last ink falls. Each layer
    // has its own hem, stretch and wind speed, seen in the wet road too.
    float veil=smoothstep(1310.,1378.,meter)*(1.-smoothstep(1465.,1527.,meter))
      +smoothstep(1826.,1892.,meter)*(1.-smoothstep(2004.,2064.,meter));
    if (veil>0. && ray.y>-.08) {
      float bearing=atan(ray.x,-ray.z);
      vec3 curtain=vec3(0.);
      for (int i=0;i<3;i++) {
        float k=float(i);
        float a=bearing*(4.+2.*k)+2.4*k+clock*(.18-.16*k);
        float pleat=sin(a+.72*sin(3.*a+.53*clock));
        float h=ray.y-.056-.09*k-.072*pleat-.036*sin(a*5.+clock*.64);
        float strands=grain(vec2(31.*a+1.8*pleat+2.3*h,clock*.35+k));
        float fire=smoothstep(-.014,.014,h)*exp(-max(0.,h)*9.);
        float drape=smoothstep(-.021,.048,h)*(1.-smoothstep(.04,.42,h));
        vec3 tint=mix(vec3(.023,.94,.69),vec3(.67,.11,.81),smoothstep(.014,.22,h)+.09*k);
        curtain+=tint*(.51*fire+.58*drape)*(.28+.89*strands);
      }
      col+=curtain*veil*smoothstep(-.08,.036,ray.y)*(1.-col*.73);
    }
  `,{move:'P+=cameraPosition;',fog:false}))
  dome.userData.noShadow=true
  dome.frustumCulled=false
  dome.renderOrder=10
  scene.add(dome)
}

export function buildPass(group,paint) {
  mountains(group,paint)
}
