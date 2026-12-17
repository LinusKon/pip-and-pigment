import { Matrix4 } from 'three'
import { Forms, randomStream, tau, V } from './forms.js'
import { cycle, lerp, smoothstep, surface } from './route.js'
import { sprayDuration, sprayFront, sprayReach } from './encounters.js'
import { receiverLayer } from './reflection.js'

// A fluted liquid core and a much thinner strand running round its outside.
// Each pair of neighbouring sections shares an identical end ring. Distances
// are measured from the muzzle, so neither the twist nor the texture stretches
// as the front advances or meets a wall.
function strand() {
  const f = new Forms()
  for (let i=0; i<2; i++) {
    f.grid(i?5:10,1,(u,v) => f.point(Math.cos(tau*u),Math.sin(tau*u),i,u,v),true)
  }
  return f
}
const strandMove = `
  vec4 knot = mix(instanceMatrix[0],instanceMatrix[1],uv.y);
  float radius = mix(instanceMatrix[2].x,instanceMatrix[2].y,uv.y);
  float a = knot.w*2.44-clock*10.5+.31*sin(knot.w*4.7-clock*6.);
  vec2 turn = vec2(cos(a),sin(a));
  vec2 radial = mat2(turn,vec2(-turn.y,turn.x))*position.xy;
  vec2 offset = position.z>.5 ? 1.48*turn+radial*.22 : radial*(1.+.19*position.x*position.y);
  P = knot.xyz+vec3(offset*radius,0.);
  N = vec3(radial,0.);
  st = vec2(knot.w,position.y);
  objectP.xy = instanceMatrix[2].zw;
`
const strandPaint = `
  float streak = brush(st*vec2(1.8,1.4));
  float belt = st.y+.18*streak;
  float dye = .5+.5*cos(2.6*st.x-27.*clock+2.*belt);
  if (objectP.y>.5) {
    col = mix(vec3(1.,.38,.027),vec3(1.4,1.18,.44),.43+.57*dye);
  } else if (objectP.z>.5) {
    col = vec3(.13,1.,1.18)+vec3(.61,.42,.37)*dye;
  } else {
    col = mix(vec3(1.13,.05,.49),vec3(1.17,.96,.15),smoothstep(-.81,.43,belt));
    col += vec3(.21,.49,.35)*dye*dye;
  }
  col += vec3(.46,.46,.76)*line(belt-.51,.14)+.19*streak;
  opacity = objectP.x*.91;
`

// All five marks share one billboard batch. A card's spare matrix channels
// carry its shading mode, opacity and seed (or progress for a growing mark).
const dye = 0, vortex = 1, bloom = 2, metal = 3, spark = 4
const globMove = `
  vec2 axis = instanceMatrix[1].xy;
  vec2 q = mat2(axis,vec2(-axis.y,axis.x))*(uv*instanceMatrix[0].xy);
  P = instanceMatrix[3].xyz+(vec4(q,0.,0.)*viewMatrix).xyz;
  N = vec3(0.,0.,1.);
  ink = instanceMatrix[2].xyz;
  objectP = vec3(instanceMatrix[0].zw,instanceMatrix[1].z);
`
const globPaint = `
  float rr = dot(st,st);
  float seed = objectP.y;
  int mark = int(objectP.z+.5);
  if (mark==${dye}) {
    float froth = wash(st*2.37+seed*12.)-.5;
    float d = rr+.27*froth;
    float key = clamp(.51+.32*(st.y-st.x)+.47*froth,0.,1.);
    float body = 1.-smoothstep(.26,.6,d);
    col = ink*(.96+.48*key)+vec3(.13,.05,.19)*(1.-body);
    col += vec3(.54,.49,.38)*(1.-smoothstep(.012,.22,length(st-vec2(-.24,.32))));
    opacity = .66*body+.34*(1.-smoothstep(.21,1.,rr));
  } else if (mark==${vortex}) {
    // Two curling filaments peel off the torus as the hole opens.
    float r = sqrt(rr);
    vec2 dir = st/max(r,.001);
    vec2 pair = vec2(dir.x*dir.x-dir.y*dir.y,2.*dir.x*dir.y);
    float curl = 11.*r+3.*seed;
    float arc = dot(pair,vec2(cos(curl),sin(curl)));
    float lip = r-.67-.044*arc;
    float crest = line(lip,.047);
    float tail = line(lip+.16-.087*arc,.024)*smoothstep(-.55,.83,arc);
    float haze = 1.-smoothstep(.025,.26,abs(lip));
    col = mix(vec3(.04,.97,1.2),vec3(1.12,.095,.54),smoothstep(-.73,.36,dir.x));
    col = mix(col,vec3(1.24,.96,.17),smoothstep(.17,.93,dir.y));
    col += vec3(.66,.68,.67)*(crest+tail);
    opacity = min(1.,.47*haze+.79*crest+.98*tail);
  } else if (mark==${bloom}) {
    // Broad wet fronts split into capillaries and leave a darker tide line.
    float wet = wash(st*4.7+29.)-.5;
    float speckle = grain(st*51.)-.5;
    float edge = sqrt(rr)-.59-.08*seed+.59*wet+.14*speckle;
    float rim = line(edge,.053);
    float stain = 1.-smoothstep(-.07,.07,edge);
    col = ink*(1.-.36*rim+.43*wet)+vec3(.34,.17,.24)*(1.-stain);
    opacity = (.42*stain+.54*rim+.18*line(edge-.105,.028))*(1.-smoothstep(.79,1.,rr));
  } else if (mark==${metal}) {
    // Reflect a bright strip of sky and the dyed jet in a spherical bead.
    float z = sqrt(max(0.,1.-rr));
    float h = 2.*z*(st.y+.23*st.x)+.19*seed;
    col = mix(ink*.79,vec3(.066,.036,.23),smoothstep(-.76,-.11,h));
    col = mix(col,vec3(.54,.92,1.),smoothstep(.04,.42,h));
    col += vec3(.86,.83,.72)*(line(h-.51,.124)+line(h+.56,.066));
    col += vec3(.53,.46,.72)*smoothstep(.69,.93,rr);
    col += 1.-smoothstep(.045,.23,length(st-vec2(-.31,.42)));
    opacity = 1.-smoothstep(.81,1.,rr);
  } else {
    float head = 1.-smoothstep(.0,.58,length(st-vec2(.44,0.)));
    float taper = (1.-abs(st.x))*(.52+.48*st.x);
    float filament = line(st.y,.36*taper);
    col = ink+vec3(.41,.54,.82)*(filament+head);
    opacity = min(1.,filament+head+.54*(1.-smoothstep(.04,.84,rr)));
  }
  opacity *= objectP.x;
`
const colours = [0xff3467,0xff9234,0xffeb3c,0x32f2e4,0x36beff,0xc353ff,0xff469e,0xffde33]
const spacing = .406
const sections = Math.ceil(sprayReach/spacing)

export function buildSpray(batch,card,pose) {
  const ribbons = batch(strand(),strandPaint,strandMove,sections+16,true)
  const puffs = batch(card(),globPaint,globMove,sections*3+80,true)
  ribbons.layers.set(receiverLayer)
  puffs.layers.set(receiverLayer)
  ribbons.renderOrder = 1
  puffs.renderOrder = 2
  const matrix = new Matrix4(), a = V(), b = V(), center = V(), thrown = V()
  const random = randomStream(1729)
  const seeds = Float32Array.from({length:sections},random)

  function strip(start,end,u,v,r1,r2,alpha,gold) {
    matrix.set(start.x,end.x,r1,0, start.y,end.y,r2,0, start.z,end.z,alpha,0, u,v,gold,1)
    ribbons.setMatrixAt(ribbons.count++,matrix)
  }
  function glob(x,y,z,r,c,alpha,seed,angle,stretch=1,mark=dye) {
    matrix.set(r*stretch,Math.cos(angle),(c>>16)/255,x,
      r,Math.sin(angle),((c>>8)&255)/255,y,
      alpha,mark,(c&255)/255,z, seed,0,0,1)
    puffs.setMatrixAt(puffs.count++,matrix)
  }

  // The point of contact is fixed in course space, even if the item is
  // already taken or the player has crossed the seam since firing.
  function splash(shot,at,age) {
    const hit = shot.hit, removed = hit.removed
    surface(at,hit.x,center).y += hit.y
    const side = hit.x!==shot.x ? Math.sign(hit.x-shot.x) : Math.sin(hit.s)>0 ? 1 : -1
    if (removed && age<.53) {
      thrown.copy(center)
      thrown.x += side*age*7.2
      thrown.y += age*(11.3-9.7*age)
      thrown.z -= age*6.4
      pose(hit.species,thrown,hit.y-(hit.species==='glider' ? .77 : .72),0,age,side)
    }
    center.z += hit.species==='fold' || hit.species==='hand' ? .09 : .55
    if (age<.42) {
      const t = age/.42, radius = .33+1.39*t*(2-t)
      const tint = removed ? hit.species==='glider' ? 0x16eae7 : 0xf332b5 : 0xff872e
      glob(center.x,center.y,center.z+.1,radius,tint,1-smoothstep(t,.21,1),t,0,1.13,bloom)
    }
    const flash = 1-smoothstep(age,.025,.154)
    if (flash>0) glob(center.x,center.y,center.z+.19,.79,0xffea86,flash,.3,0)
    if (!removed && age<.39) {
      // The jet divides at the shield or lip, curls outward and comes back
      // toward the camera. The trailing ends chase the two leading drops.
      const head = Math.min(1,age*4.7), tail = smoothstep(age,.065,.39)
      for (let sign=-1; sign<=1; sign+=2) {
        a.copy(center)
        for (let i=0; i<=8; i++) {
          const t = lerp(tail,head,i/8)
          b.set(center.x+sign*(2.14-t*.53)*t,center.y+t*(3.12-1.71*t),center.z+t*(.56+2.25*t))
          if (i) strip(a,b,i*.32-.32,i*.32,.118*(1-t),.107*(1-t),1-tail,1)
          a.copy(b)
        }
        glob(b.x,b.y,b.z,.18,0xffed71,1-tail,.7,sign*.69,1.6)
      }
    }
    for (let i=0; i<48; i++) {
      const key = seeds[i], trail = removed && i>=30
      const delay = trail ? .093+.273*key : 0
      const t = (age-delay)/((trail ? .35 : .42)+.29*key)
      if (t<0 || t>=1) continue
      const angle = i*2.4+.27*key, dx = Math.cos(angle), dy = Math.sin(angle)
      const dist = (trail?1.5:2.65)*(t-.43*t*t)*(.64+key)
      const x = center.x+dx*dist+(trail ? side*7.2*delay : 0)
      const y = center.y+dy*dist+t*(2.32-2.12*t)+(trail ? delay*(11.3-9.7*delay) : 0)
      const z = center.z+(removed ? dist*(key-.57)-6.4*delay : dist*.87)
      const fade = 1-t*t
      if (!removed) {
        const r = (.066+.065*key)*fade
        const tint = i%3===0 ? 0xff7614 : 0xffbf1c
        glob(x,y,z,r,tint,fade,key,angle+dx*(.68-1.28*t),3.7-1.46*t,spark)
      } else if (trail ? i>=39 : i>=13) {
        const r = (.099+.123*key)*fade
        glob(x,y,z,r,colours[i%8],fade,key-t,0,1+.46*(1-t)**3,metal)
      } else {
        glob(x,y,z,(.21+.18*key)*fade,colours[i%8],fade,key,angle,1.14)
      }
    }
  }

  // Both the expanding ring and the strand follow the same curved centreline,
  // including a lane change or a jump while paint is already in flight.
  function knot(d,span,shot,nozzle) {
    const hit = shot.hit
    const align = hit ? smoothstep(d,Math.max(0,span-3),span) : 0
    surface(d-nozzle.z,hit ? lerp(shot.x,hit.x,align) : shot.x,a)
    a.y += hit ? lerp(.91,hit.y,align) : .91
    const follow = smoothstep(d,0,Math.min(3.15,span))
    a.x = lerp(nozzle.x,a.x,follow)
    a.y = lerp(nozzle.y,a.y,follow)
  }

  return function spray(s,shot,seconds,nozzle) {
    const age = seconds-shot.start, hit = shot.hit
    const elapsed = hit ? seconds-hit.time : 0
    if (age<0 || (age>=sprayDuration && (!hit || elapsed>=1))) return
    const at = s%cycle+(sprayFront(shot,seconds)-s)
    if (hit && elapsed>=0 && elapsed<1 && hit.s-s>-7) splash(shot,at,elapsed)
    // A short crown of paint opens directly at the bell, even for a shot
    // stopped so close that there is no room for a continuous strand.
    if (age<.165) {
      const t=age/.165, pressure=(1-t)*(1-t)
      glob(nozzle.x,nozzle.y,nozzle.z,.51-.23*t,0xfff3ac,pressure,.38,0)
      for (let i=0;i<14;i++) {
        const seed=seeds[i], angle=tau*i/14+.26*seed
        const r=.128+(.38+.35*seed)*t*(2-t)
        glob(nozzle.x+r*Math.cos(angle),nozzle.y+r*Math.sin(angle)-.16*t*t,
          nozzle.z-t*(.28+.72*seed),.048+.068*seed,colours[i%8],1-t*t,seed,angle,2.1-t)
      }
    }
    const span = at+nozzle.z
    if (age<.28) {
      const t = age/.28
      if (span>.48) knot(Math.min(3.1*t,span-.48),span,shot,nozzle)
      else a.copy(nozzle)
      glob(a.x,a.y,a.z,.29+.99*t*(2-t),0xffffff,1-smoothstep(t,.39,1),t,5.4*t,1,vortex)
    }
    if (age>=sprayDuration || span<=0 || elapsed>=.39) return
    const alpha = (1-smoothstep(age,.29,sprayDuration))*(1-smoothstep(elapsed,.085,.39))
    const twist = age*22
    surface(at,hit ? hit.x : shot.x,b).y += hit ? hit.y : .91
    let end = span, radius = .061+.126*smoothstep(span,0,7)
    if (!hit) {
      for (let k=0; k<8; k++) {
        const angle = k*tau/8-twist, r = radius*(.95+seeds[k])
        glob(b.x+Math.cos(angle)*r,b.y+Math.sin(angle)*r,b.z+r,r,colours[k],alpha,seeds[k],angle)
      }
    }
    // Travel from tip to muzzle for back-to-front alpha. The last knot is
    // the actual muzzle, including arm recoil and the height of a jump.
    for (let i=Math.min(sections,Math.ceil(span/spacing))-1; i>=0; i--) {
      const d = i*spacing, seed = seeds[i]
      knot(d,span,shot,nozzle)
      // Bulges propagate down the jet instead of rotating in place.
      const pulse=.5+.5*Math.cos(d*2.54-65*age)
      const width = (.074+.126*smoothstep(d,0,7))*(.91+.36*pulse)
      strip(a,b,d,end,width,radius,alpha,0)
      const grow = smoothstep(d,0,5.6)
      const front = smoothstep(d,Math.max(0,span-2.7),span)
      const swell = (.057+.265*grow+.128*front)*(.68+.32*seed+.35*pulse)
      for (let k=0; k<3; k++) {
        const angle = d*1.64-twist+k*2.094+seed*.63
        const spread = k===2 ? 1.47 : .82
        const x = a.x+Math.cos(angle)*swell*spread
        const y = a.y+Math.sin(angle)*swell*spread
        const r = swell*(k===2 ? .57 : 1.31)
        glob(x,y,a.z,r,colours[(i+3*k)%8],alpha*(.56+front*.31),seed,angle,1.14+.4*pulse)
      }
      b.copy(a)
      end = d
      radius = width
    }
  }
}
