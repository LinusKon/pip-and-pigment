import {
  BufferGeometry, LinearMipmapLinearFilter, Matrix4, Mesh, PerspectiveCamera, Plane,
  Vector3, Vector4, WebGLRenderTarget,
} from 'three'
import { Forms } from './forms.js'
import { surfaceNormal } from './route.js'

// The wet coat and contact decals are receivers only. Rendering them into
// their own reflection would also create a texture feedback loop in WebGL.
export const receiverLayer = 3
const reflectedLayer = 4

// A curved backdrop is a few pixels wide in the clear coat. Reuse its vertex
// buffers and shade the same pigment, but skip fine brush hairs and decimate
// the grids. Closed sweeps retain their seam and each grid retains both ends.
export class ReflectedForms extends Forms {
  simplified=[]

  grid(cols,rows,put,close=false) {
    const offset=this.positions.length/3
    super.grid(cols,rows,put,close)
    if (cols<7 || rows<6) return
    const stride=close ? cols : cols+1
    const dx=cols<16 ? 2 : 3
    for (let j=0;j<rows;j+=3) {
      const a=offset+j*stride, b=offset+Math.min(rows,j+3)*stride
      for (let i=0;i<cols;i+=dx) {
        const end=Math.min(cols,i+dx), k=close && end===cols ? 0 : end
        this.simplified.push(a+i,a+k,b+i,a+k,b+k,b+i)
      }
    }
  }

  mesh(material) {
    const main=super.mesh(material)
    main.layers.set(receiverLayer)
    if (this.simplified.length) {
      const geometry=new BufferGeometry()
      geometry.attributes=main.geometry.attributes
      geometry.setIndex(this.simplified)
      const reflection=new Mesh(geometry,material)
      reflection.layers.set(reflectedLayer)
      reflection.userData.noShadow=true
      main.add(reflection)
    }
    return main
  }
}

export function reflectedScene(renderer,view,uniforms) {
  const image=new WebGLRenderTarget(1,1,{generateMipmaps:true,minFilter:LinearMipmapLinearFilter})
  const mirror=new PerspectiveCamera(), plane=new Plane(), matrix=new Matrix4()
  const clip=new Vector4(), corner=new Vector4(), far=new Vector3()
  view.layers.enable(receiverLayer)
  mirror.layers.enable(reflectedLayer)
  uniforms.reflectionMap={value:image.texture}
  uniforms.reflectionView={value:matrix}

  function resize(w,h) {
    // Rough paint needs the shapes and movement, not a second full-size frame.
    const scale=Math.min(.39,Math.sqrt(175000/(w*h)))
    image.setSize(Math.ceil(w*scale),Math.ceil(h*scale))
  }

  function render(scene) {
    const feet=uniforms.feet.value, s=uniforms.meter.value
    const normal=surfaceNormal(s,feet.x,plane.normal)
    plane.constant=-normal.dot(feet)
    mirror.position.copy(view.position).addScaledVector(normal,-2*plane.distanceToPoint(view.position))
    mirror.up.set(0,1,0).applyQuaternion(view.quaternion).reflect(normal)
    far.set(0,0,-1).applyQuaternion(view.quaternion).reflect(normal).add(mirror.position)
    mirror.lookAt(far)
    mirror.updateMatrixWorld()
    mirror.fov=view.fov+9
    mirror.aspect=view.aspect
    mirror.far=view.far
    mirror.updateProjectionMatrix()

    // Oblique near plane: look out through the paint, not through the
    // underside of the track or a cloud bank below it. Leave room for dents.
    plane.constant+=.13
    plane.applyMatrix4(mirror.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    const p=mirror.projectionMatrix.elements
    corner.set(Math.sign(clip.x)/p[0],Math.sign(clip.y)/p[5],-1,(1+p[10])/p[14])
    clip.multiplyScalar(2/clip.dot(corner))
    p[2]=clip.x
    p[6]=clip.y
    p[10]=clip.z+1
    p[14]=clip.w
    matrix.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
    renderer.setRenderTarget(image)
    renderer.render(scene,mirror)
  }
  return {resize,render}
}
