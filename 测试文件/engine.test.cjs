'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const Game = require('../游戏源码/engine.js')

const tick = (state, seconds) => Game.step(state, {type: 'tick', seconds})
const upgrade = (state, id) => Game.step(state, {type: 'upgrade', id})
const explore = (state, id, roll = 0) => Game.step(state, {type: 'explore', id, roll})
const keys = ['wood', 'stone', 'gold']

test('新游戏的库存、产速、仓储和快照一致', () => {
  const start = Game.initial()
  assert.equal(Game.validate(start), true)
  assert.deepEqual(start.history, [{seconds: 0, wood: 90, stone: 60, gold: 80}])
  assert.deepEqual(Game.rates(start), {wood: 3, stone: 2, gold: 2})
  assert.equal(Game.capacity(start), 200)
})

test('生产按整秒增加，满仓仅计入实收资源，不修改上一个状态', () => {
  const start = Game.initial()
  const {state} = tick(start, 100)
  assert.equal(state.seconds, 100)
  assert.deepEqual(state.earned, {wood: 110, stone: 140, gold: 120})
  assert.deepEqual(state.history.at(-1), {seconds: 100, wood: 200, stone: 200, gold: 200})
  assert.deepEqual(tick(state, 1).state.earned, state.earned)
  assert.deepEqual(start, Game.initial())
})

test('升级对应建筑提高产出或仓储，三种成本按报价一次扣除', () => {
  const start = Game.initial()
  for (const [id, key] of [['mill', 'wood'], ['quarry', 'stone'], ['market', 'gold'], ['store']]) {
    const cost = Game.cost(start, id)
    const {state, ok} = upgrade(start, id)
    assert.ok(ok)
    assert.deepEqual(state.spent, cost)
    for (const k of keys) assert.equal(state[k], start[k] - cost[k])
    if (key) assert.ok(Game.rates(state)[key] > Game.rates(start)[key])
    else assert.equal(Game.capacity(state), 400)
    assert.equal(state.levels[id], 2)
  }
  assert.deepEqual(start, Game.initial())
})

test('资源不足或容量不足不扣费，拒绝非法动作', () => {
  const start = Game.initial()
  const low = upgrade(start, 'store').state
  assert.equal(upgrade(low, 'store').ok, false)
  assert.match(explore(start, 2).message, /不足/)
  assert.match(explore(start, 4).message, /仓/)
  const actions = [null, {}, {type: 'upgrade', id: '__proto__'},
    ...[0, -1, 0.5, Infinity, '3'].map(seconds => ({type: 'tick', seconds})),
    ...[-1, '1', 5].map(id => ({type: 'explore', id, roll: 0})),
    ...[-1, 1, NaN, undefined].map(roll => ({type: 'explore', id: 0, roll}))]
  for (const action of actions) {
    const result = Game.step(start, action)
    assert.equal(result.ok, false)
    assert.ok(result.message)
    assert.equal(result.state, start)
  }
})

test('探索事件可复现，奖励计入实收，重复出航不扣费', () => {
  const start = Game.initial()
  const events = [0, 0.5, 0.99].map(roll => explore(start, 0, roll))
  assert.equal(new Set(events.map(e => e.message)).size, 3)
  for (const {state, ok} of events) {
    assert.ok(ok)
    assert.deepEqual(state.islands, [0])
    assert.equal(Game.rates(state).wood, 4)
    assert.deepEqual(state.spent, Game.islands[0].cost)
    assert.ok(Object.values(state.earned).some(n => n > 0))
    assert.equal(explore(state, 0).state, state)
  }
  assert.deepEqual(start, Game.initial())
})

test('损坏存档被拒绝，序列化读回后仍可继续', () => {
  const start = Game.initial()
  const invalid = [null, [], {}, ...[
    {seconds: -1}, {wood: 201}, {gold: 10.1}, {stone: -1}, {spent: null}, {earned: {}},
    {earned: {...start.earned, wood: start.wood + 1}},
    {history: []}, {history: [null]}, {history: [{...start.history[0], seconds: 1}]},
    {islands: [0, 0]}, {islands: ['1']}, {islands: [99]}, {levels: null},
    {levels: {...start.levels, store: 6}}
  ].map(patch => ({...start, ...patch}))]
  for (const save of invalid) assert.equal(Game.validate(save), false)
  assert.ok(tick(JSON.parse(JSON.stringify(start)), 1).ok)
})

test('持续经营可到满级并探索全部岛屿，库存与收支守恒，趋势有界', () => {
  const actions = [
    ...Object.keys(Game.initial().levels).reverse().flatMap(id =>
      Array.from({length: Game.MAX_LEVEL - 1}, () => ({type: 'upgrade', id}))),
    ...Game.islands.map((_, id) => ({type: 'explore', id, roll: 0.9}))
  ]
  const final = actions.reduce((previous, action) => {
    const full = tick(previous, 1000).state
    const {ok, state} = Game.step(full, action)
    assert.ok(ok)
    assert.ok(Game.validate(state))
    return state
  }, Game.initial())
  for (const id of Object.keys(final.levels)) {
    assert.equal(Game.cost(final, id), null)
    assert.equal(upgrade(final, id).ok, false)
  }
  for (const k of keys) {
    assert.equal(final[k], Game.initial()[k] + final.earned[k] - final.spent[k])
  }
  assert.equal(final.islands.length, 5)
  const long = Array.from({length: 100}).reduce(s => tick(s, 1).state, final)
  assert.equal(long.history.length, 60)
  assert.equal(Game.validate(long), true)
})

test('无效存档不会进入结算，超过安全整数范围的账本不可继续', () => {
  assert.equal(tick(null, 1).ok, false)
  const start = Game.initial()
  const max = Number.MAX_SAFE_INTEGER
  const overflow = {...start, earned: {...start.earned, wood: max}}
  assert.equal(tick(overflow, 1).ok, false)
  const both = {...overflow, spent: {...start.spent, wood: max}}
  assert.equal(tick(both, 1).ok, false)
  assert.equal(tick({...start, seconds: max}, 1).ok, false)
})

test('满仓出海只计实际入库的事件奖励', () => {
  const full = tick(Game.initial(), 100).state
  const {state, message} = explore(full, 0, 0.5)
  assert.equal(state.stone, 200)
  assert.equal(state.earned.stone - full.earned.stone, 10)
  assert.match(message, /石材 \+10$/)
})
