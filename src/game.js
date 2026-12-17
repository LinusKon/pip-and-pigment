import { WebGLRenderer } from 'three'
import { cycle, regionAt, clamp } from './route.js'
import { Run, distanceAt, lane, tick, timeLabel } from './race.js'
import { createSound } from './sound.js'
import { createMusic } from './music.js'
import { breaks } from './encounters.js'
import { makeWorld } from './world.js'

const el=id=>document.getElementById(id)
const canvas=document.querySelector('canvas')
const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})
function startupError(message) {
  canvas.parentElement.inert=false
  document.body.dataset.phase='error'
  const warning=document.querySelector('[role=alert]')
  warning.hidden=false
  warning.textContent=message
}
async function launch() {
  if (!gl) return startupError('Pip & Pigment needs a browser that supports WebGL 2.')
  const renderer=new WebGLRenderer({canvas,context:gl})
  const world=await makeWorld(renderer)
  const run=new Run()
  // The driver can defer pipeline creation until the first real draw,
  // including the full-screen pass to the canvas. Finish it before input.
  world.render(run,0,0,0)
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if (fence) {
    gl.flush()
    do {
      await new Promise(requestAnimationFrame)
    } while (gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
    gl.deleteSync(fence)
  }
  // Orientation can change while the shaders are compiling.
  world.resize()
  play(renderer,world,run)
}
launch().catch(error=>{
  console.error(error)
  startupError('The game couldn’t start. Reload the page or try another browser.')
})

const recordKey='pip-and-pigment.best-ticks'
const metresAt=ticks=>`${Math.floor(distanceAt(ticks*tick))} m`
// One entry per displayed distance. A previous single tick count is also a valid list.
function topRuns(scores) {
  const result=[]
  for (const score of scores.sort((a,b)=>b-a)) {
    if (result.length && metresAt(result.at(-1))===metresAt(score)) continue
    result.push(score)
    if (result.length===3) break
  }
  return result
}
function readRecords() {
  try {
    const store=window.localStorage
    const scores=store?.getItem(recordKey)?.split(',').map(Number).filter(n=>Number.isSafeInteger(n) && n>0)
    if (scores?.length) return topRuns(scores)
    const old=Number(store?.getItem('chroma-ruckus.survival-cs'))
    return Number.isSafeInteger(old) && old>0 ? [Math.ceil(old*.01/tick)] : []
  } catch {
    // Some in-app browsers deny access even to the storage getter.
    return []
  }
}
function storeRecords(scores) {
  try {
    const store=window.localStorage
    if (!store) return false
    store.setItem(recordKey,scores.join(','))
    return true
  } catch {
    return false
  }
}

function play(renderer,world,run) {
  const playButton=el('play'), region=el('region'), high=el('high'), clockFace=el('time')
  const crystalCount=el('gems').querySelector('b'), jumpButton=el('jump'), cue=el('cue')
  const sprayButton=el('spray')
  const metres=el('metres'), audioButton=el('sound'), sound=createSound(createMusic)
  const soundKey='pip-and-pigment.sound'
  let audible=true
  try { audible=localStorage.getItem(soundKey)!=='off' } catch { /* session only */ }
  function setSound() {
    audioButton.setAttribute('aria-pressed',String(audible))
    audioButton.title=audible ? 'Mute sound' : 'Turn sound on'
    sound.toggle(audible)
  }
  setSound()
  audioButton.onclick=()=>{
    audible=!audible
    setSound()
    if (audible) sound.unlock()
    try { localStorage.setItem(soundKey,audible ? 'on' : 'off') } catch { /* session only */ }
  }
  const touch=matchMedia('(pointer:coarse)')
  let records=readRecords(), recordStored=true, phase='ready', held=null
  let previous, clock=0, accumulated=0, elapsedAfterHit=0, needsFrame=true, queuedJump=false
  let shownCount=-1, shownTime=-1, shownCharge=-1, shownDistance=-1
  const centiseconds=()=>Math.floor(run.seconds*100+1e-6)
  function showRecord() {
    high.hidden=!records.length
    high.querySelector('b').textContent=metresAt(records[0] ?? 0)
    el('highLabel').textContent=recordStored ? 'Local best' : 'Session best'
    el('places').hidden=records.length<2
    el('places').textContent=records.slice(1).map((score,i)=>`#${i+2} ${metresAt(score)}`).join('  ·  ')
  }
  function recordResult() {
    const score=Math.round(run.seconds/tick)
    const saved=readRecords()
    const best=Math.max(records[0] ?? 0,saved[0] ?? 0)
    const won=Math.floor(distanceAt(score*tick))>Math.floor(distanceAt(best*tick))
    records=topRuns([...records,...saved,score])
    if (records.some((value,i)=>saved[i]!==value)) recordStored=storeRecords(records)
    showRecord()
    sound.end(won)
    el('verdict').textContent=won ? 'New best!' : 'Run over'
    el('score').textContent=timeLabel(centiseconds())
    el('collected').textContent=`${run.crystals} ${run.crystals===1 ? 'crystal' : 'crystals'}`
    el('distance').textContent=metresAt(score)
    el('blasted').hidden=run.blasts===0
    el('blasted').textContent=`${run.blasts} ${run.blasts===1 ? 'enemy' : 'enemies'} blasted`
    const tips={
      fold:'Jump over the red paint ridge.',
      hand:'Stay in the open lane until you pass the hand.',
      puff:'Blast the hopper or jump over it.',
      glider:'Blast the glider or switch lanes.',
      thorn:'Dodge gold shields. They block your shots.',
    }
    el('reason').textContent=tips[run.impact.species ?? run.impact.kind]
  }
  function updateHUD() {
    const distance=Math.floor(run.s)
    if (distance!==shownDistance) {
      metres.textContent=`${distance} m`
      shownDistance=distance
    }
    const time=centiseconds()
    if (time!==shownTime) {
      clockFace.textContent=timeLabel(time)
      shownTime=time
    }
    if (run.crystals!==shownCount) {
      crystalCount.textContent=run.crystals
      if (run.crystals) crystalCount.animate([{transform:'scale(1.38)',color:'#60fbff'},{transform:'scale(1)'}],{duration:200})
      shownCount=run.crystals
    }
    const place=regionAt(run.s)
    if (region.textContent!==place) region.textContent=place
    jumpButton.classList.toggle('in-air',run.height>0)
    const windowOpen=run.jumpWindow()
    jumpButton.classList.toggle('clear',windowOpen)
    // A tap on the canvas resolves on release, unlike the dedicated button.
    const leap=windowOpen && run.seconds<4 && (!touch.matches || run.jumpWindow(.125))
    const charge=Math.round(360*run.charge)
    if (charge!==shownCharge) {
      sprayButton.style.setProperty('--fill',`${charge}deg`)
      sprayButton.setAttribute('aria-disabled',String(charge<360))
      shownCharge=charge
    }
    const target=run.inSight
    const locked=charge===360 && breaks(target?.species)
    sprayButton.classList.toggle('lock',locked)
    let instruction=''
    const toHand=run.course.handTime-run.seconds
    if (toHand>0 && toHand<1.05)
      instruction=run.course.safeSide>0 ? 'Hand! Far right →' : 'Hand! ← Far left'
    else if (leap) instruction=touch.matches ? 'Tap to jump!' : 'Press Space to jump!'
    else if (run.shot?.hit && run.seconds-run.shot.hit.time<.65 && !run.shot.hit.removed && run.shot.hit.species!=='hand')
      instruction=run.shot.hit.species==='fold' ? 'Ridge! Jump!' : 'Shield! Dodge!'
    else if (run.seconds<9 && locked) instruction=touch.matches ? 'Tap the blaster!' : 'Press E to blast!'
    else if (run.seconds<16 && target?.species==='thorn') instruction=touch.matches ? 'Shield! Drag to dodge' : 'Shield! ← Dodge →'
    else if (run.seconds<9 && target?.kind==='ink' && run.shot?.target!==target)
      instruction=touch.matches ? 'Drag to dodge' : '←  Dodge  →'
    if (cue.hidden!==!instruction) cue.hidden=!instruction
    if (instruction && cue.textContent!==instruction) cue.textContent=instruction
  }
  function setPhase(next) {
    phase=document.body.dataset.phase=next
    held=null
    queuedJump=false
    previous=undefined
    if (next==='end') accumulated=0
    needsFrame=true
    playButton.querySelector('span').textContent=next==='end' ? 'Run again' : next==='paused' ? 'Resume' : 'Start run'
  }
  function reset(next) {
    run.reset()
    world.field.reset()
    accumulated=0
    elapsedAfterHit=0
    setPhase(next)
    updateHUD()
  }
  function restart() {
    if (audible) sound.unlock()
    sound.start()
    reset('run')
  }
  el('menu').onclick=()=>{ sound.pause(); reset('ready') }
  function start() {
    // In landscape the result button replaces the jump button under the thumb.
    if (phase==='end' && elapsedAfterHit<.4) return
    if (phase==='paused') {
      if (audible) sound.unlock()
      setPhase('run')
    } else restart()
  }
  function pause() {
    if (phase==='run') {
      sound.pause()
      setPhase('paused')
    }
  }
  playButton.onclick=start
  el('pause').onclick=pause
  el('restart').onclick=restart
  const expand=el('expand')
  expand.hidden=!document.fullscreenEnabled
  expand.onclick=()=>document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  document.addEventListener('fullscreenchange',()=>{
    expand.ariaLabel=expand.title=document.fullscreenElement ? 'Exit full screen' : 'Full screen'
  })
  function fire() {
    if (phase==='run' && run.fire()) { sound.fire(); updateHUD() }
  }
  sprayButton.onpointerdown=event=>{
    if (event.button!==0) return
    event.preventDefault()
    fire()
  }
  sprayButton.onclick=event=>{ if (!event.detail) fire() }
  function jump() {
    if (phase!=='run') return
    // A press just before contact belongs to the next step, never a double jump.
    const jumped=run.jump()
    if (jumped) sound.jump()
    queuedJump=!jumped && run.jumpTime<=.09
  }
  jumpButton.onpointerdown=event=>{
    if (event.button!==0) return
    event.preventDefault()
    jump()
  }
  jumpButton.onclick=event=>{ if (!event.detail) jump() }
  canvas.addEventListener('pointerdown',event=>{
    if (event.button!==0 || (phase!=='ready' && phase!=='run')) return
    if (held) { jump(); return }
    const playing=phase==='run'
    if (!playing) start()
    canvas.setPointerCapture(event.pointerId)
    held={id:event.pointerId,x:event.clientX,y:event.clientY,origin:run.target,time:event.timeStamp,dragged:false,jumped:false,playing}
  })
  canvas.addEventListener('pointermove',event=>{
    if (held?.id!==event.pointerId) return
    const dx=event.clientX-held.x, dy=event.clientY-held.y
    if (!held.jumped && dy< -23 && -dy>Math.abs(dx)*.62) {
      jump()
      held.jumped=true
    }
    if (Math.abs(dx)>7) held.dragged=true
    if (held.dragged) {
      const unit=Math.min(innerWidth*.18,106)
      run.target=clamp(held.origin+lane*dx/unit,-lane,lane)
      if (Math.abs(run.target)===lane) { held.x=event.clientX; held.origin=run.target }
    }
  })
  canvas.addEventListener('pointerup',event=>{
    if (held?.id!==event.pointerId) return
    if (held.dragged) {
      const delta=run.target-held.origin
      const flick=event.timeStamp-held.time<245 && Math.abs(delta)>lane*.23
      run.target=clamp(Math.round(run.target/lane+(flick ? Math.sign(delta)*.27 : 0)),-1,1)*lane
    } else if (held.playing && !held.jumped && event.timeStamp-held.time<385) jump()
    held=null
  })
  canvas.addEventListener('lostpointercapture',event=>{
    if (held?.id===event.pointerId) held=null
  })
  window.addEventListener('keydown',event=>{
    if (phase==='studio' || event.altKey || event.ctrlKey || event.metaKey) return
    const code=event.code
    if (code==='Space' && event.target.matches('button:focus-visible') && phase!=='run') return
    if (!['ArrowLeft','ArrowRight','KeyA','KeyD','KeyW','Space','ArrowUp','KeyP','Escape','KeyR','KeyE'].includes(code)) return
    event.preventDefault()
    if (event.repeat) return
    if (code==='KeyP' || code==='Escape') {
      if (phase==='paused') start()
      else pause()
    } else if (code==='KeyR') restart()
    else if (code==='KeyE') fire()
    else if (code==='Space' || code==='KeyW' || code==='ArrowUp') {
      if (phase==='run') jump()
      else start()
    } else {
      if (phase==='ready') start()
      if (phase==='run') run.steer(code==='ArrowLeft' || code==='KeyA' ? -1 : 1)
    }
  })
  window.addEventListener('blur',pause)
  window.addEventListener('resize',()=>{ world.resize(); needsFrame=true })
  window.addEventListener('storage',event=>{
    if (event.key===recordKey) { records=topRuns([...records,...readRecords()]); showRecord() }
  })
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) {
      if (phase==='run') pause()
      else sound.pause()
    }
    previous=undefined
  })
  canvas.addEventListener('webglcontextlost',pause)
  canvas.addEventListener('webglcontextrestored',()=>{ world.light(); needsFrame=true })

  showRecord()
  setPhase('ready')
  const station=new URLSearchParams(location.search).get('studio')
  if (import.meta.env.DEV && station!==null) {
    const studio=el('studio'), slider=studio.querySelector('input')
    setPhase('studio')
    studio.hidden=false
    slider.max=cycle
    if (Number.isFinite(Number(station))) slider.valueAsNumber=clamp(Number(station),0,cycle)
    slider.oninput=()=>{
      run.seek(slider.valueAsNumber)
      world.field.reset()
      studio.querySelector('output').value=`${run.s.toFixed(1)} m`
      needsFrame=true
    }
    slider.oninput()
  }
  function collect(item) {
    world.field.pickup(item,run.s,clock)
    sound.gem(run.crystals)
  }
  function frame(now) {
    if (document.hidden || gl.isContextLost()) return
    if (!needsFrame && phase==='paused') return
    const idle=phase==='ready' || phase==='end' && elapsedAfterHit>1.28
    if (!needsFrame && idle && now-previous<30) return
    needsFrame=false
    const dt=previous===undefined ? 0 : Math.min(.2,(now-previous)*.001)
    previous=now
    if (phase!=='paused') clock+=dt
    if (phase==='run') {
      accumulated+=dt
      while (accumulated>=tick && !run.impact) {
        run.advance(tick,collect)
        if (queuedJump && !run.jumpTime) jump()
        accumulated-=tick
      }
      updateHUD()
      if (run.impact) {
        world.field.impact(run.impact,run.s,clock)
        recordResult()
        setPhase('end')
      }
    } else if (phase==='end') elapsedAfterHit+=dt
    world.render(run,clock,elapsedAfterHit,accumulated)
    if (phase==='run') sound.frame(run,world.pose.step,world.pose.slide)
  }
  frame(performance.now())
  canvas.parentElement.inert=false
  playButton.disabled=false
  renderer.setAnimationLoop(frame)
}
