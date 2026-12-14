(() => {
  "use strict"
  const game = typeof module === "object" ? require("../游戏源码/engine.js") : globalThis.Game
  const RESOURCES = ["wood", "stone", "gold"]
  const BUILDINGS = ["mill", "quarry", "market", "store"]
  const MIN_SECONDS = 10
  const MAX_SECONDS = 300

  function forResources(read) {
    return Object.fromEntries(RESOURCES.map(key => [key, read(key)]))
  }

  function checkInputs(levels, seconds) {
    const validLevel = n => Number.isInteger(n) && n >= 1 && n <= game.MAX_LEVEL
    if (!BUILDINGS.every(id => validLevel(levels?.[id]))) {
      throw new RangeError("请检查建筑等级")
    }
    if (!Number.isInteger(seconds) || seconds < MIN_SECONDS || seconds > MAX_SECONDS) {
      throw new RangeError("模拟时长须在 10 到 300 秒之间")
    }
  }

  function simulate(levels, seconds) {
    checkInputs(levels, seconds)
    const state = { ...game.initial(), levels: { ...levels } }
    const capacity = game.capacity(state)
    const rates = game.rates(state)
    const series = Array.from({ length: seconds + 1 }, (_, second) => {
      return forResources(key => Math.min(capacity, state[key] + second * rates[key]))
    })
    const firstFull = forResources(key => {
      const second = series.findIndex(stock => stock[key] >= capacity)
      return second < 0 ? null : second
    })
    const lost = forResources(key => state[key] + seconds * rates[key] - series.at(-1)[key])
    return { capacity, rates, series, firstFull, lost }
  }

  const simulation = { simulate, MIN_SECONDS, MAX_SECONDS }
  if (typeof module === "object") module.exports = simulation
  else globalThis.Simulation = simulation
})()
