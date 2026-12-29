import {solve,advance,overs,strokes,validate} from './core.mjs'
import {parse,csv} from './formats.mjs'

// Interpolated data is limited to validated integers and generated numeric strings.
const $=id=>document.getElementById(id)
let zh=false
const t=(a,b)=>zh?b:a
const put=(id,en,cn)=>$(id).textContent=t(en,cn)
const mark=(id,html)=>$(id).innerHTML=html
const short=s=>s.length>6?s.slice(0,3)+'… ('+s.length+t(' digits)',' 位)'):s
const ov=b=>b?overs(b):'—'
const ball=s=>'<span class="ball" data-v="'+s+'">'+s+'</span>'
const examples={}
let history=[],scene='club',chosen,report
const current=()=>history.at(-1).job
const cleanEnd=()=>current().end
const label=b=>b+t(' balls · ',' 球 · ')+overs(b)+t(' ov',' 轮')
function unavailable(){
  put('error','Examples unavailable. Check files and reload.','示例加载失败，请检查文件并刷新。')
}
function copy(){
  if($('error').textContent)unavailable()
  document.documentElement.lang=zh?'zh-Hans':'en'
  document.title=t('ChaseFold · Cricket chase planner','ChaseFold · 板球追分推演')
  put('lang','简体中文','English')
  $('lang').lang=zh?'en':'zh-Hans'
  put('help','Guide','指南')
  put('title','Chase planner','板球追分推演')
  put('mode','Cricket   /   Net run rate','板球   /   净得分率')
  $('sample').setAttribute('aria-label',t('Scenario','选择案例'))
  $('sample').options[0].text=t('Club chase','俱乐部追分')
  $('sample').options[1].text=t('World Cup 2023','2023 世界杯')
  $('sample').options[2].text=t('Custom','自定义')
  put('edit','Edit scores','编辑比分')
  put('undo','Undo','撤销')
  put('reset','Reset','重置')
  put('finishTitle','Finish windows','达标窗口')
  put('finishHint','Select a score to inspect it. Overs use balls after the dot. A dash means no solution.','选择终场得分查看详情。小数点后为本轮已投球数。横线表示无解。')
  put('exportTitle','Save this position','保存当前局面')
  put('exportHint','Download before refreshing. Only the current state is saved.','刷新前请下载。仅保存当前状态。')
  put('file','Input JSON','输入 JSON')
  put('json','Report JSON','报告 JSON')
  put('csv','Finishes CSV','窗口 CSV')
  put('footer','Local calculation · Valid balls only · No extras or rain revisions in the remaining chase. Counts are not probabilities.','仅在浏览器中计算 · 剩余追分只计有效球，不含额外分和雨天调整。路径数不代表概率。')
  put('guideTitle','Reading the chase','如何读懂推演')
  mark('notes',t(
    '<p>Win the match and finish with a strictly higher net run rate (NRR) than one rival. Points and all earlier tie-breaks are assumed level. Equal NRR fails this test.</p><p>NRR = 6 × (runs for / balls faced − runs against / balls bowled). Use tournament totals before this match. Charge an all-out innings its full quota. Use officially adjusted totals for prior rain-affected results.</p><p>A playing rival is the team that batted first. Its NRR changes too. A fixed rival has already finished. Enter legal balls as integers. The display 18.1 means 109 balls.</p><p>Try any credited shot. A dot scores zero. Running stops as soon as the target is reached. A boundary scores the full four or six. Future extras, wickets ending the innings, five-run plays and rain changes are excluded.</p><p>Each path is a distinct future score sequence ending immediately on victory. The rate cutoff ignores shot feasibility. Select a row to compare exact gaps at the cutoff and one ball later. Undo steps back one ball. Reset restores the starting position.</p>',
    '<p>要赢下比赛，且净得分率必须严格超过一名对手。假定积分和排在前面的判定条件已打平，净得分率相同不算达标。</p><p>净得分率 = 6 ×（累计得分 / 面对球数 − 累计失分 / 投出球数）。用本场前的累计统计。提前全员出局按全额球数计算。以往因雨调整的比赛使用官方折算值。</p><p>同场对手先攻，净得分率随本场一起变化。固定对手已完赛。输入有效球数，显示的 18.1 表示 18 轮加 1 球，即 109 球。</p><p>点击下一球模拟得分。跑分一到目标立即结束，边界球按完整四分或六分计。后续不含额外分、因出局而结束、五分球和雨天调整。</p><p>每条路径是赢球即止的不同未来得分序列。理论截止只按净得分率计算。选择一行可核对截止球及再晚一球的精确差值。撤销退回一球，重置回到起始局面。</p>'))
  put('close','Close','关闭')
}
function render(){
  const j=current(),start=history[0].job,end=cleanEnd()
  $('sample').value=scene
  const intro=scene==='club'?t('Synthetic club match. Can you win and pass the team you’re playing on net run rate?','合成俱乐部比赛。能否在获胜的同时，净得分率反超同场对手？'):
    scene==='cup'?t('2023 World Cup · Pakistan chasing England, compared with New Zealand. Real starting totals, hypothetical shots.','2023 世界杯 · 巴基斯坦追赶英格兰，净得分率与新西兰比较。起始统计取自比赛，后续击球为假设。'):
    t('Win and strictly exceed the ','赢球且净得分率严格超过')+(start.playing?t('opposing team’s NRR.','同场对手。'):t('fixed rival’s NRR.','已完赛对手。'))
  $('intro').textContent=intro
  const metric=(v,k)=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>'
  const heading='<b>'+j.runs+'</b><span>'+t('after ','已打 ')+label(j.balls)+' · '+t('target ','目标 ')+(start.first+1)+'</span>'
  $('undo').disabled=$('reset').disabled=history.length===1
  $('matrix').hidden=document.querySelector('.right').hidden=!!end
  mark('log',history.slice(1).map(x=>ball(x.shot)).join(''))
  mark('trade','')
  if(end){
    mark('detail','')
    report=null
    const msg={clear:t('Won and ahead on NRR','获胜且净得分率领先'),short:t('Won but did not pass the rival','获胜但净得分率未超过对手'),tie:t('Match tied','比赛打平'),lost:t('Chase lost','追分失败')}[end]
    mark('readout',heading+'<br>'+msg)
    mark('stats','')
    put('nextTitle','Innings complete','本局结束')
    mark('shots','')
    put('nextHint','Undo to try another shot.','撤销后可尝试其他击球。')
    mark('terminal',msg+(j.rate?'<br>'+t('NRR gap ','净得分率差 ')+'<code>'+j.rate.gap+'</code>':''))
    return
  }
  report=solve(j)
  mark('terminal','')
  mark('readout',heading+'<br>'+t('Need '+(j.first+1-j.runs)+' from '+(j.quota-j.balls)+' balls to win','还需 '+(j.first+1-j.runs)+' 分获胜，剩 '+(j.quota-j.balls)+' 球'))
  mark('stats',metric(short(report.ways),t('Passing paths','达标路径'))+metric(ov(report.latest),t('Latest finish (ov)','最晚达标（轮）'))+metric(report.minSix??'—',t('Fewest sixes','最少六分球')))
  if(report.witness && j.balls+report.witness.length<report.latest){
    const last=overs(j.balls+report.witness.length)
    put('trade','With the fewest sixes, finish by '+last+' ov. A later finish needs more sixes.','使用最少六分球时，最晚在 '+last+' 轮完成。更晚需更多六分球。')
  }
  put('nextTitle','Next ball','下一球')
  put('nextHint','Play a shot. Each count shows how many passing paths would remain.','点击得分推演下一球。下方数字表示该球后仍可达标的路径数。')
  for(const b of report.next){
    let el=$('shot'+b.shot)
    if(!el){
      el=document.createElement('button')
      el.id='shot'+b.shot
      el.onclick=()=>play(b.shot)
      $('shots').append(el)
    }
    el.disabled=b.shot<4 && j.runs+b.shot>j.first+1
    el.className=b.ways==='0'?'zero':''
    el.innerHTML='<b>'+b.shot+'</b><small>'+(el.disabled?'—':short(b.ways))+'</small><span>'+t('paths','条路径')+'</span>'
    el.title=b.ways+t(' paths',' 条路径')
  }
  if(!report.rows.some(r=>r.score===chosen))
    chosen=report.witness?report.witness.reduce((a,b)=>a+b,j.runs):j.first+1
  table()
}
function table(){
  const headers=t(['Score','Cutoff','Reachable (ov)','Paths','Min 6s'],['终分','截止','可达（轮）','路径','最少六分球'])
  mark('table','<table><thead><tr>'+headers.map(k=>'<th scope="col">'+k+'</th>').join('')+'</tr></thead><tbody>'+report.rows.map(r=>
    '<tr class="'+(r.score===chosen?'selected':'')+'"><td><button aria-controls="detail" aria-pressed="'+(r.score===chosen)+'" id="pick'+r.score+'">'+r.score+'</button></td><td>'+ov(r.deadline)+'</td><td class="pos">'+ov(r.earliest)+(r.latest!==r.earliest?'–'+ov(r.latest):'')+'</td><td>'+short(r.ways)+'</td><td>'+(r.minSix??'—')+'</td></tr>').join('')+'</tbody></table>')
  for(const r of report.rows)$('pick'+r.score).onclick=()=>{
    chosen=r.score
    table()
    $('pick'+chosen).focus({preventScroll:true})
    if(innerWidth<=900){
      $('detail').tabIndex=-1
      $('detail').focus({preventScroll:true})
      $('detail').scrollIntoView({block:'nearest'})
    }
  }
  const row=report.rows.find(r=>r.score===chosen)
  const {job:j}=report
  const detail=t('Finish on ','终场 ')+row.score
  const info=row.witness?
    '<p>'+t('Finish by ball '+row.latest+' ('+overs(row.latest)+' ov) with at least '+row.minSix+(row.minSix===1?' six.':' sixes.'),'最晚第 '+row.latest+' 球（'+overs(row.latest)+' 轮），至少 '+row.minSix+' 个六分球。')+'</p><h3>'+t('A path with the fewest sixes','一条六分球最少的路径')+'</h3><div id="trail">'+row.witness.map(ball).join('')+'</div><button id="play">'+t('Play first shot','打出路径的第一球')+'</button>':
    '<p>'+t('No passing path. ','无达标路径。')+(!row.deadline?t('The rate never clears.','净得分率始终无法反超。'):row.deadline<=j.balls?t('The deadline has passed.','已错过截止球。'):
    t('Need '+(chosen-j.runs)+' runs in at most '+(row.deadline-j.balls)+' balls. ','需在 '+(row.deadline-j.balls)+' 球内得 '+(chosen-j.runs)+' 分。')+
    ((chosen-j.runs)>6*(row.deadline-j.balls)?t('Even six per ball falls short.','每球六分仍不足。'):t('No allowed sequence finishes on this score in time.','没有符合规则且能及时达到此分数的序列。')))+'</p>'
  const gap=(b,v)=>v?'<p>'+label(b)+'<br>'+t('Us − rival','我方 − 对手')+'<br><code>'+v.us+' − ('+v.rival+') = '+v.gap+'</code></p>':''
  mark('detail','<div class="overline">'+t('Score detail','得分详情')+'</div><h2>'+detail+'</h2><strong>'+row.ways+t(' passing paths',' 条达标路径')+'</strong>'+info+
    '<details><summary>'+t('Exact NRR at the cutoff','核对截止球净得分率')+'</summary>'+gap(row.deadline,row.edge)+gap((row.deadline||0)+1,row.after)+'<p>'+t('Only positive gaps pass. These comparisons ignore shot feasibility.','差值须为正。此处只比较净得分率，未考虑击球可行性。')+'</p></details>')
  if($('play'))$('play').onclick=()=>{play(row.witness[0],row.score);if(!cleanEnd())$('undo').focus({preventScroll:true})}
}
function play(shot,keep=null){
  history.push({job:advance(current(),shot),shot})
  chosen=keep
  render()
  if(cleanEnd())$('terminal').focus()
}
function start(job,key){
  validate(job)
  scene=key
  history=[{job}]
  chosen=null
  $('board').hidden=false
  $('error').textContent=''
  render()
}
$('undo').onclick=()=>{history.pop();chosen=null;render()}
$('reset').onclick=()=>start(history[0].job,scene)
$('lang').onclick=()=>{zh=!zh;copy();if(history.length)render()}
$('help').onclick=()=>$('guide').showModal()
$('close').onclick=()=>$('guide').close()
$('sample').onchange=()=>start(examples[$('sample').value],$('sample').value)
$('edit').onclick=()=>{
  const j=cleanEnd()?history.at(-2).job:current()
  put('editTitle','Edit scores','编辑比分')
  put('editHint','Enter whole numbers of runs and valid balls, not overs. Use credited pre-match totals. A new calculation replaces the shot history.','用整数输入分数和有效球数，勿填轮数。填写赛前官方累计值。应用后清空推演历史。')
  put('cancel','Cancel','取消')
  put('apply','Calculate','计算')
  if(cleanEnd())$('editHint').textContent+=t(' Editing the position before the last ball.',' 当前编辑的是最后一球前的局面。')
  put('loadText','Or load an input JSON to fill these fields','也可导入输入 JSON 填充表单')
  $('apply').disabled=false
  $('load').value=''
  const field=(id,name,v)=>'<label>'+name+'<input inputmode="numeric" id="'+id+'" value="'+v+'" required></label>'
  const stats=t(['Runs for','Balls faced','Runs against','Balls bowled'],['得分','面对球数','失分','投出球数'])
  const group=(title,inputs)=>'<fieldset><legend>'+title+'</legend>'+inputs+'</fieldset>'
  mark('inputs','<label>'+t('Compare with','比较对象')+'<select id="playing"><option value="yes">'+t('Team batting first','本场先攻方')+'</option><option value="no">'+t('A different team, already finished','已完赛的另一队')+'</option></select></label>'+
    group(t('This match','本场比赛'),['quota','first','balls','runs'].map((k,i)=>field(k,t(['Quota in balls','First innings runs','Balls used','Chase runs'],['总有效球限额','先攻得分','已打有效球数','追分方得分'])[i],j[k])).join(''))+
    ['us','rival'].map((k,i)=>group(t(['Our previous totals','Rival’s previous totals'],['我方赛前累计','比较对象赛前累计'])[i],stats.map((s,x)=>field(k+x,s,j[k][x])).join(''))).join(''))
  $('playing').value=j.playing?'yes':'no'
  $('invalid').textContent=''
  $('editor').showModal()
}
$('load').onchange=async()=>{
  const f=$('load').files[0]
  if(!f){$('apply').disabled=false;return}
  const panel=$('quota')
  $('apply').disabled=true
  try{
    if(f.size>1048576)throw Error()
    const j=parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer()))
    if(panel!==$('quota')||f!==$('load').files[0])return
    for(const k of ['quota','first','balls','runs'])$(k).value=j[k]
    for(const k of ['us','rival'])j[k].forEach((x,i)=>$(k+i).value=x)
    $('playing').value=j.playing?'yes':'no'
    $('invalid').textContent=''
  }catch{
    if(panel===$('quota')&&f===$('load').files[0]){
      put('invalid','Invalid input file. Choose an input JSON up to 1 MiB.','输入文件无效。请选择不超过 1 MiB 的输入 JSON。')
      $('invalid').scrollIntoView({block:'nearest'})
      $('load').value=''
    }
  }finally{
    if(panel===$('quota')&&(!$('load').files.length||f===$('load').files[0]))$('apply').disabled=false
  }
}
$('cancel').onclick=()=>$('editor').close()
$('form').onsubmit=e=>{
  e.preventDefault()
  const num=k=>/^(0|[1-9][0-9]{0,6})$/.test($(k).value.trim())?Number($(k).value):NaN
  const ledger=k=>[0,1,2,3].map(i=>num(k+i))
  try{
    start({us:ledger('us'),rival:ledger('rival'),playing:$('playing').value==='yes',
      quota:num('quota'),first:num('first'),balls:num('balls'),runs:num('runs')},'user')
    $('editor').close()
  }catch(err){
    const reason={innings:t('Quota 1–300 balls. First score 0–1800.','总球数 1–300，先攻得分 0–1800。'),
      live:t('Use 0 to quota minus one balls and 0 to the first score in runs.','已打球数应从 0 至限额减一，得分从 0 至先攻得分。')}
    $('invalid').textContent=reason[err.message]||t('Check previous totals. Runs 0–1000000, balls 1–1000000.','核对赛前累计。分数 0–1000000，球数 1–1000000。')
    $('invalid').scrollIntoView({block:'nearest'})
  }
}
function download(name,data,mime){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type:mime}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
$('file').onclick=()=>download('chase.json',JSON.stringify(report.job)+'\n','application/json')
$('json').onclick=()=>download('report.json',JSON.stringify(report)+'\n','application/json')
$('csv').onclick=()=>download('windows.csv',csv(report),'text/csv')
copy()
$('sample').disabled=$('edit').disabled=true
try{
  for(const key of ['club','cup']){
    const r=await fetch('./examples/'+key+'.json')
    if(!r.ok)throw Error()
    examples[key]=parse(await r.text())
  }
  start(examples.club,'club')
  $('sample').disabled=$('edit').disabled=false
}catch{
  unavailable()
}
