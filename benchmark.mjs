import assert from 'node:assert/strict'
import {cpus} from 'node:os'
import {field} from './samples.mjs'
import {solve} from './core.mjs'
import {analyse} from './io.mjs'

const seed=2013127
let state=seed
function rand(n){
  state=(Math.imul(1664525,state)+1013904223)>>>0
  return Math.floor(state/4294967296*n)
}
function generate(i){
  const zones=field.zones.map(z=>({
    flow:10+rand(16),max:6+rand(6),
    depth:z.depth.map(v=>Math.floor(v*(70+rand(61))/100))
  }))
  return {...field,zones,budget:250+rand(400),ceiling:350+rand(501),
    target:200+rand(201),loss:i%10===0?0:10+rand(61)}
}
function trial(input){
  const r=analyse(input)
  const policies={}
  for(const k of ['plan','equal','greedy','nominal']){
    const p=r[k]
    assert(p.ok&&p.score<=r.plan.score)
    const matched=r.frontier.findLast(row=>row.litres<=p.litres)
    const matchedGain=(matched.score-p.score)/(input.rows*input.cols/4*10000*input.test)
    assert(matchedGain>=0)
    policies[k]={matchedGain,matchedLitres:matched.litres,litres:p.litres,low:p.lowMM,nominal:p.cases[0].lowMM,
      score:p.score,minutes:p.minutes,meets:p.meets}
  }
  return {input,policies}
}
function compare(){
  const trials=Array.from({length:120},(_,i)=>trial(generate(i)))
  const stats={}
  for(const k of Object.keys(trials[0].policies)){
    const a=trials.map(t=>t.policies[k])
    const average=field=>a.reduce((s,r)=>s+r[field],0)/a.length
    stats[k]={matchedWins:a.filter(p=>p.matchedGain>0).length,matchedGain:average('matchedGain'),litres:average('litres'),worstLow:average('low'),normalLow:average('nominal'),
      hits:a.filter(p=>p.meets).length,behind:a.filter((p,i)=>p.score<trials[i].policies.plan.score).length}
  }
  const differential=trials.map(({policies:p})=>p.plan.low-p.nominal.low)
  return {seed,stats,maxDifferenceIndex:differential.indexOf(Math.max(...differential)),trials}
}
function timing(){
  const x={...field,ceiling:1400,budget:940,zones:[
    ...field.zones.map(z=>({...z,max:16})),
    {flow:16,max:16,depth:field.zones[1].depth.slice().reverse()}]}
  const records={}
  for(const [k,input] of Object.entries({field,stress:x})){
    const expected=solve(input)
    const ms={}
    for(const cuts of [true,false]){
      assert.deepEqual(solve(input,{cuts}).frontier,expected.frontier)
      const times=[]
      for(let i=0;i<5;i++){
        const t=performance.now(),r=solve(input,{cuts})
        times.push(performance.now()-t)
        assert.deepEqual(r.frontier,expected.frontier)
      }
      ms[cuts?'cached':'uncached']=times
      if(cuts)assert(Math.max(...times)<5000)
    }
    records[k]={input,tuples:input.zones.reduce((p,z)=>p*(1+z.max),1),counts:expected.counts,
      points:expected.frontier.length,best:expected.frontier.at(-1),ms}
  }
  const peakKiB=process.resourceUsage().maxRSS
  assert(peakKiB<250*1024)
  return {node:process.version,cpu:cpus()[0].model,platform:process.platform,peakKiB,records}
}
console.log(JSON.stringify(process.argv[2]==='--scores'?compare():timing(),null,2))
