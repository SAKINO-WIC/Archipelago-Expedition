const assert=require('node:assert/strict')

async function report(page,scriptName){
  const entries=await page.coverage.stopJSCoverage()
  const scripts=entries.filter(row=>row.url.endsWith('/'+scriptName))
  assert.ok(scripts.length,scriptName)
  // V8 reports nested ranges. A child branch overrides its parent.
  const combined=new Uint8Array(scripts[0].source.length)
  for(const script of scripts){
    const sample=new Uint8Array(combined.length)
    const ranges=script.functions.flatMap(fn=>fn.ranges)
    const size=r=>r.endOffset-r.startOffset
    for(const r of ranges.toSorted((a,b)=>size(b)-size(a))){
      sample.fill(Number(r.count>0),r.startOffset,r.endOffset)
    }
    sample.forEach((hit,i)=>combined[i]|=hit)
  }
  const percent=100*combined.filter(Boolean).length/combined.length
  console.log(scriptName,'V8 source ranges',percent.toFixed(2)+'%')
  assert.ok(percent>=80)
}
module.exports=report
