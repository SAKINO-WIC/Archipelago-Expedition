'use strict'

const $ = selector => document.querySelector(selector)
const icon = id => '<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
const KEYS = ['wood','stone','gold']
const NAMES = {wood:'木材',stone:'石材',gold:'金币'}
const BUILDINGS = {mill:'伐木场',quarry:'采石场',market:'市场',store:'仓库'}
const POINTS = [[19,32],[80,31],[87,56],[18,84],[70,84]]
const SAVE = 'expedition.v1'
const SECOND = 1000
const TOAST_MS = 3500
const dialog = $('dialog')
const map = $('#map')
const {context:ctx} = kontra.init($('canvas'))
let timer, panel, storageBlocked = false, lastPanel = '', pressing = false
let state = loadGame()
let last = Date.now()

function notify(text) {
  clearTimeout(timer)
  $('#notice').textContent = text
  timer = setTimeout(()=>$('#notice').textContent='',TOAST_MS)
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE)
    if (!raw) return Game.initial()
    const {data,time} = JSON.parse(raw)
    if (!Game.validate(data) || !Number.isSafeInteger(time) || time<0) throw Error('存档格式错误')
    const elapsed = Math.floor((Date.now()-time)/SECOND)
    if (elapsed<1) return data
    const result = Game.step(data,{type:'tick',seconds:elapsed})
    if (!result.ok) throw Error(result.message)
    notify('离线生产已结算 · '+elapsed+' 秒，库存受仓库上限限制')
    return result.state
  } catch (error) {
    console.warn('读取存档失败',error)
    storageBlocked = true
    notify('无法读取存档，本次为临时游戏，原存档已保留')
    return Game.initial()
  }
}

function save() {
  if (storageBlocked) return
  try {
    localStorage.setItem(SAVE,JSON.stringify({data:state,time:last}))
  } catch (error) {
    storageBlocked = true
    console.warn('自动保存失败',error)
    notify('浏览器未能保存进度，请检查存储权限')
  }
}

function stock(price) {
  return '<div class="price">'+KEYS.map(k=>'<span class="'+(state[k]<price[k]?'short':'')+'">'+
    icon(k)+price[k]+'</span>').join('')+'</div>'
}

function requirement(price) {
  if (Object.values(price).some(n=>n>Game.capacity(state))) return '请先升级仓库'
  const rate = Game.rates(state)
  const wait = Math.max(...KEYS.map(k=>Math.ceil((price[k]-state[k])/rate[k])))
  return wait>0?'还需 '+wait+' 秒':''
}

function base() {
  const rows = Object.entries(BUILDINGS).map(([id,name],i)=>{
    const level = state.levels[id]
    const price = Game.cost(state,id)
    const benefit = i===3?'各资源上限 +200':NAMES[KEYS[i]]+' +'+(i===0?3:2)+'/秒'
    const info = price?stock(price)+'<small>'+benefit+'</small>':'已满级'
    const hint = price?requirement(price):''
    return '<div class="row"><div><b>'+name+' Lv.'+level+'</b>'+info+'</div>'+
      (price?'<div><button class="gold" aria-label="升级'+name+'" data-up="'+id+'" '+(hint?'disabled':'')+
      '>升级</button><small>'+hint+'</small></div>':'')+'</div>'
  })
  return '<h2 id="title">晨曦港 · 基地建设</h2><p>每种资源最多储存 '+Game.capacity(state)+' 单位</p>'+rows.join('')
}

function destination(id) {
  const {name,cost,bonus} = Game.islands[id]
  const visited = state.islands.includes(id)
  const hint = requirement(cost)
  const benefit = NAMES[bonus]+'产量永久 +1 / 秒'
  return '<h2 id="title">'+name+'</h2><p>'+benefit+'</p>'+
    (visited?'<p>航线已开通，收益已计入港口产量。</p>':
    '<p>首次抵达可触发一次随机事件，额外获得物资。</p><b>出航费用</b>'+stock(cost)+
    '<p class="hint">'+hint+'</p><button class="gold" data-go="'+id+'" '+(hint?'disabled':'')+'>'+
    icon('sail')+'确认出航</button>')
}

function stats() {
  const colors = ['#75efb9','#b5cfff','#ffd257']
  const lines = KEYS.map((k,i)=>{
    const coords = state.history.map((row,j)=>[j*380/Math.max(1,state.history.length-1),120-row[k]*115/Game.capacity(state)].join(','))
    return '<polyline stroke="'+colors[i]+'" fill="none" stroke-width="3" points="'+coords.join(' ')+'"/>'
  })
  return '<h2 id="title">经营统计</h2><p>库存趋势 · 最近 '+state.history.length+' 次结算</p>'+
    '<svg class="trend" viewBox="-5 0 390 125">'+lines.join('')+'</svg>'+
    '<div class="row">资源<span>库存</span><span>累计入库</span><span>累计支出</span></div>'+
    KEYS.map((k,i)=>'<div class="row"><b><span style="background:#153f55;color:'+colors[i]+'"> ● </span> '+NAMES[k]+
    '</b><span>'+state[k]+'</span><span>'+state.earned[k]+'</span><span>'+state.spent[k]+'</span></div>').join('')+
    '<a class="gold" href="数值模拟工具/index.html">打开数值模拟器 ↗</a>'
}

function content() {
  if (panel==='base') return base()
  if (panel==='stats') return stats()
  if (panel==='help') return '<h2 id="title">航海指南</h2><p>① 点击海图上的松涛岛或左下角任务，确认出航。小屏幕可以左右滑动海图。</p><p>② 港口每秒自动生产。升级伐木场、采石场和市场可提高产量，仓库满了就无法继续入库。</p><p>③ 开通全部五条航线。远方岛屿需要更大的仓库，记得提前扩建。</p><p>进度自动保存在当前浏览器。右上角柱状图可查看经营统计和模拟器。</p>'
  return destination(panel)
}

function drawPanel() {
  const markup = content()
  if (pressing || markup===lastPanel) return
  lastPanel = markup
  const active = document.activeElement.dataset.up
  const scroll = dialog.scrollTop
  $('article').innerHTML = markup
  if (active && Object.hasOwn(BUILDINGS,active)) $('[data-up="'+active+'"]')?.focus({preventScroll:true})
  dialog.scrollTop = scroll
}

function show(name) {
  panel = name
  drawPanel()
  dialog.showModal()
}

function render() {
  const rates = Game.rates(state)
  $('#stock').innerHTML = KEYS.map(k=>'<div class="counter" title="'+NAMES[k]+' / 上限 '+Game.capacity(state)+'">'+
    icon(k)+state[k]+'<small>'+(state[k]>=Game.capacity(state)?'已满':'+'+rates[k]+'/s')+'</small></div>').join('')
  const next = Game.islands.findIndex((_,i)=>!state.islands.includes(i))
  const expand = next>=0 && requirement(Game.islands[next].cost)==='请先升级仓库'
  const goal = next<0?'群岛航线已全部开通':expand?'升级仓库，准备远航':'探索'+Game.islands[next].name
  $('#goal').innerHTML = icon('flag')+'<span><small>航海任务　'+state.islands.length+' / 5</small>'+goal+'</span>›'
  $('#goal').onclick = ()=>show(next<0?'stats':expand?'base':next)
  document.querySelectorAll('.pin').forEach((pin,i)=>{
    const found = state.islands.includes(i)
    pin.classList.toggle('visited',found)
    pin.firstChild.textContent = found?'✓':'?'
  })
  if (dialog.open && panel!=='help') drawPanel()
}

function dispatch(action) {
  const result = Game.step(state,action)
  if (!result.ok) return notify(result.message)
  state = result.state
  if (action.type!=='tick') {
    dialog.close()
    notify(result.message)
    if (action.type==='upgrade') {
      show('base')
      dialog.append(document.getElementById("notice"))
    }
    drawSea()
  }
  render()
  save()
}

function drawSea() {
  ctx.clearRect(0,0,1600,1000)
  POINTS.forEach(([x,y],id)=>{
    const found = state.islands.includes(id)
    const cx=x*16, cy=y*10-110
    ctx.save()
    if (!found) {
      ctx.translate(cx,cy)
      ctx.scale(1.65,1)
      const fog = ctx.createRadialGradient(0,0,20,0,0,155)
      fog.addColorStop(0,'rgba(225,248,255,.64)')
      fog.addColorStop(1,'rgba(225,248,255,0)')
      ctx.fillStyle=fog
      ctx.fillRect(-160,-160,320,320)
    } else {
      ctx.beginPath()
      ctx.moveTo(752,610)
      ctx.quadraticCurveTo(cx,640,cx,y*10)
      ctx.setLineDash([5,14])
      ctx.strokeStyle='#fff8bb'
      ctx.lineWidth=5
      ctx.lineCap='round'
      ctx.stroke()
    }
    ctx.restore()
  })
}

function update() {
  const seconds = Math.floor((Date.now()-last)/SECOND)
  if (seconds<=0) return
  last+=seconds*SECOND
  dispatch({type:'tick',seconds})
}

function setup() {
  POINTS.forEach(([x,y],i)=>{
    const name=Game.islands[i].name
    map.insertAdjacentHTML('beforeend','<button class="pin" aria-label="'+name+'" data-island="'+i+
      '" style="left:'+x+'%;top:'+y+'%"><b>?</b>'+name+'</button>')
  })
  dialog.addEventListener('close',()=>{
    if (!dialog.open) document.body.append(document.getElementById("notice"))
  })
  dialog.addEventListener('pointerdown',()=>pressing=true)
  for (const event of ['pointerup','pointercancel','blur']) {
    window.addEventListener(event,()=>pressing=false)
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('button')
    if (!button) return
    const {panel,island,up,go}=button.dataset
    if (button.id==='close') dialog.close()
    if (panel) show(panel)
    if (island) show(Number(island))
    if (up) dispatch({type:'upgrade',id:up})
    if (go) dispatch({type:'explore',id:Number(go),roll:Math.random()})
  })
  $('main').scrollLeft=(map.offsetWidth-innerWidth)/2
  drawSea()
  render()
  save()
  kontra.GameLoop({fps:10,clearCanvas:false,update,render(){}}).start()
  map.classList.add('ready')
}
setup()
