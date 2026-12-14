const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href

async function test(browser,width,height) {
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(3500)
  await page.coverage.startJSCoverage({resetOnNavigation:false})
  await page.goto(url)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await page.waitForSelector('#map.ready')
  if(process.env.SHOTS) await page.screenshot({path:path.join(process.env.SHOTS,width+'.png')})
  await click('松涛岛')
  await click('确认出航')
  await page.waitForSelector('[data-island="0"].visited')
  await page.reload()
  await page.waitForSelector('[data-island="0"].visited')
  await click('基地建设')
  await click('升级伐木场')
  assert.match(await page.locator('dialog').innerText(),/伐木场\s*Lv.2/)
  await click('关闭')
  await click('星岬岛')
  assert.match(await page.locator('dialog').innerText(),/升级仓库/)
  await click('关闭')
  await click('经营统计')
  await page.waitForSelector('dialog svg.trend')
  await click('关闭')
  await click('航海指南')
  await click('关闭')
  assert.deepEqual(errors,[])
  console.log(width,'ok')
  await require('../测试文件/coverage.cjs')(page,'app.js')
  await page.close()
}
async function run(){
  const browser=await chromium.launch({channel:process.env.BROWSER||'msedge'})
  try{
    await test(browser,1440,900)
    await test(browser,390,844)
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
