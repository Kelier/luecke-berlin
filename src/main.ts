import { Trip, DAYS, MEMORIES } from "./model"
import { Sound } from "./audio"
import { createWorld } from "./world"
const ICONS: Record<string, string> = {
  play: '<path d="M5 3 21 12 5 21Z"/>',
  volume: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  phones: '<path d="M3 16v-4a9 9 0 1 1 18 0v4M3 14h4v7H5a2 2 0 0 1-2-2zm18 0h-4v7h2a2 2 0 0 0 2-2z"/>',
  arrow: '<path d="M2 12h20m-6-5 6 5-6 5"/>',
  next: '<path d="m5 5 8 7-8 7m13-14v14"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
  shrink: '<path d="M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6"/>',
  again: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/>',
  home: '<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>',
  door: '<path d="M4 20V4h16v16M12 4v16M2 20h20M7 9v4m10-4v4"/>',
  gap: '<path d="M3 6L1 8v8l2 2M21 6l2 2v8l-2 2M8 14l4-4 4 4"/>',
  cross: '<path d="M8 8l8 8m0-8-8 8"/>',
}
/** 从内置线条图标集合生成矢量控件。 */
function icon(id: string) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24">' + ICONS[id] + "</svg>"
}
/** 查找固定布局中的元素。 */
function el(id: string) {
  return document.getElementById(id)!
}
for (const item of document.querySelectorAll<HTMLElement>("[data-icon]"))
  item.innerHTML = icon(item.dataset.icon!)
const trip = new Trip(),
  sound = new Sound()
let reduce = matchMedia("(prefers-reduced-motion:reduce)").matches
let aim = 0,
  keyboard = false,
  ready = false
let world: Awaited<ReturnType<typeof createWorld>>
const touch = matchMedia("(pointer:coarse)").matches
const SAVE = "luecke-week-1"
try {
  trip.seen = Number(localStorage.getItem(SAVE + "-seen")) & 63
  trip.day = Math.min(4, Math.max(0, parseInt(localStorage.getItem(SAVE) ?? "0") || 0))
  reduce =
    localStorage.getItem(SAVE + "-calm") === null ? reduce : localStorage.getItem(SAVE + "-calm") === "1"
  sound.muted = localStorage.getItem(SAVE + "-mute") === "1"
} catch {}
/** 在浏览器允许时保留本周进度。 */
function save(key: string, val: number) {
  try {
    localStorage.setItem(SAVE + key, String(val))
  } catch {}
}
trip.cue = (event) => {
  sound.play(event)
  if (event === "ride" && (trip.day === 1 || trip.day === 2)) sound.listen(trip.day === 2 ? 1 : 2)
}
/** 切换声音和减弱动态模式的可见反馈。 */
function prefs() {
  document.body.classList.toggle("calm", reduce)
  el("motion").innerHTML = icon(reduce ? "moon" : "sun")
  el("motion").title = reduce ? "恢复光影和镜头运动 (L)" : "减弱光影和镜头运动 (L)"
  el("motion").setAttribute("aria-pressed", String(reduce))
  el("audio").innerHTML = icon(sound.muted ? "mute" : "volume")
  el("audio").title = sound.muted ? "打开声音 (M)" : "静音 (M)"
  sound.mix()
}
prefs()
/** 暂停时清空移动输入，并降低配乐音量。 */
function pause(value: boolean) {
  if (["menu", "ending"].includes(trip.phase)) return
  trip.paused = value
  sound.paused = value
  sound.mix()
  el("pauseMenu").classList.toggle("on", value)
}
/** 恢复对局后回到开场或当天。 */
function reset(home: boolean) {
  pause(false)
  trip.release()
  if (home) {
    trip.row = 0
    trip.enter("menu")
  } else trip.begin(trip.day, true)
}
/** 同步镜头、文案以及车门间隙的标记。 */
function scene() {
  const { phase, day, level, row } = trip
  const ids: Record<string, string> = {
    menu: "menu",
    intro: "intro",
    play: "hud",
    miss: "fail",
    ride: "ride",
    ending: "end",
  }
  for (const layer of ["menu", "intro", "hud", "ride", "fail", "end"])
    el(layer).classList.toggle("on", ids[phase] === layer)
  el("memory").classList.toggle("on", trip.observing !== -1)
  if (trip.observing !== -1) {
    el("hud").classList.remove("on")
    el("memoryText").textContent = MEMORIES[trip.observing]
    el("trace").innerHTML = MEMORIES.map(
      (_, i) => '<i class="' + (trip.seen & (1 << i) ? "lit" : "") + '"></i>',
    ).join("")
  }
  el("memCount").textContent =
    "通勤  05 / 05　　相遇  " + (trip.seen.toString(2).split("1").length - 1) + " / 6"
  save("-seen", phase === "ending" ? 0 : trip.seen)
  el("route").classList.toggle("on", phase === "menu")
  el("shade").style.opacity = phase === "menu" ? "1" : "0"
  el("label").innerText = day ? "继续通勤" : "开始通勤"
  el("time").innerText = level.time
  el("pauseBtn").hidden = ["menu", "ending", "miss"].includes(phase)
  el("skip").hidden = !["intro", "ride"].includes(phase)
  el("german").innerHTML = level.german + "<i></i>" + level.name
  el("clock").innerText = level.time
  el("week").innerText = level.name
  el("dayTime").innerText = level.time
  el("count").innerHTML = DAYS.map((_, i) => '<i class="' + (i <= day ? "active" : "") + '"></i>').join("")
  el("success").innerHTML = level.name + "<i></i>已上车"
  el("line").innerText = level.line
  el("targets").innerHTML = trip.cast
    .slice(1)
    .map((_, i) => '<div class="gap" id="gap' + i + '">' + icon("gap") + "</div>")
    .join("")
  const progress = level.rows.length > 1 ? "第 " + (row + 1) + " / " + level.rows.length + " 排　" : ""
  el("lesson").innerHTML =
    progress +
    (touch ? "点脸观察 · 点金色空隙上车" : "点脸观察　<kbd>←</kbd><kbd>→</kbd> 选择　<kbd>空格</kbd> 挤入")
  if (phase === "play" && trip.observing === -1) {
    keyboard = false
    aim = 0
  }
  save("", phase === "ending" ? 0 : day)
}
/** 五天均保留金色提示，让行和判定严格同步。 */
function hud() {
  const open = trip.pose.open

  const seconds = Math.ceil(trip.remain)
  el("remaining").textContent = "00:" + String(seconds).padStart(2, "0")
  el("timer").style.color = seconds < 5 ? "var(--gold)" : ""
  el("hint").textContent = trip.bump > 0 ? "被挤回来了，等两肩分开" : open ? "现在，挤进去" : trip.level.hint
  for (let i = 0; i < trip.cast.length - 1; i++) {
    const marker = el("gap" + i)
    const wrong = trip.bump > 0 && trip.lastMiss === i
    const active = trip.choice === i && (keyboard || !touch)
    marker.style.left = world.project(trip.gap(i)) * 100 + "%"
    marker.classList.toggle("aim", active)
    marker.classList.toggle("open", open && trip.target === i)
    marker.classList.toggle("wrong", wrong)
    if (marker.dataset.wrong !== String(wrong)) {
      marker.innerHTML = icon(wrong ? "cross" : "gap")
      marker.dataset.wrong = String(wrong)
    }
  }
}
/** 以世界空间最接近的缝隙作为目标。 */
function point(x: number) {
  keyboard = false
  aim = x * 2 - 1
  if (!ready || trip.phase !== "play" || trip.paused) return
  let best = Infinity
  for (let i = 0; i < trip.cast.length - 1; i++) {
    const dist = Math.abs(world.project(trip.gap(i)) - x)
    if (dist < best) {
      best = dist
      trip.choice = i
    }
  }
}
/** 一切主动继续动作都从用户手势解锁声音。 */
function advance() {
  void sound.init()
  trip.advance()
}
el("start").onclick = advance
el("skip").onclick = advance
el("retry").onclick = advance
el("again").onclick = advance
el("pauseBtn").onclick = () => pause(!trip.paused)
el("resume").onclick = () => pause(false)
el("restart").onclick = () => reset(false)
el("home").onclick = () => reset(true)
el("audio").onclick = () => {
  sound.muted = !sound.muted
  save("-mute", +sound.muted)
  void sound.init()
  prefs()
}
el("motion").onclick = () => {
  reduce = !reduce
  save("-calm", +reduce)
  prefs()
}
el("expand").hidden = !document.fullscreenEnabled
el("expand").onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.onfullscreenchange = () => {
  el("expand").innerHTML = icon(document.fullscreenElement ? "shrink" : "expand")
}
document.addEventListener("pointermove", (e) => {
  if (!trip.paused && e.pointerType !== "touch") {
    point(e.clientX / innerWidth)
    document.body.style.cursor = trip.phase === "play" ? "pointer" : "auto"
  }
})
document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || trip.paused || (e.target as Element).closest("button")) return
  point(e.clientX / innerWidth)
  if (ready && trip.phase === "play") {
    if (trip.observing !== -1) {
      trip.release()
      return
    }
    const id = world.pick(trip, e.clientX / innerWidth, e.clientY / innerHeight)
    if (id >= 0) {
      trip.inspect(id)
      sound.listen(id)
    } else trip.attempt(trip.choice)
  }
})
document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
  const key = event.code
  if (key === "Escape" || key === "KeyP") pause(!trip.paused)
  if (key === "KeyM") el("audio").click()
  if (key === "KeyL") el("motion").click()
  if (key === "KeyF" && document.fullscreenEnabled) el("expand").click()
  if (trip.paused) return
  if (key === "KeyE" && trip.phase === "play") {
    if (trip.observing !== -1) trip.release()
    else {
      const id =
        trip.cast[
          Math.max(0, Math.min(trip.cast.length - 1, Math.round(((aim + 1) * (trip.cast.length - 1)) / 2)))
        ]
      trip.inspect(id)
      sound.listen(id)
    }
  }
  if (key === "Space" || key === "Enter") {
    if (document.activeElement?.matches("button:focus-visible") && key === "Enter") return
    event.preventDefault()
    advance()
  }
  if (
    trip.phase === "play" &&
    ["ArrowLeft", "KeyA", "ArrowRight", "KeyD", "Digit1", "Digit2", "Digit3"].includes(key)
  ) {
    keyboard = true
    const dir = key === "ArrowLeft" || key === "KeyA" ? -1 : 1
    const max = trip.cast.length - 2
    trip.choice = Math.min(
      max,
      Math.max(0, key.startsWith("Digit") ? Number(key.slice(-1)) - 1 : trip.choice + dir),
    )
    aim = trip.gap(trip.choice) * 2
  }
})
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pause(true)
    void sound.ctx?.suspend()
  } else if (sound.ctx) void sound.ctx.resume()
})
/** 预解码后主动编译渲染路径。 */
async function boot() {
  scene()
  world = await createWorld(el("film") as HTMLCanvasElement)
  ready = true
  let prev = performance.now(),
    state = ""
  /** 渲染和状态机共用一条暂停安全的主循环。 */
  function render(now: number) {
    const dt = Math.min(0.1, (now - prev) / 1000)
    prev = now
    trip.tick(dt)
    const key = trip.phase + trip.day + ":" + trip.row + ":" + trip.observing
    if (state !== key) {
      state = key
      scene()
    }
    if (!trip.paused) {
      world.draw(trip, dt, aim, reduce)
      if (trip.phase === "play" && trip.observing === -1) hud()
      sound.score(trip.day, trip.phase === "ride", trip.phase === "play" && trip.remain <= 5)
    }
    if (trip.phase === "ride") el("skip").hidden = trip.age < 1
    if (trip.phase === "miss") el("fail").classList.toggle("on", trip.age > 1)
    requestAnimationFrame(render)
  }
  requestAnimationFrame(render)
}
void boot().catch((error) => {
  console.error(error)
  el("failure").hidden = false
  el("failure").textContent = "无法初始化画面，请使用支持 WebGL 2 的浏览器并启用硬件加速。"
})
