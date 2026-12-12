import { Trip, DAYS, motion } from "../src/model"
/** 在固定步长内推进虚拟时钟。 */
function pass(trip: Trip, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) trip.tick(1 / 60)
}
/** 从正常开场推进到当前车门。 */
function platform(day = 0) {
  const trip = new Trip()
  trip.begin(day)
  trip.advance()
  trip.advance()
  return trip
}
test("目光先于侧身，关闭后不能挤入", () => {
  expect(motion(1, 2).tilt).toBeGreaterThan(0.6)
  expect(motion(1, 2).open).toBe(false)
  expect(motion(2, 2).open).toBe(true)
  expect(motion(5, 2).open).toBe(false)
})
test("观察记忆和暂停都不会消耗通勤时间", () => {
  const t = platform()
  t.inspect(1)
  pass(t, 1)
  t.attempt(0)
  expect(t.seen).toBe(2)
  expect(t.remain).toBe(t.level.seconds)
  t.paused = true
  pass(t, 10)
  expect(t.observing).toBe(1)
  t.paused = false
  pass(t, 3)
  expect(t.observing).toBe(-1)
})
test("错误、冷却和错过后留在原日", () => {
  const t = platform(3)
  t.attempt(0)
  t.attempt(1)
  expect(t.level.seconds - t.remain).toBeCloseTo(1.4)
  pass(t, 26)
  expect(t.phase).toBe("miss")
  t.advance()
  expect(t.day).toBe(3)
  expect(t.tries).toBe(1)
  expect(t.remain).toBeGreaterThan(t.level.seconds)
})
test("五天内每排均有可达空隙，结局可以重开", () => {
  const t = platform(0)
  for (const [day, d] of DAYS.entries()) {
    if (day > 0) {
      expect(t.phase).toBe("intro")
      pass(t, 5.35)
    }
    expect(t.day).toBe(day)
    for (let row = 0; row < d.rows.length; row++) {
      expect(t.row).toBe(row)
      pass(t, 1.95)
      expect(t.pose.open).toBe(true)
      t.attempt(t.target)
      expect(t.phase).toBe("step")
      pass(t, 1.3)
    }
    expect(t.phase).toBe("ride")
    pass(t, 6.9)
  }
  expect(t.phase).toBe("ending")
  t.advance()
  expect(t.day).toBe(0)
  expect(t.phase).toBe("menu")
})
test("相邻两次让行不会停在同一空隙", () => {
  for (let d = 0; d < 5; d++) {
    const t = platform(d),
      prev = t.target
    pass(t, 2.85 + t.level.window)
    expect(t.target).not.toBe(prev)
  }
})
