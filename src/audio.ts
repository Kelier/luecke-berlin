import type { Cue } from "./model"
const HARMONY = [
  [38, 45, 53, 57, 64],
  [34, 41, 50, 57, 60],
  [41, 48, 52, 57, 60],
  [36, 43, 50, 55, 64],
]
const MELODY = [69, 72, 76, 74, 69, 67, 65, 64, 67, 69, 72, 67]
/** 以合成弦垫、毡音琴及滤波噪声表现清晨通勤。 */
export class Sound {
  ctx?: AudioContext
  master?: GainNode
  bed?: GainNode
  noise?: AudioBuffer
  muted = false
  paused = false
  next = 0
  index = 0
  /** 由用户手势启动音频上下文。 */
  async init() {
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
      this.master = ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.62
      const compressor = ctx.createDynamicsCompressor()
      this.master.connect(compressor).connect(ctx.destination)
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
      const samples = this.noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1
      this.bed = ctx.createGain()
      this.bed.gain.value = 0.6
      this.bed.connect(this.master)
      for (const cutoff of [175, 3450]) {
        const source = ctx.createBufferSource(),
          filter = ctx.createBiquadFilter(),
          gain = ctx.createGain()
        source.buffer = this.noise
        source.loop = true
        filter.type = "lowpass"
        filter.frequency.value = cutoff
        gain.gain.value = cutoff > 500 ? 0.034 : 0.49
        source.connect(filter).connect(gain).connect(this.bed)
        source.start()
      }
    }
    if (this.ctx.state !== "running") await this.ctx.resume()
  }
  /** 音量柔和切换。 */
  mix() {
    if (this.ctx)
      this.master!.gain.setTargetAtTime(
        this.muted ? 0 : this.paused ? 0.085 : 0.62,
        this.ctx.currentTime,
        0.08,
      )
  }
  /** 合成带自然衰减的琴音与列车提示音。 */
  note(
    hz: number,
    vol: number,
    duration: number,
    delay = 0,
    rise = 0.012,
    kind: OscillatorType = "sine",
    end = hz,
  ) {
    if (!this.ctx) return
    const ctx = this.ctx,
      t = ctx.currentTime + delay,
      gain = ctx.createGain(),
      voice = ctx.createOscillator()
    voice.frequency.setValueAtTime(hz, t)
    voice.frequency.exponentialRampToValueAtTime(end, t + duration)
    voice.type = kind
    gain.gain.setValueAtTime(0.00001, t)
    gain.gain.linearRampToValueAtTime(vol, t + rise)
    gain.gain.exponentialRampToValueAtTime(0.00001, t + duration)
    voice.connect(gain).connect(this.master!)
    voice.start(t)
    voice.stop(t + duration + 0.02)
  }
  /** 制作气压、衣料和刹车的频率滑动。 */
  air(from: number, to: number, duration: number, vol: number, delay = 0) {
    if (!this.ctx) return
    const ctx = this.ctx,
      t = ctx.currentTime + delay,
      source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter()
    source.buffer = this.noise!
    filter.type = "bandpass"
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + duration)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(vol, t + duration * 0.22)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    source.connect(filter).connect(gain).connect(this.master!)
    source.start(t)
    source.stop(t + duration)
  }
  /** 乘车后和声升高，越接近关门低频脉冲越明显。 */
  score(day: number, riding: boolean, urgent: boolean) {
    const ctx = this.ctx
    if (!ctx || this.paused || ctx.currentTime < this.next) return
    const n = this.index++,
      chord = HARMONY[Math.floor(n / 8) % 4]
    this.next = ctx.currentTime + 0.84
    if (n % 8 === 0)
      for (const midi of chord) {
        const hz = 440 * 2 ** ((midi - 69) / 12)
        this.note(hz, 0.07, 11, 0, 1.74)
        this.note(hz * 1.003, 0.037, 10.4, 0, 1.6, "triangle")
      }
    if (n % 3 === 0 || riding || n % 8 === 7) {
      const midi = MELODY[(n + day * 2) % MELODY.length] + (riding ? 12 : 0)
      const hz = 440 * 2 ** ((midi - 69) / 12)
      this.note(hz, 0.092, 4.1)
      this.note(hz * 2.002, 0.025, 1.22)
      this.note(hz, 0.027, 3.2, 0.39, 0.06)
    }
    if (urgent) this.note(80, 0.16, 0.52, 0, 0.022, "sine", 42)
  }
  /** 不同乘客的声音线索，分别模拟犹豫、音乐、键入、雨声、剧场与闹钟。 */
  listen(id: number) {
    if (id === 0) {
      this.air(430, 180, 1.3, 0.19)
      this.air(270, 590, 1, 0.17, 1.4)
    }
    if (id === 1)
      [392, 440, 523, 494, 392, 330].forEach((hz, i) => this.note(hz, 0.115, 1.7, 0.34 * i, 0.064))
    if (id === 2) [0, 0.19, 0.36, 0.86, 1.36, 1.5, 1.65].forEach((d) => this.air(1600, 620, 0.136, 0.27, d))
    if (id === 3) {
      this.air(5400, 3100, 3.8, 0.16)
      this.air(6300, 4200, 2.6, 0.076, 1)
    }
    if (id === 4)
      [220, 329.63, 440, 554, 659].forEach((hz, i) => this.note(hz, 0.079, 4, i * 0.23, 0.52, "triangle"))
    if (id === 5) [0, 0.17, 1, 1.17].forEach((d) => this.note(784, 0.068, 0.31, d))
  }
  /** 将过场和交互同步至声场。 */
  play(event: Cue) {
    if (!this.ctx) return
    switch (event) {
      case "start":
        this.air(170, 760, 3.5, 0.64)
        this.note(87, 0.12, 3, 0, 0.66, "triangle", 58)
        break
      case "slide":
        this.air(2200, 365, 1.56, 0.38, 0.14)
        this.note(132, 0.11, 0.48, 1.3, 0.01, "sine", 54)
        break
      case "bell":
      case "alarm":
        this.note(880, 0.094, 0.51)
        this.note(659, 0.084, 0.62, 0.3)
        if (event === "alarm") {
          this.air(780, 146, 1, 0.56)
          this.note(84, 0.22, 0.78, 0.72, 0.016, "triangle", 45)
        }
        break
      case "shift":
        this.air(1100, 470, 0.82, 0.155)
        break
      case "miss":
        this.note(113, 0.18, 0.51, 0, 0.02, "triangle", 53)
        this.air(460, 110, 0.52, 0.41)
        break
      case "foot":
        this.air(800, 195, 1.3, 0.49)
        this.note(84, 0.19, 0.49, 0.18, 0.01, "sine", 48)
        this.note(110, 0.12, 0.48, 0.52, 0.01, "sine", 57)
        break
      case "ride":
        this.air(150, 630, 3.4, 0.44)
        this.note(49, 0.13, 4, 0, 0.6, "triangle", 96)
        this.note(440, 0.067, 3, 0.3)
        this.note(659, 0.054, 4, 0.68)
        break
      case "finish":
        ;[293.66, 440, 587.33, 698.46, 880].forEach((hz, i) => this.note(hz, 0.086, 6, 0.23 * i, 0.08))
        break
    }
  }
}
