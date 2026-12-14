const { test } = require("node:test")
const assert = require("node:assert/strict")
const { simulate } = require("./simulation.js")
const Game = require("../游戏源码/engine.js")

const starter = Object.freeze({ mill: 1, quarry: 1, market: 1, store: 1 })

test("初始建筑运行 60 秒，三种资源遵守各自的库存上限", () => {
  const result = simulate(starter, 60)
  assert.equal(result.capacity, 200)
  assert.equal(result.series.length, 61)
  assert.deepEqual(result.series.at(-1), { wood: 200, stone: 180, gold: 200 })
  assert.deepEqual(result.firstFull, { wood: 37, stone: null, gold: 60 })
  assert.deepEqual(result.lost, { wood: 70, stone: 0, gold: 0 })
})

test("提升仓库等级可消除 60 秒内的满仓损失", () => {
  const result = simulate({ ...starter, store: 2 }, 60)
  assert.equal(result.capacity, 400)
  assert.deepEqual(result.series.at(-1), { wood: 270, stone: 180, gold: 200 })
  assert.deepEqual(result.lost, { wood: 0, stone: 0, gold: 0 })
})

test("调整建筑等级时，模拟轨迹与游戏引擎逐秒计算结果一致", () => {
  const levels = { mill: 5, quarry: 2, market: 3, store: 4 }
  const result = simulate(levels, 300)
  const initial = { ...Game.initial(), levels }
  result.series.reduce((state, point, second) => {
    const next = second ? Game.step(state, { type: "tick", seconds: 1 }).state : state
    const { wood, stone, gold } = next
    assert.deepEqual(point, { wood, stone, gold })
    return next
  }, initial)
})

test("拒绝缺失、非整数及越界参数", () => {
  for (const levels of [null, {}, { ...starter, mill: 0 }, { ...starter, quarry: 6 },
    { ...starter, market: 2.5 }, { ...starter, store: "3" }]) {
    assert.throws(() => simulate(levels, 60), RangeError)
  }
  for (const seconds of [9, 301, 30.5, NaN, "60"]) {
    assert.throws(() => simulate(starter, seconds), RangeError)
  }
})
