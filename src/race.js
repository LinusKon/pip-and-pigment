import { clamp, cycle, lerp, limit, smoothstep } from './route.js'
import { aimRadius, breaks, enemyLift, enemyX, recharge, sprayDuration, sprayFront, sprayReach, travelTime } from './encounters.js'

export const tick = 1/120
export const lane = 2.06
export const flight = .88
const apex = 1.78
const foldHeight = .77
const foldDepth = .77
const ascent = .5*flight*(1-Math.sqrt(1-foldHeight/apex))
const firstFold = 3.25
const reach = 72
export const slamDistance = 10
export const handEdge = 1.08
export const handDepth = 2.1
export const startSpeed = 14
export const maxSpeed = 29
const ramp = 44
const gain = maxSpeed-startSpeed
// Start at rest, then catch up in the first two strides. Value, velocity
// and acceleration rejoin the original race before the first obstacle.
const launch = .56
export const strideTime = t => t<launch ? t*(1-(1-t/launch)**3) : t
export const cruiseSpeed = t => maxSpeed-gain*Math.exp(-t/ramp)
export function speedAt(t) {
  if (t>=launch) return cruiseSpeed(t)
  const u=t/launch
  return cruiseSpeed(strideTime(t))*(1+(4*u-1)*(1-u)**2)
}
export function distanceAt(time) {
  const t=strideTime(time)
  return maxSpeed*t+gain*ramp*Math.expm1(-t/ramp)
}
const arc = phase => 4*apex*phase*(1-phase)

// Earliest open sky for each slam. The next enemy row varies on every
// lap, so wait until the wrist has cleared the forest and crystal roofs.
const handGates = [190,560,1018,1392,1808]

// One song-like phrase at a time. The opening teaches the two different moves;
// later the sequence changes independently of the repeating scenery.
class Course {
  items = []
  victims = []
  reset() {
    this.items.length = 0
    this.victims.length = 0
    this.row = this.serial = this.lastTime = this.gap = 0
    this.nextTime = firstFold
    this.gate = 0
    this.nextHand = handGates[0]
    this.hand = this.handTime = Infinity
    this.safeSide = 0
    this.seed = 479
    this.wasFold = false
  }
  random() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }
  put(kind, t, x, y=0) {
    const item={ kind, id: this.serial++, s: distanceAt(t), x, y, taken: false }
    this.items.push(item)
    return item
  }
  enemy(row,time,i,previous,gap,paired) {
    const item=this.put('ink',time,i*lane)
    // Teach each silhouette in turn. Use a separate hash so swapping an
    // enemy never changes the safe route or the timing of subsequent rows.
    const pick=(Math.imul(item.id,0x9e3779b1)>>>0)/4294967296
    const glider=i===previous && (row===2 || (row>4 && pick<.38))
    item.species=glider ? 'glider' : (row===1 || row>4 && pick>.61) ? 'puff' : 'thorn'
    if (glider) {
      // A lone glider can sweep in from across the road. Paired gliders
      // enter from the verge without passing through the second creature.
      item.fromX=paired ? (i||gap)*3.47 : (i ? -i : gap)*lane
    }
    return item
  }
  addRow() {
    const row = this.row++, time = this.nextTime, start = this.lastTime
    const fold = row===0 || row===3 || (row>3 && !this.wasFold && this.random()<.49)
    const previous = this.gap
    const station=distanceAt(time)
    const strike=!fold && station>=this.nextHand
    let gap = previous
    if (!fold) {
      if (row===1) gap = 1
      else if (row===2 || previous!==0 && this.random()<.57) gap = 0
      else gap = previous===0 ? (this.random()<.5 ? -1 : 1) : -previous
      // The palm is continuous, so the escape lane must be on the outside.
      if (strike && !gap) gap=-previous
    }
    // End the lane change early enough to read the gap. The gap and crystal
    // row are chosen together so crystals never lead into an occupied lane.
    const from = start+(this.wasFold ? .59 : .3)
    const to = time-(fold ? .59 : .3)
    const count = Math.max(2,Math.round((distanceAt(to)-distanceAt(from))/3.85))
    for (let i=0; i<=count; i++) {
      const t = i/count
      const x = lerp(previous,gap,smoothstep(t,0,.83))*lane
      this.put('gem',lerp(from,to,t),x,.89)
    }
    if (fold) {
      for (let i=-2; i<=2; i++) {
        if (!i) this.put('fold',time,0)
        this.put('gem',time+i*flight/5,gap*lane,.89+arc(.5+i/5))
      }
    } else {
      const single = row===1 || row===2 || (row>2 && this.random()<.26)
      if (strike) {
        // A studio seek can skip an entire event without playing its hit.
        this.victims.length=0
        this.hand=station
        this.handTime=time
        this.safeSide=gap
        this.gate++
        this.nextHand=Math.floor(this.gate/handGates.length)*cycle+handGates[this.gate%handGates.length]
      }
      for (let i=-1; i<=1; i++) {
        if (i===gap) this.put('gem',time,i*lane,.89)
        else if (strike || !single || i===previous) {
          const enemy=this.enemy(row,time,i,previous,gap,strike || !single)
          if (strike) this.victims.push(enemy)
        }
      }
      // The creatures can be shot before the slam. The palm behind them
      // remains solid even if neither creature survives to be crushed.
      if (strike) this.put('hand',time,-gap*lane*.5)
    }
    this.gap = gap
    this.lastTime = time
    this.wasFold = fold
    this.nextTime = time+1.12+1.29*Math.exp(-time/44)+.29*this.random()
  }
  fill(s) {
    while (distanceAt(this.lastTime)<s+reach) this.addRow()
    if (this.victims.length && this.hand-s<=slamDistance) {
      for (const enemy of this.victims) enemy.taken=true
      this.victims.length=0
    }
    let i = 0
    while (i<this.items.length && this.items[i].s<s-7) i++
    if (i) this.items.splice(0,i)
  }
}

export class Run {
  course = new Course()
  constructor() { this.reset() }
  get items() { return this.course.items }
  get pace() { return 1-Math.exp(-this.seconds/ramp) }
  // The cue is actionable for its entire lifetime. Both edges must clear
  // the fold, including on the fastest lap and on the last highlighted tick.
  jumpWindow(releaseDelay=0) {
    if (this.jumpTime || this.impact) return false
    for (const item of this.items) {
      if (item.s+(item.kind==='hand' ? handDepth : 0)<this.s || item.kind==='gem' || item.taken) continue
      if (item.kind!=='fold') return false
      return item.s-foldDepth>distanceAt(this.seconds+releaseDelay+ascent+.02)
        && item.s+foldDepth<distanceAt(this.seconds+flight-ascent-.02)
    }
    return false
  }
  reset() {
    this.s = this.x = this.target = this.seconds = this.crystals = 0
    this.height = this.jumpTime = this.land = this.flash = 0
    this.impact = null
    this.shot = null
    this.blasts = 0
    this.course.reset()
    this.course.fill(0)
  }
  seek(s) {
    if (s<this.s) this.course.reset()
    this.s = s
    this.course.fill(s)
  }
  steer(sign) {
    this.target = clamp(Math.round(this.target/lane)+sign,-1,1)*lane
  }
  jump() {
    if (this.jumpTime || this.impact) return false
    this.jumpTime = flight
    this.land = 0
    return true
  }
  get charge() {
    return this.shot ? clamp((this.seconds-this.shot.start)/recharge,0,1) : 1
  }
  // Predict the crossing, not the current sprite position. The HUD and
  // the jet agree even if the player changes lanes after firing.
  get inSight() {
    for (const item of this.items) {
      const ahead=item.s-this.s
      if (ahead>sprayReach) break
      if (ahead<0 || item.kind==='gem' || item.taken) continue
      if (item.kind==='fold') return item
      const arrival=distanceAt(this.seconds+travelTime(ahead))
      if (item.kind==='hand') {
        if (this.x*this.course.safeSide<=handEdge) return item
        continue
      }
      if (item.s===this.course.hand && item.s-arrival<=slamDistance) continue
      if (Math.abs(enemyX(item,arrival)-this.x)<=aimRadius) return item
    }
    return null
  }
  fire() {
    if (this.impact || this.charge<1-1e-9) return false
    this.shot={start:this.seconds,s:this.s,x:this.x,target:this.inSight,hit:null}
    return true
  }
  sweep() {
    const shot=this.shot, item=shot?.target
    if (!item || item.taken || shot.hit) return
    // A jet can reach the row while the hand is still airborne. Only
    // deflect it if there is still paint flowing when the palm lands.
    if (item.kind==='hand' && (item.s-this.s>slamDistance || this.seconds-shot.start>=sprayDuration)) return
    const contact=item.kind==='hand' ? item.s-handDepth : item.s
    if (contact>sprayFront(shot,this.seconds)) return
    const enemy=item.kind==='ink', removed=breaks(item.species)
    const x=enemy ? enemyX(item,this.s) : shot.x
    const y=enemy ? enemyLift(item,this.s)+(item.species==='thorn' ? .87 : item.species==='glider' ? .77 : .72)
      : item.kind==='hand' ? 1.02 : .68
    shot.hit={species:item.species ?? item.kind,time:this.seconds,s:contact,x,y,removed}
    if (removed) {
      item.taken=true
      this.blasts++
    }
  }
  // The render loop can sample the fraction of a tick remaining on a 90 or
  // 144 Hz screen. Only a full simulation tick commits motion and collisions.
  project(dt, out) {
    const remaining = Math.max(0,this.jumpTime-dt)
    const dx = (this.target-this.x)*-Math.expm1(-26*dt)
    out.seconds = this.seconds+dt
    out.shot = this.shot
    out.s = distanceAt(out.seconds)
    out.x = this.x+clamp(dx,-17*dt,17*dt)
    out.land = this.jumpTime && !remaining ? 1 : Math.max(0,this.land-dt*5.8)
    out.flash = Math.max(0,this.flash-dt*4.9)
    out.jumpTime = remaining
    out.height = arc(remaining/flight)
    return out
  }
  advance(dt, collect) {
    if (this.impact) return
    this.target = clamp(this.target,-limit,limit)
    this.project(dt,this)
    this.course.fill(this.s)
    this.sweep()
    for (const item of this.items) {
      const dz = item.s-this.s
      if (dz>handDepth) break
      if (item.kind==='hand') {
        if (dz>=-handDepth && this.x*this.course.safeSide<=handEdge) {
          this.impact=item
          break
        }
        continue
      }
      if (item.taken || Math.abs(dz)>1) continue
      const side = Math.abs(item.x-this.x)
      if (item.kind==='gem') {
        if (Math.abs(dz)>.69 || side>.75 || Math.abs(item.y-(.96+this.height))>.76) continue
        item.taken = true
        this.crystals++
        this.flash = 1
        if (collect) collect(item)
      } else if (item.kind==='fold' ? Math.abs(dz)<foldDepth && this.height<foldHeight
        : dz*dz+side*side<1 && (item.species!=='puff' || this.height<1.31+enemyLift(item,this.s))) {
        this.impact = item
        break
      }
    }
  }
}

export function timeLabel(centiseconds) {
  const mm = Math.floor(centiseconds/6000)
  const ss = String(Math.floor(centiseconds/100)%60).padStart(2,'0')
  return `${mm}:${ss}.${String(centiseconds%100).padStart(2,'0')}`
}
