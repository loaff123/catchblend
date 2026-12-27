import {readFileSync,readSync,statSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {solve,audit,quarter,work,controls} from './core.mjs'
import {field,volumes} from './samples.mjs'
function file(path){
  const st=statSync(path)
  if(!st.isFile()||st.size>16384)throw Error('Expected JSON file ≤16 KiB')
  return JSON.parse(readFileSync(path,'utf8'))
}
function batch(){
  const buf=Buffer.alloc(131073)
  let n=0,k
  while((k=readSync(0,buf,n,buf.length-n,null))>0){
    n+=k
    if(n>131072)throw Error('batch size')
  }
  const inputs=JSON.parse(buf.toString('utf8',0,n))
  if(!Array.isArray(inputs)||!inputs.length||inputs.length>32||
    inputs.reduce((s,v)=>s+work(v).units,0)>700000000)throw Error('batch limits')
  return inputs.map(x=>({frontier:solve(x).frontier}))
}
async function main(args){
  const [cmd,path,dest]=args
  if(args.length===1){
    if(cmd==='batch')return batch()
    if(cmd==='audit'){
      const q=quarter(volumes)
      return {...q,dry:q.dry.map(i=>i+1)}
    }
    if(cmd==='demo'){
      const {plan,targetPlan}=solve(field)
      const {equal,greedy}=controls(field)
      return {minutes:plan.minutes,litres:plan.litres,lowMM:plan.lowMM,worstZone:plan.worst,
        equalMM:equal.lowMM,greedyMM:greedy.lowMM,targetPlan}
    }
  }
  if(args.length===2&&cmd==='solve')return solve(file(path))
  if(args.length===3&&cmd==='check'){
    if(!/^\d+(,\d+)*$/.test(dest))throw Error('comma separated minutes')
    const r=audit(file(path),dest.split(',').map(Number))
    if(!r.ok)process.exitCode=3
    return r
  }
  if(args.length===3&&cmd==='export'){
    const {files,analyse}=await import('./io.mjs')
    const x=file(path), r=analyse(x), contents=files(x,r)
    mkdirSync(dest)
    for(const [name,body] of Object.entries(contents))writeFileSync(join(dest,name),body,{flag:'wx'})
    return {minutes:r.plan.minutes,meets:r.plan.meets}
  }
  throw Error('demo | audit | solve FILE | check FILE 1,2,3 | export FILE NEW_DIR | batch')
}
try {console.log(JSON.stringify(await main(process.argv.slice(2)),null,2))}
catch(e){process.exitCode=2;console.error(e.message)}
