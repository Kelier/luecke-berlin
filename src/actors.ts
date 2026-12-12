import * as T from "three"
import { smooth, Trip } from "./model"
type Point = [number, number, number]
type Ring = [number, number, number, number?, number?]
type Shade = T.ShaderMaterial
/** 基于面法线着色，以头顶冷光、车厢散射和手机补光分离景物层次。 */
function material(hex: number, dim: { value: number }, mobile: { value: T.Vector3 }, emit = 0) {
  const tint = new T.Color(hex).convertLinearToSRGB()
  return new T.ShaderMaterial({
    uniforms: { base: { value: tint }, dim, mobile, emit: { value: emit } },
    side: T.DoubleSide,
    vertexShader: `
    varying vec3 pos;
    void main(){vec4 p=modelMatrix*vec4(position,1.);pos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `
    varying vec3 pos;
    uniform vec3 base,mobile;
    uniform float dim,emit;
    void main(){
     vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
     vec3 l=normalize(vec3(-.4-pos.x*.68,1.1,.59));
     float diffuse=max(0.,dot(n,l));
     float rim=pow(1.-abs(n.z),3.)*max(n.y+.27,0.);
     vec3 delta=mobile-pos;
     float phone=max(0.,dot(normalize(delta),n))/(1.+dot(delta,delta)*30.);
     float shade=.51+.33*diffuse+.17*max(n.y,0.);
     vec3 c=base*(shade+.54*phone)*vec3(.95,.985,1.055);
     c+=vec3(.04,.076,.148)*rim+vec3(.011,.021,.066);
     c*=.75+.32*smoothstep(-.42,.24,pos.y);
     gl_FragColor=vec4(mix(c*dim,base,emit),1.);
    }`,
  })
}
/** 从多边形截面构建封闭体块，前额和下颌使用不同截面。 */
function loft(group: T.Object3D, mat: Shade, rings: Ring[], sides = 10) {
  const vertices: number[] = [],
    faces: number[] = []
  for (const [i, [y, xr, zr, z = 0, x = 0]] of rings.entries()) {
    for (let j = 0; j < sides; j++) {
      const a = ((j + 0.5) * Math.PI * 2) / sides
      vertices.push(x + xr * Math.sin(a), y, z + zr * Math.cos(a))
      const k = i * sides + j,
        next = i * sides + ((j + 1) % sides)
      if (i) faces.push(k, next, k - sides, next, next - sides, k - sides)
    }
  }
  const top = (rings.length - 1) * sides
  for (let j = 1; j < sides - 1; j++) faces.push(0, j, j + 1, top, top + j + 1, top + j)
  const geo = new T.BufferGeometry()
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3))
  geo.setIndex(faces)
  const mesh = new T.Mesh(geo, mat)
  group.add(mesh)
  return mesh
}
/** 创建领片、鼻梁和细节切面。 */
function facet(group: T.Object3D, mat: Shade, ...p: Point[]) {
  const g = new T.BufferGeometry().setFromPoints(p.map((v) => new T.Vector3(...v)))
  const f: number[] = []
  for (let i = 2; i < p.length; i++) f.push(0, i - 1, i)
  g.setIndex(f)
  group.add(new T.Mesh(g, mat))
}
/** 在两关节间生成有锥度的肢体。 */
function limb(group: T.Object3D, mat: Shade, a: Point, b: Point, r1: number, r2: number) {
  const dir = new T.Vector3(...b).sub(new T.Vector3(...a))
  const shape = new T.Mesh(new T.CylinderGeometry(r2, r1, dir.length(), 8), mat)
  shape.position.set(...a).addScaledVector(dir, 0.5)
  shape.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
  group.add(shape)
  return shape
}
/** 低面数椭球体。 */
function oval(group: T.Object3D, mat: Shade, at: Point, x: number, y: number, z: number) {
  const mesh = new T.Mesh(new T.SphereGeometry(1, 9, 7), mat)
  mesh.position.set(...at)
  mesh.scale.set(x, y, z)
  group.add(mesh)
  return mesh
}
/** 组装乘客的头、颈、衣领、视线和持物动作。 */
export function createActor(id: number, foreground = false) {
  const body = new T.Group(),
    chest = new T.Group(),
    head = new T.Group(),
    wrist = new T.Group()
  body.add(chest)
  chest.add(head, wrist)
  const dim = { value: 1 },
    phoneLight = { value: new T.Vector3(9, 9, 9) }
  /** 共享同一位乘客的受光状态。 */
  function paint(color: number, glow = 0) {
    return material(color, dim, phoneLight, glow)
  }
  const skin = paint([0xd6cede, 0xddd3d4, 0xcfc7ce, 0xbaabb8, 0xe3d6dc, 0xe1d4da][id])
  const hair = paint([0x455474, 0x293858, 0x283957, 0x142344, 0x8d9bb2, 0x172542][id])
  const coat = paint([0x233455, 0x73859e, 0x293c5d, 0x354862, 0x1d3055, 0x435471][id])
  const lapel = paint([0x354868, 0x8194b4, 0x42567b, 0x42567b, 0x354665, 0x586e8d][id])
  const dark = paint(0x162747),
    tie = paint(0x193462),
    shirt = paint(0xd8e1f6),
    lips = paint(0x6a6680)
  const phone = (id === 2 || id === 5) && !foreground
  const raised = id === 3 && !foreground
  // 面颊、眉棱、眼窝与额头独立成面，鼻梁底部形成窄暗面。
  loft(head, skin, [
    [0, 0.038, 0.041, 0.041],
    [0.034, 0.071, 0.065, 0.026],
    [0.117, 0.105, 0.107, -0.003],
    [0.198, 0.119, 0.119, -0.01],
    [0.224, 0.122, 0.124, -0.009],
    [0.293, 0.116, 0.123, -0.011],
    [0.346, 0.086, 0.083, -0.02],
    [0.365, 0.02, 0.026, -0.02],
  ])
  facet(
    head,
    skin,
    [-0.009, 0.221, 0.111],
    [-0.017, 0.107, 0.15],
    [0.009, 0.105, 0.149],
    [0.009, 0.221, 0.111],
  )
  facet(head, skin, [0.009, 0.221, 0.111], [0.009, 0.105, 0.149], [0.016, 0.107, 0.092])
  facet(head, skin, [-0.009, 0.221, 0.111], [-0.017, 0.107, 0.15], [-0.018, 0.107, 0.093])
  facet(
    head,
    lips,
    [-0.017, 0.107, 0.15],
    [0.009, 0.105, 0.149],
    [0.016, 0.107, 0.092],
    [-0.018, 0.107, 0.093],
  )
  const eyes = [-1, 1].map((s) => {
    oval(head, skin, [s * 0.111, 0.153, -0.006], 0.017, 0.034, 0.017)
    return oval(head, dark, [s * 0.046, 0.194, 0.102], 0.0066, 0.0072, 0.0048)
  })
  const mouth = oval(head, lips, [0, 0.057, 0.093], 0.015, 0.0029, 0.003)
  // 发型保持大块明暗，避免面部细节抢走目光。
  if (id !== 2)
    loft(head, hair, [
      [0.134, 0.098, 0.072, -0.068],
      [0.249, 0.126, 0.104, -0.042],
      [0.287, 0.13, 0.148, -0.011],
      [0.361, 0.098, 0.115, -0.024, -0.012],
      [0.379, 0.055, 0.055, -0.017, -0.021],
    ])
  if (id !== 2)
    for (const side of [-1, 1]) {
      facet(
        head,
        hair,
        [side * 0.124, 0.31, 0.055],
        [side * 0.123, 0.184, 0.019],
        [side * 0.113, 0.171, 0.045],
        [side * 0.092, 0.299, 0.103],
      )
    }
  if (id === 1 || id === 4 || id === 5) {
    if (id === 1) {
      oval(head, hair, [-0.024, 0.337, -0.124], 0.088, 0.088, 0.082)
      const band = paint(0xb0bed3)
      for (const s of [-1, 1]) {
        limb(head, band, [s * 0.119, 0.164, 0], [s * 0.146, 0.164, 0], 0.057, 0.054)
        limb(head, band, [s * 0.135, 0.178, 0], [s * 0.124, 0.315, -0.005], 0.011, 0.012)
        limb(head, band, [s * 0.124, 0.315, -0.005], [s * 0.044, 0.384, -0.008], 0.012, 0.009)
      }
    } else {
      loft(head, hair, [
        [0.087, 0.157, 0.104, -0.058],
        [0.252, 0.142, 0.116, -0.045],
        [0.306, 0.121, 0.096, -0.034],
      ])
    }
  } else {
  }
  if (id === 2) {
    const hat = paint(0x8399b7)
    loft(head, hat, [
      [0.247, 0.132, 0.144, -0.008],
      [0.281, 0.138, 0.152, -0.008],
      [0.291, 0.135, 0.148, -0.008],
      [0.36, 0.114, 0.125, -0.023],
      [0.399, 0.055, 0.077, -0.048],
    ])
  }
  head.scale.x = [0.94, 0.94, 1, 0.96, 1.05, 0.92][id]
  const neck = limb(chest, skin, [0, -0.173, 0], [0, 0.103, 0.018], 0.065, 0.047)
  loft(
    chest,
    coat,
    [
      [-1.1, 0.185, 0.128],
      [-0.55, 0.197, 0.117],
      [-0.221, 0.261, 0.137],
      [-0.15, 0.233, 0.119],
      [-0.078, 0.067, 0.062],
    ],
    8,
  )
  // 白领和领带的折面延续参考图的三角构图。
  if (id === 0 || id === 3 || id === 5) {
    facet(chest, shirt, [-0.092, -0.135, 0.127], [0.092, -0.135, 0.127], [0, -0.55, 0.149])
    for (const s of [-1, 1]) {
      facet(
        chest,
        shirt,
        [s * 0.057, -0.058, 0.103],
        [s * 0.104, -0.135, 0.145],
        [s * 0.07, -0.222, 0.153],
        [0, -0.17, 0.157],
      )
      facet(
        chest,
        lapel,
        [s * 0.081, -0.091, 0.104],
        [s * 0.175, -0.176, 0.125],
        [s * 0.118, -0.212, 0.146],
        [s * 0.157, -0.24, 0.136],
        [0, -0.56, 0.151],
      )
    }
    loft(
      chest,
      tie,
      [
        [-0.564, 0.028, 0.012, 0.152],
        [-0.217, 0.012, 0.009, 0.148],
        [-0.19, 0.028, 0.013, 0.162],
        [-0.169, 0.03, 0.015, 0.161],
      ],
      6,
    )
  } else {
    const scarf = paint(id === 4 ? 0x8393a7 : 0x2d4261)
    loft(
      chest,
      scarf,
      [
        [-0.234, 0.111, 0.125, 0.026],
        [-0.153, 0.143, 0.129, 0.001],
        [-0.067, 0.107, 0.102],
        [-0.047, 0.096, 0.094],
      ],
      9,
    )
    facet(
      chest,
      lapel,
      [-0.199, -0.169, 0.117],
      [-0.108, -0.101, 0.104],
      [0.029, -0.238, 0.166],
      [0.067, -0.538, 0.148],
    )
    facet(
      chest,
      lapel,
      [0.201, -0.169, 0.117],
      [0.107, -0.101, 0.108],
      [0.037, -0.236, 0.156],
      [0.037, -0.35, 0.147],
    )
  }
  for (const s of [-1, 1]) {
    const top: Point = [s * 0.199, -0.193, 0]
    if (raised && s === -1) {
      limb(chest, coat, top, [-0.321, 0.077, -0.092], 0.079, 0.058)
      limb(chest, coat, [-0.321, 0.06, -0.092], [-0.237, 0.395, -0.097], 0.06, 0.046)
      limb(chest, shirt, [-0.237, 0.395, -0.097], [-0.231, 0.419, -0.097], 0.045, 0.042)
      limb(chest, skin, [-0.231, 0.413, -0.097], [-0.224, 2.6, -0.097], 0.038, 0.032)
    } else if (phone && s === 1) {
      limb(chest, coat, top, [0.25, -0.497, 0.04], 0.078, 0.058)
      limb(chest, coat, [0.25, -0.49, 0.04], [0.116, -0.247, 0.21], 0.06, 0.045)
    } else limb(chest, coat, top, [s * 0.262, -1.12, 0.022], 0.082, 0.067)
  }
  if (phone) {
    wrist.position.set(0.115, -0.243, 0.217)
    const frame = new T.Mesh(new T.BoxGeometry(0.103, 0.199, 0.016), dark)
    frame.position.y = 0.08
    wrist.add(frame)
    const screen = new T.Mesh(new T.BoxGeometry(0.092, 0.17, 0.017), paint(0xd6edff, 1))
    screen.position.y = 0.08
    wrist.add(screen)
    oval(wrist, skin, [0.036, 0.008, -0.018], 0.039, 0.062, 0.024)
    for (let j = 0; j < 4; j++)
      limb(
        wrist,
        skin,
        [0.055, 0.013 + j * 0.017, 0.009],
        [0.011 + j * 0.005, 0.038 + j * 0.017, 0.017],
        0.009,
        0.005,
      )
  }
  /** 以抬眼、偏头、重心转移三段动作表达让行动机。 */
  function animate(trip: Trip, i: number, t: number, step: number, focus: number, reduce: boolean) {
    const dir = i <= trip.target ? -1 : 1,
      pair = i === trip.target || i === trip.target + 1
    const { tilt, apart } = trip.pose
    const fake =
      trip.day >= 3 && !pair ? smooth((trip.wave - 0.03) / 0.55) * (1 - smooth((trip.wave - 0.81) / 0.46)) : 0
    const lean = pair ? tilt : fake
    const move = apart * (pair ? 1 : 0.55)
    const breath = Math.sin(t * (1.52 + 0.064 * id) + id * 7) * (reduce ? 0.16 : 1)
    const x = (i - (trip.cast.length - 1) / 2) * trip.pitch
    const z = (i % 2 === 0 ? -0.095 : 0.004) - move * (pair ? 0.035 : 0.13)
    const scale = (trip.cast.length === 4 ? 0.85 : 1) * [0.994, 0.93, 0.99, 1.04, 0.96, 0.945][id]
    body.scale.setScalar(scale)
    body.position.set(
      x + dir * ((trip.cast.length === 3 ? 0.18 : 0.155) * move + step * 0.49),
      [0.004, -0.031, -0.008, 0.035, -0.01, -0.027][id] + 0.005 * breath,
      z,
    )
    chest.rotation.set(
      0.014 * breath,
      dir * move * 0.54 + 0.04 * breath,
      -dir * 0.078 * move + 0.016 * breath,
    )
    const interest = trip.observing === id ? smooth(trip.gaze / 0.82) * smooth((3.9 - trip.gaze) / 0.83) : 0
    const turn = [0.22, -0.18, 0.14, -0.14, 0.23, 0.08][id] * (1 - lean) + lean * dir * 0.35
    head.rotation.set(
      (phone ? 0.29 : 0.127) * (1 - lean) - 0.074 * lean + 0.048 * breath,
      turn,
      [-0.1, 0.15, -0.12, 0.07, 0.097, -0.05][id] - 0.157 * dir * lean + 0.022 * breath,
    )
    head.rotation.y = head.rotation.y * (1 - interest) - chest.rotation.y * interest
    head.rotation.x *= 1 - interest
    head.rotation.z *= 1 - 0.85 * interest
    head.position.set(0.017 * breath + dir * lean * 0.036, 0.022 * lean + 0.003 * breath, 0.037)
    neck.rotation.z = head.rotation.z * 0.39
    const blink = Math.exp(-((((t + id * 0.74) % (3.6 + 0.14 * id)) - 1.82) ** 2) / 0.0039)
    eyes.forEach((eye, k) => {
      eye.position.x = (k * 2 - 1) * 0.045 + dir * 0.009 * lean
      eye.scale.y = 0.0071 * (1 - 0.97 * blink + 0.27 * lean)
    })
    mouth.scale.y = 0.0018 + 0.0018 * lean
    dim.value =
      (0.86 + 0.11 * lean - 0.25 * Math.min(1, Math.abs(focus - x))) * (1 - 0.065 * (i % 2 === 0 ? 1 : 0))
    if (trip.observing !== -1)
      dim.value *=
        trip.observing === id
          ? 1 + 0.13 * interest
          : 1 - 0.4 * smooth(trip.gaze / 0.88) * smooth((3.9 - trip.gaze) / 0.83)
    if (phone) {
      wrist.rotation.set(-0.59 - 0.21 * lean, -0.46, -0.23 + 0.056 * breath)
      wrist.position.y = -0.23 + 0.015 * breath - 0.088 * lean
      wrist.getWorldPosition(phoneLight.value)
    }
  }
  return { body, head, animate }
}
