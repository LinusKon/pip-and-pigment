import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MeshBasicMaterial, Scene, Vector3 } from 'three'
import { buildDuo } from '../src/duo.js'
import { footArc, Gait } from '../src/gait.js'
import { PaintTrail } from '../src/pressure.js'
import { distanceAt, flight, maxSpeed, speedAt, startSpeed } from '../src/race.js'
import { cycle, surface, surfaceNormal } from '../src/route.js'

const frame=(seconds,jumpTime=0)=>({seconds,s:distanceAt(seconds),x:0,jumpTime})

test('Pip starts at rest, accelerates with his planted foot and reaches the original first row on time',()=>{
  const gait=new Gait()
  assert.equal(speedAt(0),0)
  assert.equal(distanceAt(0),0)
  for (const t of [.012,.045,.18,.33,.55999,.56,.61]) {
    const dt=1e-6
    gait.update(frame(t),0,0,0)
    const {phase,span}=gait
    gait.update(frame(t+dt),0,0,0)
    const velocity=(distanceAt(t+dt)-distanceAt(t))/dt
    assert.ok(velocity>0 && Math.abs(velocity-speedAt(t))<.001)
    assert.ok(Math.abs((gait.phase-phase)*span/dt-velocity)<.001)
  }
  assert.ok(distanceAt(.04)<.13)
  assert.ok(distanceAt(3.25)>47 && distanceAt(3.25)<48)
})

test('the resting pose breathes without making footfalls or moving the course',()=>{
  const scene=new Scene(), material=new MeshBasicMaterial(), trail=new PaintTrail()
  const pose=buildDuo(scene,()=>material,trail), start=surface(0,0,new Vector3())
  const idle=t=>pose(start,0,0,0,frame(0),t,0,0,[]).clone()
  const before=idle(0)
  assert.ok(before.distanceTo(idle(.6))>.04)
  assert.equal(trail.wake.active,false)
  assert.ok(trail.centres.every(mark=>mark.w===0))
})

test('both boots plant at road speed and carry velocity through release, recovery and catch',()=>{
  const gait=new Gait()
  for (const t of [1,500]) {
    gait.update(frame(t),0,0,0)
    const {phase,span}=gait
    const dt=.00001
    gait.update(frame(t+dt),0,0,0)
    const a={}, b={}, c={}
    footArc(0,span,a)
    footArc(gait.phase-phase,span,b)
    assert.ok(Math.abs((b.z-a.z)/dt-speedAt(t))<.001)
    // A bounded change in velocity over every millimetre also catches
    // discontinuities at the phase wrap and at the two swing extrema.
    const dx=.001
    for (let x=-span/2;x<=span/2;x+=dx) {
      footArc((x-dx)/span,span,a)
      footArc(x/span,span,b)
      footArc((x+dx)/span,span,c)
      if (b.stance>=0 && b.stance<=1) {
        assert.equal(b.height,0)
        assert.ok(Math.abs(b.z-x)<1e-8)
      }
      for (const key of ['z','pitch','height']) assert.ok(Math.abs(c[key]-2*b[key]+a[key])<.000014,`${key} at ${x}`)
    }
  }
})

test('stride opens as the sprint accelerates, with a high heel and a separate knee drive',()=>{
  const gait=new Gait(), boot={}
  gait.update(frame(0),0,0,0)
  const start=gait.span
  assert.equal(gait.pace,0)
  gait.update(frame(500),0,0,0)
  assert.ok(gait.pace>.999 && gait.pace<=1)
  assert.ok(gait.span>start && maxSpeed/gait.span>startSpeed/start)
  footArc(.23,gait.span,boot)
  assert.ok(boot.height>.35 && boot.pitch<-1 && boot.z>.55)
  footArc(.73,gait.span,boot)
  assert.ok(boot.height>.2 && boot.z<-.4)
})

test('the chute blends back to a run or an airborne tuck without stale slide on seeks',()=>{
  const gait=new Gait()
  const seek=s=>gait.update({...frame(0),s},0,0,0)
  for (const start of [268,733,1244,1543,1901+cycle]) {
    seek(start)
    assert.equal(gait.slide,0)
    seek(start+4.5)
    assert.ok(gait.slide>0 && gait.slide<1)
    seek(start+16)
    assert.equal(gait.slide,1)
  }
  // Launch and land on the same steep chute.
  let t=72
  for (let i=0;i<4;i++) t+=(1563-distanceAt(t))/speedAt(t)
  gait.update(frame(t,flight),0,0,0)
  assert.equal(gait.slide,1)
  gait.update(frame(t+flight/2,flight/2),0,0,0)
  assert.equal(gait.slide,0)
  assert.equal(gait.tuck,1)
  gait.update(frame(t+flight),0,0,0)
  assert.equal(gait.slide,1)
  seek(0)
  assert.equal(gait.slide,0)
  assert.equal(gait.land,0)
})

test('back-to-back jumps meet the floor without a phase cut, at any render cadence',()=>{
  function run(fps) {
    const gait=new Gait()
    let start=280
    for (let i=0;i<3;i++) {
      gait.update(frame(start),0,0,0)
      const launch=gait.phase
      gait.update(frame(start,flight),0,0,0)
      assert.equal(gait.phase,launch)
      assert.equal(gait.tuck,0)
      for (let j=1;j<flight*fps;j++) gait.update(frame(start+j/fps,flight-j/fps),0,0,0)
      start+=flight
      gait.update(frame(start-1e-6,1e-6),0,0,0)
      const before=gait.phase
      gait.update(frame(start),0,0,0)
      assert.ok(gait.phase>before && gait.phase-before<.000004)
      assert.equal(gait.tuck,0)
      const support={}
      footArc(gait.phase+.5*(gait.step%2),gait.span,support)
      assert.ok(support.stance>=0 && support.stance<.5)
    }
    return gait.phase
  }
  assert.equal(run(30),run(144))
})

test('another jump during compression preserves the landing; a cancelled launch leaves no phase correction',()=>{
  const gait=new Gait()
  gait.update(frame(0,flight),0,0,0)
  const start=gait.phase
  gait.update(frame(0),0,0,0)
  assert.equal(gait.phase,start)
  gait.update(frame(2,flight),0,0,0)
  const time=2+flight+.06
  gait.update(frame(time),0,0,0)
  const {phase,land}=gait
  assert.ok(land>.9)
  gait.update(frame(time,flight),0,0,0)
  assert.equal(gait.phase,phase)
  assert.equal(gait.land,land)
})

test('steering across a plant leaves the pressure print fixed to the deck',()=>{
  const scene=new Scene(), material=new MeshBasicMaterial(), trail=new PaintTrail()
  const pose=buildDuo(scene,()=>material,trail), place=new Vector3()
  function sample(t,x) {
    const f=frame(t)
    f.x=x
    surface(f.s,x,place)
    pose(place,.32+x,.04,1,f,t,0,0,[])
  }
  sample(.001,0)
  const first=trail.centres[trail.next].clone()
  assert.ok(first.w>0)
  sample(.021,.22)
  const second=trail.centres[trail.next]
  assert.equal(second.x,first.x)
  assert.equal(second.y,first.y)
  assert.ok(second.z>first.z)
})

test('the sliding silhouette stays low above the bank with both feet out front and the muzzle live',()=>{
  const scene=new Scene(), material=new MeshBasicMaterial(), trail=new PaintTrail()
  const pose=buildDuo(scene,()=>material,trail), place=new Vector3()
  const f={...frame(0),s:cycle+1570}
  surface(f.s%cycle,0,place)
  const normal=surfaceNormal(f.s,place.x,new Vector3()), point=new Vector3()
  const tip=pose(place,0,0,0,f,0,0,0,[]).clone()
  scene.updateMatrixWorld()
  let low=Infinity, high=-Infinity, left=false, right=false
  scene.traverse(mesh=>{
    if (!mesh.isMesh || !mesh.layers.isEnabled(1)) return
    const positions=mesh.geometry.attributes.position
    for (let i=0;i<positions.count;i++) {
      point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).sub(place)
      const height=point.dot(normal)
      low=Math.min(low,height)
      high=Math.max(high,height)
      if (height<.15 && point.z<-.3) {
        if (point.x<-.15) left=true
        if (point.x>.15) right=true
      }
    }
  })
  assert.ok(low>-.035 && high<1.88)
  assert.ok(left && right)
  assert.ok(tip.z<place.z && tip.y>place.y)
  f.shot={start:-.05}
  assert.ok(pose(place,0,0,0,f,0,0,0,[]).distanceTo(tip)>.06)
})

test('a shot lifts the muzzle, springs back and settles without moving the footprint',()=>{
  const scene=new Scene(), material=new MeshBasicMaterial(), trail=new PaintTrail()
  const pose=buildDuo(scene,()=>material,trail), place=new Vector3()
  const state=frame(.001)
  surface(state.s,0,place)
  const sample=()=>pose(place,0,0,0,state,state.seconds,0,0,[]).clone()
  const resting=sample(), print=trail.centres[trail.next].clone()
  state.shot={start:state.seconds-.05}
  const raised=sample()
  assert.ok(raised.y>resting.y+.26)
  assert.deepEqual(sample(),raised)
  assert.deepEqual(trail.centres[trail.next],print)
  state.shot.start=state.seconds-.5
  assert.deepEqual(sample(),resting)
})

test('muzzle follows the live scene hierarchy and resets with a paused, wrapped run',()=>{
  const scene=new Scene(), material=new MeshBasicMaterial(), trail=new PaintTrail()
  const pose=buildDuo(scene,()=>material,trail)
  const place=new Vector3()
  function sample(state,air=0) {
    surface(state.s%cycle,0,place)
    return pose(place,.23,.08,.3,state,state.seconds,air,0,[])
  }
  const tip=sample(frame(0)), initial=tip.clone()
  const startPhase=pose.phase
  const jumping={...frame(99,flight/2),shot:{start:98.955}}
  const raised=sample(jumping,1.78).clone()
  assert.ok(pose.phase>startPhase)
  assert.ok(raised.y>place.y+2 && raised.z<place.z)
  assert.deepEqual(sample(jumping,1.78),raised)
  scene.position.set(2,-3,1)
  scene.rotation.y=.45
  const moved=sample(jumping,1.78)
  assert.equal(moved,tip)
  assert.ok(moved.distanceTo(raised.applyQuaternion(scene.quaternion).add(scene.position))<1e-8)
  scene.position.set(0,0,0)
  scene.rotation.y=0
  for (let i=1;i<=60;i++) sample(frame(100+i/60))
  assert.ok(trail.wake.active)
  assert.deepEqual(sample(frame(0)),initial)
  assert.equal(pose.phase,startPhase)
  assert.equal(trail.wake.active,false)
  assert.ok(trail.centres.every(centre=>centre.w===0))
})
