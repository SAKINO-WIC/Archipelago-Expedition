(() => {
  "use strict"
  const get = id => document.getElementById(id)
  const tabs = [...document.querySelectorAll(".tabs button")]
  const BUILDINGS = { mill: "伐木场", quarry: "采石场", market: "市场", store: "仓库" }
  const DEFAULTS = { mill: 2, quarry: 1, market: 1, store: 2, seconds: 60 }

  function addSlider(id, title, min, max) {
    const label = document.createElement("label")
    const text = document.createElement("span")
    text.className = "row"
    const output = document.createElement("output")
    output.id = id + "-value"
    text.append(title, output)
    const input = document.createElement("input")
    Object.assign(input, { id, min, max, type: "range", value: DEFAULTS[id] })
    input.setAttribute("aria-label", title)
    label.append(text, input)
    get("sliders").append(label)
  }

  function svg(type, attributes, value = "") {
    const node = document.createElementNS("http://www.w3.org/2000/svg", type)
    for (const [key, data] of Object.entries(attributes)) node.setAttribute(key, data)
    node.textContent = value
    return node
  }

  function draw(result, base, key, seconds) {
    const chart = get("chart")
    const left = 39
    const bottom = chart.clientHeight - 28
    const right = chart.clientWidth - 19
    const x = t => left + (right - left) * t / seconds
    const y = count => bottom - (bottom - 22) * count / result.capacity
    const line = data => data.series.map((point, t) => x(t) + "," + y(point[key])).join(" ")
    const caption = { fill: "#d9eff3", "text-anchor": "end" }
    const steps = chart.clientWidth < 420 ? 3 : 5
    const current = line(result)
    const initial = line(base)
    chart.replaceChildren()
    for (let i = 0; i <= 4; i++) {
      const amount = result.capacity * i / 4
      chart.append(
        svg("line", { x1: left, x2: right, y1: y(amount), y2: y(amount), stroke: "#35637b" }),
        svg("text", { ...caption, x: left - 7, y: y(amount) + 4 }, amount)
      )
    }
    for (let i = 0; i <= steps; i++) {
      const t = Math.round(seconds * i / steps)
      chart.append(svg("text", { ...caption, x: x(t), y: bottom + 20, "text-anchor": "middle" }, t + "s"))
    }
    const stroke = { fill: "none", "stroke-width": 3 }
    chart.append(
      svg("polygon", { points: left + "," + bottom + " " + current + " " + right + "," + bottom, fill: "#4be0bc1f" }),
      svg("polyline", { ...stroke, points: current, stroke: "#4be0bc" }),
      svg("polyline", { ...stroke, points: initial, stroke: "#ffce73", "stroke-dasharray": "6 6" }),
      svg("circle", { cx: right, cy: y(result.series.at(-1)[key]), r: 5, fill: "#4be0bc" })
    )
  }

  function summarize(result, base, key, name) {
    const stock = result.series.at(-1)[key]
    const extra = stock - base.series.at(-1)[key]
    const comparison = extra ? "比全 1 级多 " + extra + " 单位" : "与全 1 级持平"
    const full = result.firstFull[key]
    get("stock").textContent = stock
    get("rate").textContent = result.rates[key]
    get("full").textContent = full === null ? "未满" : full + " 秒"
    get("lost").textContent = result.lost[key]
    const tip = result.lost[key]
      ? "提前消耗" + name + "可减少溢出，最迟在第 " + full + " 秒前安排。"
      : "模拟期间产出的" + name + "均可入库。"
    get("insight").textContent = name + "期末库存" + comparison + "。" + tip
    get("chart").setAttribute("aria-label", name + "期末库存" + stock + "，" + comparison)
  }

  function render() {
    const tab = tabs.find(button => button.getAttribute("aria-pressed") === "true")
    const levels = Object.fromEntries(Object.keys(BUILDINGS).map(id => [id, get(id).valueAsNumber]))
    const seconds = get("seconds").valueAsNumber
    const result = Simulation.simulate(levels, seconds)
    const base = Simulation.simulate(Game.initial().levels, seconds)
    for (const [id, level] of Object.entries(levels)) get(id + "-value").value = level + " 级"
    get("seconds-value").value = seconds + " 秒"
    summarize(result, base, tab.value, tab.textContent)
    draw(result, base, tab.value, seconds)
  }

  function update() {
    try {
      render()
      get("error").textContent = ""
    } catch (error) {
      console.error(error)
      get("error").textContent = "模拟失败，请检查建筑等级和时长后重试。"
    }
  }

  if (!globalThis.Game || !globalThis.Simulation) {
    get("error").textContent = "模拟引擎未加载，请检查游戏源码文件是否完整。"
    return
  }
  for (const [id, name] of Object.entries(BUILDINGS)) addSlider(id, name, 1, Game.MAX_LEVEL)
  addSlider("seconds", "模拟时长", Simulation.MIN_SECONDS, Simulation.MAX_SECONDS)
  get("reset").addEventListener("click", () => {
    for (const id of Object.keys(BUILDINGS)) get(id).value = 1
    update()
  })
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      for (const item of tabs) item.setAttribute("aria-pressed", String(item === tab))
      update()
    })
  }
  get("sliders").addEventListener("input", update)
  window.addEventListener("resize", update)
  update()
})()
