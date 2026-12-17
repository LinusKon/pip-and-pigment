import {
  DataTexture, DepthTexture, DoubleSide, LessEqualCompare, LinearFilter, LinearMipmapLinearFilter, Matrix4,
  OrthographicCamera, RedFormat, RepeatWrapping, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget,
} from 'three'
import { randomStream } from './forms.js'
import { cycle } from './route.js'
import { PaintTrail, pressureUniforms } from './pressure.js'
import { flowFields, flowUniforms, wind } from './flow.js'

const shared = `
  uniform float clock, canopy, shelter, pace, air, surge, meter, lap;
  uniform vec3 feet;
  uniform vec4 flare;
  ${flowFields}
  varying vec3 P, objectP, N, ink;
  varying vec2 st;
`

// Pigments are specified directly in display RGB. Long dry strokes belong to
// the object, broad reflected colours and moving glints to the light field.
const pigments = `
  uniform sampler2D tooth, reflectionMap, causticMap;
  // Project the same light lattice through the canopy onto every receiver.
  // Integer repeats per lap avoid a jump when world Z is rebased.
  vec3 paintLight(vec3 pos,vec3 normalDir) {
    if (skylight.w<=0.) return vec3(0.);
    float power=skylight.w*(1.-smoothstep(7.,33.,abs(pos.z-feet.z)));
    vec2 q=vec2(pos.x+.57*pos.y,pos.z+.38*pos.y);
    vec2 drift=clock*vec2(.068,-.097);
    float a=texture2D(causticMap,q*vec2(.103,213./${cycle.toFixed(1)})+drift).r;
    float b=texture2D(causticMap,q.yx*vec2(.14375,.146)-drift.yx*.72).r;
    float lace=a*(.34+b)+b*.27;
    float up=clamp(.48+.5*normalDir.y-.23*normalDir.x,0.,1.);
    return power*(.32+.68*up)*((vec3(.07)+.28*skylight.rgb)*lace+skylight.rgb*.086);
  }
  uniform highp sampler2DShadow silhouette, atlas;
  uniform mat4 sunView, atlasView, reflectionView;
  uniform vec2 atlasTexel;
  // Each bilinear comparison blends four *visibility* samples, never depths.
  float exposure4(highp sampler2DShadow depths,vec3 tex,vec2 d,float bias) {
    tex.z-=bias;
    vec3 a=vec3(d*vec2(.43,1.),0.), b=vec3(d*vec2(1.,-.43),0.);
    return .25*(texture(depths,tex+a)+texture(depths,tex-a)+texture(depths,tex+b)+texture(depths,tex-b));
  }
  float sunlight(vec3 pos) {
    vec3 tex = (sunView*vec4(pos,1.)).xyz*.5+.5;
    if (any(greaterThan(abs(tex-.5),vec3(.492)))) return 1.;
    float softness=.82+1.65*air+.76*smoothstep(.37,1.5,length(pos.xz-feet.xz));
    return exposure4(silhouette,tex,vec2(softness/384.),.00185);
  }
  float worldShadow(vec3 pos,vec3 normalDir) {
    pos.z = 10.-mod(10.-pos.z,${cycle.toFixed(1)});
    vec3 tex = (atlasView*vec4(pos+normalDir*.065,1.)).xyz*.5+.5;
    if (any(greaterThan(abs(tex-.5),vec3(.492)))) return 1.;
    return exposure4(atlas,tex,atlasTexel*.89,.00013);
  }
  float grain(vec2 p) { return texture2D(tooth,p*(1./256.)).r; }
  float wash(vec2 p) {
    return grain(p)*.6+grain(p*2.37+14.)*.28+grain(p*5.8)*.12;
  }
  float brush(vec2 p) {
    p.y += .038*grain(p*vec2(.7,1.2));
    return .42*grain(p*vec2(1.3,24.))+.34*grain(p*vec2(4.,75.))+.24*grain(p*vec2(.34,6.))-.5;
  }
  float line(float x,float radius) {
    float aa=max(.0001,fwidth(x)*.65);
    return 1.-smoothstep(radius-aa,radius+aa,abs(x));
  }
  float band(float x,float a,float b) {
    float aa=max(.0001,fwidth(x)*.65);
    return smoothstep(a-aa,a+aa,x)-smoothstep(b-aa,b+aa,x);
  }
  float vein(float x,float width,float aa) {
    return (1.-smoothstep(max(0.,width-aa),width+aa,abs(x)))*min(1.,width/aa);
  }
  // Perturb a world normal by a height in metres, without a UV tangent mesh.
  // The same ridges that break up the pigment now bend the light.
  vec3 relief(vec3 pos,vec3 normalDir,float height) {
    vec3 dx=dFdx(pos), dy=dFdy(pos);
    vec3 u=cross(dy,normalDir), v=cross(normalDir,dx);
    float area=dot(dx,u);
    vec3 slope=(dFdx(height)*u+dFdy(height)*v)*(sign(area)/max(.00000012,abs(area)));
    return normalize(normalDir-slope*inversesqrt(1.+dot(slope,slope)*2.2));
  }
  float fresnel(vec3 eye,vec3 normalDir) {
    float a=1.-clamp(dot(eye,normalDir),0.,1.);
    return a*a*a*a*a;
  }
  // Narrow reflection of the sun on top of the broader rough pigment lobe.
  float varnish(vec3 eye,vec3 normalDir,vec3 light,float roughness) {
    float nh=clamp(dot(normalDir,normalize(eye+light)),0.,1.);
    float m=roughness*roughness;
    float d=m/(1.-nh*nh*(1.-m));
    return d*d*(.37+.63*max(0.,dot(normalDir,light)));
  }
  // Ragged chips of gold: broad flakes and individual hairs catch different lights.
  vec3 leafGold(vec2 q,float spec) {
    float broken=grain(q*vec2(6.,16.))*.51+grain(q*vec2(11.,3.))*.34+grain(q*33.)*.15;
    float polish=.27*sin(q.x*.59)+.19*sin(q.x*1.21+q.y*.12);
    float g=broken+polish+spec*.39;
    vec3 glint=mix(vec3(.46,.207,.09),vec3(1.,.741,.283),smoothstep(.02,.7,g));
    return glint+vec3(.27,.329,.62)*smoothstep(.71,1.05,g);
  }
  // The first coordinate follows a stroke, the second crosses its layers.
  // Two currents shear past each other; the displacement stays bounded in time.
  vec2 stream(vec2 p,float width) {
    float a=.36*p.x-.94*clock+.33*p.y;
    float b=.61*p.x-1.97*clock-.47*p.y+.74*sin(a);
    float drift=.68*sin(a)+.31*sin(b)+.15*sin(1.38*p.x-3.31*clock+.97*sin(b));
    return p+vec2(-2.45*clock+.86*sin(.91*p.y-.64*clock)+.64*drift,width*drift);
  }
  vec3 rock(vec2 p,float scale) {
    p=stream(p,.61);
    float fibre=brush(p*vec2(.23,.62));
    float swale=wash(p*vec2(.24,.38));
    float ripple=.137*sin(p.x*.38+p.y*.12)+.21*(swale-.5)+.083*fibre;
    float t=(p.y+ripple)*scale;
    float i=floor(t), f=fract(t), aa=max(.00001,fwidth(t)*.57);
    float shade=grain(vec2(i*4.3,p.x*.12));
    float oil=grain(p*vec2(.21,8.7));
    float light=.37+.27*sin(t*5.1)+.34*swale;
    vec3 result=mix(vec3(.067,.052,.186),vec3(.106,.306,.56),light);
    result*=.77+.24*shade+.34*fibre+.24*oil;
    result+=vec3(.036,.047,.105)*vein(f-.25,.194,aa);
    result+=vec3(.102,.115,.142)*vein(f-.379,.031,aa);
    result*=.66+.33*smoothstep(.0,.065,f);
    float seamLight=smoothstep(.12,.5,shade);
    float rush=.5+.5*sin(.46*p.x+i*3.41+.78*sin(.62*p.x-.71*clock));
    float turquoise=vein(f-.579,.029+.062*rush,aa);
    result=mix(result,mix(vec3(.03,.255,.4),vec3(.22,.88,.85),shade+fibre),turquoise*seamLight);
    result+=vec3(.22,.33,.31)*vein(f-.607-.062*rush,.01,aa)*seamLight;
    result+=vec3(.025,.235,.19)*turquoise*rush;
    float currant=vein(f-.766,.021+.032*swale+.033*(1.-rush),aa);
    vec3 berry=mix(vec3(.323,.029,.238),vec3(.98,.112,.373),shade+.4*fibre);
    result=mix(result,berry,currant*(1.-.2*oil));
    result+=vec3(.37,.16,.14)*vein(f-.815,.011,aa)*seamLight;
    result+=vec3(.28,.071,.106)*currant*(1.-rush);
    float metal=vein(f-.85,.011+.011*grain(vec2(i,p.x*.15)),aa);
    result=mix(result,leafGold(p,.15),metal*smoothstep(.19,.68,oil+shade*.5));
    result+=vec3(.066,.078,.147)*vein(f-.902,.0034,aa);
    result+=vec3(.104,.119,.175)*pow(1.-f,9.);
    return result+.044*fibre;
  }
  // Soft overlaps put the next skyline behind the current foreground.
  vec3 journeySky(vec3 base) {
    vec3 h=mix(base,vec3(.995,.606,.716),smoothstep(482.,540.,meter));
    h=mix(h,vec3(.992,.516,.221),smoothstep(638.,698.,meter));
    h=mix(h,vec3(.194,.126,.432),smoothstep(798.,863.,meter));
    h=mix(h,vec3(.072,.672,.715),smoothstep(961.,1026.,meter));
    h=mix(h,vec3(.769,.754,.978),smoothstep(1125.,1196.,meter));
    h=mix(h,vec3(.077,.679,.803),smoothstep(1294.,1360.,meter));
    h=mix(h,vec3(1.,.47,.267),smoothstep(1472.,1533.,meter));
    h=mix(h,vec3(.76,.267,.51),smoothstep(1650.,1714.,meter));
    h=mix(h,vec3(.315,.144,.56),smoothstep(1828.,1890.,meter));
    return mix(h,base,smoothstep(2006.,2070.,meter));
  }
  vec3 hazeColor() {
    float altitude=smoothstep(161.,229.,meter)*(1.-smoothstep(352.,406.,meter));
    vec3 base=mix(vec3(.693,.749,.929),vec3(1.,.724,.576),altitude);
    base=mix(base,vec3(1.,.663,.64),smoothstep(396.,445.,meter)*(1.-smoothstep(466.,509.,meter)));
    return journeySky(mix(base,vec3(1.,.565,.437),canopy));
  }
  vec3 mist(vec3 color,float distanceToEye) {
    float z=max(0.,distanceToEye-8.);
    // Separate middle shelves from the skyline. The first few metres stay
    // optically clear; low banks pick up more scattered light than summits.
    float low=1.-smoothstep(-6.,9.,P.y-feet.y);
    float ambient=mix(.0076+.0019*low,.017,canopy);
    float falloff=1.-exp(-pow(z*ambient,1.46));
    float farFade=smoothstep(118.,175.,distanceToEye);
    vec3 haze=hazeColor();
    float depth=1.-smoothstep(-32.,-4.,P.y);
    vec3 under=mix(color,vec3(.535,.647,.87),depth*.78);
    float scatter=smoothstep(12.,57.,distanceToEye)*(1.-farFade);
    haze+=vec3(.064,.084,.126)*scatter*(.43+.57*low);
    return mix(under,haze,mix(falloff,1.,farFade));
  }
`

// Refract a regular sheet of rays once, at startup. Folds concentrate rays
// into bright filaments. Bilinear deposition and mip filtering keep the fine
// lattice stable on the move, without tracing rays per screen pixel.
function lightLattice() {
  const size=256, density=new Float32Array(size*size)
  const step=2*Math.PI/(size*2)
  for (let j=0;j<size*2;j++) {
    const v=j*step
    for (let i=0;i<size*2;i++) {
      const u=i*step
      const a=Math.sin(3*u+2*v), b=Math.sin(2*u-4*v)
      const c=Math.cos(5*u-v+1.3), d=Math.sin(u+6*v+.5)
      const x=i*.5+9*a+4*b+6*c+d, y=j*.5+6*a-8*b-1.2*c+6*d
      const ix=Math.floor(x), iy=Math.floor(y), fx=x-ix, fy=y-iy
      const row=(iy&255)*size, next=((iy+1)&255)*size
      const left=ix&255, right=(ix+1)&255
      density[row+left]+=(1-fx)*(1-fy)
      density[row+right]+=fx*(1-fy)
      density[next+left]+=(1-fx)*fy
      density[next+right]+=fx*fy
    }
  }
  const data=new Uint8Array(density.length)
  for (let i=0;i<data.length;i++) data[i]=Math.min(255,Math.max(0,density[i]-3)*14)
  return tiled(data)
}

function tiled(data) {
  const map=new DataTexture(data,256,256,RedFormat)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function depthPass(w,h) {
  const map=new DepthTexture(w,h)
  map.compareFunction=LessEqualCompare
  map.minFilter=map.magFilter=LinearFilter
  return new WebGLRenderTarget(w,h,{depthTexture:map})
}

export function paints(renderer) {
  const rand = randomStream(702)
  const cells = new Uint8Array(256*256)
  for (let i=0;i<cells.length;i++) cells[i]=rand()*256
  const noise=tiled(cells)

  // One long orthographic map of the static world, an independent close-up for
  // feet and gills. A moving camera never invalidates either light projection.
  const coarse = matchMedia('(pointer:coarse)').matches
  const res = Math.min(renderer.capabilities.maxTextureSize,coarse ? 4096 : 8192)
  const atlasWidth = coarse ? 640 : 1024
  const atlas = depthPass(atlasWidth,res), shadow = depthPass(384,384)
  const sun = new OrthographicCamera(-2.8,2.8,2.8,-2.8,.1,15)
  const span=cycle*.5+33
  const daylight = new OrthographicCamera(-66,66,span,-span,.1,2*span)
  const lightDirection = new Vector3(-.58,.84,-.48).normalize()
  const target = new Vector3(0,4,-cycle*.5)
  daylight.position.copy(target).addScaledVector(lightDirection,span)
  daylight.up.set(0,0,-1)
  daylight.lookAt(target)
  daylight.updateMatrixWorld()
  sun.layers.set(1)
  daylight.layers.set(2)
  const depth = new ShaderMaterial({colorWrite:false,side:DoubleSide})
  const trail = new PaintTrail()
  const uniforms = {
    ...flowUniforms(), causticMap:{value:lightLattice()},
    impression:{value:trail.centres}, footprint:{value:trail.axes},
    wakeMap:{value:trail.wake.texture}, wakeCorner:{value:trail.wake.corner},
    tooth: {value:noise}, feet: {value:new Vector3()},
    flare:{value:new Vector4(0,0,0,0)},
    silhouette: {value:shadow.depthTexture}, sunView: {value:new Matrix4()},
    atlas: {value:atlas.depthTexture}, atlasTexel: {value:new Vector2(1/atlasWidth,1/res)},
    atlasView: {value:new Matrix4().multiplyMatrices(daylight.projectionMatrix,daylight.matrixWorldInverse)},
    clock:{value:0}, canopy:{value:0}, shelter:{value:0}, pace:{value:0}, meter:{value:0},
    lap:{value:0}, air:{value:0}, surge:{value:0},
  }
  function paint(fragment,{move='',translucent=false,fog=true}={}) {
    return new ShaderMaterial({
      uniforms,side:DoubleSide,transparent:translucent,depthWrite:!translucent,forceSinglePass:true,
      vertexShader:shared+pressureUniforms+wind+`
        attribute vec3 pigment;
        void main() {
          ink=pigment;
          st=uv;
          objectP=position;
          P=(modelMatrix*vec4(position,1.)).xyz;
          N=(vec4(normalMatrix*normal,0.)*viewMatrix).xyz;
          ${move}
          gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        }
      `,
      fragmentShader:shared+pressureUniforms+pigments+`
        void main() {
          vec3 V=cameraPosition-P;
          float dist=length(V);
          V/=dist;
          vec3 n=normalize(N);
          if (dot(n,V)<0.) n=-n;
          vec3 sun=normalize(vec3(-.58,.84,-.48));
          vec3 col;
          float opacity=1.;
          ${fragment}
          ${fog ? 'col=mist(col,dist);' : ''}
          // Compress the brightest reflections before writing the display-RGB
          // target. This keeps the colour in the shoulder instead of clipping it.
          vec3 shoulderExcess=max(vec3(0.),col-.84);
          col-=shoulderExcess*shoulderExcess/(shoulderExcess+.19);
          gl_FragColor=vec4(col,opacity);
        }
      `,
    })
  }
  function bake(scene) {
    scene.overrideMaterial=depth
    renderer.setRenderTarget(atlas)
    renderer.render(scene,daylight)
    renderer.setRenderTarget(null)
    scene.overrideMaterial=null
  }
  function shadows(scene) {
    const {x,y,z}=uniforms.feet.value
    target.set(x,y+1+uniforms.air.value*.5,z)
    sun.position.copy(target).addScaledVector(lightDirection,7.3)
    sun.lookAt(target)
    sun.updateMatrixWorld()
    uniforms.sunView.value.multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse)
    scene.overrideMaterial=depth
    renderer.setRenderTarget(shadow)
    renderer.render(scene,sun)
    renderer.setRenderTarget(null)
    scene.overrideMaterial=null
  }
  return {uniforms,paint,bake,shadows,trail}
}
