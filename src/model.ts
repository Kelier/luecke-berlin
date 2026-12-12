export const MEMORIES = [
  "他在心里，排练今天的第一句话。",
  "她听的那首曲子，已经循环到第三遍。",
  "他打了几个字，又一个个删掉。",
  "他听见的雨声，比车轮声更近。",
  "她记得，河对岸以前有座小剧院。",
  "她把闹钟推迟了五分钟。",
]
export const DAYS = [
  {
    name: "周一",
    german: "MONTAG",
    time: "07:42",
    rows: [[0, 1, 2]],
    seconds: 24,
    window: 2.9,
    hint: "观察两人的肩膀，点进让出的空隙",
    line: "每天，我都站在同一扇门前。",
  },
  {
    name: "周二",
    german: "DIENSTAG",
    time: "07:39",
    rows: [[3, 2, 4, 0]],
    seconds: 21,
    window: 2.2,
    hint: "目光先移开，肩膀随后让开",
    line: "今天，那顶针织帽比我早了一站。",
  },
  {
    name: "周三",
    german: "MITTWOCH",
    time: "07:46",
    rows: [
      [5, 3, 1],
      [2, 4, 0],
    ],
    seconds: 29,
    window: 1.9,
    hint: "穿过两排人，留意第二次侧身",
    line: "耳机里，传来我也会哼的旋律。",
  },
  {
    name: "周四",
    german: "DONNERSTAG",
    time: "07:41",
    rows: [
      [1, 3, 0, 5],
      [4, 2, 3, 1],
    ],
    seconds: 25,
    window: 1.55,
    hint: "有人只会转头，等两肩分开",
    line: "我们开始认得彼此的脚步。",
  },
  {
    name: "周五",
    german: "FREITAG",
    time: "07:43",
    rows: [
      [3, 4, 5, 2],
      [0, 1, 2, 4],
      [5, 3, 0, 1],
    ],
    seconds: 32,
    window: 1.35,
    hint: "三排人。看准空隙，跟上节奏",
    line: "今天，我也给身后的人让了一步。",
  },
]
/** 将数值限制在零到一之间。 */
export function clamp(x: number) {
  return Math.min(1, Math.max(0, x))
}
/** 使用三次曲线缓入缓出。 */
export function smooth(x: number) {
  const u = clamp(x)
  return u * u * (3 - 2 * u)
}
export type Phase = "menu" | "intro" | "opening" | "play" | "step" | "miss" | "ride" | "ending"
export type Cue = "bell" | "slide" | "foot" | "miss" | "ride" | "alarm" | "shift" | "start" | "finish"
/** 车门内的单次让行，前摇与碰撞共享时间轴。 */
export function motion(age: number, span: number) {
  const tilt = smooth((age - 0.45) / 0.65) * (1 - smooth((age - 1.62 - span) / 0.8))
  const apart = smooth((age - 1.17) / 0.6) * (1 - smooth((age - 1.52 - span) / 0.58))
  return { tilt, apart, open: apart > 0.55 }
}
/** 五天共用的行程状态。计时仅在可操作时流逝。 */
export class Trip {
  phase: Phase = "menu"
  paused = false
  day = 0
  row = 0
  age = 0
  remain = 0
  wave = 0
  target = 0
  choice = 0
  bump = 0
  lastMiss = -1
  cycle = 0
  tries = 0
  observing = -1
  gaze = 0
  seen = 0
  cue: (event: Cue) => void = () => {}
  get level() {
    return DAYS[this.day]
  }
  get cast() {
    return this.level.rows[this.row]
  }
  get pitch() {
    return this.cast.length === 3 ? 0.43 : 0.33
  }
  get pose() {
    return motion(this.wave, this.level.window + Math.min(this.tries, 3) * 0.3)
  }
  /** 求相邻两位乘客之间的横向坐标。 */
  gap(i: number) {
    return (i - (this.cast.length - 2) / 2) * this.pitch
  }
  /** 切镜时重置局部时钟。 */
  enter(phase: Phase) {
    this.age = 0
    this.phase = phase
  }
  /** 以当天为存档点重新开始。 */
  begin(day: number, retry = false) {
    this.paused = false
    this.observing = -1
    this.gaze = 0
    this.day = day
    this.row = 0
    this.tries = retry ? this.tries + 1 : 0
    this.remain = this.level.seconds + Math.min(3, this.tries) * 3
    this.bump = 0
    this.lastMiss = -1
    this.prepare()
    this.enter(retry ? "opening" : "intro")
    this.cue(retry ? "slide" : "start")
  }
  /** 每排人第一次侧身的位置按日变化。 */
  prepare() {
    this.wave = 0
    this.cycle = 0
    this.choice = 0
    this.target = (this.day + this.row + this.tries) % (this.cast.length - 1)
  }
  /** 观察期间凝住通勤时间，再次点击可直接返回。 */
  inspect(id: number) {
    if (this.phase !== "play" || this.paused || !this.cast.includes(id) || this.observing !== -1) return
    this.observing = id
    this.gaze = 0
    this.seen |= 1 << id
  }
  /** 返回同一时刻的车厢。 */
  release() {
    this.observing = -1
    this.gaze = 0
  }
  /** 在空隙尚未打开时向前会被人流推回。 */
  attempt(index: number) {
    if (
      this.phase !== "play" ||
      this.paused ||
      this.observing !== -1 ||
      this.bump > 0 ||
      index < 0 ||
      index >= this.cast.length - 1
    )
      return
    this.choice = index
    if (this.pose.open && index === this.target) {
      this.enter("step")
      this.cue("foot")
    } else {
      this.lastMiss = index
      this.bump = 0.74
      this.remain = Math.max(0, this.remain - 1.4)
      this.cue("miss")
    }
  }
  /** 按画面时间更新状态，保留过场的跳过入口。 */
  advance() {
    if (this.paused) return
    if (this.observing !== -1) {
      this.release()
      return
    }
    switch (this.phase) {
      case "menu":
        this.begin(this.day)
        break
      case "intro":
        this.enter("opening")
        this.cue("slide")
        break
      case "opening":
        this.enter("play")
        break
      case "play":
        this.attempt(this.choice)
        break
      case "miss":
        if (this.age > 1) this.begin(this.day, true)
        break
      case "ride":
        if (this.age > 1) {
          if (this.day === 4) {
            this.enter("ending")
            this.cue("finish")
          } else this.begin(this.day + 1)
        }
        break
      case "ending":
        this.day = 0
        this.row = 0
        this.seen = 0
        this.enter("menu")
        break
    }
  }
  /** 用有限步长驱动动作和音效触发器。 */
  tick(dt: number) {
    if (this.paused) return
    if (this.observing !== -1) {
      this.gaze += dt
      if (this.gaze >= 3.9) this.release()
      return
    }
    this.age += dt
    this.bump = Math.max(0, this.bump - dt)
    switch (this.phase) {
      case "intro":
        if (this.age >= 3.7) this.advance()
        break
      case "opening":
        if (this.age >= 1.55) this.advance()
        break
      case "step":
        if (this.age >= 1.25) {
          if (this.row + 1 < this.level.rows.length) {
            this.row++
            this.prepare()
            this.enter("play")
          } else {
            this.enter("ride")
            this.cue("ride")
          }
        }
        break
      case "ride":
        if (this.age >= 6.8) this.advance()
        break
      case "play": {
        this.wave += dt
        this.remain = Math.max(0, this.remain - dt)
        if (this.remain <= 0) {
          this.enter("miss")
          this.cue("alarm")
          break
        }
        if (this.remain <= 4 && this.remain + dt > 4) this.cue("bell")
        if (this.wave >= 1.25 && this.wave - dt < 1.25) this.cue("shift")
        if (this.wave > 2.66 + this.level.window + Math.min(this.tries, 3) * 0.3) {
          this.cycle++
          this.target =
            (this.target + 1 + (this.cast.length === 4 && Math.random() < 0.5 ? 1 : 0)) %
            (this.cast.length - 1)
          this.wave = 0
        }
      }
    }
  }
}
