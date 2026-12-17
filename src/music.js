// A 78 BPM pocket in G. The top line shares its pentatonic notes with the
// crystals. Each bar holds a bass note, a Rhodes voicing and a little reply
// to the previous bar: [sixteenth, MIDI note, velocity].
const bars = [
  [31,[54,59,62,69], [[2,71,9],[5,74,7],[7,76,8],[11,74,6],[14,69,5]]],
  [35,[54,57,62,66], [[3,71,7],[6,69,5],[10,66,6]]],
  [28,[55,59,62,66], [[0,67,7],[3,71,6],[7,74,8],[10,76,6],[13,79,5]]],
  [38,[54,57,59,64], [[2,76,7],[5,74,5],[8,69,7]]],
  [36,[52,55,59,62], [[1,67,8],[3,69,5],[6,71,7],[11,74,8],[14,71,5]]],
  [35,[54,57,62,66], [[2,69,6],[5,66,5],[9,62,7]]],
  [33,[52,55,59,60], [[2,64,7],[5,67,6],[8,71,7],[11,69,5]]],
  [38,[55,57,60,64], [[1,67,7],[4,64,5],[10,62,6],[14,69,5]]],
  [31,[54,59,62,69], [[0,71,8],[3,74,6],[6,76,7],[9,79,8],[14,76,5]]],
  [30,[54,57,62,64], [[3,74,7],[6,69,5],[10,71,6]]],
  [28,[55,59,62,66], [[2,67,8],[5,71,5],[7,74,7],[11,71,6]]],
  [31,[53,59,62,69], [[1,69,6],[5,67,7],[8,62,5]]],
  [36,[52,55,59,62], [[0,64,7],[3,67,5],[6,71,7],[10,74,6],[13,76,6]]],
  [35,[54,57,62,66], [[2,74,7],[5,71,6],[8,69,6],[11,66,5]]],
  [33,[52,55,59,60], [[1,64,6],[6,67,7],[10,69,6]]],
  [38,[54,57,60,64], [[0,74,7],[4,69,5],[7,67,6],[10,66,5]]],
]
const step = 60/78/4
const rate = 24000
const {sin,exp,PI} = Math
const tau = 2*PI

// Make a small one-shot bank once, not a song-length PCM buffer. The
// decaying modulation is the tine attack; the two pickups drift apart.
function instruments(ctx) {
  function sample(seconds, attack, voice) {
    const length = Math.round(rate*seconds)
    const buffer = ctx.createBuffer(1,length,rate)
    const data = buffer.getChannelData(0)
    for (let i=0; i<length; i++) {
      const t=i/rate
      data[i]=voice(t)*Math.min(1,t/attack,(length-1-i)/960)
    }
    return buffer
  }
  function piano(hz, decay, bite) {
    return sample(2.6,.011,t=>{
      const p=tau*hz*t+.18*sin(26*t)+.32*sin(4.1*t)
      const tine=bite*exp(-8*t)*sin(p*2.002)
      return exp(-decay*t)*(.64*sin(p+tine)+.31*sin(p*1.004)+.12*sin(2*p)*exp(-3*t))
    })
  }
  const keys=piano(220,1.75,.49), lead=piano(523.25,2.45,.85)
  const bass=sample(1.75,.014,t=>{
    const p=tau*55*t+.23*(1-exp(-60*t))
    return exp(-2.35*t)*(.83*sin(p)+.25*sin(2*p)+.09*sin(3*p))
  })
  const kick=sample(.39,.003,t=>exp(-13*t)*sin(tau*(52*t+1.85*(1-exp(-65*t)))))
  let low=0, prev=0
  const rim=sample(.24,.002,t=>{
    low+=.43*(Math.random()*2-1-low)
    return .45*sin(tau*182*t)*exp(-32*t)+low*exp(-19*t)
  })
  const hat=sample(.16,.002,t=>{
    const n=Math.random()-.5, high=n-prev
    prev=n
    return high*exp(-42*t)
  })
  return {keys,lead,bass,kick,rim,hat}
}

export function createMusic(ctx) {
  const {keys,lead,bass,kick,rim,hat}=instruments(ctx)
  const active=new Set()
  let bus, left, right, origin, cursor=0, position=0

  function play(buffer, at, pitch, volume, output=bus) {
    const speed=2**(pitch/12)
    const offset=Math.max(0,ctx.currentTime-at)*speed
    if (offset>=buffer.duration) return
    const source=ctx.createBufferSource(), level=ctx.createGain()
    source.buffer=buffer
    source.playbackRate.value=speed
    level.gain.value=volume
    source.connect(level).connect(output)
    active.add(source)
    source.onended=()=>active.delete(source)
    source.start(at+offset/speed,offset)
  }

  function schedule(index) {
    const bar=Math.floor(index/16), beat=index%16
    const [root,chord,melody]=bars[bar%bars.length]
    const bridge=bar%32>=24 && bar%32<28
    const t=origin+index*step+(beat%2 ? .026 : 0)
    const accent=beat===0
    if (accent || beat===(bar%2 ? 10 : 7)) {
      for (let i=0; i<chord.length; i++) {
        play(keys,t+i*.013,chord[i]-57,accent ? .049 : .027,i%2 ? right : left)
      }
    }
    if (accent || beat===10 || (beat===7 && bar%2===0)) {
      play(bass,t+.012,root-33+(beat===7 ? 7 : 0),accent ? .145 : .105)
    }
    for (const [slot,note,velocity] of melody) {
      if (beat!==slot || (bridge && velocity<7)) continue
      const pitch=note-72-(bridge ? 12 : 0)
      play(lead,t+.022,pitch,velocity*.011,right)
      play(lead,t+.022+step*3,pitch-.07,velocity*.0026,left)
    }
    if (bridge || (bar%8===7 && beat>11)) return
    if (accent || beat===10 || (beat===7 && bar%2===0) || (beat===15 && bar%4===1)) {
      play(kick,t,0,accent ? .23 : .15)
    }
    if (beat===4 || beat===12) play(rim,t+.024,0,.135)
    if (beat%2===0 || (beat===13 && bar%2)) {
      play(hat,t+(beat%4 ? .031 : .004),beat%4 ? -2 : -4,beat%4 ? .044 : .023,left)
    }
  }

  function update() {
    const now=ctx.currentTime
    if (!bus) {
      bus=ctx.createGain()
      bus.gain.setValueAtTime(0,now)
      bus.gain.linearRampToValueAtTime(.76,now+.085)
      bus.connect(ctx.destination)
      left=ctx.createStereoPanner(); left.pan.value=-.32; left.connect(bus)
      right=ctx.createStereoPanner(); right.pan.value=.24; right.connect(bus)
      origin=now-position
      // Rejoin sustained notes at their current offset after a pause.
      cursor=Math.max(0,Math.floor(position/step)-24)
    }
    // Schedule against the audio clock. A stalled render must not replay a
    // backlog of drum hits or leave the next bar permanently off the beat.
    cursor=Math.max(cursor,Math.floor((now-origin)/step)-24)
    while (origin+cursor*step<now+.32) schedule(cursor++)
  }

  function pause() {
    if (!bus) return
    const now=ctx.currentTime
    position=now-origin
    bus.gain.cancelScheduledValues(now)
    bus.gain.setTargetAtTime(0,now,.008)
    for (const source of active) source.stop(now+.05)
    active.clear()
    bus=null
  }
  return {update,pause}
}
