import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { bank, centre, cycle, limit, surface, surfaceNormal, width } from '../src/route.js'
import { Run, tick, speedAt, distanceAt, lane, flight, handDepth, timeLabel } from '../src/race.js'

function forward(run, seconds, collect) {
  for (let i=0; i<Math.round(seconds/tick); i++) run.advance(tick,collect)
}

test('a missed fold freezes survival time and pickups; replay clears the old run', () => {
  const run = new Run()
  forward(run,7)
  assert.equal(run.impact.kind,'fold')
  assert.ok(run.crystals>2)
  assert.ok(run.seconds>2.9 && run.seconds<4)
  const oldTime = run.seconds, oldCount = run.crystals, oldDistance = run.s
  assert.equal(run.jump(),false)
  forward(run,1)
  assert.deepEqual([run.seconds,run.crystals,run.s],[oldTime,oldCount,oldDistance])
  run.reset()
  assert.deepEqual([run.seconds,run.x,run.target,run.s,run.height,run.crystals,run.impact],[0,0,0,0,0,0,null])
  assert.ok(run.items.every(item=>!item.taken))
})

test('a jump grabs the high crystal once, cannot double jump, and lands before the ink', () => {
  const run = new Run(), caught = new Set()
  const top = run.items.find(it=>it.y>2.6)
  function grab(item) { assert.ok(!caught.has(item.id)); caught.add(item.id) }
  forward(run,2.82,grab)
  assert.ok(!caught.has(top.id))
  assert.ok(run.jump())
  forward(run,.41,grab)
  assert.equal(run.jump(),false)
  assert.ok(run.height>1.6 && run.height<1.95)
  assert.ok(caught.has(top.id))
  forward(run,.7,grab)
  assert.equal(run.height,0)
  assert.equal(run.impact,null)
  assert.equal(caught.size,run.crystals)
  forward(run,2.5,grab)
  assert.equal(run.impact.kind,'ink')
  assert.equal(run.impact.x,0)
})

test('early and late jumps fail; leaving the crystal lane does not change the obstacle speed', () => {
  for (const when of [2,3.18]) {
    const run = new Run()
    forward(run,when)
    run.jump()
    forward(run,1.5)
    assert.equal(run.impact.kind,'fold')
  }
  const a = new Run(), b = new Run()
  b.steer(-1)
  forward(a,2.75); forward(b,2.75)
  assert.ok(a.crystals>b.crystals)
  assert.equal(a.s,b.s)
  assert.ok(speedAt(0)<speedAt(50) && speedAt(50)<speedAt(190))
  assert.ok(distanceAt(90)-distanceAt(89)>1.8*distanceAt(1))
})

test('jumping at the first or last highlighted moment clears both edges of the fold', () => {
  const guide = new Run()
  let first = 0, last = 0, tap = 0
  for (let i=1; i<3.2/tick; i++) {
    guide.advance(tick)
    if (guide.jumpWindow()) {
      if (!first) first=i
      last=i
    }
    if (guide.jumpWindow(.125)) tap=i
  }
  assert.ok((last-first)*tick>.38)
  assert.ok(tap>first && tap<last)
  for (const when of [first,last,tap+.125/tick]) {
    const run=new Run()
    forward(run,when*tick)
    assert.ok(run.jumpWindow())
    run.jump()
    assert.ok(!run.jumpWindow())
    forward(run,1)
    assert.equal(run.impact,null)
  }
})

test('rendering between ticks keeps travel smooth without changing pickups or jump physics', () => {
  for (const hz of [60,90,144]) {
    const run=new Run(), frame={}
    run.steer(1)
    run.jump()
    let last=0
    for (let i=1; i<=hz; i++) {
      const t=i/hz+(i%2 ? .0005 : -.0005)
      while (run.seconds+tick<=t) run.advance(tick)
      const before=[run.s,run.x,run.height,run.seconds,run.crystals,run.jumpTime]
      run.project(t-run.seconds,frame)
      assert.deepEqual([run.s,run.x,run.height,run.seconds,run.crystals,run.jumpTime],before)
      assert.ok(frame.s>last && Math.abs(frame.s-distanceAt(t))<1e-8)
      if (t<.14) assert.ok(frame.x>run.x && frame.height>run.height)
      if (t>flight) assert.equal(frame.height,0)
      last=frame.s
    }
  }
})

test('the safe crystal lines remain playable for minutes, across laps and at top speed', () => {
  const run = new Run(), rows = new Set(), hazards = new Set()
  let maxObjects = 0, last = -1, previous = 0, widest = 0
  for (let i=0; i<120*780; i++) {
    const next = run.items.find(it=>it.kind!=='gem' && it.s>run.s-(it.kind==='hand' ? handDepth : .5))
    assert.ok(next,`empty track at ${run.s}`)
    if (next.s!==last) {
      if (last>=0) widest = Math.max(widest,run.seconds-previous)
      previous = run.seconds
      last = next.s
      rows.add(last)
      const safe = run.items.find(it=>it.s===last && it.kind==='gem')
      assert.ok(safe)
      run.target = safe.x
      assert.ok(!run.items.some(it=>it.s===last && it.kind==='ink' && Math.abs(it.x-safe.x)<1.1))
    }
    if (next.kind==='fold' && next.s<=distanceAt(run.seconds+flight/2) && !hazards.has(next.id)) {
      assert.ok(run.jump())
      hazards.add(next.id)
    }
    run.advance(tick)
    assert.equal(run.impact,null,`unreachable gap at ${run.s}`)
    maxObjects = Math.max(maxObjects,run.items.length)
  }
  assert.ok(widest<3.5 && rows.size>165 && hazards.size>34)
  assert.ok(run.s>10*cycle && run.crystals>700)
  assert.ok(maxObjects<65,`unbounded active item set: ${maxObjects}`)
})

test('a sprint lane change clears the old lane in 75 ms and responds on the first reversal tick',()=>{
  const run=new Run()
  run.steer(1)
  forward(run,.075)
  assert.ok(run.x>1 && run.x<lane)
  const previous=run.x
  run.steer(-1)
  run.advance(tick)
  assert.ok(run.x<previous && run.x>0)
  forward(run,.2)
  assert.ok(run.x<.01)
})

test('steering hits both edges safely and reverses without teleporting', () => {
  const run = new Run()
  run.target = -100
  forward(run,.65)
  assert.ok(Math.abs(run.x+limit)<.01)
  run.target = 100
  run.advance(1/30)
  assert.ok(run.x>-limit && run.x<0)
  forward(run,.7)
  assert.ok(Math.abs(run.x-limit)<.01)
  run.steer(-1)
  run.advance(tick)
  assert.ok(run.x<limit)
  run.steer(-1)
  assert.equal(run.target,-lane)
})

test('camera, both shoulders and terrain remain continuous over the wrap and studio seeks', () => {
  const a = new Vector3(), b = new Vector3()
  for (let s=-7; s<=cycle+35; s+=.25) {
    centre(s-6,a); centre(s+14,b)
    assert.equal(a.z-b.z,20)
    assert.ok(width(s) > limit+.65)
    for (const x of [-limit,0,limit]) {
      surface(s,x,a); surface(s+cycle,x,b)
      assert.ok(a.distanceTo(b.setZ(b.z+cycle))<1e-5)
    }
  }
  assert.ok(Math.abs(bank(0)-bank(cycle))<1e-8)
  const run = new Run()
  run.seek(cycle-1)
  const positions = run.items.map(it=>it.s)
  assert.ok(positions.some(s=>s>cycle))
  run.seek(0); run.seek(cycle-1)
  assert.deepEqual(run.items.map(it=>it.s),positions)
})

test('the mirror and paint jets follow both axes of a banked bend across a lap', () => {
  for (const s of [0,31,94,177,415,cycle-.2]) {
    for (const laneX of [-limit,limit]) {
      const x=surface(s,laneX,new Vector3()).x
      const up=surfaceNormal(s,x,new Vector3())
      assert.ok(up.y>.9)
      assert.ok(up.distanceTo(surfaceNormal(s+cycle,x,new Vector3()))<1e-6)
      const across=surface(s,laneX+.1,new Vector3()).sub(surface(s,laneX-.1,new Vector3()))
      const along=surface(s+.25,laneX,new Vector3()).sub(surface(s-.25,laneX,new Vector3()))
      assert.ok(Math.abs(up.dot(across.normalize()))<1e-6)
      assert.ok(Math.abs(up.dot(along.normalize()))<.003)
    }
  }
})

test('the record display rolls over at full minutes without comparing formatted strings', () => {
  assert.equal(timeLabel(5999),'0:59.99')
  assert.equal(timeLabel(6000),'1:00.00')
  assert.equal(timeLabel(66024),'11:00.24')
})
