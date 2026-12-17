import { Vector4 } from 'three'
import { currentLight } from './currents.js'
import { enemyLift, enemyX, sprayDuration, sprayFront } from './encounters.js'
import { lane, slamDistance } from './race.js'
import { cycle, smoothstep, surface } from './route.js'

// The two closest rows can each have two blockers. Store lane coordinates
// for the road, but world coordinates for forces shared by all other meshes.
const blockers=4
export function flowUniforms() {
  return {
    obstacles:{value:Array.from({length:blockers},()=>new Vector4())}, obstacleCount:{value:0},
    jetTip:{value:new Vector4()}, palmWave:{value:new Vector4()}, dyeHit:{value:new Vector4()},
    skylight:{value:new Vector4()}, runWind:{value:0}, reservoir:{value:1},
  }
}

export function updateFlow(u,run,frame,now,launch) {
  const {s,shot}=frame, origin=Math.floor(s/cycle)*cycle
  const here=s-origin, light=u.skylight.value
  currentLight(here,light)
  // The canopies replace the open-air currents in the forest and caves.
  // Blend in irradiance space so a nearby stream can still colour the exit.
  const amber=.67*u.canopy.value
  const lagoon=.79*smoothstep(here,805,866)*(1-smoothstep(here,1092,1140))
  const roof=amber+lagoon
  if (roof>0) {
    const stream=light.w*(1-roof), weight=stream+roof
    light.set((light.x*stream+amber+.16*lagoon)/weight,
      (light.y*stream+.56*amber+.78*lagoon)/weight,(light.z*stream+.23*amber+lagoon)/weight,weight)
  }
  u.runWind.value=launch*(.66+.34*u.pace.value)
  u.reservoir.value=run.charge
  const palm=u.palmWave.value, ahead=run.course.hand-s, since=slamDistance-ahead
  palm.w=-1
  if (since>=0 && since<19) {
    surface(run.course.hand-origin,-run.course.safeSide*lane*.5,palm)
    palm.w=since*1.84
  }
  const tip=u.jetTip.value, stain=u.dyeHit.value
  tip.w=0
  stain.w=-1
  if (shot) {
    const age=now-shot.start, hit=shot.hit
    if (age<sprayDuration) {
      surface(sprayFront(shot,now)-origin,hit ? hit.x : shot.x,tip)
      tip.y+=hit ? hit.y : .91
      tip.w=(1-smoothstep(age,.28,sprayDuration))*(hit ? 1-smoothstep(now-hit.time,.09,.39) : 1)
    }
    if (hit && now-hit.time<1.25) {
      surface(hit.s-origin,hit.x,stain)
      stain.y+=hit.y
      stain.w=now-hit.time
    }
  }
  let count=0
  for (const item of run.items) {
    const dz=item.s-s
    if (dz>25 || count===blockers) break
    if (item.taken || item.kind==='gem' || dz< -6) continue
    const solid=item.kind==='ink', hand=item.kind==='hand'
    if (hand && since<0) continue
    const lift=solid ? enemyLift(item,s) : 0
    const strength=(1-smoothstep(dz,18,25))*smoothstep(dz,-6,-3)*(1-.58*smoothstep(lift,0,1))
    u.obstacles.value[count++].set(solid ? enemyX(item,s) : item.x,origin-item.s,
      hand ? 2.16 : solid ? .86 : 0,strength)
  }
  u.obstacleCount.value=count
}

export const flowFields=`
  uniform vec4 jetTip, palmWave, dyeHit, skylight;
  uniform float runWind, reservoir;
`

// Travelling waves in rest space keep nearby stems in phase. The pressure
// front has a negative tail: tips spring back after the hand has landed.
export const wind=`
  uniform vec4 obstacles[${blockers}];
  uniform int obstacleCount;
  vec3 gust(vec3 pos) {
    float phase=pos.z*${(2*Math.PI*87/cycle).toFixed(10)}+.32*pos.x-.23*pos.y-2.5*clock;
    float wave=sin(phase+.71*sin(phase*2.+clock));
    vec3 force=vec3(.23*wave,.089*sin(phase+1.1),.14*wave+.09);
    vec3 d=pos-feet;
    if (abs(d.z)<18.) {
      float delay=d.z-.44*abs(d.x);
      float slip=runWind*(1.-smoothstep(0.,10.,abs(delay)))*(1.-smoothstep(4.,13.,length(d.xy)));
      force+=vec3(d.x*.15,.27,.36)*slip*cos(.39*delay);
    }
    if (jetTip.w>0.) {
      vec3 axis=jetTip.xyz-flare.xyz;
      vec3 q=pos-flare.xyz;
      q-=axis*clamp(dot(q,axis)/max(.001,dot(axis,axis)),0.,1.);
      force+=vec3(q.xy,-1.4)*(.25*jetTip.w*(1.-smoothstep(2.,12.,length(q))));
    }
    if (palmWave.w>=0.) {
      vec3 q=pos-palmWave.xyz;
      float r=length(q), front=r-palmWave.w;
      float impulse=(1.-smoothstep(0.,6.8,abs(front)))*cos(.62*front);
      force+=vec3(q.x,q.y+2.,q.z)*(1.66*impulse*(1.-smoothstep(9.,34.,r))/max(3.,r));
    }
    return force*inversesqrt(1.+.52*dot(force,force));
  }
`
