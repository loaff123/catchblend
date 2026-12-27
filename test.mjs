import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {solve,audit,work,quarter,validate} from './core.mjs'
import {field,samples,volumes} from './samples.mjs'
import {analyse,files} from './io.mjs'

const zone=(depth=[100,100,100,100])=>({flow:1,max:5,depth})
const simple={rows:2,cols:2,budget:5,test:1,loss:0,target:100,ceiling:500,zones:[zone(),zone()]}
test('sample parity and H-510 audit, including zero mean',()=>{
  for(const [k,v] of Object.entries(samples))assert.deepEqual(JSON.parse(readFileSync('examples/'+k+'.json')),v)
  const q=quarter(volumes)
  assert.equal(q.sum,1030)
  assert.equal(q.low,139)
  assert.equal(q.du,556/1030)
  assert.equal(quarter([0,0,0,0]).du,null)
  for(const a of [[1,2,3],[1,2,3,-1],[1,2,3,NaN]])assert.throws(()=>quarter(a))
})
test('field optimum, least sufficient water and failed request',()=>{
  const r=solve(field)
  assert.equal(r.frontier.length,151)
  assert.equal(r.plan.litres,689)
  assert.equal(r.plan.score,2470700)
  assert.deepEqual(r.plan.minutes,[15,3,17,6])
  assert.equal(r.targetPlan.litres,586)
  assert.equal(solve({...field,budget:585}).plan.meets,false)
  assert.equal(solve({...field,budget:586}).plan.meets,true)
  assert.equal(solve(samples.blocked).targetPlan,null)
})
test('every breakpoint is feasible and improves, even without cached bounds',()=>{
  for(const v of Object.values(samples)){
    const r=solve(v)
    assert.deepEqual(solve(v,{cuts:false}).frontier,r.frontier)
    let last=-1,amount=-1
    for(const p of r.frontier){
      const a=audit(v,p.minutes)
      assert(a.ok&&a.score===p.score&&a.litres===p.litres)
      assert(p.score>last&&p.litres>amount)
      last=p.score
      amount=p.litres
    }
  }
})
test('equal scores use less water and lexicographically earlier minutes',()=>{
  const r=solve(simple)
  assert.deepEqual(r.plan.minutes,[0,5])
  assert.equal(r.counts.candidates,21)
  const dead={...simple,zones:[zone([0,10,10,10])]}
  const a=solve(dead)
  assert.equal(a.plan.litres,0)
  assert.deepEqual(a.frontier,[{litres:0,score:0,minutes:[0]}])
})
test('wet cap includes equality. No feasible nonzero minutes can still return a plan',()=>{
  assert.equal(audit(simple,[3,2]).ok,true)
  assert.equal(audit(simple,[4,2]).ok,false)
  assert.equal(solve({...simple,ceiling:99}).plan.litres,0)
})
test('dry members change, using nominal members would overstate performance',()=>{
  const r=solve(field).plan
  const c=r.cases[r.worst]
  assert.equal(r.worst,3)
  assert.deepEqual(c.dry,[6,4,24,5,23,18])
  const incorrect=r.cases[0].dry.reduce((s,i)=>s+c.depthMM[i-1],0)/6
  assert(incorrect>r.lowMM+.1)
})
test('one common weak zone is different from losing a different zone per point',()=>{
  const input={...simple,rows:2,cols:4,loss:100,zones:[
    zone([0,100,100,100,100,100,100,100]),zone([100,0,100,100,100,100,100,100])]}
  const r=audit(input,[1,1])
  assert.equal(r.lowMM,.5)
  const falseMap=r.cases[0].depthMM.map((_,i)=>Math.min(...r.cases.map(c=>c.depthMM[i])))
  assert.equal(quarter(falseMap).lowMean,0)
})
test('nominal optimisation can cost resilience, no benefit at zero loss',()=>{
  const a=analyse(field), b=analyse({...field,loss:0})
  assert(a.plan.score>a.nominal.score)
  assert(a.plan.cases[0].score<a.nominal.cases[0].score)
  assert.deepEqual(b.plan,b.nominal)
})
test('tampering exposes time, litre and wet limits in the same audit',()=>{
  const a=audit(field,[22,22,22,22])
  assert.equal(a.ok,false)
  assert.equal(a.meets,false)
  assert.equal(a.violations.filter(v=>v.limit==='minutes').length,4)
  assert.equal(a.violations.find(v=>v.limit==='litres').excess,828)
  assert(a.violations.some(v=>v.limit==='wet'))
  assert.deepEqual(audit(field,[15,3,20,6]),JSON.parse(readFileSync('evidence/rejected.json')))
})
test('a tiny shortfall remains a failure when depths round to the same display',()=>{
  const x={...simple,loss:2,test:60,budget:1,ceiling:5,target:1,zones:[zone([61,61,61,61])]}
  const r=solve(x)
  assert.equal(r.targetPlan,null)
  assert(r.shortfallMM>0&&r.shortfallMM<.0001)
  assert.equal(r.plan.meets,false)
})
test('guard malformed shapes and reject excess work before enumeration',()=>{
  for(const patch of [{test:0},{loss:101},{loss:.1},{zones:[]},{rows:3,cols:3},{target:0},
    {cols:8},{zones:[zone([0,NaN,2,3])]},{zones:[{...zone(),flow:0}]},{extra:'key'}])
    assert.throws(()=>validate({...simple,...patch}))
  assert.throws(()=>work({...simple,zones:Array(6).fill({...zone(),max:60}),budget:500}),/Work limit/)
  assert.throws(()=>audit(simple,[2,-1]))
  assert.throws(()=>audit(simple,[2]))
})
test('invalid schedules stay invalid through export',()=>{
  const report=files(field,analyse(field),audit(field,[15,3,20,6]))
  assert.equal(JSON.parse(report['audit.json']).ok,false)
  assert.match(report['schedules.csv'],/inspected,737,[^,]+,0,0,/)
  assert.equal(report['field.csv'].trim().split('\n').length,121)
})
test('CLI separates malformed input and out-of-policy schedules',()=>{
  function code(...args){return spawnSync(process.execPath,['cli.mjs',...args]).status}
  assert.equal(code('check','examples/field.json','15,3,20,6'),3)
  assert.equal(code('check','examples/field.json','15,3,17,6'),0)
  assert.equal(code('check','examples/field.json','15,3,,6'),2)
  assert.equal(code('solve','examples/broken.json'),2)
  assert.equal(code('demo','extra'),2)
})
