import { DynamicDrawUsage, Group, InstancedMesh, Matrix4, Quaternion } from 'three'
import { Forms, V, tau } from './forms.js'
import { bank, centre, lerp, smoothstep, surface, surfaceNormal } from './route.js'
import { flight, handDepth } from './race.js'
import { Gait, footArc } from './gait.js'

const plum = 0x472142, orange = 0xf58028, dark = 0x1b1026
const muzzle = V(1.065,1.159,-1.117)
const coat = `
  float enamel=smoothstep(.18,.48,base.b-base.r+.2*base.g);
  float orangeSkin=smoothstep(.33,.62,base.r-base.b);
  float translucent=smoothstep(.57,.83,base.r)*(1.-smoothstep(.48,.83,base.g));
  float ivory=smoothstep(.76,.96,min(base.r,base.g));
  // Object coordinates keep the fine mottling attached to the skin across
  // the UV seam, even when the tail twists and the boots roll through a step.
  vec2 dermis=objectP.xy+objectP.z*vec2(.65,-.41);
  float spots=wash(dermis*14.7);
  float pores=grain(dermis*83.);
  float fleck=smoothstep(.698,.875,spots+.1*pores);
  float stria=brush(st*vec2(8.,3.4));
  base*=1.+orangeSkin*(.24*(spots-.5)-.31*fleck);
  base=mix(base,base*vec3(.83,1.24,1.086),.54*enamel*smoothstep(.38,.81,spots));
  vec3 nn=relief(P,n,(.0011*pores+.00176*spots+.0025*enamel*stria)*(1.-ivory));
  float light=dot(nn,sun);
  float front=clamp(dot(nn,V),0.,1.);
  float rim=pow(1.-front,2.48);
  float lit=sunlight(P+n*.018);
  float day=worldShadow(P,n);
  float key=smoothstep(-.59,.79,light)*(.29+.71*lit)*(.36+.64*day);
  float sky=.5+.5*nn.y;
  float transmitted=pow(max(.0,dot(-V,sun)),2.)*translucent;
  vec3 reflected=reflect(-V,nn);
  vec3 fill=mix(vec3(.305,.201,.294),vec3(.816,.727,.805),sky);
  vec3 warm=vec3(.65,.53,.357)*key;
  vec3 cool=mix(vec3(.953,.902,.255),vec3(.079,.783,.929),canopy);
  float bounce=max(0.,.26-.77*nn.y)*exp(-.62*max(0.,P.y-feet.y));
  col=base*(fill+warm+cool*bounce*.428)*(.71+.29*lit);
  col+=vec3(.069,.042,.021)*orangeSkin+vec3(.031,.036,.079)*(.95-.71*key);
  col+=vec3(.091,.074,.145)*enamel*(.61+.72*sky);
  col+=vec3(.465,.121,.038)*transmitted*(.23+.77*rim)*(.47+.53*day);
  col+=vec3(.162,.06,.032)*canopy*max(.0,.5-.5*nn.z);
  col+=vec3(.152,.094,.017)*orangeSkin*(1.-front);
  // Broad diffuse return under a narrow, wet clearcoat. Wet shell and eye
  // enamel have a much sharper reflected window than the porous body.
  float gloss=max(enamel,ivory);
  float gilt=varnish(V,nn,sun,.285-.141*gloss);
  float window=varnish(V,nn,normalize(vec3(.624,.65,.395)),.203-.11*gloss);
  float shine=varnish(V,nn,normalize(vec3(-.443,.52,.73)),.099-.046*gloss);
  float hood=smoothstep(.267,.72,reflected.y);
  vec3 edgeLight=mix(vec3(.105,.276,.471),vec3(1.,.68,.286),smoothstep(-.52,.71,light)*day);
  col+=edgeLight*rim*(.55+.66*lit)+vec3(.081,.151,.219)*hood*(.69+.59*gloss);
  col+=vec3(1.,.768,.467)*gilt*lit*(1.15+.61*gloss)*day;
  col+=vec3(.61,.793,1.)*(window*.49+shine*.92)*(.64+.58*gloss);
  col+=surge*rim*vec3(.083,.539,.523);
  vec3 toFlash=flare.xyz-P;
  float spill=max(0.,dot(nn,toFlash))+.09;
  col+=vec3(1.,.59,.29)*flare.w*spill/(.26+dot(toFlash,toFlash));
  col=mix(col,base*(.76+.39*sky)+.41*shine,ivory*.65);
  col+=paintLight(P,nn)*(.72+.56*gloss);
`

function plumes(forms) {
  for (const side of [-1,1]) {
    for (let k=0; k<3; k++) {
      const angle = [.22,.73,1.29][k], len = [.66,.685,.56][k]
      const dx = side*Math.sin(angle), dy = Math.cos(angle)
      const baseX = side*(.236+k*.03), baseY = 1.785-k*.07
      const feather = (along, offset, z) => [baseX+dx*len*along-dy*offset,
        baseY+dy*len*along+dx*offset, .014+k*.04+.142*along*along+z]
      forms.grid(6,44,(u,v) => {
        const radius = .086*Math.pow(Math.sin(Math.PI*v),.56)*(.96+.11*Math.cos(77*v))
        const f = (u*2-1)*radius
        const p = feather(v,f,.025*Math.sin(u*Math.PI)+.007*Math.sin(v*68-1.6*Math.abs(2*u-1)))
        forms.point(...p,u,v, v<.2?0xd22956:0xff5f90)
      })
      forms.stroke([[...feather(0,0,0),.023],[...feather(.6,0,.035),.009],[...feather(.976,0,0),0]],0xff9fa3,{sides:6})
      for (let j=0;j<10;j++) {
        const t=.088+j*.076
        for (const flip of [-1,1]) {
          const r=flip*.113*Math.sin(Math.PI*(t+.063))**.67
          const color=j%3===0?0xff80a0:j>5?0xff4b77:0xe53550
          forms.stroke([[...feather(t,.0,.014),.011],[...feather(t+.058,r*.78,.002),.023],
            [...feather(t+.151,r,.015),.011],[...feather(t+.187,r*.87,.024),.001]],color,{steps:6,sides:5,depth:.43})
        }
      }
    }
  }
}

// Both the skin and the three pauldrons follow this continuous silhouette.
const rings = [
  [.512,.02,.02,.09],[.56,.26,.27,.08],[.66,.397,.369,.056],[.825,.485,.44,.038],
  [1,.509,.469,.017],[1.16,.48,.456,-.006],[1.34,.418,.409,-.055],
  [1.51,.382,.398,-.087],[1.642,.403,.422,-.123],[1.77,.38,.366,-.108],
  [1.881,.329,.286,-.09],[1.958,.209,.185,-.079],[2.002,.06,.065,-.074],[2.004,0,0,-.074],
]

function torso(forms) {
  forms.grid(36,rings.length-1,(u,v,i,j) => {
    const [y,w,d,z] = rings[j], a = u*tau
    forms.point(w*Math.sin(a),y,z+d*Math.cos(a),u,v,Math.cos(a)<-.68?0xffbc63:orange)
  },true)
  for (const side of [-1,1]) {
    forms.oval([side*.334,1.72,-.302],[.066,.096,.071],0xffb852)
    forms.oval([side*.352,1.726,-.319],[.053,.079,.064],dark)
    forms.oval([side*.373,1.762,-.275],[.017,.018,.013],0xffffff,0,9)
    forms.oval([side*.115,1.636,-.524],[.014,.015,.008],0x773129,0,8)
  }
  forms.stroke([[-.34,1.603,-.32,.005],[-.21,1.564,-.466,.009],[0,1.556,-.52,.008],[.21,1.564,-.466,.009],[.34,1.603,-.32,.005]],0x723029,{sides:5})
}

function blaster(forms) {
  forms.stroke([[.32,1.344,-.093,.138],[.503,1.147,.056,.131],[.614,.991,.029,.104],[.706,1.013,-.077,.075]],orange)
  forms.oval([.711,1.041,-.067],[.107,.089,.128],orange)
  for (let i=0; i<3; i++) forms.oval([.77,1.005+i*.047,-.099],[.073,.031,.053],0xff9034,-.25,10)
  const sea = 0x168992, jade = 0x3ab5ac
  forms.stroke([[.641,.769,-.11,.075],[.663,1.006,-.108,.064],[.682,1.25,-.165,.072]],dark)
  forms.stroke([[.798,.795,-.221,.098],[.757,.796,.027,.077],[.714,.832,.153,.051],[.654,.939,.208,.012]],jade)
  forms.oval([.685,.974,-.365],[.286,.356,.386],sea,0,26)
  forms.oval([.747,.975,-.355],[.257,.317,.322],jade)
  const coil = []
  for (let i=0; i<37; i++) {
    const f = i/36, a = f*tau*1.48-.75, r = .275*(1-f)+.014
    coil.push([.922+.087*Math.sqrt(f),.98+r*Math.cos(a),-.347+r*Math.sin(a),.043-.024*f])
  }
  forms.stroke(coil,0x138587,{steps:58,sides:8,axis:V(1,0,0)})
  forms.stroke(coil.map(([x,y,z,r])=>[x+.027,y+.012,z,r*.35]),0x42c5b9,{steps:48,sides:6,axis:V(1,0,0)})
  for (let j=0;j<11;j++) {
    const a=j*.295-.69
    forms.oval([.748+.19*Math.sin(a),.974+.306*Math.cos(a),-.144+.119*Math.sin(a)],[.026,.043,.032],
      j%4===0?0xf9bd52:0x42b9ab,a,9)
  }
  forms.oval([.866,1.107,-.619],[.05,.099,.095],0xfbb037)
  forms.oval([.897,1.113,-.628],[.031,.057,.052],dark)
  forms.oval([.915,1.138,-.592],[.012,.014,.015],0xffffff,0,8)
  const bell = [[.754,1.019,-.476,.266],[.851,1.053,-.694,.202],[.969,1.085,-.829,.148],
    [1.015,1.104,-.903,.143],[1.055,1.147,-1.062,.254],[1.064,1.158,-1.111,.259]]
  const axis = V(0,1,0)
  forms.stroke(bell.slice(0,4),sea,{axis,sides:24})
  forms.stroke(bell.slice(2),0x8e2668,{axis,sides:24})
  forms.stroke([[.94,1.076,-.788,.162],[.984,1.091,-.85,.157]],0x99d16b,{axis,sides:24})
  forms.stroke([[1.052,1.144,-1.048,.248],[1.057,1.15,-1.074,.273],[1.063,1.157,-1.11,.268],
    [muzzle.x,muzzle.y,muzzle.z,.215]],0xf3399d,{axis,sides:28})
}

function armour(paint) {
  const shell=new Forms()
  // Wrap down the back, then roll the free edge under. Each upper plate
  // stands proud of the next seam; the lowest arch clears the tail root.
  const plates=[[1.69,1.318,1.64],[1.458,1.036,1.218],[1.169,.807,.954]]
  for (const [top,bottom,arc] of plates) {
    shell.grid(54,26,(u,v)=>{
      const x=2*u-1, edge=Math.min(1,v*26/23)
      const a=x*arc*(.66+.34*smoothstep(edge,0,.77))
      const scallop=.047*Math.cos(tau*x)+.011*Math.cos(2*tau*x)
      const y=lerp(top-.114*x*x,bottom+scallop+.056*x*x,edge)-.015*smoothstep(v,23/26,25/26)
      let j=1
      while (rings[j][0]<y) j++
      const lo=rings[j-1], hi=rings[j], t=(y-lo[0])/(hi[0]-lo[0])
      const lip=.111*edge-.065*smoothstep(v,23/26,1)
      const ridge=.012*Math.cos(3*a)+.004*Math.cos(13*a)
      const r=lip+ridge+.007-.036*x**12
      const width=lerp(lo[1],hi[1],t)+r
      const depth=lerp(lo[2],hi[2],t)+r
      shell.point(width*Math.sin(a),y,lerp(lo[3],hi[3],t)+depth*Math.cos(a),u,v*26/23)
    })
  }
  return shell.mesh(paint(`
    float across=2.*st.x-1.;
    float side=1.53*(1.-abs(across));
    float edge=1.-st.y;
    float d=min(edge,side)-.032*pow(max(0.,1.-abs(edge-side)/.128),2.);
    vec2 q=vec2(across,st.y+.028*sin(6.*across));
    float fibres=brush(q*vec2(2.2,1.8));
    float flakes=wash(q*vec2(28.,7.));
    float ridges=cos(65.*d)*band(d,.005,.32);
    vec3 nn=relief(P,n,.0027*fibres+.0017*flakes+.0032*ridges);
    vec3 r=reflect(-V,nn);
    float f=1.-clamp(dot(nn,V),0.,1.);
    float sky=smoothstep(-.8,.84,r.y);
    float light=worldShadow(P,n)*sunlight(P+n*.012);
    float gloss=varnish(V,nn,sun,.158)*light;
    float facing=dot(r,normalize(vec3(.87,.35,-.16)));
    float film=8.*f+5.4*r.y+3.7*r.x+1.3*flakes+.34*fibres;
    vec3 pearl=vec3(.635,.717,.812)+vec3(.122,.094,.081)*cos(film+vec3(.1,2.15,4.32));
    pearl+=vec3(.17,.27,.29)*smoothstep(.23,.48,r.y)-vec3(.082,.096,.056)*smoothstep(.55,.78,r.y);
    pearl+=.092*fibres+.067*flakes;
    // Two layers of opal. The buried mosaic shifts under the polished
    // surface with the eye; each island fires at a different viewing angle.
    vec2 bed=q*vec2(6.,3.6)+objectP.y*vec2(2.,5.);
    float buried=grain(bed+.86*r.xy+flakes*.32);
    float island=grain(bed*1.71-.39*r.zy);
    float fire=smoothstep(.41,.72,buried+.27*island);
    vec3 spectrum=.5+.5*cos(vec3(0.,2.09,4.19)+6.8*buried+4.3*island+3.6*r.x+2.*r.y);
    vec3 opal=mix(vec3(.166,.228,.45),vec3(.84,.958,1.),spectrum);
    pearl=mix(pearl,opal,.22+.66*fire);
    pearl+=vec3(.16,.27,.24)*smoothstep(.77,.91,island)*fire;
    vec3 metal=mix(pearl,leafGold(47.*q,gloss),band(d,.013,.098));
    metal=mix(metal,vec3(.036,.852,.814),band(d,.098,.183));
    metal=mix(metal,vec3(.99,.099,.498),band(d,.183,.266));
    float lining=smoothstep(-.089,.003,edge);
    float occlusion=smoothstep(.06,.41,st.y)*smoothstep(-.025,.082,side);
    col=metal*(.49+.31*sky+.18*light+.11*flakes+.075*ridges);
    col+=vec3(.29,.61,.96)*pow(max(0.,facing),17.)+.16*f;
    col+=vec3(1.,.86,.64)*(1.56*gloss+.31*line(r.x+.33*r.y+.41,.039));
    col+=vec3(.78,.93,1.)*(.47*line(r.x-.27*r.y-.31,.076)+.31*line(edge,.016));
    col+=vec3(.24,.83,1.)*smoothstep(.69,.85,flakes)*(.33+.67*sky);
    col+=1.36*paintLight(P,nn)+skylight.rgb*skylight.w*(.056+.19*fire);
    col=mix(vec3(.165,.094,.176),col,lining*(.46+.54*occlusion));
  `,{fog:false}))
}

function makeLeg(root, clay) {
  const shoe = new Forms(), upper = new Forms(), lower = new Forms()
  upper.oval([0,-.42,0],[.179,.738,.178],orange)
  lower.oval([0,-.47,0],[.128,.737,.132],orange)
  upper.oval([0,-1,0],[.134,.32,.132],orange,0,14)
  const thigh=upper.mesh(clay), shin=lower.mesh(clay)
  shoe.oval([0,.035,-.072],[.171,.087,.249],0x241831)
  shoe.oval([0,.117,-.062],[.167,.122,.239],plum)
  shoe.oval([0,.208,.022],[.152,.183,.15],plum)
  shoe.oval([0,.311,.017],[.176,.056,.17],0x5b305c)
  shoe.oval([0,.292,.018],[.166,.026,.164],0x371935)
  shoe.oval([0,.331,.017],[.173,.034,.164],0x72395f)
  shoe.oval([0,.081,.113],[.081,.046,.035],0x743959)
  for (let i=-2;i<=2;i++) {
    const width=.135-.012*i*i, z=-.067+i*.072
    shoe.stroke([[-width,.015,z,.015],[0,-.033,z-.022,.021],[width,.015,z,.015]],0x1c122c,{sides:6,steps:6})
  }
  for (let i=-2;i<=2;i++) {
    const x=i*.043
    shoe.oval([x,.286,.174-.19*x*x],[.013,.005,.006],0xd78d5a,0,6)
  }
  const boot = shoe.mesh(clay)
  root.add(thigh,shin,boot)
  return {thigh,shin,boot,stance:0,height:0,pitch:0,z:0}
}

const down=V(0,-1,0)
function segment(mesh,from,to,delta) {
  delta.subVectors(to,from)
  mesh.position.copy(from)
  mesh.scale.y=delta.length()
  mesh.quaternion.setFromUnitVectors(down,delta.multiplyScalar(1/mesh.scale.y))
}

function flex({thigh,shin,boot},hip,knee,ankle,delta,side) {
  ankle.set(0,.238,.016).applyQuaternion(boot.quaternion).add(boot.position)
  // Keep the bend pole forward through the heel kick and the transition
  // to sitting, even as the ankle sweeps close to the hip.
  const rise=hip.y-ankle.y, z=ankle.z-hip.z
  const y=.5*(rise+Math.hypot(rise,.16))
  const length=Math.hypot(y,z)
  // Equal links meet forward of the ankle/hip line. A soft limit eases
  // through full extension without snapping a straight knee backwards.
  const slack=.385**2-.25*length*length
  const bend=Math.sqrt(.5*(slack+Math.hypot(slack,.021)))
  knee.lerpVectors(hip,ankle,.5)
  knee.x+=side*.32*bend
  knee.y-=z*bend/length
  knee.z-=y*bend/length
  segment(thigh,hip,knee,delta)
  segment(shin,knee,ankle,delta)
}

// Sweep tapered cross-sections along the three pulled strands. Each tangent
// defines a moving frame for the clear coat, including under the folded tip.
const eject = `
  float t=instanceMatrix[0].w, phase=instanceMatrix[1].w;
  float kick=instanceMatrix[2].w;
  float mass=1.+.26*kick;
  vec3 q;
  if (uv.x<=1.) {
    float v=uv.y, id=position.z;
    float mainJet=1.-step(.5,id);
    float seed=.5+.5*sin(phase+id*4.7);
    float progress=clamp((t-.056*id)/(.94-.097*id),0.,1.);
    float rise=4.*progress*(1.-progress);
    // Local +X always points out of the boot. Peel off the outer heel;
    // never throw a ribbon between the legs or forward under the next step.
    float a=.48+.34*id+.14*cos(phase+id);
    vec3 dir=vec3(sin(a),0.,cos(a));
    vec3 side=vec3(dir.z,0.,-dir.x);
    float h=(.166+.162*mainJet+.093*seed)*rise;
    float pull=.135+.32*progress+.16*mainJet;
    float roll=.105*sin(phase*2.+id)+.046*mainJet;
    vec3 drift=vec3(.0,.0,.12+.245*progress);
    q=dir*(.172+.09*progress+v*pull)+side*(roll*v*v)+v*drift;
    q.y=-.074+h*v*(2.67-1.81*v);
    q.x+=.096;
    q.z+=.068;
    vec3 tangent=dir*pull+side*(2.*roll*v)+drift;
    tangent.y=h*(2.67-3.62*v);
    vec3 axis=normalize(tangent);
    vec3 across=normalize(cross(vec3(0.,1.,0.),axis));
    vec3 up=cross(axis,across);
    float bulb=exp(-154.*(v-.906)*(v-.906));
    float radius=(.011+.161*(1.-v)*(1.-v)+.026*bulb)*(.69+.39*mainJet);
    float thick=.37+.61*v;
    float taper=1.-smoothstep(.91,1.,v);
    q+=radius*taper*(position.x*across+thick*position.y*up)*rise;
    q*=mass;
    N=mat3(instanceMatrix)*(position.x*across+position.y/thick*up+axis*(.31*(1.-v)+1.-taper));
    ink=vec3(seed,v,0.);
  } else {
    float id=uv.x;
    float seed=.5+.5*sin(id*18.036+phase);
    float start=.018+.21*seed;
    float age=clamp((t-start)/(.49+.285*uv.y),0.,1.);
    float a=.75+.61*sin(id*2.4+phase);
    float radius=.009+.029*seed*seed;
    vec2 dir=vec2(sin(a),cos(a));
    float width=radius*(.51+.46*sin(age*3.14159))*(1.-smoothstep(.89,1.,age));
    float elongation=1.58-.79*sin(age*3.14159);
    q=position*width*vec3(1.,elongation,1.);
    q.xz+=dir*(.218+age*(.22+.39*uv.y))*mass;
    q.x+=.116;
    q.z+=.1+.48*age;
    q.y+=-.05+4.*age*(1.-age)*(.121+.312*uv.y)*mass;
    N=mat3(instanceMatrix)*(position/vec3(1.,elongation,1.));
    ink=vec3(seed,uv.y,1.);
  }
  P=(instanceMatrix*vec4(q,1.)).xyz;
`

// Close to an obstacle the liquid stays in the pressure wave. Evaluate
// each heel at its own print, not at the runner's current position.
function splashRoom(items,at) {
  let room=1
  for (const item of items) {
    if (item.s>at+4) break
    if (item.kind==='gem' || item.taken) continue
    const gap=Math.abs(item.s-at)-(item.kind==='hand' ? handDepth : .82)
    room=Math.min(room,smoothstep(gap,0,1.65))
  }
  return room
}

function splash(scene,make,trail) {
  const wet=new Forms()
  for (let id=0;id<3;id++) {
    wet.grid(12,20,(u,v)=>wet.point(Math.cos(u*tau),Math.sin(u*tau),id,u,v),true)
  }
  for (let k=0;k<19;k++) {
    wet.grid(8,6,(u,v)=>{
      const a=u*tau, h=(v-.5)*Math.PI, r=Math.cos(h)
      wet.point(Math.sin(a)*r,Math.sin(h),Math.cos(a)*r,2+k,.5+.5*Math.sin(13.23*k))
    },true)
  }
  const material=make(`
    vec3 r=reflect(-V,n);
    float liquid=max(canopy,smoothstep(173.,196.,meter)*(1.-smoothstep(252.,284.,meter)));
    vec3 paint=mix(vec3(.798,.968,.058),vec3(.039,.85,.773),liquid);
    paint=mix(paint,vec3(1.,.607,.056),.77*smoothstep(275.,311.,meter)*(1.-smoothstep(345.,381.,meter)));
    float thread=.5+.5*cos(ink.y*3.6+st.x*18.84956+1.21*sin(ink.y*4.+ink.x*5.));
    float mixIn=smoothstep(.1,.64,ink.g+.23*thread+.13*ink.r+.18*ink.b);
    vec3 deep=mix(vec3(.159,.052,.348),vec3(.031,.359,.453),ink.r);
    vec3 dye=mix(deep,paint,mixIn);
    float exposure=worldShadow(P,n)*(.31+.69*sunlight(P));
    float highlight=smoothstep(.3,.77,r.y);
    float thin=smoothstep(.18,.81,ink.y+.47*ink.b);
    float glow=smoothstep(-.75,.38,-dot(n,sun))*thin;
    col=dye*(.58+.47*max(.0,dot(n,sun))+.147*thread)*(.73+.43*exposure);
    col+=paint*(.27*glow+.073*thread)+vec3(.023,.038,.085);
    col+=vec3(.46,.73,.977)*(.28*highlight+.61*fresnel(V,n));
    col+=vec3(.151,.146,.073)*thin*exposure;
    col+=vec3(1.,.894,.684)*varnish(V,n,sun,.197)*exposure*1.63;
    col+=vec3(.81,.991,1.)*varnish(V,n,normalize(vec3(.12,.54,.83)),.156);
  `,{move:eject})
  const spray=new InstancedMesh(wet.mesh(material).geometry,material,trail.marks.length)
  spray.frustumCulled=false
  spray.userData.noShadow=true
  spray.instanceMatrix.setUsage(DynamicDrawUsage)
  const matrix=new Matrix4(), up=V(), across=V(), back=V()
  scene.add(spray)
  return (clock,items)=>{
    spray.count=0
    for (let i=0;i<trail.marks.length;i++) {
      const m=trail.marks[i], t=(clock-m.start-.009)/(m.impact ? .313 : .241)
      if (t<=0 || t>=1) continue
      const room=splashRoom(items,m.at)
      if (!room) continue
      surfaceNormal(m.at,m.x,up)
      across.crossVectors(up,back.set(-m.sin,0,m.cos)).normalize()
      back.crossVectors(across,up)
      matrix.makeBasis(across.multiplyScalar(m.hand*room),up.multiplyScalar(room),back.multiplyScalar(room))
      matrix.setPosition(m.x,m.y,trail.centres[i].y)
      matrix.elements[3]=t
      matrix.elements[7]=m.at*1.74%tau
      matrix.elements[11]=Number(m.impact)
      spray.setMatrixAt(spray.count++,matrix)
    }
    if (spray.count) spray.instanceMatrix.needsUpdate=true
  }
}

// Two curled fans of ink peel away from the heels. The sheets stay rooted
// at the boots while ripples and beads travel down them, even between steps.
function slideSpray(scene,paint) {
  const foam=new Forms()
  for (const side of [-1,1]) {
    const dye=side<0 ? 0xff347d : 0x11e3da
    for (let k=0;k<3;k++) {
      foam.grid(8,23,(u,v)=>{
        const a=2.58*u, flare=v*(2-v), arch=Math.sin(Math.PI*v)
        const x=.33+flare*(.37+.29*k)+.22*Math.sin(a)*arch
        const y=-.066+.036*v+(.33-.078*k)*arch*(1-Math.cos(a))
        const z=-.49+.16*k+v*(2.98-.57*k)+.23*u*flare
        foam.point(side*x,y,z,u,v,u>.86 ? 0xffeb98 : k===1 ? 0xff8547 : dye)
      })
    }
    for (let j=0;j<22;j++) {
      foam.grid(6,4,(u,v)=>{
        const a=u*tau, b=Math.PI*(v-.5), r=Math.cos(b)
        foam.point(r*Math.sin(a),Math.sin(b),r*Math.cos(a),2+j,side,
          j%4===0 ? 0xffedbc : j%3===0 ? 0xff9959 : dye)
      },true)
    }
  }
  const fan=foam.mesh(paint(`
    float glint=varnish(V,n,normalize(vec3(-.32,.6,.8)),.18);
    float edge=1.-max(0.,dot(n,V));
    col=ink*(.82+.23*n.y)+vec3(.32,.52,.67)*edge*edge+.86*glint;
  `,{move:`
    vec3 q=position;
    if (uv.x>1.) {
      float seed=fract(uv.x*.61803+.28*uv.y);
      float t=fract(clock*(2.8+seed*1.7)+uv.x*.374+uv.y*.31);
      float size=(.018+.046*seed)*sin(t*3.14159);
      q*=size*vec3(1.,1.,1.85);
      q.x+=uv.y*(.45+t*(.64+.74*seed));
      q.y+=4.*t*(1.-t)*(.32+.62*seed);
      q.z+=-.36+t*(2.86-.95*seed);
    } else {
      float wave=17.*uv.y-31.*clock+position.x*4.;
      float amp=uv.x*sin(3.14159*uv.y);
      q.y+=amp*(.09*sin(wave)+.046*cos(wave*1.61));
      q.x+=amp*.061*cos(wave);
    }
    P=(modelMatrix*vec4(q,1.)).xyz;
  `,fog:false}))
  fan.geometry.computeBoundingSphere()
  fan.geometry.boundingSphere.radius=4
  fan.userData.noShadow=true
  scene.add(fan)
  return fan
}

export function buildDuo(scene, paint, trail) {
  const clay=paint('vec3 base=ink;'+coat,{fog:false})
  const root=new Group(), hips=new Group(), body=new Group()
  scene.add(root)
  root.add(hips)
  hips.add(body)
  body.position.y=-.77
  const solid=new Forms()
  torso(solid)
  body.add(solid.mesh(clay),armour(paint))

  const weapon=new Forms(), shoulder=new Group()
  blaster(weapon)
  // The shell spiral fills towards the bell during the real cooldown. A
  // ready weapon holds a steady charge; firing takes that light away.
  const gun=weapon.mesh(paint('vec3 base=ink;'+coat+`
    float coil=smoothstep(.12,.32,ink.g-ink.r)*smoothstep(.46,.65,objectP.x);
    float shell=smoothstep(.14,.29,ink.b-ink.g)*smoothstep(.67,1.,-objectP.z);
    float fillFront=reservoir*1.48+objectP.z-.12;
    float chargeBand=1.-smoothstep(.01,.16,abs(fillFront));
    col+=vec3(.12,.76,.69)*coil*(.26*smoothstep(-.1,.1,fillFront)+chargeBand);
    col+=vec3(.62,.22,.47)*shell*(smoothstep(.68,1.,reservoir)*(.62+.26*rim)+flare.w);
  `,{fog:false}))
  gun.position.set(-.32,-1.344,.093)
  shoulder.add(gun)
  body.add(shoulder)

  const gills=new Forms(), crown=new Group()
  plumes(gills)
  const fronds=gills.mesh(paint('vec3 base=ink;'+coat+`
    float thin=smoothstep(.1,.78,length(objectP.xy-vec2(.27*sign(objectP.x),1.71)));
    float through=thin*(.23+.77*day)*(.42+.58*abs(light));
    col+=vec3(.42,.092,.134)*st.y+vec3(.28,.11,.087)*pow(1.-front,1.36)*day;
    col+=vec3(.54,.18,.053)*through*(.4+spots)+vec3(.37,.126,.103)*through*rim;
  `,{
    move:`
      vec2 root=vec2(.27*sign(position.x),1.71);
      float reach=smoothstep(.09,.78,length(position.xy-root));
      float sway=clock*(10.6+3.2*pace)+position.x*2.4-reach*3.3;
      P+=mat3(modelMatrix)*vec3(.034*cos(sway+.63),.028*sin(sway),.088*sin(sway)+.023*air+.12*pace)*reach;
    `,fog:false,
  }))
  fronds.geometry.computeBoundingSphere()
  fronds.geometry.boundingSphere.radius+=.26
  fronds.position.y=-1.71
  crown.add(fronds)
  crown.position.y=1.71
  body.add(crown)

  const brush=new Forms()
  brush.stroke([[0,0,0,.16],[-.168,-.081,.221,.159],[-.384,-.116,.445,.142],[-.765,-.046,.675,.107],
    [-.936,.126,.81,.072],[-1.01,.329,.859,.036],[-.981,.473,.864,.004]],
  t => t<.86 && Math.cos(t*46)>.14 ? 0xa54224 : orange, {steps:76,sides:14})
  for (let j=0;j<7;j++) {
    const t=j/7
    brush.oval([-.21-.68*t,.057-.11*Math.sin(t*3.8)+.116*t,.28+.54*t],[.051,.065*(1-.42*t),.039],0xf1543d,t,8)
  }
  const tail=brush.mesh(paint('vec3 base=ink;'+coat+`
    float membrane=smoothstep(.91,1.36,length(objectP));
    col+=vec3(.62,.218,.062)*membrane*(.26+.74*day)*(.47+rim+.39*abs(light));
  `,{
    move:`
      float reach=smoothstep(.16,1.39,length(position));
      float sway=clock*8.4-4.8*reach;
      P+=mat3(modelMatrix)*vec3(.074*sin(sway),.095*cos(sway),.086*sin(sway)+.16*pace)*reach;
    `,fog:false,
  }))
  tail.geometry.computeBoundingSphere()
  tail.geometry.boundingSphere.radius+=.28
  root.add(tail)
  const armShape=new Forms(), fist=new Forms()
  armShape.stroke([[.039,0,0,.111],[-.079,-.119,.038,.138],[-.139,-.241,.073,.113],[-.158,-.316,.074,.098]],orange)
  fist.stroke([[0,0,0,.099],[-.042,-.135,-.034,.114],[-.058,-.266,-.072,.079]],orange)
  fist.oval([0,0,0],[.1,.098,.096],orange)
  fist.oval([-.056,-.313,-.083],[.108,.128,.114],orange)
  for (let j=-1;j<=1;j++) fist.oval([-.129,-.319+.049*j,-.11],[.054,.036,.075],0xff983c,0,9)
  const arm=armShape.mesh(clay), forearm=fist.mesh(clay)
  arm.position.set(-.345,1.362,-.012)
  forearm.position.set(-.158,-.316,.074)
  arm.add(forearm)
  body.add(arm)
  const legs=[makeLeg(root,clay),makeLeg(root,clay)]
  const paintFeet=splash(scene,paint,trail), spray=slideSpray(scene,paint)
  const sole=V(), deck=V(), hip=V(), knee=V(), ankle=V(), delta=V(), tip=V()
  const inverse=new Quaternion(), gait=new Gait()
  root.traverse(part=>part.layers.enable(1))

  return function pose(position,yaw,slope,lean,frame,clock,air,fall,items) {
    const {s,x,seconds,jumpTime,shot}=frame
    if (gait.update(frame,yaw,lean,slope)) trail.reset()
    const {phase,step,tuck,land,slide,pace,lean:turn}=gait
    // Keep both soles down between starts. The front boot drives the
    // first stride; the free heel releases as the body passes over it.
    const ready=s<2 ? (1-smoothstep(seconds,0,.21))*(1-tuck) : 0
    const breathe=ready*Math.sin(clock*3.6)
    const rock=ready*Math.sin(clock*2.27)
    const push=ready*smoothstep(seconds,0,.072)
    const beat=phase*tau, run=(1-tuck-slide)*(1-ready)
    const lift=air*(1-(1-Math.min(1,air/.62))**2)
    root.position.copy(position)
    root.position.y+=lift+fall*.43
    let roll=bank(s)-.021*x
    if (slide) {
      // Turning across a steep descent trades pitch for roll. Resolve the
      // deck normal in the heading frame so both heels ride the same plane.
      surfaceNormal(s,position.x,delta)
      const sn=Math.sin(gait.yaw), cs=Math.cos(gait.yaw)
      slope=lerp(slope,Math.atan2(cs*delta.z-sn*delta.x,delta.y),slide)
      roll=lerp(roll,Math.asin(-cs*delta.x-sn*delta.z),slide)
    }
    root.rotation.set(slope+.37*fall,-gait.yaw+.32*fall,roll-1.39*fall,'YXZ')

    // The pelvis compresses over the plant, then drives the next knee.
    // Counter-rotate the shell and let the fronds lag a fraction of a beat.
    const shift=-.051*Math.cos(beat-.21)*run+.062*turn+.052*rock
    const bounce=(.046-.054*Math.cos(2*beat-.39))*run
    const stroke=Math.sin(beat+.12)*run
    const h=.77+bounce+.009*Math.sin(3.7*clock)+.061*tuck-.296*slide-land*(.127-.093*slide)
      +.027*breathe-.043*ready-.119*push
    // The barrel leads, the torso catches the recoil, then the spring
    // overshoots neutral once. The hips never drag the planted boot.
    const age=shot ? seconds-shot.start : -1
    const aim=smoothstep(age,0,.056)*(1-smoothstep(age,.24,.48))
    const kick=smoothstep(age,0,.035)*(1-smoothstep(age,.035,.178))
      -.19*smoothstep(age,.105,.191)*(1-smoothstep(age,.191,.325))
    const brace=smoothstep(age,.014,.078)*(1-smoothstep(age,.078,.274))
    pose.recoil=.68*kick+.32*brace
    const pitch=(-.29-.095*pace-.045*Math.sin(2*beat-.54))*run-.185*tuck+.76*slide-.13*land
      -.079*ready+.03*breathe-.45*push
    hips.position.set(shift-.038*brace,h-.029*brace,.213*slide+.047*brace+.09*ready-.18*push)
    hips.rotation.set(pitch+.137*brace,-.183-.218*stroke*(1-.66*aim)-.14*tuck-.156*slide-.134*brace-.26*ready+.096*rock,
      -.073*Math.cos(beat-.27)*run-.179*turn+.092*tuck+.116*slide-.071*brace-.04*rock)
    // Anchor at the bottom of the shell but let the tail stream independently
    // of the torso pitch: reclining into a chute must not bury it in the road.
    tail.position.set(-.045,-.059+.11*slide,.364).applyQuaternion(hips.quaternion).add(hips.position)
    tail.rotation.set(-.19+.135*Math.sin(beat-1.08)*run-.26*tuck-.21*slide+.134*land,
      .248+.234*Math.cos(beat-.83)*run-.22*turn-.216*slide+.24*rock,.093*Math.cos(2*beat-1.16)*run-.16*tuck+.09*breathe)
    crown.rotation.set(.125*Math.cos(2*beat-1.31)*run+.225*tuck-.204*land+.31*slide-.142*brace,
      -.137*Math.sin(beat-.8)*run,.107*turn+.088*Math.cos(beat-1.07)*run)
    arm.rotation.set(.16+1.16*stroke-.984*tuck-1.26*slide-.32*ready+.12*rock,0,-.195-.51*tuck-.86*slide-.126*turn)
    forearm.rotation.x=1.02+.32*Math.sin(beat-.27)*run-.51*tuck-.81*slide

    shoulder.position.set(.32,1.344+.054*aim-.035*stroke,-.093+.087*kick+.082*stroke*(1-aim))
    shoulder.rotation.set(-pitch-.128*run-.227*stroke*(1-aim)+.082*aim+.345*kick-.214*ready+.058*breathe,
      .026+.098*stroke*(1-aim)+.19*aim+.14*slide-.079*kick,.018+.084*stroke+.052*aim+.107*turn+.135*kick)

    for (let i=0;i<2;i++) {
      const leg=legs[i], side=2*i-1, boot=leg.boot
      footArc(phase+.5*i,gait.span,leg)
      const drive=i ? 1-tuck-slide : run
      const tilt=leg.pitch*drive+(i ? .31 : -1.04)*tuck+(.59+.097*side)*slide
      const sn=Math.sin(tilt), cs=Math.cos(tilt)
      // Roll over the heel, flat tread, then toe. The footprint and ankle
      // both use this transform rather than a second guessed swing curve.
      const pivot=lerp(-.233,.055,smoothstep(tilt,-.15,.045))
      const z=leg.z*drive+(i ? -.509 : .552)*tuck-(.644+.128*side)*slide+(i ? 0 : .32*ready)
      const y=leg.height*drive+(i ? .192 : .296)*tuck+.014*slide
      boot.rotation.set(tilt,-.29*side*slide,0,'YXZ')
      boot.position.set((.225+.139*slide)*side+.063*turn*y,y+.054*cs+pivot*sn,z+.054*sn+pivot*(1-cs))
    }

    // Pin the tread in unwrapped world space, not the banking, steering
    // body frame. Reuse that point for the pressure wave and the ankle.
    const support=legs[step%2], contact=support.stance
    const planted=seconds>0 && !jumpTime && !fall && !slide && contact>=0 && contact<=1
    if (planted) {
      if (trail.last!==step) {
        sole.set(support.boot.position.x,0,support.z-.072).applyQuaternion(root.quaternion)
        const at=s-sole.z, worldX=position.x+sole.x
        surface(at,worldX-centre(at,deck).x,deck)
      }
      trail.plant(step,deck.x,-deck.z,deck.y,gait.yaw,clock,gait.touchdown)
    }
    const skid=slide && slide*(1-smoothstep(air,0,.29))*(1-fall)*splashRoom(items,s-.92)
    trail.update(s,clock,position.x,seconds ? skid : 0)
    if (trail.last===step && contact>=0 && contact<1.65) {
      const sink=trail.centres[trail.next].z-trail.wake.heightAt(deck.x,-deck.z)
      const weight=smoothstep(contact,0,.48)*(1-smoothstep(contact,.62,1.46))
      const release=jumpTime ? 1-smoothstep(flight-jumpTime,0,.07) : 1
      const pin=release*(1-fall)*(1-slide)*(1-smoothstep(contact,1,1.65))
      sole.set(deck.x-position.x,deck.y-position.y-sink*weight,s+deck.z)
      sole.applyQuaternion(inverse.copy(root.quaternion).invert())
      const boot=support.boot.position
      boot.x+=pin*(sole.x-boot.x)
      boot.y+=pin*sole.y
      boot.z+=pin*(sole.z-support.z+.072)
    }
    for (let i=0;i<2;i++) {
      const side=2*i-1
      hip.set(shift+.208*side,h-.04*side*Math.cos(beat)*run,hips.position.z+.032-.108*side*stroke)
      flex(legs[i],hip,knee,ankle,delta,side)
    }
    paintFeet(clock,items)
    spray.visible=skid>0
    if (spray.visible) {
      spray.position.copy(position)
      spray.quaternion.copy(root.quaternion)
      spray.scale.set(.63+.37*skid,.83*skid,.84*skid)
    }
    pose.phase=gait.phase
    pose.step=Math.floor(2*phase+2*.47/gait.span)
    pose.slide=skid
    return gun.localToWorld(tip.copy(muzzle))
  }
}
