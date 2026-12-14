const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href

async function check(page){
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  page.setDefaultTimeout(4000)
  await page.goto(url)
  await page.waitForSelector('#map.ready')
  const now=Date.now()
  await page.clock.setFixedTime(now+100000)
  await page.waitForFunction(()=>document.querySelectorAll('.counter')[1].innerText.includes('已满'))
  await click('基地建设')
  for(const time of [200,500]){
    await click('升级仓库')
    await page.clock.setFixedTime(now+time*1000)
  }
  await click('关闭')
  for(const [i,name] of ['松涛岛','白礁岛','日晖岛','雾森岛','星岬岛'].entries()){
    await page.clock.setFixedTime(now+(i+2)*500000)
    await click(name)
    await click('确认出航')
  }
  assert.equal(await page.locator('.visited').count(),5)
  await click('星岬岛')
  assert.match(await page.locator('dialog').innerText(),/已开通/)
  await click('关闭')
  await page.clock.setFixedTime(now+4000000)
  await page.reload()
  await page.waitForSelector('#map.ready')
  assert.match(await page.locator('#stock').innerText(),/600/)
  assert.match(await page.locator('#goal').innerText(),/全部开通/)
  await page.evaluate(()=>localStorage.setItem('expedition.v1','bad'))
  await page.reload()
  assert.match(await page.locator('#notice').innerText(),/临时游戏/)
  assert.equal(await page.evaluate(()=>localStorage.getItem('expedition.v1')),'bad')
  console.log('五岛航线、离线生产及损坏存档保护通过')
}

async function run(){
  const browser=await chromium.launch({channel:process.env.BROWSER||'msedge'})
  try{await check(await browser.newPage())}
  finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
