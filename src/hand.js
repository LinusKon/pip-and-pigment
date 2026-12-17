import { Float32BufferAttribute, Group, Sphere, Vector4 } from 'three'
import { Forms, randomStream, tau, V } from './forms.js'
import { handDepth, handEdge, lane, slamDistance } from './race.js'
import { receiverLayer, ReflectedForms } from './reflection.js'
import { centre, cycle, smoothstep, surface, surfaceNormal } from './route.js'

// Lane coordinates throughout: +z faces the runner. Mirror the WHOLE cast,
// including the thumb and bend of the wrist, to leave the other lane open.
// The sections turn from the backs of the knuckles into the forearm.
// [centre x,y,z, half width, thickness radius, tilt of the section]
const sections=[
  [-.81,.51,.78,.52,.09,0],[-.82,.54,.69,1.25,.27,0],
  [-.82,.60,.53,1.49,.47,0],[-.84,.65,.32,1.60,.62,0],
  [-.86,.69,.12,1.67,.71,0],[-.91,.72,-.15,1.70,.76,0],
  [-.97,.74,-.42,1.70,.79,.04],[-1.04,.76,-.66,1.64,.79,.21],
  [-1.12,.84,-.91,1.56,.78,.43],[-1.21,.96,-1.13,1.45,.75,.67],
  [-1.31,1.13,-1.31,1.32,.72,.89],[-1.43,1.33,-1.45,1.20,.70,1.09],
  [-1.57,1.58,-1.55,1.11,.71,1.25],[-1.75,1.88,-1.63,1.08,.76,1.33],
  [-2.03,2.33,-1.73,1.11,.83,1.37],[-2.51,3.01,-1.87,1.19,.92,1.38],
  [-3.37,4.15,-2.08,1.36,1.06,1.39],[-4.84,6.07,-2.42,1.55,1.22,1.4],
  [-7.44,9.49,-2.98,1.77,1.45,1.42],[-12,16,-4,2.1,1.76,1.42],
  [-24,36,-7,2.94,2.53,1.42],
]

// Each finger grows from inside its metacarpal. One sweep all the way to
// the pad; the polish is a raised region of that same skin, not a second
// ellipsoid or a separate bone that can pull away from the fingertip.
// [root x,z, pad x,z, radius, polish, roll of nail]
const fingers=[
  [-1.93,-.96,-2.86,.68,.467,0xffc627,.54],
  [-1.93,-.24,-2.065,1.50,.413,0x20f5dd,.09],
  [-1.17,-.19,-1.19,1.66,.432,0xffef39,.03],
  [-.39,-.24,-.323,1.54,.397,0x2cdff6,-.04],
  [.27,-.33,.492,1.23,.349,0xffe638,-.13],
]
const rounded=x=>Math.sign(x)*Math.abs(x)**.78
function sculpt() {
  const f=new ReflectedForms()
  f.grid(48,sections.length-1,(u,v,i,j)=>{
    const [cx,cy,cz,w,r,angle]=sections[j], a=tau*u
    const x=cx+w*rounded(Math.sin(a)), back=rounded(Math.cos(a))
    const knuckles=.043*Math.cos(7.8*(x+.39))*Math.max(0,back)*smoothstep(cz,-.86,.17)
    const h=r*back+knuckles, y=cy+h*Math.cos(angle), z=cz+h*Math.sin(angle)
    // Signed distance to the arch painted across the back of the hand.
    const gilt=z+.73-.195*(x+.91)**2
    f.point(x,y,z,gilt,back-1)
  },true)
  for (const [x0,z0,x1,z1,r,tint,roll] of fingers) {
    const length=Math.hypot(x1-x0,z1-z0), dx=(x1-x0)/length, dz=(z1-z0)/length
    f.grid(24,30,(u,v,i,j)=>{
      const a=tau*u, t=Math.min(j/21,1), cap=Math.max(0,j-21)*tau/36
      const h=Math.cos(cap), along=t*length+r*Math.sin(cap)
      const nail=h*Math.cos(a-roll)*.75+Math.sin(cap)*.6614-(1-t)*2.1
      const knuckle=.075*Math.cos(4*Math.PI*t)*(1-t)+.077*(1-t)
      const size=r*(1+knuckle+.055*smoothstep(nail,.67,.8))
      const cross=h*size*Math.sin(a), high=h*size*Math.cos(a)
      const y=r-.018+(.785-r)*(1-smoothstep(t,.18,1))+.066*Math.sin(Math.PI*t)
      f.point(x0+dx*along+dz*cross,y+high,z0+dz*along-dx*cross,3,nail,tint)
    },true)
  }
  return f
}

const lacquer=`
  float pad=smoothstep(.697,.735,st.y);
  float cuticle=line(st.y-.69,.042);
  vec2 flow=vec2(objectP.z-.81*objectP.y,objectP.x+.32*objectP.y);
  flow.y+=.095*sin(flow.x*3.1)+.21*wash(flow*.87);
  float fibre=brush(flow*vec2(1.04,.86));
  float oil=wash(flow*2.6);
  vec3 nn=relief(P,n,(.006*fibre+.009*oil)*(1.-.91*pad)-.004*cuticle);
  float key=smoothstep(-.64,.81,dot(nn,sun));
  float rim=pow(1.-clamp(dot(nn,V),0.,1.),2.6);
  float light=.37+.27*nn.y+.39*key+.16*oil;
  vec3 berry=mix(vec3(.361,.008,.189),vec3(1.,.18,.392),clamp(light+.21+.18*fibre,0.,1.));
  berry+=vec3(.106,.222,.118)*smoothstep(.47,.99,light)+.089*fibre;
  float arch=st.x+.042*fibre;
  float gilt=(line(arch,.091)+.64*line(arch-.149,.015))*smoothstep(-1.,-.45,st.y);
  berry=mix(berry,vec3(1.,.626,.117)+vec3(.13,.31,.21)*oil,gilt);
  col=mix(berry*(1.-.42*cuticle),ink*(.86+.36*light)+.045*fibre,pad);
  col+=vec3(.512,.174,.118)*rim+.14*vec3(.34,.56,.97)*smoothstep(.22,.8,reflect(-V,nn).y);
  col+=vec3(1.,.72,.46)*varnish(V,nn,sun,.242);
  col+=vec3(.65,.84,1.)*varnish(V,nn,normalize(vec3(.62,.52,.68)),.168);
  col+=vec3(1.32,1.09,.91)*varnish(V,nn,normalize(vec3(-.53,.63,.62)),.121-.047*pad);
  col+=vec3(.25,.21,.17)*line(st.y-.758,.013);
  col*=.61+.39*smoothstep(-.06,.45,objectP.y);
`

// The outer shoulder rolls higher than the lacquer in the playable lanes.
// Launch from the same painted surface that receives the contact shadow.
const filmHeight=x=>.026+.113*smoothstep(Math.abs(x),2.38,3.65)

// Jets leave the exposed leading rim only. Each has one short trailing
// ligament and a faster, detached pearl. Neither can cross to the open side.
function crown(material) {
  const f=new ReflectedForms(), jets=[], random=randomStream(159)
  for (const [,,x,z,r,tint] of fingers) {
    for (const side of [-1,1]) {
      const start=x+side*.159, front=z+r+.087
      for (const bead of [false,true]) {
        const first=f.positions.length/3
        const dx=side*(bead ? .161 : .073)
        const dz=(bead ? .87 : .53)+.155*random()
        const life=.71+.29*random()
        f.grid(9,9,(u,v)=>f.point(0,0,0,u,v+(bead ? 2 : 0),bead ? 0xff4267 : tint),true)
        jets.push({first,end:f.positions.length/3,start,front,dx,dz,life})
      }
    }
  }
  const mesh=f.mesh(material), geometry=mesh.geometry
  const launch=new Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*4),4)
  geometry.setAttribute('launch',launch)
  const a=V(), b=V(), up=V()
  function place(deck,origin,side) {
    const {position,normal}=geometry.attributes
    for (const {first,end,start,front,dx,dz,life} of jets) {
      deck(start,front,a)
      deck(start+dx,front+dz,b).sub(a)
      surfaceNormal(-origin.z-a.z,origin.x+side*a.x,up)
      const y=a.y+filmHeight(start)
      for (let i=first;i<end;i++) {
        position.setXYZ(i,a.x,y,a.z)
        normal.setXYZ(i,side*up.x,up.y,up.z)
        launch.setXYZW(i,b.x,b.y,b.z,life)
      }
    }
    position.needsUpdate=normal.needsUpdate=launch.needsUpdate=true
  }
  const bounds=new Sphere(V(),6)
  mesh.traverse(part=>{part.geometry.boundingSphere=bounds})
  return {mesh,place}
}
const burst=`
  bool bead=uv.y>1.;
  float life=launch.w;
  float age=clamp(action.x/(4.55*life),0.,1.);
  float trail=bead ? age : mix(max(0.,age*2.-1.),age,uv.y);
  float peak=life*life*(bead ? 1.17 : .93);
  vec3 up=vec3(0.,1.,0.);
  vec3 tangent=normalize(launch.xyz+up*(4.*peak*(1.-2.*trail)));
  vec3 across=normalize(cross(up,tangent));
  vec3 circle=across*cos(uv.x*6.283185)+cross(tangent,across)*sin(uv.x*6.283185);
  vec3 q=position+trail*launch.xyz+up*(4.*peak*trail*(1.-trail));
  float fade=smoothstep(0.,.095,age)*(1.-smoothstep(.58,.97,age));
  float size=life*fade;
  vec3 dir=circle;
  if (bead) {
    float a=(uv.y-2.5)*3.141593;
    dir=cos(a)*circle+sin(a)*tangent;
    q+=size*.071*(dir+.38*sin(a)*tangent);
  } else {
    float radius=(.107-.076*uv.y+.053*smoothstep(.72,.94,uv.y))*(1.-smoothstep(.9,1.,uv.y));
    // Tangent at the lip: fan sideways on the surface before standing up.
    circle.y=mix(-dot(normal.xz,circle.xz)/normal.y,circle.y,smoothstep(0.,.12,trail));
    q+=size*radius*circle;
  }
  P=(modelMatrix*vec4(q,1.)).xyz;
  N=(vec4(normalMatrix*dir,0.)*viewMatrix).xyz;
  st.y=age;
`
const liquid=`
  float key=smoothstep(-.61,.94,dot(n,sun));
  float rim=1.-clamp(dot(n,V),0.,1.);
  col=ink*(.87+.36*key)+vec3(.21,.14,.36)*rim*rim;
  col+=vec3(.51,.39,.26)*(1.-smoothstep(.0,.32,st.y));
  col+=vec3(1.,.95,.78)*varnish(V,n,normalize(vec3(-.57,.62,.57)),.212);
`

// Keep the warning in lane space, not the hand's frame: the bright dividing
// stroke sits on the collision threshold even through a banked turn.
const imprint=`
  const float edge=${handEdge.toFixed(3)}, depth=${handDepth.toFixed(3)}, lane=${lane.toFixed(3)};
  float x=st.x, z=st.y;
  float fibre=brush(st.yx*vec2(.58,.71));
  float pulse=.5+.5*cos(.58*action.x);
  float danger=max(max(x-edge,-3.22-x),abs(z)-depth);
  float mask=1.-smoothstep(-.02,.045,danger+.039*fibre);
  float stripe=line(abs(z)-depth+.17,.103)+line(x-edge+.095,.051);
  vec2 mark=abs(vec2(min(abs(x),abs(x+lane)),z*.52));
  float crossMark=line(mark.x-mark.y,.153)*(1.-smoothstep(.55,.68,max(mark.x,mark.y)));
  vec3 red=mix(vec3(.39,.012,.116),vec3(1.,.049,.195),.57+.24*pulse+.21*fibre);
  red=mix(red,vec3(1.,.813,.354),clamp(stripe+crossMark,0.,1.));
  col=red;
  opacity=mask*(.86+.14*pulse);
  // Leave the crystal line readable between the mint, forward-pointing strokes.
  float side=abs(x-lane);
  float path=band(z,-2.64,10.5)*(1.-smoothstep(.78,.92,side));
  float arrow=abs(mod(z-.87*side+.83,3.7)-1.85);
  float chevron=line(arrow,.263)*path;
  float rail=line(side-.792,.042)*path;
  vec3 mint=mix(vec3(.01,.157,.209),vec3(.058,.99,.78),chevron+rail);
  mint+=vec3(.85,.38,.54)*line(arrow,.116);
  col=mix(col,mint,path);
  opacity=max(opacity,path*(.24+.75*max(chevron,rail)));

  // The penumbra closes onto the individual finger pads as the hand lands.
  vec2 p=vec2(x,z+action.w*(x+1.1));
  float palm=length((p+vec2(1.,.43))*vec2(.55,.74))-1.;
  float tips=5.;
  ${fingers.map(([x0,z0,x,z,r])=>`{
    vec2 v=p-vec2(${x},${z}), shaft=vec2(${x0},${z0})-vec2(${x},${z});
    tips=min(tips,length(v-shaft*clamp(dot(v,shaft)/dot(shaft,shaft),0.,1.))-${r});
  }`).join('\n  ')}
  float d=min(palm,tips);
  float shade=1.-smoothstep(-.32,mix(.82,.154,action.z),d);
  shade*=mix(.23,.86,action.z)*(1.-smoothstep(edge-.23,edge,x));
  col=mix(col,vec3(.095,.012,.13),shade);
  float wet=smoothstep(0.,.48,action.x)*(1.-smoothstep(3.2,6.,action.x));
  float lip=d+.05*fibre+.044*sin(p.x*19.+p.y*7.);
  float spill=wet*band(lip,.036,.21)*(1.-smoothstep(.81,edge,x));
  vec3 pool=mix(vec3(1.,.179,.343),vec3(1.,.78,.14),smoothstep(.03,.4,sin(p.x*7.4-p.y)));
  col=mix(col,pool+.46*line(lip-.172,.019),spill);
  opacity=max(max(opacity,shade),spill)*action.y;
`

export function buildHand(scene,paint) {
  const root=new Group(), action=new Vector4()
  const skin=sculpt(), hand=skin.mesh(paint(lacquer))
  const spray=paint(liquid,{move:burst}), contact=paint(imprint,{translucent:true})
  spray.vertexShader='uniform vec4 action;\nattribute vec4 launch;\n'+spray.vertexShader
  contact.fragmentShader='uniform vec4 action;\n'+contact.fragmentShader
  for (const material of [spray,contact]) material.uniforms={...material.uniforms,action:{value:action}}
  const splash=crown(spray)
  const decal=new Forms()
  decal.grid(28,56,(u,v)=>decal.point(0,0,0,6.6*u-3.4,14.4*v-3.5))
  const shadow=decal.mesh(contact)
  shadow.layers.set(receiverLayer)
  shadow.renderOrder=-2
  root.add(hand,splash.mesh,shadow)
  root.visible=false
  root.traverse(part=>{part.userData.noShadow=true})
  scene.add(root)

  const origin=V(), point=V()
  let previous=Infinity, side, skew
  function deck(x,z,out) {
    surface(previous-z+skew*(x+1.1),side*x,out).sub(origin)
    out.x*=side
    return out
  }
  // Fit once per station, splitting the turn between the two axes rather
  // than shearing the fingers sideways. From here on the cast travels as
  // one rigid body. No scale tracks, skin weights or moving nail joints.
  function place(s,safe) {
    previous=s
    side=safe
    root.scale.x=safe
    surface(s,0,origin)
    skew=.12*safe*(centre(s-2,point).x-centre(s+2,point).x)
    const geometry=hand.geometry, position=geometry.attributes.position
    for (let i=0;i<position.count;i++) {
      const x=skin.positions[3*i], h=skin.positions[3*i+1], z=skin.positions[3*i+2]
      const base=Math.max(-3.4,x)
      deck(base,z,point)
      position.setXYZ(i,point.x+x-base,point.y+h,point.z)
    }
    position.needsUpdate=true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    hand.traverse(part=>{part.geometry.boundingSphere=geometry.boundingSphere})
    splash.place(deck,origin,side)
    const {position:ground,uv}=shadow.geometry.attributes
    for (let i=0;i<ground.count;i++) {
      const x=uv.getX(i), z=uv.getY(i)
      surface(s-z,safe*x,point).sub(origin)
      ground.setXYZ(i,safe*point.x,point.y+filmHeight(x),z)
    }
    ground.needsUpdate=true
    shadow.geometry.computeBoundingSphere()
  }
  return function update(station,ahead,safe) {
    root.visible=ahead<=53 && ahead>=-7
    if (!root.visible) return
    if (Math.abs(station-previous)>.0001 || side!==safe) place(station,safe)
    root.position.copy(origin)
    root.position.z+=cycle*Math.floor((station-ahead)/cycle)
    const age=slamDistance-ahead, enter=smoothstep(ahead,36,53)
    const wind=1-smoothstep(ahead,17,29), fall=Math.max(0,1+Math.min(0,age)/7.2)**2.45
    const hover=(1-fall)*(.24+.21*wind)
    const press=smoothstep(age,0,.61)*(1-smoothstep(age,.61,2.81))
    // Hold through the entire hit window. Draw the wrist out to the verge
    // before raising it, so the chase camera never passes inside the arm.
    const leave=-ahead-handDepth, pull=smoothstep(leave,0,2.32), lift=smoothstep(leave,.87,4.72)
    const drop=(3.21+1.61*wind+23*enter)*(1-fall)
    const peel=.094*smoothstep(leave,0,1.28)
    hand.position.set(-4.3*enter-5.6*pull,drop-.038*press+2*peel+7*lift,0)
    hand.rotation.set(hover+peel+.17*lift,0,.088*hover+.14*lift)
    splash.mesh.visible=age>0 && age<4.55
    const reveal=(1-smoothstep(ahead,36,40))*(1-pull)
    action.set(age,reveal,fall,skew)
    shadow.visible=reveal>0
  }
}
