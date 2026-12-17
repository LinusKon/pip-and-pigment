import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Resolution } from '../src/resolution.js'

test('uneven high-refresh delivery above 60 fps keeps the original pixel grid',()=>{
  const quality=new Resolution()
  for (let i=0;i<360;i++) {
    assert.equal(quality.sample((i%3===2 ? 3 : 1)/120),false)
  }
  assert.equal(quality.scale,1)
})

test('a stall does not blur the scene, sustained missed frames do, and recovery is gradual',()=>{
  const quality=new Resolution()
  const drive=(seconds,hz)=>{
    let changes=0
    for (let i=0;i<seconds*hz;i++) if (quality.sample(1/hz)) changes++
    return changes
  }
  quality.sample(.2)
  assert.equal(drive(3,60),0)
  assert.equal(quality.scale,1)
  assert.ok(drive(4,30)>0)
  const low=quality.scale
  assert.ok(low>=.6 && low<1)
  assert.equal(drive(5,30),0)
  assert.equal(drive(3,120),0)
  assert.equal(quality.scale,low)
  assert.ok(drive(8,90)>0)
  assert.ok(quality.scale>low && quality.scale<1)
  drive(60,60)
  assert.equal(quality.scale,1)
})
