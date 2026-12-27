import {audit,quarter,work} from './core.mjs'
import {samples,volumes} from './samples.mjs'
import {files} from './io.mjs'

const $=id=>document.getElementById(id)
let custom=null
let zh=false,key='field', x=samples.field, result, plan, mode, weak, cell, worker, version=0, dirty=false
const tr=(a,b)=>zh?b:a
const text=(id,a,b)=>$(id).textContent=tr(a,b)
const mm=v=>v.toFixed(2)+' mm'
const pct=v=>v===null?'—':(100*v).toFixed(1)+'%'
const number=n=>Number(n.toFixed(4))
const exactDisplay=n=>n>0&&n<.0001?tr('under 0.0001','不足 0.0001'):number(n)
const names={field:['Four-zone lawn','四区草坪'],blocked:['Tight wet limit','严格水深上限'],
  outage:['One zone offline','单区停水'],custom:['My field','自定义场地']}
const policies={plan:['Best coverage','最佳覆盖'],nominal:['Ignore loss','忽略减量'],equal:['Equal time','等时'],
  greedy:['Greedy','逐分钟贪心'],curve:['Budget choice','预算选点'],manual:['Manual check','手动核查']}
const params={rows:['Rows','行数'],cols:['Columns','列数'],budget:['Water limit (L)','用水上限（升）'],
  loss:['One zone loss (%)','单区减量（%）'],test:['Test per zone (min)','每区测试分钟'],
  ceiling:['Wet limit (mm)','单点上限（毫米）'],target:['Dry quarter goal (mm)','低四分位均值目标（毫米）']}
function chrome(){
  document.documentElement.lang=tr('en','zh-Hans')
  text('lang','简体中文','English')
  text('title','Balance sprinkler run times','分区喷灌配时')
  text('tag','Catch-can field planner','接水罐测量与排班')
  text('edit','Edit field','编辑场地')
  text('coverage','Catch map','接水分布')
  text('controller','Controller minutes','控制器分钟数')
  text('restore','Best plan','最优方案')
  text('audit','Check these minutes','核查当前分钟数')
  text('compare','Compare schedules','对比配时')
  text('curve','Water budget','用水预算')
  text('sliderTitle','Inspect a litre limit','查看用水上限')
  text('exports','Export the inspection','导出核查结果')
  text('scope','Schedules include the inspected plan and alternatives. Field rows cover normal delivery and every single-zone loss. Save your input before refreshing.',
    '配时表包含当前方案和对照方案。接水明细包含正常供水及每种单区减量。刷新前请保存输入。')
  text('guide','Field protocol & independent catch-can audit','测量指南与独立接水审计')
  text('footer','Calculated on this device · No controller connection','在当前设备上计算 · 不连接控制器')
  $('sample').ariaLabel=tr('Field example','场地示例')
  $('sample').innerHTML=Object.entries(names).filter(([k])=>k!=='custom'||custom)
    .map(([k,v])=>`<option value="${k}">${tr(...v)}</option>`).join('')
  $('sample').value=key
  $('scenario').ariaLabel=tr('Displayed delivery pattern','显示的供水情景')
  $('columns').innerHTML=tr(['Zone','L/min','Minutes','Litres'],['分区','升/分','分钟','用水量']).map(s=>'<span>'+s+'</span>').join('')
  $('notes').innerHTML=tr([
    'Use equal-area cells and identical cans at fixed positions. Run one station at a time under normal pressure and low wind. Empty the cans between passes. Record the depth in millimetres at each position in the same order, including zeros. Repeat unstable readings.',
    'Use the same test duration for every zone. Enter measured flow in litres per minute. For volume readings, depth in mm equals ten times mL divided by the opening area in square centimetres. Check the blended schedule with a new pass.',
    'The planner maximises the average depth of the driest quarter of points. That group can change when one zone delivers less. The nominal wet cap applies at every point. Metered use stays fixed in the loss test. The dry average can hide an individual dry spot.',
    'Linear, sequential application only. No runoff, soil, crop, restrictions or simultaneous pressure model. DU means low-quarter average divided by overall average. The sample below uses 24 volumes in mL from NMSU Guide H-510. It cannot identify separate station patterns.'
  ],[
    '在等面积网格内固定相同接水罐，风小、压力正常时逐区测量。每轮倒空接水罐，按相同顺序记录各点深度（毫米），保留零值。读数不稳定时重新测量。',
    '每区测试等长，记录实测流量（升/分）。若测量的是体积，用毫升数乘十再除以罐口面积（平方厘米），得到毫米数。调整后应重新测试组合效果。',
    '优化最干四分之一测点的平均水深。单区减量时最干组可能改变。正常供水时各点不得超过上限。减量测试不扣减计费用水。平均值可能掩盖单个干点。',
    '假设各区依次运行且水深线性叠加，未模拟径流、土壤、作物、限水规定或同时运行的水压变化。DU 为最干四分之一均值除以总均值。下例为 NMSU H-510 的 24 个体积读数，无法分辨各区贡献。'
  ]).map(v=>'<p>'+v+'</p>').join('')
  text('auditLabel','Equal-area readings in one unit · count divisible by four','等面积测点读数，单位一致，数量为 4 的倍数')
  text('measure','Compute DU','计算 DU')
  text('reset','Load H-510','载入 H-510')
  text('settings','Site and controller limits','场地和控制器限制')
  text('hint','Enter a matching grid in mm per test. Use commas between cells and a line per row. Depths accept up to two decimals. Grid sides 2–8, total divisible by 4. Set whole minutes and whole L/min. Use one to six zones.',
    '逐区输入单次测试水深（毫米），逗号分隔，每行对应一排，最多两位小数。行列各 2–8，测点数为 4 的倍数。分钟和升/分填整数。支持 1–6 个分区。')
  text('apply','Find schedules','计算方案')
  text('cancel','Cancel','取消')
  text('add','Add zone','添加分区')
  text('remove','Remove last zone','移除最后分区')
  text('import','Load input JSON','导入输入 JSON')
  for(const [k,v] of Object.entries(params))if($(k))$(k).previousElementSibling.textContent=tr(...v)
  for(const area of $('zones').children)zoneLabels(area)
}
function inspect(){
  const c=plan.cases[weak], i=cell, v=c.depthMM[i]
  const parts=x.zones.map((z,j)=>'Z'+(j+1)+' '+number(z.depth[i]*plan.minutes[j]*(weak===j+1?100-x.loss:100)/(10000*x.test)))
  const alert=v>x.ceiling/100
  $('point').className=alert?'warn':''
  $('point').innerHTML=`<b>${tr('Can','测点')} ${i+1} · ${exactDisplay(v)} mm ${alert?tr('· Above limit','· 超上限'):''}</b>${parts.join(' + ')} mm`
  Array.from($('grid').children).forEach((b,j)=>b.ariaPressed=String(i===j))
}
function map(){
  const c=plan.cases[weak], cap=x.ceiling/100
  const scale=['#e4f1ea','#bde6da','#85d1c9','#4db7b7','#1c7080','#155a79','#173d67']
  $('grid').style.gridTemplateColumns=`repeat(${x.cols},minmax(0,1fr))`
  $('grid').style.minWidth=(x.cols*(Math.max(...c.depthMM)>=100?85:44))+'px'
  $('grid').innerHTML=c.depthMM.map((v,i)=>{
    const dry=c.dry.includes(i+1), rank=Math.min(6,Math.floor(v/cap*7))
    const label=tr('Can ','测点 ')+(i+1)+' · '+mm(v)+(dry?tr(' dry quarter',' 最干组'):'')
    return `<button aria-label="${label}" class="${dry?'dry':''}" style="background:${v>cap?'#94311b':scale[rank]};color:${rank>=4?'white':'#0c2939'}"><span>${i+1}</span>${v.toFixed(2)}</button>`
  }).join('')
  Array.from($('grid').children).forEach((b,i)=>b.onclick=()=>{cell=i;inspect()})
  $('legend').innerHTML=`0 <i></i> ${mm(cap)}　◆ ${tr('Driest quarter','最干四分之一')}`
  const low=mm(c.lowMM), avg=mm(c.meanMM), du=pct(c.du)
  text('mapNote',`Dry quarter ${low} · Mean ${avg} · DU ${du}`,`最干组 ${low} · 均值 ${avg} · DU ${du}`)
  inspect()
}
function curve(){
  const max=result.plan.lowMM||1
  let path='M0 100'
  for(const a of result.frontier) path+=' H'+(a.litres/x.budget*1000)+' V'+(100-100*a.score/(x.test*10000*x.rows*x.cols/4*max))
  const mark=1000*Number($('litres').value)/x.budget
  $('chart').innerHTML=`<svg aria-hidden="true" viewBox="0 -5 1000 110" preserveAspectRatio="none">
    <path d="${path} H1000" fill="none" stroke="#056264" stroke-width="3" vector-effect="non-scaling-stroke"/>
    <path d="M${mark} 0 V100" stroke="#b34a0b" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`
  $('limit').textContent=$('litres').value+' / '+x.budget+' L'
  const p=result.targetPlan
  text('minimum',p?'Use '+p.litres+' L':'Unreachable',p?'采用 '+p.litres+' 升':'无法达到')
  $('minimum').disabled=!p
  const goal=mm(x.target/100), gap=exactDisplay(result.shortfallMM)
  const a=p?tr(`First reaches ${goal} at ${p.litres} L.`,`达到 ${goal} 至少需 ${p.litres} 升。`):
    tr(`Best depth falls ${gap} mm short of ${goal}.`,`最佳水深距 ${goal} 还差 ${gap} 毫米。`)
  $('reach').textContent=a
  const top=mm(result.plan.lowMM)
  text('explain',`Best worst-case dry quarter, from 0 to ${top}. Move the slider to load a schedule. Displayed depths are rounded. Limits use unrounded values.`,
    `最坏情况下最干组均值的最优解，范围 0 至 ${top}。滑动加载配时。显示四舍五入，约束按原值判断。`)
}

function render(){
  const worst=plan.cases[plan.worst]
  $('source').textContent=(key==='custom'?tr('Your input','自定义数据'):tr('Illustrative field','合成示例'))+
    tr(` · ${x.rows*x.cols} cans · ${x.test} min per test · one zone may deliver ${x.loss}% less · wet limit ${mm(x.ceiling/100)}`,
    ` · ${x.rows*x.cols} 个测点 · 每区测试 ${x.test} 分钟 · 任一区可能减量 ${x.loss}% · 单点上限 ${mm(x.ceiling/100)}`)
  const stress=plan.worst?'Z'+plan.worst+' −'+x.loss+'%':tr('Normal delivery','正常供水')
  const state=!plan.ok?tr('Over limits','超出限制'):plan.meets?tr('Goal met','达到目标'):tr('Below goal','未达目标')
  $('banner').innerHTML=[
    [tr('Worst dry quarter','最坏情景最干组均值'),mm(worst.lowMM),stress+' · '+state],
    [tr('Metered water','计量用水'),plan.litres+' L',tr('Limit ','上限 ')+x.budget+' L'],
    [tr(...policies[mode]),plan.minutes.reduce((s,t)=>s+t,0)+' min',tr('Sequential run time','各区依次运行总时长')]
  ].map(([a,b,c])=>`<div><small>${a}</small><b>${b}</b><span>${c}</span></div>`).join('')
  $('scenario').innerHTML=plan.cases.map(({weak:i})=>`<option value="${i}">${i?'Z'+i+' −'+x.loss+'%':tr('Normal','正常供水')}${i===plan.worst?tr(' · worst',' · 最坏'):''}</option>`).join('')
  $('scenario').value=weak
  $('runs').innerHTML=x.zones.map((z,i)=>`<label><b>Z${i+1}</b><span>${z.flow}</span>
    <input type="number" aria-label="Z${i+1} ${tr('minutes','分钟')}" required min="0" max="1440" value="${plan.minutes[i]}"><span>${plan.minutes[i]*z.flow}</span></label>`).join('')
  $('auditInfo').className=plan.ok?'':'warn'
  const wet=plan.violations.filter(v=>v.limit==='wet')
  const notes=plan.violations.filter(v=>v.limit!=='wet').map(v=>v.limit==='litres'?'+'+v.excess+' L':
    'Z'+v.zone+' +'+v.excess+' min')
  if(wet.length){
    const max=wet.reduce((a,b)=>a.excess>=b.excess?a:b)
    notes.push(wet.length+tr(' wet cells, normal peak at #',' 个测点超限，正常供水峰值在 #')+max.cell+' +'+exactDisplay(max.excess)+' mm')
  }
  $('auditInfo').innerHTML=`<b>${state} · ${tr('Goal','目标')} ${mm(x.target/100)}</b>`+
    (plan.ok?tr(`Lowest single catch across scenarios · ${mm(Math.min(...plan.cases.flatMap(c=>c.depthMM)))}`,
      `全部模拟情景中最小单点水深 · ${mm(Math.min(...plan.cases.flatMap(c=>c.depthMM)))}`):
      tr('Excess · ','超出量 · ')+notes.join(' · ') )
  $('methods').replaceChildren()
  for(const k of ['plan','equal','greedy','nominal']){
    const p=result[k],btn=document.createElement('button')
    btn.innerHTML=`${tr(...policies[k])}<span>${p.litres} L</span><b>${mm(p.lowMM)}</b>`
    btn.ariaPressed=String(mode===k)
    btn.onclick=()=>{load(k,p);$('methods').children[['plan','equal','greedy','nominal'].indexOf(k)].focus()}
    $('methods').append(btn)
  }
  const ref=['equal','greedy','nominal','manual'].includes(mode)&&plan.ok?mode:'equal'
  const base=ref==='manual'?plan:result[ref]
  const matched=result.frontier.findLast(q=>q.litres<=base.litres)
  const low=matched.score/(x.test*10000*x.rows*x.cols/4)
  const method=tr(...policies[ref])
  text('benefit',`${method} delivers ${mm(base.lowMM)} to the dry quarter in the worst case. Up to ${mm(low)} is possible without using more water.`,
    `“${method}”最坏情景下最干组平均 ${mm(base.lowMM)}。用水不增加，最高可达 ${mm(low)}。`)
  text('same',`Optimise at ${base.litres} L`,`以 ${base.litres} 升为限优化`)
  $('same').onclick=()=>fromLimit(base.litres)
  $('downloads').replaceChildren()
  for(const [name,data] of Object.entries(files(x,result,plan))){
    const btn=document.createElement('button')
    btn.textContent='↓ '+name
    btn.onclick=()=>{
      const a=document.createElement('a')
      a.download=name
      a.href=URL.createObjectURL(new Blob([data],{type:name.endsWith('json')?'application/json':'text/csv'}))
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    }
    $('downloads').append(btn)
  }
  map()
  curve()
}
function load(name,p,budget=x.budget){
  dirty=false
  mode=name
  plan=p
  weak=p.worst
  cell=p.cases[weak].dry[0]-1
  $('litres').max=x.budget
  $('litres').value=budget
  render()
}
function fromLimit(limit){
  const p=result.frontier.findLast(a=>a.litres<=limit)
  load('curve',audit(x,p.minutes),limit)
}
$('litres').oninput=e=>fromLimit(+e.target.value)
$('minimum').onclick=()=>fromLimit(result.targetPlan.litres)
$('scenario').onchange=e=>{weak=+e.target.value;cell=plan.cases[weak].dry[0]-1;map()}
$('restore').onclick=()=>load('plan',result.plan)
$('manual').onsubmit=e=>{
  e.preventDefault()
  const t=Array.from($('runs').querySelectorAll('input'),input=>input.valueAsNumber)
  load('manual',audit(x,t))
}
function pending(){
  dirty=true
  $('auditInfo').className='warn'
  text('auditInfo','Unsaved minutes. Check to update the field and downloads. Selecting another schedule discards edits.',
    '分钟数待核查。请核查后查看新结果并下载。选择其他方案会放弃修改。')
  for(const b of $('downloads').children)b.disabled=true
  const cells=$('runs').querySelectorAll('input')
  cells.forEach((v,i)=>v.nextElementSibling.textContent=Number.isInteger(v.valueAsNumber)&&v.validity.valid?v.valueAsNumber*x.zones[i].flow:'—')
}
$('runs').oninput=pending

function zoneLabels(box){
  const ids=box.querySelectorAll('span')
  ids[0].textContent=tr('Flow (L/min)','流量（升/分）')
  ids[1].textContent=tr('Max minutes','分钟上限')
  ids[2].textContent=tr('Depth grid (mm)','水深网格（毫米）')
}
function add(zone){
  const i=$('zones').children.length+1
  const box=document.createElement('fieldset')
  box.innerHTML=`<legend>Z${i}</legend><div class="line"><label><span></span><input type="number" min="1" max="200" required value="${zone.flow}"></label>
    <label><span></span><input type="number" min="1" max="60" required value="${zone.max}"></label></div>
    <label><span></span><textarea rows="5" required maxlength="900"></textarea></label>`
  const lines=[]
  for(let i=0;i<zone.depth.length;i+=x.cols)lines.push(zone.depth.slice(i,i+x.cols).map(v=>v/100).join(', '))
  box.querySelector('textarea').value=lines.join('\n')
  zoneLabels(box)
  $('zones').append(box)
  buttons()
}
function buttons(){
  $('add').disabled=$('zones').children.length>=6
  $('remove').disabled=$('zones').children.length<=1
}
$('add').onclick=()=>add({flow:10,max:10,depth:[]})
$('remove').onclick=()=>{$('zones').lastElementChild.remove();buttons()}
function edit(open){
  version++
  $('editor').hidden=!open
  $('result').hidden=open||!result
  $('sample').disabled=$('edit').disabled=open
  $('file').value=''
  $('invalid').textContent=''
  if(!open)return
  $('limits').innerHTML=Object.entries(params).map(([k,v])=>{
    const units=['ceiling','target'].includes(k)?100:1
    return `<label><span>${tr(...v)}</span><input id="${k}" required type="number" min="${1/units}" step="${1/units}" value="${x[k]/units}"></label>`
  }).join('')
  $('loss').min=0
  $('zones').replaceChildren()
  x.zones.forEach(add)
  $('rows').focus()
}
function decimal(raw){
  if(!/^\d+(?:\.\d{1,2})?$/.test(raw.trim()))throw Error(tr('Depth · use 0.00 to 50.00','水深 · 请使用 0.00 到 50.00'))
  return Math.round(Number(raw)*100)
}
$('edit').onclick=()=>edit(true)
$('cancel').onclick=()=>edit(false)
$('config').onsubmit=e=>{
  e.preventDefault()
  version++
  try{
    const data={}
    for(const k in params)data[k]=['ceiling','target'].includes(k)?decimal($(k).value):$(k).valueAsNumber
    data.zones=Array.from($('zones').children,(box,i)=>{
      const [flow,max]=Array.from(box.querySelectorAll('input'),v=>v.valueAsNumber)
      const rows=box.querySelector('textarea').value.trim().split(/\r?\n/).map(row=>row.split(/[,，]/))
      if(rows.length!==data.rows||rows.some(r=>r.length!==data.cols))throw Error(`Z${i+1} · ${data.rows} × ${data.cols}`)
      return {flow,max,depth:rows.flat().map(decimal)}
    })
    run(data,'custom')
  }catch(e){$('invalid').textContent=e.message}
}
$('file').onchange=async e=>{
  const file=e.target.files[0],id=++version
  if(!file)return
  e.target.value=''
  try{
    if(file.size>16384)throw Error('size')
    const input=JSON.parse(await file.text())
    if(version===id){
      try{run(input,'custom')}
      catch(error){$('invalid').textContent=tr('Invalid · ','无效 · ')+error.message}
    }
  }catch{if(version===id)text('invalid','Invalid field or size above 16 KiB','场地数据无效或超过 16 KiB')}
}
function run(data,name){
  work(data)
  edit(false)
  $('result').hidden=true
  $('sample').disabled=$('edit').disabled=true
  text('status','Computing schedules…','正在计算配时…')
  let w
  function fail(){
    if(w&&w!==worker)return
    w?.terminate()
    worker=null
    $('sample').disabled=$('edit').disabled=false
    $('result').hidden=!result
    chrome()
    text('status','Calculation failed. Retry with a smaller input.','计算失败，请缩小输入后重试。')
  }
  try{
    w=worker??=new Worker('./worker.mjs',{type:'module'})
    w.onerror=fail
    w.onmessage=({data:message})=>{
      if(w!==worker)return
      if(message.error)return fail()
      result=message.result
      x=data
      key=name
      if(key==='custom')custom=x
      $('result').hidden=false
      $('sample').disabled=$('edit').disabled=false
      $('status').textContent=''
      chrome()
      load('plan',result.plan)
    }
    w.postMessage(data)
  }catch{fail()}
}
$('sample').onchange=e=>{run(e.target.value==='custom'?custom:samples[e.target.value],e.target.value)}
function measure(){
  try{
    const a=$('volumes').value.trim().split(/[,，]/).map(v=>/^\d+(\.\d+)?$/.test(v.trim())?Number(v):NaN)
    const q=quarter(a)
    $('reading').textContent=tr('Mean / low quarter / DU','均值 / 最干组均值 / DU')+' · '+number(q.mean)+' / '+number(q.lowMean)+' / '+pct(q.du)
  }catch{text('reading','Use 4–256 non-negative numbers separated by commas, in groups of four.','请用逗号分隔 4–256 个非负数，数量为 4 的倍数。')}
}
$('measure').onclick=measure
$('volumes').oninput=()=>{$('reading').textContent=''}
$('reset').onclick=()=>{$('volumes').value=volumes.join(', ');measure()}
$('lang').onclick=()=>{
  zh=!zh
  chrome()
  measure()
  if(result&&!$('result').hidden){
    const saved=Array.from($('runs').querySelectorAll('input'),v=>v.value)
    render()
    if(dirty){
      $('runs').querySelectorAll('input').forEach((v,i)=>v.value=saved[i])
      pending()
    }
  }
}
chrome()
$('reset').click()
run(x,key)
