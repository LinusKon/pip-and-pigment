import { CatmullRomCurve3 } from 'three'
import { Forms, V, randomStream, tau } from './forms.js'
import { centre, smoothstep, surface, width } from './route.js'
import { ReflectedForms, receiverLayer } from './reflection.js'
import { Drips } from './drips.js'

const lacquer = `
  float facing=clamp(dot(n,V),0.,1.);
  float edge=pow(1.-facing,2.3);
  // Broad fixed channels follow the growth of the wood. Only the thin skin
  // of resin moves. Breaking the reflected light here keeps the tips silky.
  vec2 wood=vec2(-st.y*22.+objectP.z*.26,st.x*7.);
  float path=wood.y+.19*sin(wood.x*.57+wood.y)+.081*sin(wood.x*1.32+wood.y*2.);
  vec2 q=vec2(wood.x,path);
  float fibre=brush(q*vec2(.36,.48));
  float heart=wash(q*vec2(.18,1.83));
  float split=grain(q*vec2(.27,8.5));
  float groove=sin(path*5.39+.74*heart);
  float trough=smoothstep(.43,.96,-groove)*smoothstep(.16,.77,heart);
  vec2 wet=stream(q,.12);
  float sap=grain(wet*vec2(.26,4.7));
  float resin=smoothstep(.61,.86,.52*sap+.48*heart+.21*groove);
  n=relief(P,n,.064*groove-.052*trough+.016*fibre+.053*resin+.026*heart);
  float diffuse=smoothstep(-.62,.81,dot(n,sun)+.23*fibre);
  float exposure=worldShadow(P,n);
  float crown=smoothstep(.21,.86,st.y);
  float lit=diffuse*(.28+.72*exposure);
  vec3 shadow=mix(vec3(.096,.039,.141),vec3(.326,.037,.127),crown);
  col=mix(shadow,ink,.12+.78*lit+.13*crown);
  col*=.72+.34*heart+.3*fibre+.14*split-.34*trough;
  float copper=smoothstep(.58,.86,split+.39*fibre)*smoothstep(.32,.94,groove);
  col+=vec3(.62,.218,.078)*copper*(.22+.78*lit);
  col+=vec3(.69,.134,.028)*resin*(.21+.79*exposure);
  col+=vec3(.87,.57,.24)*varnish(V,n,sun,.23)*exposure*(.54+resin);
  col+=vec3(.352,.226,.29)*varnish(V,n,normalize(vec3(.44,.64,.71)),.29)*(.23+.77*sap);
  float amber=smoothstep(-.4,.68,-n.z+.54*n.y);
  col+=vec3(1.,.348,.118)*edge*(.19+.45*amber+.23*crown)*(.28+.72*exposure);
  col+=vec3(.248,.061,.036)*crown*heart*smoothstep(2.,11.,P.y);
  col*=.66+.39*smoothstep(-1.5,3.1,P.y);
  col+=paintLight(P,n);
`

// Negative growth runs from the trunk into the ground. On a living stem
// the first fifth is stiff, then the free end can follow the whole gust.
const bend = `
  st.y=abs(uv.y);
  float flex=smoothstep(.18,.77,uv.y);
  if (flex>0.) {
    vec3 push=gust(P);
    P+=flex*push;
    N.y-=.14*flex*dot(N.xz,push.xz);
  }
`

// A stroke's own UV runs from zero to one. Map the bristles back to their
// place on the parent so they don't peel off as the branch bends.
function stroke(batch,points,color,steps,depth,start,end,sides=4) {
  const at=batch.uv.length
  batch.stroke(points,color,{steps,sides,depth})
  for (let i=at+1;i<batch.uv.length;i+=2) batch.uv[i]=start+(end-start)*batch.uv[i]
}

// A few fine hairs over a thick curl of lacquer. The same sampled path
// supplies attachment points on the near face for leaves and running resin.
const crown = [[0,-.18,.178],[0,.026,.143],[-.059,.25,.084],[-.092,.46,.091],[-.057,.654,.13],
  [.06,.838,.153],[.205,.923,.122],[.333,.887,.083],[.386,.783,.061],[.349,.686,.044],
  [.265,.668,.023],[.231,.725,.01],[.262,.746,0]]
const outer = [[-.06,.29,.047],[-.096,.45,.079],[-.208,.616,.084],[-.354,.671,.071],
  [-.474,.601,.046],[-.473,.512,.024],[-.414,.49,.009],[-.392,.522,0]]
const low = [[-.059,.127,.04],[-.055,.225,.057],[.015,.346,.06],[.125,.429,.055],
  [.221,.424,.039],[.266,.373,.027],[.257,.319,.017],[.22,.305,.012],[.199,.332,.005],[.213,.349,0]]

function frond(batch,rand,origin,h,sign,rich,drips) {
  const {x,y,z}=origin, span=sign*h*(.72+rand()*.46), lean=(rand()-.45)*h*.18
  const angle=(rand()-.5)*.51, tint=[0xbb1d38,0xdb3029,0xb71939,0xe33c2d,0xcf252f][Math.floor(rand()*5)]
  const flaring=.74+.32*rand()
  const road=V(), seat=V(), side=-sign
  function carve(profile,color,sides,segments,depth,shift,detail,beads) {
    const path=new CatmullRomCurve3(profile.map(([a,b])=>{
      const across=span*a*(profile===low ? .82 : 1)
      const flare=profile===low ? .84+.13*Math.sin(x) : 1
      return V(x+across+lean*b,y+h*b*flare,z+span*a*angle+h*b*shift)
    }))
    const p=V(), t=V(), previous=V(), normal=V()
    const strips=Array.from({length:detail},()=>[])
    const blade=profile!==crown
    let r,thickness
    batch.grid(sides,segments,(u,v,i,j)=>{
      if (i===0) {
        path.getPoint(v,p); path.getTangent(v,t)
        normal.set(-t.y,t.x,0).normalize()
        const step=v*(profile.length-1), at=Math.min(profile.length-2,Math.floor(step))
        r=h*flaring*(profile[at][2]+(profile[at+1][2]-profile[at][2])*(step-at))
        thickness=depth*(1-(blade ? .49 : .34)*smoothstep(v,.2,.79))
        if (rich) {
          // Keep the returning tips out of the lane, but do not flatten
          // the crown into a wall above the camera.
          centre(-p.z,road)
          const margin=width(-p.z)+.36+1.31*r-side*(p.x-road.x)
          p.x+=side*.5*(margin+Math.sqrt(margin*margin+.28))*(1-smoothstep(p.y-road.y-r,7.4,10.4))
          if (profile===crown && j===5) seat.copy(p)
          if (beads.includes(j)) {
            const front=p.z+.63*r*thickness
            const attach=p.y-.51*r*Math.abs(normal.y)
            if (side*(p.x-centre(-front,road).x)>width(-front)+.72) {
              const length=h*(.035+.056*Math.abs(Math.sin(j+x)))
              const gold=j%3===0
              drips.flex=smoothstep(v,.18,.77)
              drips.hang(p.x,attach,front,.054*length+.043,length,gold?0xffb630:0xff4632)
              drips.shed(p.x,attach,front,.32+.13*Math.sin(x),h*.72,gold?0xff7835:0xffc638)
            }
          }
        }
        for (let k=0;k<detail;k++) {
          if (v<.16+(k%3)*.073 || v>.94-(k%3)*.064 || (v<.43 && j%2)) continue
          const a=(k%2?1:-1)*(.69+.33*(k%3)+.18*Math.sin(v*6+k))
          const w=Math.sin(a)*r*(1.04+.09*Math.sin(k+v*7))
          strips[k].push([p.x+w*normal.x,p.y+w*normal.y,p.z+thickness*r*Math.cos(a),r*(.07+.064*v),v])
        }
      }
      const a=tau*u+.19*Math.sin(v*6.1+x)
      const ridge=1+.091*Math.sin(5*a+v*5.2)+.042*Math.cos(9*a-v*7)
      const lateral=Math.sin(a)
      const w=r*lateral*ridge
      const scoop=Math.cos(a)*ridge+.35*lateral*lateral*smoothstep(v,.25,.57)
      batch.point(p.x+w*normal.x,p.y+w*normal.y,p.z+thickness*r*scoop,.5+.5*lateral,v,color)
    },true)
    for (const [i,strand] of strips.entries()) {
      if (strand.length<3) continue
      strand[0][3]=0
      const end=strand.at(-1), last=strand.at(-2)
      previous.set(end[0]-last[0],end[1]-last[1],end[2]-last[2]).setLength(h*(.013+rand()*.026))
      strand.push([end[0]+previous.x,end[1]+previous.y,end[2]+previous.z,.002])
      stroke(batch,strand,[0xf35532,0xff7942,0xb91a2d,0x8e1136,0xd43223][i%5],
        strand.length,.53,strand[0][4],end[4]+1/segments)
    }
  }
  carve(crown,tint,rich?14:8,rich?36:16,.84,.032,rich?4:0,[18,26])
  carve(outer,tint,rich?10:6,rich?21:12,.68,-.096,rich?2:0,[13])
  if (!rich) return
  carve(low,tint,10,26,.78,.13,4,[14,20])
  const tuft=[[-.084,.39,.049],[-.17,.65,.093],[-.149,.859,.071],[-.014,1.073,.058],[.168,1.12,.03],[.259,1.042,0]]
  carve(tuft,0xcb2432,8,16,.71,-.116,2,[])
  for (let i=0;i<6;i++) {
    const a=i/6, fan=.047*Math.sin(i*1.7)
    const marks=[[-.105,.61,.027],[-.12+a*.088,.811,.036],[.052+a*.091,1.002+a*.039,.026],
      [.227+a*.128,1.044+fan,.011],[.26+a*.21,1.01+fan,0]]
    const color=[0xfb7541,0xd73530,0xa62135][i%3]
    stroke(batch,marks.map(([dx,dy,w])=>[x+span*dx+lean*dy,y+h*dy,z+h*(fan+.014+dx*.28),w*h]),color,9,.58,.31,1)
  }
  return seat
}

function hillside(s,side,lateral,p) {
  surface(s,side*width(s),p)
  const v=lateral/33
  const lift=.96*Math.sin(s*.36+side*3.7+v*9)+1.17*Math.cos(s*.18+v*12)
  p.x+=side*lateral
  p.y+=Math.min(1,v*6)*(1.54+lift)+7.2*v*v-.024
  return p
}

function roots(batch,s,side,lateral,h,rand,seat) {
  const p=V()
  for (let i=-2;i<=2;i++) {
    const points=[]
    const reach=(i+.44*rand()-.22)*(1.65+rand()*.86)
    const foot=.62+rand()*.9, radius=h*(.034+.023*rand())
    for (let j=0;j<=10;j++) {
      const t=j/10, station=s+reach*t
      const cross=foot+(lateral-foot)*(1-t)**1.7+.27*Math.sin(6*t+i)
      hillside(station,side,cross,p)
      const arch=Math.sin(t*Math.PI)
      const lift=.14*h*(1-t)**3+arch*(.22+.31*Math.sin(t*7+i))-.19*t*t
      const join=smoothstep(t,0,.42)
      p.y+=lift
      p.lerp(seat,1-join)
      points.push([p.x,p.y,p.z,radius*(1-t)**.63*(.93+.21*Math.cos(t*8+i))*smoothstep(t,0,.24)])
    }
    stroke(batch,points,i===0?0xc23229:0x9d1729,13,.73,0,-1,6)
  }
}

function woodland(group,drips,mat) {
  const rand=randomStream(179), foot=V()
  for (const side of [-1,1]) {
    const batch=new ReflectedForms()
    for (let row=0;row<3;row++) {
      const stride=row===0?8.77:6.92
      for (let s=98.5+row*1.3+(side>0?3:0);s<179;s+=stride*(.85+rand()*.44)) {
        const lateral=3.02+row*7.7+rand()*1.86
        hillside(s,side,lateral,foot)
        const h=9.6+6.7*rand()+row*2.4
        const seat=frond(batch,rand,foot,h,row>0 && rand()>.51?side:-side,row===0,drips)
        if (row===0) roots(batch,s,side,lateral,h,rand,seat)
      }
    }
    plant(group,batch,mat)
  }
}

function plant(group,batch,mat) {
  const mesh=batch.mesh(mat)
  mesh.geometry.computeBoundingSphere()
  const bounds=mesh.geometry.boundingSphere
  bounds.radius+=1.5
  for (const mirror of mesh.children) mirror.geometry.boundingSphere=bounds
  group.add(mesh)
}

function valley(group,paint,drips,mat) {
  const bank=new ReflectedForms(), p=V(), shrubs=new ReflectedForms(), rand=randomStream(548)
  for (const side of [-1,1]) {
    bank.grid(144,34,(u,v)=>{
      const s=u*92+92, lateral=33*v
      hillside(s,side,lateral,p)
      bank.point(p.x,p.y,p.z,s,lateral+.39*p.y)
    })
    for (const end of [92,184]) {
      bank.grid(34,10,(u,v,i,j)=>{
        hillside(end,side,33*u,p)
        const drop=v*28
        if (j===0 && i>1 && i%2===0) {
          drips.hang(p.x,p.y,p.z+.12,.22+.08*Math.cos(i),2.7+1.55*Math.sin(i*4),i%6===0?0xffc635:0xef2857)
          drips.shed(p.x,p.y,p.z+.21,.74,7,0xff973c)
        }
        bank.point(p.x,p.y-drop,p.z-.39*Math.sin(drop*.78),33*u,drop,0x000000)
      })
    }
    for (let i=0;i<72;i++) {
      const s=94+rand()*87, lateral=.52+rand()*6.5
      hillside(s,side,lateral,p)
      const h=.34+rand()**2*1.52
      const tint=[0xb02147,0xd7313c,0xf45127,0xec7a48,0x791238][i%5]
      for (let j=0;j<5;j++) {
        const d=(rand()-.42)*h*1.66, bend=side*(.12+rand()*.81)*h
        const tip=(.59+.37*rand())*h
        stroke(shrubs,[[p.x,p.y-.14,p.z,.056*h],[p.x+bend*.18,p.y+tip*.46,p.z+d*.45,.117*h],
          [p.x+bend*.68,p.y+tip,p.z+d*.86,.09*h],[p.x+bend,p.y+.83*tip,p.z+d,.045*h],
          [p.x+.86*bend,p.y+.67*tip,p.z+d,0]],tint,7,.43,.11,.32+.18*tip)
      }
    }
  }
  const hills=paint(`
    vec2 wet=stream(st,.52);
    float veinX=wet.y+.4*sin(wet.x*.24)+.28*wash(wet*.38);
    float edge=brush(wet*vec2(.23,1.27));
    float r=veinX*.234+.024*edge;
    float hair=grain(wet*vec2(.24,31.));
    col=rock(st,.185);
    col=mix(col,vec3(.054,.298,.398)+.13*hair,.35*ink.r);
    col=mix(col,vec3(.631,.075,.267)+.21*edge,line(r-.7,.061)*ink.r);
    col=mix(col,vec3(.114,.722,.721)+.12*edge,line(r-.48,.073)*ink.r);
    col=mix(col,leafGold(wet,.27),line(r-.61,.024)*ink.r);
    n=relief(P,n,.093*sin(veinX*3.)+.023*edge);
    float light=worldShadow(P,n);
    col*=.49+.52*light;
    col+=vec3(.16,.036,.082)*smoothstep(2.1,6.6,veinX)*(.32+.68*hair)*ink.r;
    col+=vec3(.64,.47,.32)*varnish(V,n,sun,.22)*light;
    col+=vec3(.094,.114,.21)*fresnel(V,n);
    float runoff=sin(2.41*st.x+.35*sin(.69*st.y-clock*2.9))+.18*edge;
    vec3 curtain=mix(vec3(.22,.044,.13),vec3(.91,.127,.25),smoothstep(-.36,.81,runoff));
    curtain+=vec3(.91,.57,.16)*line(runoff-.74,.072)*(.32+.68*hair);
    col=mix(curtain,col,ink.r);
  `)
  group.add(bank.mesh(hills))
  plant(group,shrubs,mat)
}

export function buildForest(group,paint) {
  const drips=new Drips(), mat=paint(lacquer,{move:bend})
  valley(group,paint,drips,mat)
  woodland(group,drips,mat)
  drips.addTo(group,paint)
  const flecks=new Forms(),rand=randomStream(546), p=V()
  for (let i=0;i<360;i++) {
    const z=-88-rand()*98, y=rand()*14-2, size=.014+.048*rand()
    const x=centre(-z,p).x+(i%2?1:-1)*(5.4+rand()*12)
    flecks.grid(1,1,(u,v)=>flecks.point(x+(u+v-1)*size,y+(u-v)*size*1.31,z,u,v,rand()<.75?0xffdc58:0xff6947))
  }
  const motes=flecks.mesh(paint(`
    col=ink+vec3(.19,.087,.033);
    opacity=(.54+.41*sin(clock*2.+objectP.z))*smoothstep(1.,4.,dist);
  `,{move:`
    P+=gust(P);
    P.xy+=vec2(.62*sin(clock*.78+objectP.z),.64*cos(clock+objectP.z*2.));
  `,translucent:true}))
  motes.layers.set(receiverLayer)
  motes.geometry.computeBoundingSphere()
  motes.geometry.boundingSphere.radius+=2.4
  motes.userData.noShadow=true
  group.add(motes)
}
