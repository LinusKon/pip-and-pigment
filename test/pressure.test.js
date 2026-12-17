import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PaintTrail } from '../src/pressure.js'
import { cycle } from '../src/route.js'

const active = trail => trail.centres.filter(p=>p.w>0)

test('the same foot depresses one spot; the released paint rises, spreads and settles', () => {
  const trail = new PaintTrail()
  const initial = trail.plant(1,.2,5,0,0,0,false)
  const sink = trail.plant(1,.22,5.1,0,0,.06,false)
  trail.update(5.3,.06)
  const [mark] = active(trail)
  const axis = trail.axes[trail.centres.indexOf(mark)]
  const width = 1/axis.x
  assert.equal(active(trail).length,1)
  assert.ok(sink>initial && mark.z===sink)
  trail.update(7,.19)
  assert.equal(mark.x,.22)
  assert.equal(mark.y,-5.1)
  assert.ok(mark.z<sink && mark.w>0 && 1/axis.x>width)
  trail.update(8,.3)
  assert.ok(mark.z<0 && mark.w>0)
  trail.update(11,.7)
  assert.deepEqual(active(trail),[])
})

test('touchdown is deeper and broader than a footfall, including over the lap boundary', () => {
  const trail = new PaintTrail()
  const step = trail.plant(74,-.2,cycle-.25,0,0,2,false)
  trail.update(cycle-.1,2)
  const [first] = active(trail)
  const oldZ = first.y
  const width = 1/trail.axes[trail.centres.indexOf(first)].x
  const impact = trail.plant(75,.2,cycle+.4,0,0,2.13,true)
  trail.update(cycle+.5,2.13)
  const second = active(trail).find(mark=>mark!==first)
  assert.ok(impact>step && 1/trail.axes[trail.centres.indexOf(second)].x>width)
  assert.equal(first.y-oldZ,cycle)
  assert.ok(Math.abs(first.y-second.y-.65)<1e-6)
  trail.reset()
  trail.update(0,2.14)
  assert.deepEqual(active(trail),[])
})

test('sliding leaves two luminous heel trails behind a lane change, then settles in the air',()=>{
  const trail=new PaintTrail(), wake=trail.wake
  const lightAt=(x,s)=>{
    const {width,data}=wake.texture.image
    const i=Math.floor((x-wake.corner.x)*width/8)
    const j=Math.floor((s-wake.corner.y)*width/8)
    return data[4*(j*width+i)+3]
  }
  for (let i=0;i<=12;i++) trail.update(276+i*.3,i/60,Math.max(0,i-8)*.26,1)
  const at=276+6*.3+.53
  assert.ok(lightAt(-.38,at)>.37*255 && lightAt(.38,at)>.37*255)
  assert.ok(lightAt(0,at)<.16*255 && lightAt(1.42,at)<.05*255)
  trail.update(281,.28,1.04,0)
  assert.equal(lightAt(1.42,281.53),0)
  trail.update(297,1.1,1.04,0)
  assert.equal(wake.active,false)
  assert.ok(!wake.pixels.some((v,i)=>i%4===3 && v))
})

test('a wave travels beyond the boot and stays in world space across the wrap', () => {
  const trail = new PaintTrail(), at=cycle-.25
  trail.plant(1,.4,at,0,0,0,true)
  trail.update(at,0)
  const depression=trail.wake.heightAt(.4,at)
  const probe=()=>trail.wake.heightAt(1.48,at)
  assert.ok(depression<0 && Math.abs(probe())<.002)
  trail.update(at+.4,1/60)
  assert.ok(trail.wake.heightAt(.4,at)<depression)
  trail.update(at+2.6,.22)
  const crest=probe()
  assert.ok(crest>.004)
  assert.equal(trail.wake.heightAt(1.48,at-cycle),0)
  trail.update(at+2.6,.22)
  assert.equal(probe(),crest)
  trail.reset()
  assert.equal(probe(),0)
})

test('on a hard landing the drawn surface stays within a millimetre of the boot sample', () => {
  const trail = new PaintTrail()
  const wake=trail.wake
  trail.plant(1,0,0,0,0,0,true)
  let deepest=0
  for (let i=0;i<12;i++) {
    trail.update(0,i/60)
    const h=wake.heightAt(0,0)
    deepest=Math.min(h,deepest)
    const {width,height,data}=wake.texture.image
    const x=Math.floor(-wake.corner.x*width/8), y=Math.floor(-wake.corner.y*height/8)
    const drawn=(data[(y*width+x)*4]-128)/wake.constructor.heightScale
    assert.ok(Math.abs(h-drawn)<.001)
  }
  assert.ok(deepest<-.12)
})

test('residual movement is independent of render samples and settles before the next landing', () => {
  const sample=rate=>{
    const trail=new PaintTrail()
    trail.plant(1,0,0,0,0,0,false)
    for (let i=0;i<=rate/4;i++) trail.update(12*i/rate,i/rate)
    const h=trail.wake.heightAt(0,0)
    trail.update(11,1)
    assert.equal(trail.wake.heightAt(0,0),0)
    trail.plant(2,-1,11,0,0,1.1,true)
    trail.update(11,1.1)
    assert.ok(trail.wake.heightAt(-1,11)<0)
    assert.equal(trail.wake.heightAt(0,0),0)
    return h
  }
  const h=sample(60)
  assert.ok(Math.abs(h)>.001)
  assert.ok(Math.abs(h-sample(120))<.0001)
})
