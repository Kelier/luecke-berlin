import * as T from "three"
import { Trip, smooth, clamp } from "./model"
import { createActor } from "./actors"
import { FILM } from "./film"
declare const ART: Record<string, string>
/** 制作带橡胶密封边、透明玻璃和划痕的列车滑门。 */
function makeDoor() {
  const canvas = document.createElement("canvas")
  canvas.width = 768
  canvas.height = 1024
  const c = canvas.getContext("2d")!
  const enamel = c.createLinearGradient(0, 0, 0, 1024)
  ;["#121c34", "#526783", "#31486a", "#203257", "#0a183a"].forEach((v, i) => enamel.addColorStop(i / 4, v))
  c.fillStyle = enamel
  c.fillRect(0, 0, 768, 1024)
  for (let i = 0; i < 450; i++) {
    c.fillStyle = i % 2 ? "#130e091a" : "#fbeecc19"
    c.fillRect(Math.random() * 768, Math.random() * 1024, Math.random() * 2, Math.random() ** 5 * 18)
  }
  c.fillStyle = "#11171b"
  c.fillRect(748, 0, 20, 1024)
  c.fillStyle = "#3a3832"
  c.fillRect(749, 0, 3, 1024)
  c.beginPath()
  c.roundRect(64, 59, 612, 740, 70)
  c.lineWidth = 32
  c.strokeStyle = "#11161a"
  c.stroke()
  c.strokeStyle = "#464542"
  c.lineWidth = 4
  c.stroke()
  c.clip()
  c.clearRect(0, 0, 768, 1024)
  const glass = c.createLinearGradient(0, 900, 500, 0)
  ;["#061722c0", "#1126306a", "#32556569", "#1423329a"].forEach((v, i) => glass.addColorStop(i / 3, v))
  c.fillStyle = glass
  c.fillRect(0, 0, 768, 1024)
  c.fillStyle = "#cfe1eb1f"
  c.rotate(0.33)
  c.fillRect(435, -350, 128, 1500)
  return new T.CanvasTexture(canvas)
}
/** 预载本地画面，所有材质都保留手绘色值。 */
async function texture(src: string) {
  const picture = new Image()
  picture.src = src
  await picture.decode()
  const map = new T.Texture(picture)
  map.needsUpdate = true
  return map
}
/** 构造透视场景和离屏渲染通道。 */
export async function createWorld(canvas: HTMLCanvasElement) {
  const engine = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  })
  const [title, station, berlin, car, music, phone] = await Promise.all([
    texture(document.querySelector<HTMLImageElement>("#poster")!.src),
    ...["station", "berlin", "car", "music", "phone"].map((k) => texture(ART[k])),
  ])
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera((2 * Math.atan(0.25) * 180) / Math.PI, 1, 0.02, 20)
  const target = new T.WebGLRenderTarget(1, 1, {
    samples: 2,
    depthBuffer: true,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const plate = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: title, depthWrite: true }),
  )
  plate.position.z = -0.62
  plate.renderOrder = -1
  scene.add(plate)
  const passengers = Array.from({ length: 6 }, (_, i) => createActor(i))
  passengers.forEach((p) => scene.add(p.body))
  const nearScene = new T.Scene()
  const nearTarget = new T.WebGLRenderTarget(1, 1)
  const close = [0, 3].map((id) => {
    const person = createActor(id, true)
    nearScene.add(person.body)
    person.body.rotation.y = Math.PI
    person.body.scale.setScalar(1.28)
    return person
  })
  const paint = makeDoor()
  const doors = [-1, 1].map((side) => {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(0.84, 1.1),
      new T.MeshBasicMaterial({ map: paint, transparent: true, side: T.DoubleSide, depthWrite: false }),
    )
    mesh.scale.x = -side
    mesh.renderOrder = 6
    scene.add(mesh)
    return mesh
  })
  const out = new T.Scene(),
    quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const u = {
    nearTex: { value: nearTarget.texture },
    depthTex: { value: target.depthTexture },
    focusZ: { value: 1.88 },
    frame: { value: target.texture },
    time: { value: 0 },
    rain: { value: 0 },
    lights: { value: 1 },
    ride: { value: 0 },
    day: { value: 0 },
    fade: { value: 1 },
    calm: { value: 1 },
    screen: { value: 0 },
    blur: { value: 0 },
    focus: { value: new T.Vector2() },
    aspect: { value: 1 },
  }
  const post = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: FILM,
  })
  out.add(new T.Mesh(new T.PlaneGeometry(2, 2), post))
  let gazeX = 0,
    gazeY = 0,
    gazeZ = 0,
    push = 0
  let aspect = 1,
    view = 1,
    pan = 0,
    clock = 0
  /** 通过调整视锥保留窄屏上整排乘客。 */
  function fit() {
    const ratio = Math.min(devicePixelRatio, 1.8, Math.sqrt(2300000 / (innerWidth * innerHeight)))
    const w = Math.round(innerWidth * ratio),
      h = Math.round(innerHeight * ratio)
    engine.setSize(w, h, false)
    target.setSize(w, h)
    nearTarget.setSize(Math.ceil(w / 7), Math.ceil(h / 7))
    aspect = w / h
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    u.aspect.value = aspect
    view = Math.max(1, 1.42 / aspect)
  }
  fit()
  window.addEventListener("resize", fit)
  /** 投影实际空隙，供鼠标和键盘共享。 */
  function project(x: number) {
    return 0.5 + (((x - camera.position.x) / camera.position.z) * 2) / aspect
  }
  /** 按镜头切换透视、焦点、景深与天气。 */
  function draw(trip: Trip, dt: number, aim: number, reduce: boolean) {
    const { phase, day, age, row } = trip
    clock += dt
    const menu = phase === "menu",
      intro = phase === "intro",
      ride = phase === "ride" || phase === "ending"
    const play = !menu && !intro && !ride
    const step = phase === "step" ? smooth(age / 1.22) : 0
    const opening =
      phase === "opening" ? smooth((age - 0.21) / 1.23) : phase === "miss" ? 1 - smooth(age / 0.83) : 1
    const t = reduce ? 0 : clock
    pan += (aim - pan) * (1 - Math.exp(-dt * 4))
    const travel = [title, phone, music, station, berlin][day]
    const back = menu ? title : intro ? station : phase === "ending" ? berlin : ride ? travel : car
    const motion = reduce ? 0 : 1
    const bump = trip.bump * Math.sin(trip.bump * 9)
    const zoom = play ? view * (1 - 0.27 * step - 0.035 * row + 0.045 * bump) : 1
    const eyeX =
      (play ? trip.gap(trip.target) * step * 0.63 : 0) +
      motion * (0.006 * Math.sin(t * 0.67) + pan * (play ? 0.058 : 0.014))
    camera.position.set(eyeX, 0.006 * Math.sin(t * 0.94) + motion * bump * 0.022, 2 * zoom)
    camera.rotation.z = motion * (0.002 * Math.sin(t * 1.08) + 0.02 * bump)
    const height = (play ? Math.max(view, aspect / 1.777) : Math.max(1, aspect / 1.777)) * 1.31
    const size =
      height *
      (1.026 +
        motion * (intro ? (0.079 * age) / 3.7 : ride ? 0.164 : menu ? 0.016 * (1 + Math.sin(t * 0.16)) : 0))
    plate.scale.set(size * 1.777, size, 1)
    plate.position.x = menu
      ? -Math.max(0, 1.777 - aspect) * 0.407
      : ride
        ? motion * 0.117 * Math.cos(Math.min(age, 7) * 0.43) -
          Math.max(0, 1.777 - aspect) * [0.46, 0.17, 0.25, 0.35, 0.21][day]
        : intro
          ? -Math.max(0, 1.777 - aspect) * 0.35
          : 0
    plate.position.y = menu ? -0.05 * Math.max(0, aspect - 1.8) : 0
    plate.material.map = back
    plate.material.color.setScalar(play ? 0.84 : 1)
    passengers.forEach(({ body, animate }, id) => {
      const i = trip.cast.indexOf(id)
      body.visible = play && i !== -1
      if (body.visible) animate(trip, i, t, step, pan * 0.76, reduce)
    })
    const observing = play && trip.observing !== -1
    if (observing) {
      const point = passengers[trip.observing].head.localToWorld(new T.Vector3(0, 0.17, 0.112))
      gazeX = point.x
      gazeY = point.y
      gazeZ = point.z
    }
    const goal = observing ? smooth((3.9 - trip.gaze) / 0.77) : 0
    push += (goal - push) * (1 - Math.exp(-dt * 5.2))
    if (!play) push = 0
    const dolly = push * (reduce ? 0.36 : 1)
    camera.position.lerp(new T.Vector3(gazeX, gazeY - 0.05, Math.max(1.37, 0.94 / aspect)), dolly)
    plate.scale.multiplyScalar(1 + dolly * 0.2)
    close.forEach(({ body }, i) => {
      body.visible = play
      const side = i === 0 ? -1 : 1
      body.position.set(
        side *
          (Math.max(0.56 + 0.22 * smooth((1.5 - aspect) / 0.85), aspect * 0.344) +
            0.018 * Math.sin(t * 0.63 + i) +
            step * 0.55 +
            push * 0.5),
        -0.23 + 0.024 * Math.sin(t * 0.82 + i * 3),
        0.65,
      )
      body.rotation.z = side * (0.15 + Math.sin(t * 0.54 + i) * 0.05)
    })
    u.focusZ.value = camera.position.z - (0.082 + 0.24 * (1 - opening) - smooth((step - 0.12) / 0.74) * 0.68)
    u.focusZ.value = T.MathUtils.lerp(u.focusZ.value, camera.position.z - gazeZ, push)
    doors.forEach((door, i) => {
      door.visible = play && row === 0 && step < 0.1 && push < 0.15
      door.position.set((i * 2 - 1) * (0.419 + 0.633 * opening), 0, 0.31)
      door.scale.y = view
    })
    let fade = 1
    if (intro || phase === "ride") fade = 0.2 + 0.8 * smooth(age / 0.82)
    if (intro) fade *= 0.2 + 0.8 * smooth((3.7 - age) / 0.55)
    if (phase === "opening" || (phase === "play" && row > 0)) fade = 0.25 + 0.75 * smooth(age / 0.45)
    if (phase === "step") fade = 1 - 0.88 * smooth((age - 0.68) / 0.53)
    if (phase === "ride" && day < 4) fade *= 0.22 + 0.78 * smooth((6.8 - age) / 0.72)
    if (phase === "miss") fade = 1 - 0.56 * smooth(age / 1.35)
    u.fade.value = fade
    u.rain.value = play ? (1 - opening) * 0.9 : ride ? 0.14 : intro ? 0.72 : 0.02
    u.screen.value = +play
    u.time.value = clock
    u.day.value = menu ? 0 : day
    u.ride.value = phase === "ride" ? (day >= 3 ? 1 : 0.28) : 0
    u.calm.value = motion
    u.focus.value.set(pan * 0.72 * (1 - push), 0)
    u.blur.value = clamp(step + Math.abs(bump)) * motion * 2
    engine.setRenderTarget(target)
    engine.render(scene, camera)
    if (play) {
      engine.setRenderTarget(nearTarget)
      engine.setClearColor(0x000000, 0)
      engine.render(nearScene, camera)
    }
    engine.setRenderTarget(null)
    engine.render(out, quadCam)
  }
  /** 根据头部在镜头内的位置拾取观察对象。 */
  function pick(trip: Trip, x: number, y: number) {
    let best = (0.143 / camera.position.z) * 2,
      hit = -1
    for (const id of trip.cast) {
      const point = passengers[id].head.localToWorld(new T.Vector3(0, 0.185, 0.05)).project(camera)
      const dist = Math.hypot((x - (point.x + 1) / 2) * aspect, (y - (1 - point.y) / 2) * 0.75)
      if (dist < best) {
        hit = id
        best = dist
      }
    }
    return hit
  }
  return { draw, project, pick }
}
