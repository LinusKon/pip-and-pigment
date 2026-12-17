import { slamDistance } from './race.js'

const notes = [587.33, 659.25, 783.99, 880, 987.77, 1174.66, 1318.51, 1567.98]
const floor = .0001
const voiceLimit = 16

export function createSound(makeMusic) {
  let ctx, mix, noise, windFilter, slideFilter, windGain, slideGain, bed, music
  let enabled = true, paused = false, running = false, launchPending = false
  let lastS = 0, lastStep, lastJump = 0, lastLand = 0, lastHit
  let nextBed = 0, windLevel = 0, slideLevel = 0
  let nextFoot = 0, nextGem = 0
  const voices = new Set()

  function init() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return
    const audio = new Audio()
    try {
      mix = audio.createGain()
      mix.gain.value = 0
      mix.connect(audio.destination)
      noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
      const samples = noise.getChannelData(0)
      for (let i=0; i<samples.length; i++) samples[i] = 2*Math.random()-1

      windFilter = audio.createBiquadFilter()
      windFilter.type = 'lowpass'
      windFilter.frequency.value = 620
      windGain = audio.createGain()
      windGain.gain.value = 0
      windFilter.connect(windGain)
      windGain.connect(mix)

      slideFilter = audio.createBiquadFilter()
      slideFilter.type = 'bandpass'
      slideFilter.frequency.value = 520
      slideFilter.Q.value = .8
      slideGain = audio.createGain()
      slideGain.gain.value = 0
      slideFilter.connect(slideGain)
      slideGain.connect(mix)
      music = makeMusic?.(audio)
      ctx = audio
    } catch {
      audio.close().catch(()=>{})
    }
  }

  function updateMix() {
    if (ctx) mix.gain.value = enabled && !paused ? .74 : 0
  }

  function unlock() {
    paused = false
    try {
      if (!ctx) init()
      if (!ctx) return
      updateMix()
      if (ctx.state!=='running') ctx.resume().catch(()=>{})
      playLaunch()
    } catch {
      // Audio availability must not affect input or game state.
    }
  }

  const audible = () => enabled && !paused && ctx?.state==='running'

  function stopBed() {
    if (!bed) return
    bed.stop()
    bed.disconnect()
    bed = null
    const now = ctx.currentTime
    windGain.gain.cancelScheduledValues(now)
    slideGain.gain.cancelScheduledValues(now)
    windGain.gain.setValueAtTime(0,now)
    slideGain.gain.setValueAtTime(0,now)
    windLevel = slideLevel = nextBed = 0
  }

  function clearAudio() {
    music?.pause()
    stopBed()
    for (const release of voices) release(true)
    nextFoot = nextGem = 0
  }

  function toggle(value) {
    enabled = value
    updateMix()
    if (!enabled) {
      launchPending = false
      clearAudio()
    }
  }

  function pause() {
    paused = true
    launchPending = false
    updateMix()
    clearAudio()
  }

  function voice(source, filter, at, duration, volume, attack, offset=0) {
    const envelope = ctx.createGain()
    const stop = at+duration
    const gain = envelope.gain
    gain.setValueAtTime(floor,at)
    gain.exponentialRampToValueAtTime(volume,at+attack)
    gain.exponentialRampToValueAtTime(floor,stop)
    if (filter) {
      source.connect(filter)
      filter.connect(envelope)
    } else source.connect(envelope)
    envelope.connect(mix)
    const release = cut => {
      if (cut===true) source.stop()
      source.onended = null
      source.disconnect()
      filter?.disconnect()
      envelope.disconnect()
      voices.delete(release)
    }
    voices.add(release)
    source.onended = release
    source.start(at,offset)
    source.stop(stop)
  }

  function tone(at, type, from, to, duration, volume, attack=.006) {
    if (voices.size>=voiceLimit) return
    const source = ctx.createOscillator()
    source.type = type
    source.frequency.setValueAtTime(from,at)
    if (from!==to) source.frequency.exponentialRampToValueAtTime(to,at+duration)
    voice(source,null,at,duration,volume,attack)
  }

  function splash(at, from, to, duration, volume, q=.8, attack=.005) {
    if (voices.size>=voiceLimit) return
    const source = ctx.createBufferSource()
    source.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = q
    filter.frequency.setValueAtTime(from,at)
    filter.frequency.exponentialRampToValueAtTime(to,at+duration)
    voice(source,filter,at,duration,volume,attack,Math.random()*(noise.duration-duration))
  }

  function playLaunch() {
    if (!launchPending || !audible()) return
    launchPending = false
    const t = ctx.currentTime
    // A wet spring releases into an upward flick, not a countdown.
    tone(t,'sine',175,350,.15,.15,.012)
    splash(t,460,1700,.22,.15,1,.024)
    tone(t+.042,'triangle',392,523.25,.12,.085)
    tone(t+.108,'triangle',659.25,783.99,.23,.10)
  }

  function start() {
    clearAudio()
    lastS = lastLand = lastJump = 0
    lastStep = lastHit = undefined
    paused = false
    running = true
    launchPending = enabled
    updateMix()
    playLaunch()
  }

  function jump() {
    if (!running || !audible()) return
    const t = ctx.currentTime
    tone(t,'sine',205,490,.16,.14,.012)
    splash(t,570,1550,.17,.16,1.35,.017)
    tone(t+.022,'triangle',365,690,.13,.048,.011)
  }

  function fire() {
    if (!running || !audible()) return
    const t = ctx.currentTime
    splash(t,2100,570,.31,.31,.95,.018)
    tone(t,'triangle',660,190,.24,.12,.012)
    splash(t+.043,940,2140,.18,.16,1.7,.024)
  }

  function gem(count) {
    if (!running || !audible()) return
    const t = ctx.currentTime
    if (t<nextGem || voices.size>voiceLimit-5) return
    nextGem = t+.07
    const index = (count-1)%notes.length
    const pitch = notes[index]
    tone(t,'triangle',pitch,pitch,.19,.13)
    tone(t+.012,'sine',pitch*2.01,pitch*2.01,.13,.048)
  }

  function foot(t, step, slide, landed) {
    if (t<nextFoot || voices.size>voiceLimit-6) return
    nextFoot = t+.092
    const pitch = step%2 ? 133 : 153
    if (landed) {
      tone(t,'sine',163,68,.137,.20)
      splash(t,840,305,.16,.26,.9)
    } else {
      const dry = 1-slide
      tone(t,'sine',pitch,82,.073,.088*dry)
      splash(t,680+pitch*2,430,.087,.16*dry,1.1)
    }
  }

  function impact(t, hit) {
    if (hit.removed) {
      splash(t,1370,400,.16,.25,.85)
      tone(t,'sine',380,145,.12,.17)
      tone(t+.032,'sine',620,285,.084,.065)
    } else {
      // A short, inharmonic ricochet cuts through the soft spray.
      splash(t,2650,1250,.095,.16,1.5)
      tone(t,'triangle',690,655,.16,.12)
      tone(t,'sine',1137,1030,.11,.085)
    }
  }

  function slam(t) {
    tone(t,'triangle',124,45,.28,.34,.009)
    splash(t,810,240,.23,.34,.9)
    splash(t+.032,1540,420,.18,.13,1.15)
  }

  function end(record) {
    if (!running) return
    running = launchPending = false
    clearAudio()
    if (!audible()) return
    const t = ctx.currentTime
    splash(t,1250,340,.25,.30,1)
    tone(t,'triangle',240,66,.25,.20)
    if (record) {
      tone(t+.13,'triangle',523.25,523.25,.27,.15)
      tone(t+.235,'triangle',659.25,659.25,.30,.13)
      tone(t+.34,'triangle',783.99,783.99,.48,.14)
      tone(t+.34,'sine',1046.50,1046.50,.49,.075)
    } else {
      tone(t+.11,'triangle',349.23,329.63,.23,.12)
      tone(t+.25,'sine',261.63,196,.34,.14)
    }
  }

  function ambience(t, pace, slide, airborne) {
    nextBed = t+.05
    if (!bed) {
      bed = ctx.createBufferSource()
      bed.buffer = noise
      bed.loop = true
      bed.connect(windFilter)
      bed.connect(slideFilter)
      bed.start(t)
    }
    const wind = .032+.058*pace+(airborne ? .022 : 0)
    const skid = .16*slide*slide
    if (Math.abs(wind-windLevel)>.002) {
      windLevel = wind
      windGain.gain.setTargetAtTime(wind,t,.07)
    }
    if (Math.abs(skid-slideLevel)>.002 || !skid && slideLevel) {
      slideLevel = skid
      slideGain.gain.setTargetAtTime(skid,t,.045)
    }
  }

  function frame(run, step, slide) {
    if (!running) return
    const hit = run.shot?.hit
    const newHit = hit && hit!==lastHit
    const strike = run.course.hand-slamDistance
    const struck = lastS<strike && run.s>=strike
    const landed = run.land>lastLand || (lastJump>0 && (!run.jumpTime || run.jumpTime>lastJump))
    const stepped = lastStep!==undefined && step!==lastStep
    lastS = run.s
    lastHit = hit
    lastJump = run.jumpTime
    lastLand = run.land
    lastStep = step
    if (run.seconds>.4) launchPending = false
    if (!audible()) return
    playLaunch()
    const t = ctx.currentTime
    if (struck) slam(t)
    if (newHit) impact(t,hit)
    if (landed || stepped && !run.jumpTime && slide<.82) foot(t,step,slide,landed)
    if (t>=nextBed) {
      music?.update()
      ambience(t,run.pace,slide,run.jumpTime>0)
    }
  }

  return { unlock, toggle, start, pause, jump, fire, gem, end, frame }
}
