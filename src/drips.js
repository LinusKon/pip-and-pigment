import { Box3, InstancedMesh, Matrix4, Sphere } from 'three'
import { Forms, randomStream, tau, V } from './forms.js'
import { centre, width } from './route.js'
import { receiverLayer } from './reflection.js'

// Each side of the waist can describe a whole bead or half a larger drop.
// Store half angles once, not a second vertex buffer for the joined state.
function pendant() {
  const shape=new Forms()
  const thread=[[0,-.075,1],[1.29,0,.44],[.58,.11,-.35],[.32,.34,-.11],[.21,.79,0],[.32,.96,.19],[0,1,-1]]
  shape.grid(8,thread.length-1,(u,v,i,j)=>{
    const [radius,down,slope]=thread[j]
    shape.point(Math.sin(tau*u)*radius,down,Math.cos(tau*u)*radius,0,slope)
  },true)
  for (const side of [-1,1]) {
    shape.grid(8,7,(u,v)=>{
      const a=tau*v*.25
      shape.point(Math.sin(tau*u),Math.cos(a),Math.cos(tau*u),side,Math.sin(a))
    },true)
  }
  return shape
}

const dripMove=`
  vec4 data=instanceMatrix[0];
  float t=fract(data.z+clock*(.31+.15*data.w));
  float pull=smoothstep(.02,.66,t);
  float flight=max(0.,(t-.66)/.34);
  float lengthNow=(.28+.72*pull*(1.-smoothstep(.66,.83,t)))*data.y;
  float down;
  P=(modelMatrix*instanceMatrix[3]).xyz;
  vec3 push=gust(P);
  P+=instanceMatrix[1].x*push;
  if (uv.x==0.) {
    down=lengthNow*position.y;
    float stretch=smoothstep(.37,.61,t)*(1.-smoothstep(.66,.83,t));
    P.xz+=position.xz*data.x*(1.-.51*stretch*position.y);
    N=vec3(position.x,uv.y,position.z);
  } else {
    // Blend cross-sectional areas. Both rings meet with the same radius
    // and tangent, then collapse to closed poles before free fall begins.
    float fuse=smoothstep(.14,.37,t)*(1.-smoothstep(.44,.66,t));
    float s=uv.y, c=position.y, scale=uv.x<0. ? .76 : 1.;
    float bead=scale*2.*s*c, bulb=1.09*c;
    float radius=sqrt(mix(bead*bead,bulb*bulb,fuse));
    float axial=mix(2.*scale*s*s,1.41*s,fuse);
    float dy=mix(2.*bead,1.41*c,fuse);
    float dr=mix(2.*bead*scale*(c*c-s*s),-bulb*1.09*s,fuse)/max(.001,radius);
    if (radius<.001) dr=1.-2.*s;
    N=vec3(position.x*dy,uv.x*dr,position.z*dy);
    float size=data.x*smoothstep(0.,.14,t);
    if (uv.x<0.) {
      size*=1.-smoothstep(.7,.96,t);
      down=lengthNow;
    } else {
      size*=1.-smoothstep(.88,1.,t);
      down=(.28+.72*pull)*data.y+9.*flight*flight;
    }
    float gap=.38*(1.-smoothstep(.04,.14,t));
    down+=size*(1.22+uv.x*(gap+axial));
    P.xz+=position.xz*(radius*size);
  }
  P.y-=down;
  P.xz+=push.xz*.23*smoothstep(0.,data.y,down);
  ink=instanceMatrix[2].xyz;
  st=vec2(down-clock*2.7+data.z*15.,abs(uv.x));
`
const dripPaint=`
  float rim=1.-clamp(dot(n,V),0.,1.);
  float pulse=.5+.5*cos(st.x*4.2);
  vec3 mirror=reflect(-V,n);
  float polish=varnish(V,n,normalize(vec3(-.77,.14,.64)),.21);
  float strip=smoothstep(.71,.95,mirror.y+.19*mirror.x);
  col=ink*(.56+.31*max(0.,dot(n,sun))+.12*pulse+.17*st.y);
  col+=vec3(.36,.24,.21)*rim*rim+vec3(.95,.88,.71)*(polish+varnish(V,n,sun,.22));
  col+=vec3(.43,.34,.159)*smoothstep(.22,.84,-n.y)+vec3(.41,.52,.68)*strip;
`

// Folded blades with a raised midrib and a hooked tip. The whole blade
// rolls and pitches on the way down, including its lighting normal.
function blade() {
  const shape=new Forms()
  shape.grid(2,5,(u,v)=>{
    const w=.012+Math.sin(Math.PI*v)*(.42-.25*v)
    shape.point((2*u-1)*w+.23*v*v,v-.5,(u===.5 ? .094 : 0)*Math.sin(Math.PI*v)-.26*v*v,2*u-1,v)
  })
  return shape
}
const leafMove=`
  vec4 data=instanceMatrix[0];
  float t=fract(data.z+clock*(.185+.14*data.w));
  float phase=data.z*32.+t*12.;
  P=(modelMatrix*instanceMatrix[3]).xyz;
  vec2 origin=P.xz;
  P.y-=data.y*t*(.58+.42*t);
  float loose=smoothstep(0.,.23,t);
  P.xz+=loose*vec2(.92*sin(phase),.55*cos(phase*.73)+.5);
  vec3 push=gust(P);
  P+=mix(instanceMatrix[1].x,1.27,loose)*push;
  // Keep the leaves on their own bank, allowing for the road curving
  // underneath as they drift forward. Outward gusts remain unrestricted.
  float side=instanceMatrix[1].y, room=instanceMatrix[1].z;
  P.x=origin.x+side*max(-.48*room,side*(P.x-origin.x));
  P.z=mix(origin.y,P.z,smoothstep(0.,3.1,room));
  float a=phase+.85*sin(phase*1.7)+push.x;
  float b=.92*sin(phase)+.38+push.z*.68;
  mat2 yaw=mat2(cos(a),sin(a),-sin(a),cos(a));
  mat2 pitch=mat2(cos(b),sin(b),-sin(b),cos(b));
  vec3 blade=position;
  float curl=.39*dot(push.xz,vec2(-sin(a),cos(a)))+.11*sin(phase*3.-uv.y*2.);
  blade.z+=curl*uv.y*uv.y;
  N.y-=2.*curl*uv.y*N.z;
  blade.xy=pitch*blade.xy;
  blade.xz=yaw*blade.xz;
  N.xy=pitch*N.xy;
  N.xz=yaw*N.xz;
  float size=data.x*smoothstep(0.,.09,t)*(1.-smoothstep(.85,1.,t));
  P+=size*blade;
  ink=instanceMatrix[2].xyz;
`
const leafPaint=`
  float fold=1.-abs(st.x);
  float rib=sin(41.*st.y-5.*abs(st.x));
  col=ink*(.59+.29*dot(n,sun)+.27*fold+.26*st.y+.072*rib);
  col+=vec3(.48,.31,.082)*(line(st.x,.063)+.46*smoothstep(.71,1.,st.y));
  col+=vec3(1.,.91,.57)*varnish(V,n,sun,.28);
`

// Two immutable instance buffers per sector. Columns hold dimensions and
// timing, attachment flex, pigment and the attachment itself.
function shower(group,material,shape,items,extraFall) {
  const mesh=new InstancedMesh(shape.mesh(material).geometry,material,items.length/7)
  const matrix=new Matrix4(), bounds=new Box3(), p=V(), rand=randomStream(374)
  for (let i=0;i<items.length;i+=7) {
    const x=items[i],y=items[i+1],z=items[i+2],size=items[i+3],fall=items[i+4],color=items[i+5]
    const lateral=x-centre(-z,p).x, room=Math.max(0,Math.abs(lateral)-width(-z))
    matrix.set(size,items[i+6],(color>>16)/255,x, fall,Math.sign(lateral),((color>>8)&255)/255,y,
      rand(),room,(color&255)/255,z, rand(),0,0,1)
    mesh.setMatrixAt(i/7,matrix)
    bounds.expandByPoint(p.set(x,y,z))
    bounds.expandByPoint(p.set(x,y-fall-extraFall,z))
  }
  mesh.boundingSphere=bounds.expandByScalar(3.6).getBoundingSphere(new Sphere())
  mesh.layers.set(receiverLayer)
  mesh.userData.noShadow=true
  group.add(mesh)
}

export class Drips {
  drops=[]
  leaves=[]
  flex=0
  hang(x,y,z,radius,length,color) { this.drops.push(x,y,z,radius,length,color,this.flex) }
  shed(x,y,z,size,fall,color) { this.leaves.push(x,y,z,size,fall,color,this.flex) }
  addTo(group,paint) {
    shower(group,paint(dripPaint,{move:dripMove}),pendant(),this.drops,9)
    shower(group,paint(leafPaint,{move:leafMove}),blade(),this.leaves,0)
  }
}
