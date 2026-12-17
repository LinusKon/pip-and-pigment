import { lerp, slideAt, smoothstep, stride } from './route.js'
import { cruiseSpeed, distanceAt, flight, maxSpeed, startSpeed, strideTime } from './race.js'

// Integrate cadence, not elapsed time times the current speed. At top speed
// the runner takes longer strides, rather than nearly doubling the cadence.
const period = 1.12*stride
const drive = .18, base = (1-drive)*startSpeed
const phaseAt = (s,time) => .5+(drive*s+base*strideTime(time))/period
const spanAt = speed => period*speed/(drive*speed+base)
const reach = .47, push = .33, catchRadius = .218
const toeOff = reach+push*Math.PI/2, recovery = reach+catchRadius*Math.PI/2

// Signed distance from mid-stance. The straight part travels backwards at
// deck speed. Quarter circles carry that velocity into and out of the swing;
// the cosine between their extrema joins both with zero longitudinal speed.
export function footArc(phase,span,out) {
  const d=(phase-Math.floor(phase+.5))*span
  const travel=d< -reach ? d+span : d
  if (d>=-reach && d<=reach) out.z=d
  else if (travel<toeOff) out.z=reach+push*Math.sin((travel-reach)/push)
  else if (travel>span-recovery) out.z=-reach+catchRadius*Math.sin((travel-span+reach)/catchRadius)
  else out.z=lerp(reach+push,-reach-catchRadius,.5-.5*Math.cos(Math.PI*(travel-toeOff)/(span-recovery-toeOff)))

  const stance=(d+reach)/(2*reach)
  const swing=(travel-reach)/(span-2*reach)
  if (stance>=0 && stance<=1) {
    out.height=0
    out.pitch=.145*(1-smoothstep(stance,0,.36))-.32*smoothstep(stance,.52,1)
  } else {
    // Snap the heel up behind, fold under the hips, then lead the catch
    // with the knee. The ankle is still descending as the heel rolls out.
    const heel=.39*smoothstep(swing,0,.21)-.167*smoothstep(swing,.26,.47)
    out.height=(heel+.071*smoothstep(swing,.49,.71))*(1-smoothstep(swing,.64,1))
    out.pitch=-.32-.84*smoothstep(swing,0,.21)+1.305*smoothstep(swing,.25,.825)
  }
  out.stance=stance
}

export class Gait {
  time=0
  distance=0
  yaw=0
  lean=0
  end=-Infinity
  landed=-Infinity
  offset=0
  arrival=0

  update({s,seconds,jumpTime},yaw,lean,slope) {
    const dt=seconds-this.time
    const seek=dt<0 || s<this.distance || (!seconds && (s!==this.distance || !jumpTime && this.end>0))
    if (seek) {
      this.end=this.landed=-Infinity
      this.arrival=this.offset=0
    }
    // Filter the instantaneous change of heading on a lane command. Studio
    // scrubs and a new run start in their own local road frame.
    const follow=seek || !this.time ? 1 : -Math.expm1(-27*dt)
    this.yaw=lerp(this.yaw,yaw,follow)
    this.lean=lerp(this.lean,lean,follow)
    this.time=seconds
    this.distance=s
    const speed=cruiseSpeed(strideTime(seconds))
    this.pace=(speed-startSpeed)/(maxSpeed-startSpeed)
    this.span=spanAt(speed)/(Math.cos(this.yaw)*Math.cos(slope))
    const age=flight-jumpTime
    // A second jump can begin during the first landing's compression.
    // Keep easing out of that landing while the next flight winds up.
    if (seconds>=this.end-1e-6) this.landed=this.end
    if (jumpTime && seconds+jumpTime>this.end+flight*.5) {
      // Pick the nearer heel once, from the exact flight endpoint. Retain
      // the correction after touchdown, even for consecutive jumps.
      this.end=seconds+jumpTime
      this.offset=this.arrival
      const target=phaseAt(distanceAt(this.end),this.end)+.34/spanAt(cruiseSpeed(this.end))
      this.arrival=.5*Math.round(2*(target+this.offset))-target
    }
    const phase=seconds ? phaseAt(s,seconds) : .5+s/stride
    this.phase=phase+lerp(this.offset,this.arrival,smoothstep(age,.09,flight-.14))
    this.step=Math.floor(this.phase*2+.5)
    this.tuck=smoothstep(age,0,.228)*smoothstep(jumpTime,0,.253)
    this.slide=slideAt(s)*(1-this.tuck)
    const since=seconds-this.landed
    this.touchdown=!jumpTime && since>=-1e-6 && since<.084
    this.land=smoothstep(since,0,.059)*(1-smoothstep(since,.059,.228))
    return seek
  }
}
