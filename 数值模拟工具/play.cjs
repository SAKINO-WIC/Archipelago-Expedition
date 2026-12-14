const { chromium } = require("playwright")
const { pathToFileURL } = require("node:url")
const path = require("node:path")
const assert = require("node:assert/strict")
const url = pathToFileURL(path.resolve(__dirname, "index.html")).href

async function check(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.setDefaultTimeout(3500)
  page.on("pageerror", error => assert.fail(error))
  await page.coverage.startJSCoverage({resetOnNavigation:false})
  await page.goto(url)
  const stock = () => page.locator("#stock").innerText()
  const store = page.getByRole("slider", { name: "仓库" })
  assert.equal(await stock(), "400")
  await page.getByRole("button", { name: "恢复初始等级" }).click()
  assert.equal(await stock(), "200")
  await store.press("ArrowRight")
  assert.equal(await stock(), "270")
  await page.getByRole("button", { name: "石材" }).click()
  assert.equal(await stock(), "180")
  await page.getByRole("slider", { name: "模拟时长" }).press("End")
  assert.equal(await stock(), "400")
  await page.getByRole("button", { name: "金币" }).click()
  await store.press("End")
  assert.equal(await stock(), "680")
  assert.equal(await page.locator("#error").innerText(), "")
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await require('../测试文件/coverage.cjs')(page,'lab.js')
  await page.close()
  console.log(width, "资源模拟器通过")
}

async function run() {
  const browser = await chromium.launch({ channel: process.env.BROWSER || "msedge" })
  try {
    await check(browser, 1440, 900)
    await check(browser, 360, 840)
  } finally {
    await browser.close()
  }
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
