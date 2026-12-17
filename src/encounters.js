import { lerp, smoothstep } from './route.js'

// Distances are absolute course metres, heights relative to the local deck.
// Rendering, the telegraph, and collision detection use this same trajectory.
export const sprayReach=24
export const sprayDuration=.62
export const recharge=1.65
export const aimRadius=.95
export const breaks = species => species==='puff' || species==='glider'

export function enemyX(item,s) {
  if (item.species!=='glider') return item.x
  // Commit before the runner gets close, even at maximum speed. The landing
  // mark never moves and the crystal lane is already clear on approach.
  return lerp(item.x,item.fromX,smoothstep(item.s-s,14,30))
}

export function enemyLift(item,s) {
  const ahead=item.s-s
  if (item.species==='puff') {
    const step=Math.sin(ahead*.608)
    return .78*step*step
  }
  if (item.species==='glider') {
    // Bank low across the road, then pull up to block the jump arc.
    const pullUp=.81*(1-smoothstep(ahead,2,10))
    return .22+.58*smoothstep(ahead,12,27)+pullUp+.092*Math.cos(ahead*.76)
  }
  return 0
}

const muzzleLead=1.25, jetSpeed=113
export const travelTime = distance => Math.max(0,(distance-muzzleLead)/jetSpeed)

export function sprayFront(shot,seconds) {
  return shot.hit ? shot.hit.s : shot.s+Math.min(sprayReach,muzzleLead+jetSpeed*(seconds-shot.start))
}
