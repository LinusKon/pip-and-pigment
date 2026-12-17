import { DataTexture, LinearFilter, Vector2 } from 'three'
import { cycle } from './route.js'

// Eight metres of paint around the feet. The lattice is fixed to the world,
// not the avatar. Move the read window as part of the wave step; newly exposed
// cells are quiet, including when a run crosses the scenery's wrap point.
const cells = 112, density = cells/8, pitch = cells*3, tick = 1/60
const byte = v => Math.min(255,Math.max(0,Math.round(v)))

export class Wake {
  // A landing displaces up to ~19 cm in addition to the sole's imprint.
  static heightScale = 600
  field = new Float32Array(cells*pitch)
  scratch = new Float32Array(cells*pitch)
  pixels = new Uint8Array(cells*cells*4)
  texture = new DataTexture(this.pixels,cells,cells)
  corner = new Vector2()
  active = false

  constructor() {
    this.texture.minFilter = this.texture.magFilter = LinearFilter
    this.clear()
  }

  clear() {
    this.active=false
    this.field.fill(0)
    for (let i=0;i<this.pixels.length;i+=4) {
      this.pixels[i]=this.pixels[i+1]=this.pixels[i+2]=128
      this.pixels[i+3]=0
    }
    this.texture.needsUpdate=true
  }

  // Height, vertical velocity, and pigment entrained from the deeper layer.
  // A negative pulse under the sole pushes a travelling crest out to either
  // side. The heel drags a longer thread than the front of the boot.
  strike(m) {
    const x=m.x*density-this.x, z=m.at*density-this.z
    const side=m.hand, mass=m.impact ? 1.47 : 1
    const radiusX=.255*mass, radiusZ=.39*mass
    for (let j=Math.max(1,Math.floor(z-26));j<=Math.min(cells-2,z+18);j++) {
      const dz=(j-z)/density
      for (let i=Math.max(1,Math.floor(x-19));i<=Math.min(cells-2,x+19);i++) {
        const dx=(i-x)/density
        const v=(m.sin*dx+m.cos*dz)/radiusZ
        const u=(m.cos*dx-m.sin*dz)/radiusX+side*v*(.16+.12*Math.sin(3*v+m.at))
        const r2=u*u+v*v
        const push=(r2-1.65)*Math.exp(-.57*r2)*mass
        const k=j*pitch+3*i
        this.field[k]+=.011*push
        this.field[k+1]+=.024*push
        this.field[k+2]=Math.min(1,this.field[k+2]+Math.exp(-.83*u*u-.21*(v+1.1)**2))
      }
    }
  }

  integrate(x,z) {
    const a=this.field, b=this.scratch, dx=x-this.x, dz=z-this.z
    const left=Math.max(1,1-dx), right=Math.min(cells-1,cells-1-dx)
    const top=Math.max(1,1-dz), bottom=Math.min(cells-1,cells-1-dz)
    b.fill(0)
    for (let j=top;j<bottom;j++) {
      let k=(j+dz)*pitch+3*(left+dx), t=j*pitch+3*left
      for (let i=left;i<right;i++,k+=3,t+=3) {
        const h=a[k], pigment=a[k+2]
        const laplacian=a[k-pitch]+a[k+pitch]+a[k-3]+a[k+3]-4*h
        // Symplectic wave step, c*dt/dx = .5 (below the 2D stability limit).
        const speed=.887*a[k+1]+.25*laplacian-.014*h
        b[t]=h+speed
        b[t+1]=speed
        // Sample upstream of the moving crest. Bounded Courant numbers
        // leave positive weight for the centre even on a hard landing.
        const u=Math.min(.32,Math.max(-.32,3.7*(a[k-3]-a[k+3])))
        const v=Math.min(.32,Math.max(-.32,3.7*(a[k-pitch]-a[k+pitch])-.065))
        const dye=a[k-1]+a[k+5]+a[k-pitch+2]+a[k+pitch+2]
        b[t+2]=.888*pigment+.016*dye
          +Math.abs(u)*(a[u>0 ? k-1 : k+5]-pigment)
          +Math.abs(v)*(a[v>0 ? k-pitch+2 : k+pitch+2]-pigment)
      }
    }
    this.field=b
    this.scratch=a
    this.x=x
    this.z=z
  }

  // Same bilinear sample as the vertex texture, in unwrapped metres.
  heightAt(x,at) {
    const u=x*density-this.x, v=at*density-this.z
    const i=Math.floor(u), j=Math.floor(v)
    if (!this.active || i<0 || j<0 || i>=cells-1 || j>=cells-1) return 0
    const a=this.field, k=j*pitch+i*3
    const front=a[k]+(a[k+3]-a[k])*(u-i)
    const back=a[k+pitch]+(a[k+pitch+3]-a[k+pitch])*(u-i)
    return front+(back-front)*(v-j)
  }

  pack() {
    const a=this.field, pixels=this.pixels
    for (let j=1;j<cells-1;j++) {
      let k=j*pitch+3, dst=(j*cells+1)*4
      for (let i=1;i<cells-1;i++,k+=3,dst+=4) {
        // The game moves down -Z as distance increases. The two slopes
        // are in world X,Z so the crest bends its own reflection.
        pixels[dst]=byte(128+Wake.heightScale*a[k])
        pixels[dst+1]=byte(128+64*density*(a[k+3]-a[k-3]))
        pixels[dst+2]=byte(128+64*density*(a[k-pitch]-a[k+pitch]))
        pixels[dst+3]=byte(255*a[k+2])
      }
    }
    this.texture.needsUpdate=true
  }

  // Two moving heels feed the existing wave lattice. Inject at simulation
  // ticks, not redraws, or a faster display would produce a brighter wake.
  tow(cx,at,amount) {
    const x=cx*density-this.x, z=at*density-this.z
    for (let j=Math.max(1,Math.floor(z-9));j<=Math.min(cells-2,z+7);j++) {
      const dz=(j-z)/density, falloff=amount*Math.exp(-15*dz*dz)
      for (let i=Math.max(1,Math.floor(x-17));i<=Math.min(cells-2,x+17);i++) {
        const dx=(Math.abs(i-x)/density-.38+.34*dz)*4.8
        const mass=falloff*Math.exp(-dx*dx)
        const k=j*pitch+3*i
        this.field[k+1]+=.016*(dx*dx-1)*mass
        this.field[k+2]=Math.min(1,this.field[k+2]+mass)
      }
    }
  }

  update(m,distance,clock,runnerX=m.x,skid=0) {
    const hit=m.start===clock && !m.dipped
    if (this.active && clock>=this.until) this.clear()
    if (!hit && !skid && !this.active) return
    const x=Math.floor(runnerX*density)-cells/2, z=Math.floor(distance*density)-80
    let dirty=hit
    if (!this.active) {
      this.time=this.sampleTime=clock
      this.lastX=runnerX
      this.lastDistance=distance
      this.x=x
      this.z=z
      this.active=true
    }
    while (this.time+tick<=clock+1e-8) {
      this.integrate(x,z)
      this.time+=tick
      if (skid) {
        const t=(this.time-this.sampleTime)/(clock-this.sampleTime)
        this.tow(this.lastX+t*(runnerX-this.lastX),this.lastDistance+t*(distance-this.lastDistance)+.53,skid)
      }
      dirty=true
    }
    this.sampleTime=clock
    this.lastX=runnerX
    this.lastDistance=distance
    if (hit) {
      this.strike(m)
      m.dipped=true
    }
    if (hit || skid) this.until=clock+.84
    this.corner.set((this.x-.5)/density,(this.z-.5)/density-Math.floor(distance/cycle)*cycle)
    if (dirty) this.pack()
  }
}
