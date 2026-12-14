'use strict'

;(() => {
  const MAX_LEVEL = 5
  const HISTORY_LIMIT = 60
  const STORAGE_PER_LEVEL = 200
  const BASE_RATES = {wood: 3, stone: 2, gold: 2}
  const COST_MULTIPLIERS = [1, 2, 4, 6]
  const RESOURCES = ['wood', 'stone', 'gold']
  const LABELS = {wood: '木材', stone: '石材', gold: '金币'}
  const BUILDINGS = {mill: '伐木场', quarry: '采石场', market: '市场', store: '仓库'}
  const PRICES = {
    mill: {wood: 30, stone: 25, gold: 20},
    quarry: {wood: 40, stone: 15, gold: 25},
    market: {wood: 45, stone: 30, gold: 15},
    store: {wood: 50, stone: 35, gold: 40}
  }

  function island(name, bonus, wood, stone, gold) {
    return Object.freeze({name, bonus, cost: Object.freeze({wood, stone, gold})})
  }

  const islands = Object.freeze([
    island('松涛岛', 'wood', 30, 10, 20),
    island('白礁岛', 'stone', 60, 45, 55),
    island('日晖岛', 'gold', 150, 120, 150),
    island('雾森岛', 'wood', 280, 230, 250),
    island('星岬岛', 'gold', 450, 420, 500)
  ])

  // 所有支出来自升级和探索。每次单种资源支出最多等于满级仓库容量。
  const MAX_PURCHASES = Object.keys(BUILDINGS).length * (MAX_LEVEL - 1) + islands.length
  const MAX_SPENT = MAX_PURCHASES * MAX_LEVEL * STORAGE_PER_LEVEL

  const EVENTS = [
    {name: '打捞漂木', key: 'wood', amount: 35},
    {name: '发现矿脉', key: 'stone', amount: 25},
    {name: '商船回礼', key: 'gold', amount: 30}
  ]

  function resources(valueFor) {
    return Object.fromEntries(RESOURCES.map(key => [key, valueFor(key)]))
  }

  function initial() {
    const start = {seconds: 0, wood: 90, stone: 60, gold: 80}
    return {
      ...start, history: [start], islands: [],
      levels: {mill: 1, quarry: 1, market: 1, store: 1},
      earned: resources(() => 0), spent: resources(() => 0)
    }
  }

  function capacity(state) {
    return state.levels.store * STORAGE_PER_LEVEL
  }

  function rates({levels, islands: visited}) {
    const producers = {wood: levels.mill, stone: levels.quarry, gold: levels.market}
    return resources(key => BASE_RATES[key] * producers[key] + visited.filter(id => islands[id].bonus === key).length)
  }

  function cost({levels}, id) {
    if (typeof id !== 'string' || !Object.hasOwn(PRICES, id) || levels[id] >= MAX_LEVEL) return null
    return resources(key => PRICES[id][key] * COST_MULTIPLIERS[levels[id] - 1])
  }

  const isCount = n => Number.isSafeInteger(n) && n >= 0
  const isIsland = id => isCount(id) && id < islands.length
  const validStock = (data, limit) => RESOURCES.every(k => isCount(data?.[k]) && data[k] <= limit)

  function validate(state) {
    if (!isCount(state?.seconds)) return false
    const {levels, islands: visited, history, earned, spent} = state
    if (!Object.keys(BUILDINGS).every(id => isCount(levels?.[id]) && levels[id] >= 1 && levels[id] <= MAX_LEVEL)) return false
    if (!Array.isArray(visited) || visited.length > islands.length || !visited.every(isIsland)) return false
    if (new Set(visited).size !== visited.length) return false
    const limit = capacity(state)
    if (!validStock(state, limit) || !validStock(spent, MAX_SPENT) || !validStock(earned, MAX_SPENT + limit)) return false
    // 账本的实收不可能高于历史支出加上当前库存。
    if (RESOURCES.some(k => earned[k] - spent[k] > state[k])) return false
    if (!Array.isArray(history) || !history.length || history.length > HISTORY_LIMIT) return false
    return history.every((row, i) => validStock(row, limit) && isCount(row.seconds) &&
      row.seconds <= state.seconds && (!i || row.seconds >= history[i - 1].seconds))
  }

  function reject(state, message) {
    return {state, ok: false, message}
  }

  function accept(state, message) {
    const {seconds, wood, stone, gold} = state
    const history = [...state.history, {seconds, wood, stone, gold}].slice(-HISTORY_LIMIT)
    return {state: {...state, history}, ok: true, message}
  }

  function receive(state, income) {
    const stock = resources(k => Math.min(capacity(state), state[k] + income[k]))
    const earned = resources(k => state.earned[k] + (stock[k] - state[k]))
    return {...state, ...stock, earned}
  }

  function produce(state, seconds) {
    if (!isCount(seconds) || !seconds || !isCount(state.seconds + seconds)) return reject(state, '无效的生产时长')
    const rate = rates(state)
    const next = receive(state, resources(k => rate[k] * seconds))
    return accept({...next, seconds: state.seconds + seconds}, '')
  }

  function pay(state, price, complete) {
    if (RESOURCES.some(k => price[k] > capacity(state))) return reject(state, '请先升级仓库')
    if (RESOURCES.some(k => price[k] > state[k])) return reject(state, '资源不足，请等待生产')
    const stock = resources(k => state[k] - price[k])
    const spent = resources(k => state.spent[k] + price[k])
    return complete({...state, ...stock, spent})
  }

  function upgrade(state, id) {
    if (typeof id !== 'string' || !Object.hasOwn(BUILDINGS, id)) return reject(state, '未知建筑')
    const price = cost(state, id)
    if (!price) return reject(state, '建筑已满级')
    const levels = {...state.levels, [id]: state.levels[id] + 1}
    return pay(state, price, paid => accept({...paid, levels}, BUILDINGS[id] + '升至 ' + levels[id] + ' 级'))
  }

  function explore(state, {id, roll}) {
    if (!isIsland(id) || !Number.isFinite(roll) || roll < 0 || roll >= 1) return reject(state, '无效的航行参数')
    if (state.islands.includes(id)) return reject(state, '已探索这座岛屿')
    const destination = islands[id]
    const event = EVENTS[Math.floor(roll * EVENTS.length)]
    return pay(state, destination.cost, paid => {
      const next = receive(paid, resources(k => k === event.key ? event.amount : 0))
      const amount = next[event.key] - paid[event.key]
      const message = destination.name + ' · ' + event.name + '，' + LABELS[event.key] + ' +' + amount
      return accept({...next, islands: [...state.islands, id]}, message)
    })
  }

  function step(state, action) {
    if (!validate(state)) return reject(state, '存档数据异常')
    switch (action?.type) {
      case 'tick': return produce(state, action.seconds)
      case 'upgrade': return upgrade(state, action.id)
      case 'explore': return explore(state, action)
      default: return reject(state, '未知操作')
    }
  }

  const Game = Object.freeze({initial, step, validate, capacity, rates, cost, islands, MAX_LEVEL})
  globalThis.Game = Game
  if (typeof module !== 'undefined') module.exports = Game
})()
