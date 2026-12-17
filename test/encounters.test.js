import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Run, distanceAt, handDepth, lane, slamDistance, tick } from '../src/race.js'
import { centre, cycle, regionAt, slideAt } from '../src/route.js'
import { Vector3 } from 'three'
import { enemyLift, enemyX, recharge, sprayReach } from '../src/encounters.js'

function advance(run,seconds) {
  for (let i=0;i<Math.round(seconds/tick);i++) run.advance(tick)
}

// Isolate the opening straight. Keep the actual generator, clock and physics.
function encounter(species,s=16,x=0) {
  const run=new Run()
  const item={kind:'ink',species,s,x,fromX:-lane,y:0,taken:false}
  run.items.splice(0,run.items.length,item)
  return {run,item}
}

test('puffs bounce into a shot, are removed only on contact and stay gone as the player passes',()=>{
  const {run,item}=encounter('puff')
  assert.ok(enemyLift(item,item.s-2.5)>.7)
  assert.equal(enemyLift(item,item.s),0)
  assert.equal(run.fire(),true)
  advance(run,.1)
  assert.equal(item.taken,false)
  assert.equal(run.fire(),false)
  advance(run,.05)
  assert.equal(item.taken,true)
  assert.equal(run.shot.hit.species,'puff')
  assert.equal(run.shot.hit.removed,true)
  assert.equal(run.blasts,1)
  advance(run,recharge-.15-tick)
  assert.equal(run.fire(),false)
  advance(run,tick)
  assert.ok(run.s>item.s && !run.impact)
  assert.equal(run.fire(),true)
  run.reset()
  assert.equal(run.shot,null)
  assert.equal(run.blasts,0)
  assert.equal(run.charge,1)
})

test('a glider crosses the spray lane before arrival; steering after firing does not move the shot',()=>{
  const {run,item}=encounter('glider',22)
  assert.ok(enemyX(item,0)<-.95)
  assert.equal(run.inSight,item)
  assert.ok(run.fire())
  run.steer(1)
  advance(run,.23)
  assert.ok(run.x>1.7 && item.taken)
  assert.ok(Math.abs(run.shot.hit.x)<.95)
  assert.equal(run.shot.hit.species,'glider')
  assert.equal(enemyX(item,12),item.x)
})

test('a distant creature or a second lane is not cleared by a missed shot',()=>{
  for (const [s,x] of [[sprayReach+.01,0],[13,lane]]) {
    const {run,item}=encounter('puff',s,x)
    assert.equal(run.inSight,null)
    run.fire()
    advance(run,1)
    assert.ok(!item.taken && !run.shot.hit)
  }
})

test('the first shield or red fold absorbs the jet; neither it nor the creature behind it is removed',()=>{
  for (const shield of [{kind:'ink',species:'thorn'},{kind:'fold'}]) {
    const {run,item}=encounter('puff',20)
    const obstacle={...shield,s:12,x:0,taken:false}
    run.items.unshift(obstacle)
    assert.ok(run.fire())
    advance(run,.25)
    assert.equal(run.shot.hit.removed,false)
    assert.equal(run.shot.hit.s,12)
    assert.ok(!obstacle.taken && !item.taken)
    advance(run,1)
    assert.equal(run.impact,obstacle)
    assert.equal(run.fire(),false)
    assert.equal(run.blasts,0)
  }
})

test('a timed jump can clear a puff but not a glider or a spiny shield',()=>{
  for (const type of ['puff','glider','thorn']) {
    const {run,item}=encounter(type,distanceAt(1))
    advance(run,.56)
    assert.ok(run.jump())
    advance(run,.7)
    assert.equal(run.impact,type==='puff' ? null : item)
    if (type==='glider') {
      // Body centre and vertical radius, excluding the animated wing tips.
      const top=enemyLift(item,run.s)+.77+.452
      assert.ok(top>run.height+.16,'boots cleared the glider before a fatal collision')
    }
  }
})

test('the jet reaches a creature beyond the scenery wrap in unwrapped race metres',()=>{
  const {run,item}=encounter('puff',cycle+6)
  let seconds=0
  while (distanceAt(seconds)<cycle-10) seconds+=tick
  run.seconds=seconds
  run.s=distanceAt(seconds)
  run.course.lastTime=seconds+5
  run.fire()
  advance(run,.18)
  assert.equal(run.shot.hit.s,item.s)
  assert.equal(run.blasts,1)
  assert.ok(run.s<cycle)
  advance(run,.8)
  assert.ok(!run.impact && run.s>cycle)
})

test('the four new landscapes lead back to the mountain gate on every lap',()=>{
  const places=new Set()
  for (let s=0;s<cycle;s++) {
    places.add(regionAt(s))
    assert.equal(regionAt(s+cycle),regionAt(s))
  }
  for (const name of ['Lantern Sea','Vermilion Surf','Solar Orrery','Ink Falls']) assert.ok(places.has(name))
  assert.notEqual(regionAt(520),regionAt(0))
  assert.equal(regionAt(cycle-1),regionAt(0))
})

test('the hand clears both enemies at contact, not the crystal or a later row',()=>{
  const run=new Run()
  let first
  for (let i=0;i<25;i++) {
    while (run.course.hand===Infinity || run.course.hand<=run.s) run.seek(run.s+1)
    const at=run.course.hand
    assert.equal(Math.floor(at/cycle),Math.floor(i/5))
    assert.ok(!['Brushwood Forest','Prism Hollows'].includes(regionAt(at)),`obstructed hand at ${at}`)
    first??=at
    run.seek(at-slamDistance-.01)
    const row=run.items.filter(it=>it.s===at)
    const enemies=row.filter(it=>it.kind==='ink')
    assert.equal(enemies.length,2)
    assert.ok(enemies.every(it=>!it.taken))
    run.seek(at-slamDistance)
    assert.ok(enemies.every(it=>it.taken))
    assert.ok(row.some(it=>it.kind==='gem' && !it.taken))
    assert.equal(run.blasts,0)
    assert.ok(run.items.every(it=>it.s<=at || !it.taken))
    run.seek(at+1)
  }
  assert.ok(run.s>cycle)
  run.seek(first-20)
  assert.equal(run.course.hand,first)
  assert.ok(run.items.every(it=>!it.taken))
  run.reset()
  assert.equal(run.course.hand,Infinity)
})

test('the palm blocks both marked lanes even during a jump or a shot, but not the outer crystal',()=>{
  const scout=new Run(), sides=new Set()
  for (let i=0;i<12;i++) {
    while (scout.course.hand===Infinity || scout.course.hand<=scout.s) scout.seek(scout.s+1)
    const {hand,handTime,safeSide}=scout.course
    sides.add(safeSide)
    const safe=scout.items.find(it=>it.s===hand && it.kind==='gem')
    assert.equal(safe.x,lane*safeSide)
    for (const x of [0,-safe.x,safe.x]) {
      const run=new Run()
      run.seconds=handTime-.46
      run.seek(distanceAt(run.seconds))
      run.x=run.target=x
      if (x!==safe.x) {
        assert.ok(run.jump())
        advance(run,.19)
        assert.equal(run.inSight.kind,'hand')
        assert.ok(run.fire())
      }
      advance(run,.66)
      if (x===safe.x) {
        assert.equal(run.impact,null)
        assert.ok(run.s>hand+handDepth)
        assert.ok(run.crystals>0)
      } else {
        assert.equal(run.impact.kind,'hand')
        assert.ok(run.height>1.45)
        assert.ok(Math.abs(hand-run.s-handDepth)<.25)
        assert.equal(run.shot.hit.species,'hand')
        assert.equal(run.blasts,0)
      }
    }
    scout.seek(hand+3)
  }
  assert.deepEqual(sides,new Set([-1,1]))
})

test('cutting back before the heel of the hand passes is a collision',()=>{
  const run=new Run()
  while (!Number.isFinite(run.course.hand)) run.seek(run.s+1)
  const {handTime,hand,safeSide}=run.course
  run.seconds=handTime
  run.seek(distanceAt(handTime))
  run.x=run.target=lane*safeSide
  run.steer(-safeSide)
  advance(run,.16)
  assert.equal(run.impact?.kind,'hand')
  assert.ok(run.s>hand && run.s<=hand+handDepth)
  run.reset()
  assert.equal(run.impact,null)
  assert.equal(run.inSight,null)
})

test('chutes descend on the actual course and allow a jump, turn and shot',()=>{
  const p=new Vector3()
  let previous=0,drops=0
  for (let s=0;s<cycle;s+=.25) {
    const slide=slideAt(s)
    assert.equal(slide,slideAt(s+cycle))
    assert.ok(Math.abs(slide-previous)<.05)
    if (slide===1 && previous<1) {
      drops++
      assert.ok(centre(s,p).y>centre(s+20,p).y)
      const run=new Run()
      while (distanceAt(run.seconds)<s) run.seconds+=tick
      run.seek(distanceAt(run.seconds))
      run.steer(1)
      assert.ok(run.jump() && run.fire())
      run.advance(tick)
      assert.ok(run.height>0 && run.x>0 && run.shot)
    }
    previous=slide
  }
  assert.ok(drops>=2)
})
