import { BufferGeometry, Data3DTexture, DepthTexture, Float32BufferAttribute, LinearFilter,
  LinearMipmapLinearFilter, Matrix4, Mesh, OrthographicCamera, RedFormat, RepeatWrapping,
  ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three'
import { randomStream } from './forms.js'
import { reflectedScene } from './reflection.js'
import { cycle } from './route.js'

function cloudNoise() {
  const size=64, random=randomStream(622), data=new Uint8Array(size**3)
  for (let i=0;i<data.length;i++) data[i]=random()*256
  const volume=new Data3DTexture(data,size,size,size)
  volume.format=RedFormat
  volume.minFilter=volume.magFilter=LinearFilter
  volume.wrapS=volume.wrapT=volume.wrapR=RepeatWrapping
  volume.needsUpdate=true
  return volume
}

// One low-resolution gather packs luminance, cloud coverage, in-scattered
// light and sun shafts. No separate full-resolution cloud or bloom buffers.
export function optics(renderer, view, uniforms) {
  const lens = new OrthographicCamera(-1,1,1,-1,0,1)
  const mirror=reflectedScene(renderer,view,uniforms)
  const mobile=matchMedia('(pointer:coarse)').matches
  const samples=mobile ? 0 : Math.min(2,renderer.capabilities.maxSamples)
  const target = new WebGLRenderTarget(1,1,{samples,depthTexture:new DepthTexture(1,1)})
  const light = new WebGLRenderTarget(1,1,{depthBuffer:false,generateMipmaps:true,minFilter:LinearMipmapLinearFilter})
  const params = {
    frame:{value:target.texture},zMap:{value:target.depthTexture},glow:{value:light.texture},
    px:{value:new Vector2()},lamp:{value:new Vector2()},
    runner:{value:new Vector3()},rush:{value:new Vector2()},
    skylight:uniforms.skylight, ripple:{value:new Vector4()},
    toWorld:{value:new Matrix4()},eye:{value:view.position},
    atlas:uniforms.atlas, atlasView:uniforms.atlasView,
    vapor:{value:cloudNoise()}, clock:uniforms.clock, meter:uniforms.meter,
    clip:{value:new Vector2(view.near,view.far)},canopy:uniforms.canopy,flash:uniforms.surge,
  }
  const triangle = new BufferGeometry()
  triangle.setAttribute('position',new Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  function pass(body) {
    const mesh=new Mesh(triangle,new ShaderMaterial({
      uniforms:params,depthWrite:false,depthTest:false,
      vertexShader:`varying vec2 p;
        void main(){ p=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader:`varying vec2 p;
        uniform sampler2D frame, zMap, glow;
        uniform highp sampler2DShadow atlas;
        uniform mat4 toWorld, atlasView;
        uniform vec3 eye;
        uniform vec2 lamp, px, clip;
        uniform float canopy, flash;
        uniform vec4 skylight;
        float eyeZ(vec2 uv) {
          return clip.x*clip.y/(clip.y-texture2D(zMap,uv).x*(clip.y-clip.x));
        }
        float luma(vec3 c) { return dot(c,vec3(.228,.675,.097)); }
        ${body}`,
    }))
    mesh.frustumCulled=false
    return mesh
  }
  const gather = pass(`
    uniform highp sampler3D vapor;
    uniform float clock,meter;
    float billow(vec3 q) {
      return textureLod(vapor,q*(1./64.),0.).r;
    }
    // Integrate only the portion of the view ray between the mountain
    // cloud's ceiling and the actual surface. Never fog over the runner.
    vec2 cloudBank(vec3 ray,float depth,float jitter) {
      if (ray.y>=-.023 || (meter>100. && meter<1030.) || (meter>1360. && meter<1910.)) return vec2(0.);
      float ceiling=.95+5.3*smoothstep(1130.,1220.,meter)*(1.-smoothstep(1225.,1326.,meter));
      float start=max(0.,(eye.y-ceiling)/(-ray.y));
      float end=min(depth,min(121.,(eye.y+13.)/(-ray.y)));
      if (end<=start) return vec2(0.);
      float stepLength=(end-start)/22.;
      vec2 total=vec2(0.);
      for (int i=0;i<22;i++) {
        vec3 pos=eye+ray*(start+(float(i)+jitter)*stepLength);
        float s=mod(61.-pos.z,${cycle.toFixed(1)})-61.;
        float local=(1.-smoothstep(72.,101.,s))+smoothstep(1132.,1190.,s)*(1.-smoothstep(1294.,1356.,s));
        if (local<=0.) continue;
        vec3 q=vec3(pos.xy,-s)*vec3(.154,.21,.131)+vec3(.039*clock,2.13,.01*clock);
        float broad=billow(q);
        float tuft=billow(2.37*q+vec3(.0,.013*clock,8.34));
        float cloud=.532*broad+.263*tuft+.144*billow(q*5.72)+.061*billow(q*13.27);
        float mass=(cloud-.511)*2.51-(pos.y+4.72-ceiling)*.111;
        float density=local*smoothstep(-.082,.277,mass)*smoothstep(.0,1.7,ceiling-pos.y);
        float scatter=(1.-total.x)*(1.-exp(-density*stepLength*.872));
        float open=.32+.48*smoothstep(-7.,.6,pos.y)+.61*(broad-billow(q+vec3(-.32,.49,-.18)));
        vec3 light=(atlasView*vec4(pos.xy,-s,1.)).xyz*.5+.5;
        float shade=texture(atlas,vec3(light.xy,light.z-.00019));
        total+=scatter*vec2(1.,clamp(open*(.71+.29*shade),.06,1.));
        if (total.x>.992) break;
      }
      return total;
    }
    void main() {
      vec2 d=px*1.25;
      vec3 c=(texture2D(frame,p+d).rgb+texture2D(frame,p-d).rgb+
              texture2D(frame,p+vec2(d.x,-d.y)).rgb+texture2D(frame,p+vec2(-d.x,d.y)).rgb)*.25;
      // Integrate sunlit air only up to the nearest surface. The shadow atlas
      // cuts real shafts through the opening and between the curled branches.
      vec3 ray=(toWorld*vec4(2.*p-1.,1.,1.)).xyz;
      float depth=eyeZ(p);
      float reach=min(depth,84.);
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      float beams=0.;
      float window=skylight.w*(1.-smoothstep(0.,.78,length(lamp-p)));
      for (int i=0;i<16;i++) {
        float s=(float(i)+jitter)/16.;
        vec3 at=eye+ray*(reach*s);
        at.z=10.-mod(10.-at.z,${cycle.toFixed(1)});
        vec3 light=(atlasView*vec4(at,1.)).xyz*.5+.5;
        float visible=texture(atlas,vec3(light.xy,light.z-.00013));
        // The moving apertures travel through the same shaft of lit air.
        // Shadowed samples and geometry beyond the depth buffer add nothing.
        float slats=sin(.58*at.x+.4*at.y+.15707963*at.z-clock*.69);
        beams+=visible*(1.-.36*s)*(1.+window*smoothstep(-.35,.76,slats)*1.76);
      }
      float halo=1.-smoothstep(.0,.82,length(lamp-p));
      beams*=.076*(1.-exp(-reach*(.026+.037*canopy)))*(.43+.52*canopy)*(.48+.58*halo);
      float shine=smoothstep(.686,1.,luma(c));
      vec2 cloud=cloudBank(ray,depth,jitter);
      gl_FragColor=vec4(luma(c)*shine,cloud,beams);
    }`)
  const finish = pass(`
    uniform float meter;
    uniform vec3 runner;
    uniform vec2 rush;
    uniform vec4 ripple;
    // Paired depth slopes cancel on a plane, leaving creases, feet and roots.
    float cusp(vec2 v,float z) {
      vec2 dz=(z-vec2(eyeZ(p+v),eyeZ(p-v)))/z;
      vec2 cover=clamp(dz*41.,-1.,1.)*(1.-smoothstep(.054,.23,abs(dz)));
      return clamp(cover.x+cover.y-.07,0.,1.);
    }
    void main() {
      float depth=eyeZ(p);
      vec2 sampleUV=p;
      // Project a short refractive front at the actual contact, protecting
      // foreground silhouettes and leaving the overlay completely untouched.
      if (ripple.w>0.) {
        vec2 aspect=vec2(px.y/px.x,1.);
        vec2 delta=(p-ripple.xy)*aspect;
        float r=length(delta), q=(r-ripple.z)/(.009+.15*ripple.z);
        float shift=q*max(0.,1.-q*q)*.023;
        sampleUV+=shift*ripple.w*smoothstep(runner.z+.6,runner.z+2.,depth)*delta/(aspect*max(r,.001));
      }
      vec3 c=texture2D(frame,sampleUV).rgb;
      // Defocus a crystal only as it passes the lens. The playable distance
      // (including the next obstacle) stays sharp, even on a crest.
      float defocus=3.9*(1.-smoothstep(1.4,4.65,depth))+.78*smoothstep(47.,114.,depth);
      if (defocus>.15) {
        vec2 d=px*defocus;
        vec2 u=d*vec2(.95,.37), v=d*vec2(-.37,.95);
        c=.2*(c+texture2D(frame,p+u).rgb+texture2D(frame,p-u).rgb+
             texture2D(frame,p+v).rgb+texture2D(frame,p-v).rgb);
      }
      // Integrate the apparent outward velocity of nearby scenery during
      // a short exposure. Protect the runner in screen space AND depth.
      vec2 toEdge=p-vec2(.5,.62);
      float rim=smoothstep(.18,.51,length(toEdge));
      vec2 local=(p-runner.xy)*vec2(px.y/px.x,1.);
      float protect=(1.-smoothstep(.22,.33,length(local)))*(1.-smoothstep(1.6,2.6,abs(depth-runner.z)));
      // Only the foreground sweeps past the lens. Long trails at the old
      // 38 m cutoff erased the relief on the trees and the island faces.
      float blur=rush.x*rim*(1.-protect)*(1.-smoothstep(5.,20.,depth));
      if (blur>.025) {
        vec2 d=(toEdge+vec2(.17*rush.y,0.))*blur*min(.013,.058/depth);
        c=.28*c+.225*(texture2D(frame,p+d).rgb+texture2D(frame,p-d).rgb)
                +.135*(texture2D(frame,p+2.*d).rgb+texture2D(frame,p-2.*d).rgb);
      }
      if (depth<54.) {
        vec2 stepUV=vec2(px.x/px.y,1.)*clamp(.118/depth,.002,.02);
        float ao=cusp(stepUV*vec2(.63,.57),depth)+cusp(stepUV*vec2(.62,-.63),depth)
                +cusp(stepUV*vec2(1.44,.07),depth)+cusp(stepUV*vec2(-.13,1.42),depth);
        float range=smoothstep(7.,14.,depth);
        c*=(1.-.073*ao*(1.-smoothstep(18.,54.,depth)));
        c*=1.-vec3(.079,.059,.026)*ao*range*(1.-smoothstep(23.,54.,depth));
      }
      vec4 soft=textureLod(glow,p,1.24), wide=textureLod(glow,p,3.24);
      vec3 ray=(toWorld*vec4(2.*p-1.,1.,1.)).xyz;
      float surfaceY=eye.y+ray.y*depth;
      vec2 clouds=textureLod(glow,p,.37).gb;
      float lit=clouds.y/max(.001,clouds.x);
      vec3 cloudColor=mix(vec3(.324,.403,.638),vec3(1.01,.992,.988),smoothstep(.061,.86,lit));
      float ceiling=5.3*smoothstep(1130.,1220.,meter)*(1.-smoothstep(1225.,1326.,meter));
      c=mix(c,cloudColor,clouds.x*(1.-smoothstep(-1.83,.32,surfaceY-ceiling)));
      vec3 bloom=(soft.r*.184+wide.r*.137)*(.56+.44*c);
      vec3 sunlight=mix(vec3(1.,.848,.658),vec3(1.,.539,.229),canopy);
      vec3 shafts=mix(sunlight,skylight.rgb,.68*skylight.w)*(.51*soft.a+.098*wide.a);
      c+=(bloom+shafts)*(.96-.88*c);
      float rad=dot(p-.5,p-.5);
      c=mix(vec3(luma(c)),c,1.045);
      c=(c-.47)*1.069+.466;
      c-=.036*smoothstep(vec3(.82),vec3(1.06),c);
      c*=1.-.245*rad*rad;
      c+=flash*vec3(.015,.072,.12)*rad;
      c+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)*.015;
      gl_FragColor=vec4(c,1.);
    }`)
  const sun = new Vector3()
  const centre = new Vector3()
  function shockwave(speed) {
    const ripple=params.ripple.value, hit=uniforms.dyeHit.value, palm=uniforms.palmWave.value
    ripple.w=0
    if (!speed) return
    const shot=hit.w>=0 && hit.w<.29
    if (!shot && (palm.w<0 || palm.w>11)) return
    const source=shot ? hit : palm
    const phase=shot ? source.w/.29 : source.w/11
    centre.copy(source).applyMatrix4(view.matrixWorldInverse)
    const depth=-centre.z
    if (depth<2) return
    centre.applyMatrix4(view.projectionMatrix)
    const radius=(shot ? 4.9 : 11)*phase*view.projectionMatrix.elements[5]*.5/depth
    ripple.set(.5+.5*centre.x,.5+.5*centre.y,radius,(1-phase)*(shot ? 1 : .87))
  }
  function resize(w,h) {
    target.setSize(w,h)
    mirror.resize(w,h)
    light.setSize(Math.ceil(w/4),Math.ceil(h/4))
    params.px.value.set(1/w,1/h)
  }
  function drawWorld(scene) {
    mirror.render(scene)
    renderer.setRenderTarget(target)
    renderer.render(scene,view)
  }

  async function prepare(scene) {
    // The canvas uses sRGB, both scene passes use linear render targets.
    // Compiling against the canvas leaves every scene program cold.
    renderer.setRenderTarget(target)
    const world=renderer.compileAsync(scene,view)
    const glow=renderer.compileAsync(gather,lens,scene)
    renderer.setRenderTarget(null)
    await Promise.all([world,glow,renderer.compileAsync(finish,lens,scene)])

    // Linking alone doesn't create vertex arrays or the driver's pipelines.
    // Submit one triangle per mesh, including hidden effects and mirror LODs.
    const hidden=[], culled=[], empty=[], ranges=new Map()
    scene.traverse(part=>{
      if (!part.visible) {
        hidden.push(part)
        part.visible=true
      }
      if (!part.isMesh) return
      if (part.frustumCulled) {
        culled.push(part)
        part.frustumCulled=false
      }
      if (part.isInstancedMesh && !part.count) {
        empty.push(part)
        part.count=1
      }
      const g=part.geometry
      if (!ranges.has(g)) {
        ranges.set(g,g.drawRange)
        g.drawRange={start:0,count:3}
      }
    })
    drawWorld(scene)
    renderer.setRenderTarget(null)
    for (const part of hidden) part.visible=false
    for (const part of culled) part.frustumCulled=true
    for (const part of empty) part.count=0
    for (const [geometry,range] of ranges) geometry.drawRange=range
  }

  function render(scene,speed,bank) {
    drawWorld(scene)
    params.rush.value.set(speed,bank)
    shockwave(speed)
    const runner=params.runner.value.copy(uniforms.feet.value)
    runner.y+=uniforms.air.value+1
    runner.applyMatrix4(view.matrixWorldInverse)
    const depth=-runner.z
    runner.applyMatrix4(view.projectionMatrix)
    runner.set(.5+.5*runner.x,.5+.5*runner.y,depth)
    params.toWorld.value.copy(view.matrixWorld).setPosition(0,0,0).multiply(view.projectionMatrixInverse)
    sun.set(-.38,.32,-1).add(view.position).project(view)
    params.lamp.value.set(.5+.5*sun.x,.5+.5*sun.y).clampScalar(.03,.98)
    renderer.setRenderTarget(light)
    renderer.render(gather,lens)
    renderer.setRenderTarget(null)
    renderer.render(finish,lens)
  }
  return {resize,prepare,render}
}
