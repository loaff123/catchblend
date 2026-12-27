import {solve,audit,controls} from './core.mjs'
export function analyse(x){
  const opt=solve(x)
  const nominal=x.loss===0?opt.plan:audit(x,solve({...x,loss:0}).plan.minutes)
  return {...opt,...controls(x),nominal}
}

export function files(x,result,chosen=result.plan){
  const {frontier,plan,nominal,equal,greedy,targetPlan}=result
  const minutes=x.zones.map((_,i)=>'zone_'+(i+1)+'_min')
  const options=['litres,low_quarter_mm,score,'+minutes.join(',')]
  for(const p of frontier) options.push([p.litres,p.score/(x.test*10000*x.rows*x.cols/4),p.score,...p.minutes].join(','))
  const report=['weak_zone,cell,row,col,depth_mm,dry_quarter']
  for(const c of chosen.cases) c.depthMM.forEach((v,i)=>report.push(
    [c.weak,i+1,1+Math.floor(i/x.cols),1+i%x.cols,v,+c.dry.includes(i+1)].join(',')))
  const schedules=['policy,litres,low_quarter_mm,limits_ok,target_met,'+minutes.join(',')]
  const choices={inspected:chosen,best:plan,equal,greedy,nominal}
  if(targetPlan)choices.minimum=audit(x,targetPlan.minutes)
  for(const [key,a] of Object.entries(choices))
    schedules.push([key,a.litres,a.lowMM,+a.ok,+a.meets,...a.minutes].join(','))
  return {'input.json':JSON.stringify(x,null,2)+'\n','schedules.csv':schedules.join('\n')+'\n',
    'field.csv':report.join('\n')+'\n','frontier.csv':options.join('\n')+'\n',
    'audit.json':JSON.stringify(chosen,null,2)+'\n'}
}
