import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Mesh, Uint8BufferAttribute, Vector3 } from 'three'

export const tau = Math.PI * 2
export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

export function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Each batch shares one shader and one transform, even for hundreds of small marks.
// Vertex colours are artist-facing sRGB pigments, not linear lighting coefficients.
export class Forms {
  positions = []
  colors = []
  uv = []
  indices = []

  point(x, y, z, u, v, tint = 0xffffff) {
    this.positions.push(x, y, z)
    this.uv.push(u, v)
    this.colors.push(tint >> 16, (tint >> 8) & 255, tint & 255)
  }

  grid(cols, rows, put, close = false) {
    const offset = this.positions.length / 3
    const count = close ? cols : cols + 1
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i < count; i++) {
        put(i / cols, j / rows, i, j)
        if (j === rows || i === cols) continue
        const a = offset + j * count + i
        const b = i + 1 === count ? a - i : a + 1
        this.indices.push(a, b, a + count, b, b + count, a + count)
      }
    }
  }

  oval([cx, cy, cz], [rx, ry, rz], tint, roll = 0, n = 18) {
    const co = Math.cos(roll), si = Math.sin(roll)
    this.grid(n, Math.ceil(n * 0.65), (u, v) => {
      const lat = (v - 0.5) * Math.PI
      const x = rx * Math.cos(lat) * Math.sin(u * tau)
      const y = ry * Math.sin(lat)
      const z = rz * Math.cos(lat) * Math.cos(u * tau)
      this.point(cx + co * x - si * y, cy + si * x + co * y, cz + z, u, v, tint)
    }, true)
  }

  // Parallel-transported cross sections keep tapering brush strokes from twisting
  // at an inflection point. Controls are [x,y,z,radius]; the profile can be flat.
  stroke(controls, tint, { steps = controls.length * 3, sides = 9, depth = 1, axis = V(0, 0, 1) } = {}) {
    const curve = new CatmullRomCurve3(controls.map(([x,y,z]) => V(x,y,z)))
    const p = V(), tangent = V(), across = V(), normal = axis.clone()
    let r
    this.grid(sides, steps, (u, v, col) => {
      if (col === 0) {
        curve.getPoint(v, p)
        curve.getTangent(v, tangent)
        if (Math.abs(normal.dot(tangent)) > 0.999) normal.set(0, 1, 0)
        across.crossVectors(tangent, normal).normalize()
        normal.crossVectors(across, tangent).normalize()
        const t = v * (controls.length - 1)
        const k = Math.min(Math.floor(t), controls.length - 2)
        r = controls[k][3] + (controls[k + 1][3] - controls[k][3]) * (t - k)
      }
      const a = r * Math.sin(u * tau), b = r * Math.cos(u * tau) * depth
      this.point(p.x + a * across.x + b * normal.x, p.y + a * across.y + b * normal.y,
        p.z + a * across.z + b * normal.z, u, v, typeof tint === 'function' ? tint(v) : tint)
    }, true)
  }

  mesh(material) {
    const geom = new BufferGeometry()
    geom.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geom.setAttribute('pigment', new Uint8BufferAttribute(this.colors, 3, true))
    geom.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geom.setIndex(this.indices)
    geom.computeVertexNormals()
    return new Mesh(geom, material)
  }
}
