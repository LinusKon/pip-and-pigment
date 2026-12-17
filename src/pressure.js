import { Vector4 } from 'three'
import { cycle, smoothstep } from './route.js'
import { Wake } from './wake.js'

// At full speed there are fewer than four footfalls during the recovery.
const count = 5
const lifetime = .49
export const pressureUniforms = `
  uniform vec4 impression[${count}], footprint[${count}];
  uniform sampler2D wakeMap;
  uniform vec2 wakeCorner;
  vec4 wakeAt(vec3 p) {
    vec2 uv=(vec2(p.x,-p.z)-wakeCorner)*.125;
    vec4 w=textureLod(wakeMap,uv,0.);
    return vec4((w.rgb*255.-128.)*vec3(1./${Wake.heightScale}.,1./128.,1./128.),w.a);
  }
`

// Elliptical depression with a raised lip. The slope is the analytic
// derivative of the displaced surface, so the reflection follows the swell.
export const pressRoad = `
  if (abs(P.z-feet.z)<14.) {
    vec2 gradient=vec2(0.);
    float height=0., lip=0.;
    for (int k=0;k<${count};k++) {
      vec4 stamp=impression[k];
      vec2 d=P.xz-stamp.xy;
      if (stamp.w<=0. || dot(d,d)>10.) continue;
      vec4 axes=footprint[k];
      vec2 q=vec2(dot(axes.xy,d),dot(axes.zw,d));
      // A narrower heel and an uneven edge pulled back by the stride.
      float scale=inversesqrt(1.+q.y*q.y);
      float taper=1.+.22*q.y*scale;
      float bend=2.68*q.x+stamp.x;
      float along=q.y+.118*(sin(bend)-sin(stamp.x));
      float r2=q.x*q.x*taper*taper+along*along;
      float bell=exp(-.5*r2);
      float ridge=stamp.w*r2;
      float offset=(ridge-stamp.z)*bell;
      height+=offset;
      lip+=ridge*bell;
      float dx=q.x*taper*taper+along*.31624*cos(bend);
      float dz=along+q.x*q.x*taper*.22*scale*scale*scale;
      gradient+=(2.*stamp.w*bell-offset)*(dx*axes.xy+dz*axes.zw);
    }
    vec4 wave=wakeAt(P);
    P.y+=height+wave.x;
    N.xz-=gradient*N.y;
    // Drag pigment away from the sole. The reflected image also samples the
    // finer, per-pixel slope of the residual waves after the foot has left.
    st.xy-=vec2(1.,-1.)*(.31*gradient+.19*wave.yz);
    ink.gb=vec2(height+wave.x,lip);
  }
`

export class PaintTrail {
  wake = new Wake()
  marks = Array.from({length:count},()=>({start:-Infinity}))
  centres = Array.from({length:count},()=>new Vector4(0,0,0,0))
  axes = Array.from({length:count},()=>new Vector4(0,0,0,0))
  next = 0
  last = -1

  reset() {
    this.wake.clear()
    for (const m of this.marks) m.start=-Infinity
    this.next=0
    this.last=-1
  }

  // Follow the planted sole only while it bears weight. Store unwrapped
  // distance: moving the scenery by one lap must not move a footprint.
  plant(step,x,at,y,yaw,clock,landing) {
    if (step!==this.last) {
      this.last=step
      this.next=(this.next+1)%count
      const m=this.marks[this.next]
      m.start=clock
      m.dipped=false
      m.hand=step%2 ? 1 : -1
      m.impact=landing
      m.cos=Math.cos(yaw)
      m.sin=Math.sin(yaw)
    }
    const m=this.marks[this.next]
    m.x=x
    m.at=at
    m.y=y
    m.release=clock
    m.depth=(m.impact ? .345 : .205)*(.36+.64*smoothstep(clock-m.start,0,.042))
    return m.depth
  }

  update(distance,clock,x,skid) {
    const origin=Math.floor(distance/cycle)*cycle
    this.wake.update(this.marks[this.next],distance,clock,x,skid)
    for (let i=0;i<count;i++) {
      const m=this.marks[i], centre=this.centres[i]
      const age=clock-m.start
      if (age>=lifetime) {
        centre.w=0
        continue
      }
      const free=clock-m.release
      const spread=smoothstep(free,0,.32)
      const size=(m.impact ? 1.39 : 1)+1.16*spread
      const invX=1/(.335*size), invZ=1/(.454*size)
      this.axes[i].set(m.cos*invX,m.sin*invX,-m.sin*invZ,m.cos*invZ)
      const swell=m.depth*(1-smoothstep(age,.066,lifetime))
      const press=swell*(1-1.19*smoothstep(free,0,.205))
      centre.set(m.x,origin-m.at,press,swell*(.72-.57*spread))
    }
  }
}
