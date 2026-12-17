import { Box3, Frustum, Group, Matrix4, PerspectiveCamera, Scene } from 'three'
import { V } from './forms.js'
import { buildPass, buildRibbon, buildSky, tileLength } from './pass.js'
import { buildForest } from './forest.js'
import { buildCascades } from './cascades.js'
import { buildVortex } from './vortex.js'
import { buildCoast } from './coast.js'
import { buildBloom, buildCaldera, buildLoom } from './bloom.js'
import { buildHollows, buildCoral } from './depths.js'
import { buildLanterns, buildSurf, buildOrrery, buildFalls } from './horizons.js'
import { buildHand } from './hand.js'
import { buildCurrents } from './currents.js'
import { updateFlow } from './flow.js'
import { Resolution } from './resolution.js'
import { slamDistance } from './race.js'
import { buildDuo } from './duo.js'
import { buildRelics } from './relics.js'
import { paints } from './paint.js'
import { optics } from './optics.js'
import { cycle, centre, surface, shade, slideAt, woods, clamp, lerp, smoothstep } from './route.js'

// Broad scenery shares a material across a whole valley. Bucket its triangles
// once along the course so each camera can skip the hidden ends in one draw.
// Keep winding, vertex data and shading intact, including at bucket boundaries.
const frustum=new Frustum(), clip=new Matrix4()
function windowScenery(mesh) {
  const g=mesh.geometry, index=g.index
  if (mesh.isInstancedMesh || mesh.material.transparent || !index || index.count<90000) return
  const p=g.attributes.position, src=index.array
  g.computeBoundingBox()
  const end=g.boundingBox.max.z, span=end-g.boundingBox.min.z
  if (span<16) return
  const bins=Array.from({length:1+Math.floor(span/8)},()=>({box:new Box3(),count:0,start:0}))
  const binAt=i=>bins[Math.floor((end-p.getZ(src[i]))/8)]
  for (let i=0;i<src.length;i+=3) binAt(i).count+=3
  let offset=0
  for (const bin of bins) {
    bin.start=offset
    offset+=bin.count
    bin.count=0
  }
  const sorted=new src.constructor(src.length), point=V()
  for (let i=0;i<src.length;i+=3) {
    const bin=binAt(i)
    for (let j=i;j<i+3;j++) {
      bin.box.expandByPoint(point.fromBufferAttribute(p,src[j]))
      sorted[bin.start+bin.count++]=src[j]
    }
  }
  index.array=sorted
  // Include the full gust, petal opening and swell even on the outer bank.
  for (const bin of bins) if (bin.count) bin.box.expandByScalar(6)
  const range=g.drawRange
  mesh.onBeforeRender=(_,scene,view)=>{
    if (g.drawRange!==range) return // The warmup temporarily draws just one triangle.
    if (scene.overrideMaterial) {
      g.setDrawRange(0,index.count)
      return
    }
    clip.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse).multiply(mesh.matrixWorld)
    frustum.setFromProjectionMatrix(clip)
    let first=0, last=bins.length-1
    while (first<=last && (!bins[first].count || !frustum.intersectsBox(bins[first].box))) first++
    if (first>last) {
      g.setDrawRange(0,0)
      return
    }
    while (last>first && (!bins[last].count || !frustum.intersectsBox(bins[last].box))) last--
    const start=bins[first].start
    g.setDrawRange(start,bins[last].start+bins[last].count-start)
  }
}

export async function makeWorld(renderer) {
  const scene=new Scene(), camera=new PerspectiveCamera(51,1,.13,204)
  const {uniforms,paint,bake,shadows,trail}=paints(renderer)
  const lens=optics(renderer,camera,uniforms)
  const pieces=[]
  function sector(from,to,build) {
    const group=new Group()
    const follow=build(group,paint,from,to)
    group.traverse(part=>{
      if (!part.isMesh) return
      if (!part.material.transparent && !part.userData.noShadow) part.layers.enable(2)
      if (!follow) windowScenery(part) // Road tiles already manage their own draw ranges.
    })
    pieces.push({group,from,to,mid:(from+to)/2,follow})
    scene.add(group)
  }
  for (let from=0;from<cycle;from+=tileLength) sector(from,from+tileLength,buildRibbon)
  sector(-40,110,buildPass)
  sector(77,201,buildForest)
  // Keep the last islands beyond the vortex and the submerged lagoon
  // shelf until their geometry, not just the region sign, is behind us.
  sector(145,390,buildCascades)
  sector(233,416,buildVortex)
  sector(338,627,buildCoast)
  sector(510,674,buildBloom)
  sector(674,836,buildCaldera)
  sector(836,1008,buildHollows)
  sector(1008,1170,buildCoral)
  sector(1170,1342,buildLoom)
  sector(1342,1520,buildLanterns)
  sector(1520,1700,buildSurf)
  sector(1700,1880,buildOrrery)
  sector(1880,2070,buildFalls)
  buildCurrents(sector,paint)
  buildSky(scene,paint)
  const pose=buildDuo(scene,paint,trail), field=buildRelics(scene,paint)
  const near=V(),far=V(),path=V(),lead=V(),actor=uniforms.feet.value
  const hand=buildHand(scene,paint)
  const resolution=new Resolution()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const mobile=matchMedia('(pointer:coarse)').matches
  let portrait=0, previous=0, followX=0, bank=0

  function resize() {
    const w=renderer.domElement.clientWidth, h=renderer.domElement.clientHeight
    camera.aspect=w/h
    portrait=1-smoothstep(camera.aspect,.55,1.32)
    const budget=mobile ? 950_000 : 1_640_000
    const scale=resolution.scale*Math.min(devicePixelRatio,2,Math.sqrt(budget/(w*h)))
    const pw=Math.max(1,Math.round(w*scale)), ph=Math.max(1,Math.round(h*scale))
    if (renderer.domElement.width!==pw || renderer.domElement.height!==ph) renderer.setSize(pw,ph,false)
    lens.resize(pw,ph)
  }
  function light() {
    for (const {group} of pieces) {
      group.visible=true
      group.position.z=0
    }
    bake(scene)
  }
  const subframe={}
  function render(run,clock,elapsedAfterHit,remainder) {
    const fall=smoothstep(elapsedAfterHit,0,.37)
    const frame=remainder ? run.project(remainder,subframe) : run
    const s=frame.s%cycle, x=frame.x, air=frame.height*(1-fall)
    const dt=frame.seconds-previous
    if (dt>0 && !run.impact && resolution.sample(dt)) resize()
    if (dt<0 || !frame.seconds) {
      followX=x
      bank=0
    } else {
      // The rig follows the body, never the button. Reversing a command thus
      // moves the runner first and only then transfers weight to the camera.
      followX+=(x-followX)*-Math.expm1(-13*dt)
      bank+=(clamp(x-followX,-1,1)-bank)*-Math.expm1(-16*dt)
    }
    previous=frame.seconds
    const ahead=run.course.hand-frame.s
    hand(s+ahead,ahead,run.course.safeSide)
    for (const piece of pieces) {
      // Adjacent groups are reused behind the camera, beyond the fog horizon.
      const offset=Math.round((s+76-piece.mid)/cycle)*cycle
      piece.group.visible=piece.from+offset<s+190 && piece.to+offset>s-24
      piece.group.position.z=-offset
      if (piece.group.visible && piece.follow) piece.follow(s-offset)
    }
    surface(s,x,actor)
    centre(s-1.4,near); centre(s+2.6,far)
    const lean=clamp(run.target-x,-1,1)
    const facing=Math.atan2(far.x-near.x,near.z-far.z)+.32*lean
    const nozzle=pose(actor,facing,Math.atan2(far.y-near.y,4),lean,frame,clock,air,fall,run.items)
    const now=frame.seconds+elapsedAfterHit
    const age=frame.shot ? now-frame.shot.start : Infinity
    uniforms.flare.value.set(nozzle.x,nozzle.y,nozzle.z,1-smoothstep(age,.027,.142))
    const slide=slideAt(s)*(1-smoothstep(air,0,.55))
    const pace=run.pace
    const launch=smoothstep(frame.seconds,0,.48)*(1-fall)
    const intro=frame.s<14 && !reduced.matches ? 1-smoothstep(frame.seconds,0,.74) : 0
    const motion=reduced.matches ? 0 : launch
    const beat=pose.phase*Math.PI*2
    const foot=motion*(1-slide)*(1-smoothstep(air,0,.36))
    const sway=foot*Math.sin(beat)
    const plant=foot*Math.cos(2*beat-.54)
    const after=slamDistance-ahead
    const shock=after>=0 && after<9 ? Math.sin(after*1.8)*Math.exp(-after*.39) : 0
    const land=frame.land*Math.sin(Math.PI*frame.land)
    const recoil=pose.recoil
    // The usual right shoulder would pass through the palm on a left escape.
    // Move the rig into the corridor before the wrist fills the frame.
    const pass=(1-smoothstep(ahead,9,27))*smoothstep(ahead,-19,-9)
    centre(s,path); centre(s+14,far); centre(s-6,near); centre(s+29,lead)
    const turn=Math.atan2(far.x-near.x,near.z-far.z)
    const aim=Math.atan2(lead.x-path.x,path.z-lead.z)
    const heroView=smoothstep(s,210,239)*(1-smoothstep(s,282,300))
    const heading=lerp(.7*turn,lerp(aim,turn,.37)-x*.046,portrait)
    const vortex=Math.atan2(9-path.x,336-s)
    const yaw=heading+heroView*clamp(vortex-heading,-.115,.115)*(.38+.49*portrait)-intro*(.93+.035*Math.sin(clock*.89))
    const grade=Math.atan2(far.y-near.y,20)
    const pitch=lerp(.218,.244,portrait)-.39*grade-launch*(.064+.036*slide)
    const back=lerp(6.34+.79*portrait-launch*(.96+.24*pace+.37*slide)+motion*.245*recoil,4.46+.22*portrait,intro)
    const offset=Math.min(2.42,camera.aspect*lerp(1.19,.69,portrait))*(1-.18*launch)
    const side=lerp(lerp(offset,run.course.safeSide*lerp(1.04,.49,portrait),pass)+.037*sway,lerp(1.29,.07,portrait),intro)
    const height=lerp(back*Math.tan(pitch+lerp(.255,.306,portrait)+launch*(.027+.016*pace)),2.33-.38*portrait,intro)
    const trailX=(x-followX)*lerp(.43,.21,portrait)*motion
    const bounce=-.034*plant+motion*(.17*shock-.21*land-.068*recoil)
    camera.position.set(path.x+x*lerp(.66,.88,portrait)-trailX+Math.cos(yaw)*side-Math.sin(yaw)*back,
      actor.y+height+air*.27+bounce,path.z+Math.cos(yaw)*back+Math.sin(yaw)*side)
    camera.rotation.set(-pitch+motion*(.034*recoil-.011*land+.018*shock),-yaw-.009*motion*recoil,
      motion*(-turn*.047-.052*bank+.017*shock-.019*recoil)+.005*sway,'YXZ')
    camera.fov=lerp(51,67,portrait)+launch*lerp(7,4,portrait)+motion*(4.2*pace+5*slide+1.6*Math.abs(bank)+1.25*recoil)
    camera.updateProjectionMatrix()
    uniforms.clock.value=clock
    uniforms.canopy.value=woods(s)
    uniforms.shelter.value=shade(s)
    uniforms.meter.value=s
    uniforms.lap.value=Math.floor(frame.s/cycle)
    uniforms.air.value=air
    uniforms.pace.value=pace
    uniforms.surge.value=frame.flash*(1-fall)
    // The official time freezes on impact. A plume already in the air
    // still needs to disperse behind the result panel.
    updateFlow(uniforms,run,frame,now,launch)
    field.update(run.items,frame.s,clock,frame.shot,now,nozzle)
    shadows(scene)
    lens.render(scene,motion*(.65+.4*pace+.45*slide),bank)
  }
  resize()
  light()
  shadows(scene)
  await lens.prepare(scene)
  return {render,resize,light,field,pose}
}
