// All optimisation and feasibility comparisons use integer units.
const check=(ok,key)=>{if(!ok)throw Error(key)}
function integer(v,a,b,key){
  check(Number.isInteger(v)&&v>=a&&v<=b,key+' · '+a+'…'+b)
}
function shape(o,keys,name){
  check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&
    keys.every(k=>Object.hasOwn(o,k)),name+' · '+keys.join(', '))
}
export function validate(x){
  shape(x,'rows cols test loss budget ceiling target zones'.split(' '),'input')
  for(const k of ['rows','cols']) integer(x[k],2,8,k)
  const n=x.rows*x.cols
  check(n%4===0,'rows × cols · multiple of 4 / 需要是 4 的倍数')
  integer(x.test,1,60,'test')
  integer(x.loss,0,100,'loss')
  integer(x.budget,1,20000,'budget')
  for(const k of ['ceiling','target'])integer(x[k],1,5000,k)
  check(Array.isArray(x.zones)&&x.zones.length>=1&&x.zones.length<=6,'zones · 1…6')
  for(const [i,z] of x.zones.entries()){
    const key='Z'+(i+1)+' '
    shape(z,['depth','flow','max'],key)
    integer(z.max,1,60,key+'max')
    integer(z.flow,1,200,key+'flow')
    check(Array.isArray(z.depth)&&z.depth.length===n,key+'depth × '+n)
    for(const [j,d] of z.depth.entries()) integer(d,0,5000,key+'#'+(j+1))
  }
  return x
}

// Bounded knapsack counts all tuples that fit the litre limit, before wet limits.
export function work(input){
  const x=validate(input)
  let counts=new Float64Array(x.budget+1)
  counts[0]=1
  for(const z of x.zones){
    const next=counts.slice()
    for(let l=z.flow;l<=x.budget;l++){
      next[l]+=next[l-z.flow]
      if(l>=z.flow*(z.max+1)) next[l]-=counts[l-z.flow*(z.max+1)]
    }
    counts=next
  }
  const candidates=counts.reduce((s,v)=>s+v,0)
  const units=candidates*x.rows*x.cols*x.zones.length
  check(units<=350000000,'Work limit · reduce budget or minutes / 请减少预算或分钟上限')
  return {candidates,units}
}

export function quarter(values){
  check(Array.isArray(values)&&values.length>=4&&values.length<=256&&values.length%4===0,'equal-area groups of 4')
  for(const v of values)check(Number.isFinite(v)&&v>=0&&v<=1e10,'reading')
  const order=Array.from(values.keys()).sort((i,j)=>values[i]-values[j]||i-j)
  const dry=order.slice(0,order.length/4)
  const sum=values.reduce((s,v)=>s+v,0)
  const low=dry.reduce((s,i)=>s+values[i],0)
  return {sum,low,mean:sum/values.length,lowMean:low/dry.length,du:sum?4*low/sum:null,dry}
}

export function audit(input,minutes){
  const x=validate(input), n=x.rows*x.cols
  check(Array.isArray(minutes)&&minutes.length===x.zones.length,'minutes × '+x.zones.length)
  const nominal=Array(n).fill(0), violations=[]
  let litres=0
  for(const [j,z] of x.zones.entries()){
    const t=minutes[j]
    integer(t,0,1440,'Z'+(j+1)+' minutes')
    if(t>z.max)violations.push({limit:'minutes',zone:j+1,excess:t-z.max})
    litres+=t*z.flow
    z.depth.forEach((d,i)=>{nominal[i]+=100*d*t})
  }
  const divisor=x.test*10000
  if(litres>x.budget) violations.push({limit:'litres',excess:litres-x.budget})
  nominal.forEach((v,i)=>{
    const over=v-x.ceiling*100*x.test
    if(over>0)violations.push({limit:'wet',cell:i+1,excess:over/divisor})
  })
  const cases=[nominal,...x.zones.map((z,j)=>nominal.map((v,i)=>v-z.depth[i]*minutes[j]*x.loss))]
    .map((raw,j)=>{
      const stats=quarter(raw)
      return {weak:j,score:stats.low,lowMM:stats.lowMean/divisor,meanMM:stats.mean/divisor,
        du:stats.du,dry:stats.dry.map(i=>i+1),depthMM:raw.map(v=>v/divisor)}
    })
  const worst=cases.reduce((a,b)=>a.score<=b.score?a:b)
  return {minutes:minutes.slice(),litres,ok:!violations.length,violations,cases,worst:worst.weak,
    score:worst.score,lowMM:worst.lowMM,meets:!violations.length&&worst.score>=x.target*100*x.test*(n/4)}
}

// Evaluate a candidate without allocating or sorting the full field for each failure.
function kernel(x){
  const z=x.zones,n=x.rows*x.cols,k=n/4
  const low=new Float64Array(k),ids=new Int32Array(k)
  const cuts=[]
  function remember(j){
    const coefficients=z.map((zone,a)=>{
      let sum=0
      for(const i of ids)sum+=zone.depth[i]
      return sum*(a===j?100-x.loss:100)
    })
    cuts.unshift(coefficients)
    if(cuts.length>12)cuts.pop()
  }
  function score(t,d,bound,useCuts){
    // Any previously seen dry subset and failure give a valid upper bound.
    if(useCuts)for(const c of cuts){
      let upper=0
      for(let a=0;a<z.length;a++)upper+=t[a]*c[a]
      if(upper<=bound)return -1
    }
    let best=Infinity
    for(let j=0;j<(x.loss?z.length:1);j++){
      const penalty=x.loss*t[j],depth=z[j].depth
      low.fill(Infinity)
      for(let i=0;i<n;i++){
        const v=d[i]*100-penalty*depth[i]
        if(v>=low[k-1]) continue
        let a=k-1
        while(a>0&&low[a-1]>v){
          low[a]=low[a-1]
          ids[a]=ids[a-1]
          a--
        }
        low[a]=v
        ids[a]=i
      }
      let sum=0
      for(let a=0;a<k;a++)sum+=low[a]
      if(sum<=bound){
        if(useCuts)remember(j)
        return -1
      }
      best=Math.min(sum,best)
    }
    return best
  }
  return score
}

export function solve(input,{cuts=true}={}){
  const {candidates}=work(input)
  const x=input,z=x.zones,n=x.rows*x.cols,m=z.length,cap=x.ceiling*x.test
  const t=Array(m).fill(0), d=new Float64Array(n)
  const best=Array(x.budget+1),tree=new Float64Array(x.budget+2).fill(-1)
  const score=kernel(x)
  let feasible=0,updates=0
  function visit(a,litres){
    if(a===m){
      feasible++
      // Lexicographic traversal gives the first tied tuple priority at equal cost.
      let bound=-1
      for(let b=litres+1;b>0;b-=b&-b)bound=Math.max(bound,tree[b])
      const v=score(t,d,bound,cuts)
      if(v<0)return
      updates++
      best[litres]={litres,score:v,minutes:t.slice()}
      for(let b=litres+1;b<tree.length;b+=b&-b)tree[b]=Math.max(v,tree[b])
      return
    }
    const {flow,max,depth}=z[a]
    let last=Math.min(max,Math.floor((x.budget-litres)/flow))
    for(let i=0;i<n;i++)if(depth[i])last=Math.min(last,Math.floor((cap-d[i])/depth[i]))
    for(let b=0;b<=last;b++){
      t[a]=b
      if(b)for(let i=0;i<n;i++)d[i]+=depth[i]
      visit(a+1,litres+b*flow)
    }
    for(let i=0;i<n;i++)d[i]-=last*depth[i]
  }
  visit(0,0)
  const frontier=[]
  for(const row of best)if(row&&(!frontier.length||row.score>frontier.at(-1).score)) frontier.push(row)
  const goal=x.target*x.test*100*(n/4)
  const targetPlan=frontier.find(r=>r.score>=goal)??null
  const plan=audit(x,frontier.at(-1).minutes)
  check(plan.ok&&plan.score===frontier.at(-1).score,'internal replay')
  const shortfallMM=Math.max(0,goal-plan.score)/(x.test*10000*n/4)
  return {frontier,plan,targetPlan,shortfallMM,counts:{candidates,feasible,updates}}
}

export function controls(x){
  validate(x)
  const zeros=x.zones.map(()=>0)
  let equal=audit(x,zeros),greedy=equal
  for(let t=1;t<=Math.min(...x.zones.map(z=>z.max));t++){
    const next=audit(x,zeros.map(()=>t))
    if(!next.ok)break
    equal=next
  }
  // Keep pursuing coverage even on plateaus, using total nominal catch as secondary gain.
  while(true){
    let winner=null
    for(const [a,z] of x.zones.entries()){
      const next=audit(x,greedy.minutes.map((t,i)=>t+Number(i===a)))
      if(!next.ok)continue
      const gain=next.score-greedy.score, volume=z.depth.reduce((s,d)=>s+d,0)
      if(!winner||gain*winner.flow>winner.gain*z.flow||
         (gain*winner.flow===winner.gain*z.flow&&volume*winner.flow>winner.volume*z.flow))
        winner={next,gain,volume,flow:z.flow}
    }
    if(!winner) break
    greedy=winner.next
  }
  return {equal,greedy}
}
