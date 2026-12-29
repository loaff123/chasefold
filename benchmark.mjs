// Paired decisions under controlled scenarios, not estimated match frequencies.
import {strict as assert} from 'node:assert'
import {performance} from 'node:perf_hooks'
import {solve} from './core.mjs'

const seed=0x53484f54
let state=seed
function pick(low,high){
  state^=state<<13
  state^=state>>>17
  state^=state<<5
  return low+Math.floor((state>>>0)/2**32*(high-low+1))
}

const groups=['comfortable','mixed','lastOver','burst','prefixGap','nearTie']
function fixture(group,playing){
  const quota=120
  const first=pick(125,207)
  const left={comfortable:pick(16,35),mixed:pick(8,48),lastOver:pick(1,6),
    burst:pick(2,15),prefixGap:2,nearTie:1}[group]
  const need={comfortable:pick(1,left),mixed:pick(1,Math.min(first+1,left*3)),lastOver:pick(1,45),
    burst:6*left-pick(0,5),prefixGap:6,nearTie:pick(1,6)}[group]
  const balls=quota-left,runs=first+1-need
  const ledger=()=>{
    const b=pick(330,1040),d=pick(330,1040)
    return [b+pick(0,120),b,d+pick(0,120),d]
  }
  const us=ledger(),rival=ledger()
  if(group==='comfortable'){
    us[0]=us[1]+240
    rival[2]=rival[3]+240
  }
  if(group==='prefixGap'||group==='nearTie'||group==='burst'){
    // Place the rival near a chosen terminal score. Floating point only
    // generates a ledger, all measured decisions below use integer arithmetic.
    const score=group==='nearTie'?runs+6:group==='prefixGap'?first+5.5:first+pick(0,4)+0.5
    const usPerBall=(us[0]+score)/(us[1]+quota)-(us[2]+first)/(us[3]+quota)
    rival[1]=group==='nearTie'?pick(4300,9700):pick(2600,4000)
    rival[3]=rival[1]-pick(0,80)
    rival[2]=rival[3]+pick(0,300)
    const conceded=(rival[2]+(playing?score:0))/(rival[3]+(playing?quota:0))
    rival[0]=Math.floor((usPerBall+conceded)*(rival[1]+(playing?quota:0))-(playing?first:0))
  }
  return {us,rival,playing,quota,first,balls,runs}
}

// Independent decision arithmetic, directly from the two score ledgers.
function nrr(f,b,a,c){
  return [6n*(BigInt(f)*BigInt(c)-BigInt(a)*BigInt(b)),BigInt(b)*BigInt(c)]
}
function milli([n,d]){
  const v=n<0n?-n:n
  return (n<0n?-1n:1n)*((2000n*v+d)/(2n*d))
}
function ahead(j,s,t,round){
  const [f,b,a,c]=j.us,[g,d,h,e]=j.rival
  const us=nrr(f+s,b+t,a+j.first,c+j.quota)
  const other=j.playing?nrr(g+j.first,d+j.quota,h+s,e+t):nrr(g,d,h,e)
  if(round)return milli(us)>milli(other)
  return us[0]*other[1]>other[0]*us[1]
}

// A bit at p records a possible pre-win prefix score increment p.
// Prefixes that hit the target are dropped. The winning stroke is separate.
function reachable(j,round){
  const earliest=Array(6).fill(null),latest=Array(6).fill(null)
  const need=j.first+1-j.runs,mask=(1n<<BigInt(need))-1n
  let bits=1n
  for(let t=j.balls+1;t<=j.quota;t++){
    const singles=bits<<1n|bits<<2n|bits<<3n
    const boundaries=bits<<4n|bits<<6n
    for(let k=0;k<6;k++){
      const valid=k===0?singles|boundaries:boundaries
      if(!(valid & (1n<<BigInt(need+k))))continue
      if(!ahead(j,j.first+1+k,t,round))continue
      earliest[k]??=t
      latest[k]=t
    }
    bits=(bits|singles|boundaries)&mask
  }
  return {earliest,latest,last:Math.max(...latest)||null}
}

// Binary-search the last eligible ball, with or without a crude score cap.
function shortcut(j,overshoot,cap){
  let last=0
  for(let k=0;k<=(overshoot?5:0);k++){
    const score=j.first+1+k
    let lo=j.balls,hi=j.quota+1
    while(lo+1<hi){
      const t=(lo+hi)>>1
      if(ahead(j,score,t,false))lo=t
      else hi=t
    }
    if(lo>j.balls&&(!cap||score-j.runs<=6*(lo-j.balls)))last=Math.max(lo,last)
  }
  return last||null
}

const methods={
  targetRate:j=>shortcut(j,false,false),
  targetCap:j=>shortcut(j,false,true),
  sixCaps:j=>shortcut(j,true,true),
  rounded:j=>reachable(j,true).last,
  full:solve,
}
const names=Object.keys(methods)
function orders(a){
  if(a.length===0)return [[]]
  return a.flatMap(x=>orders(a.filter(y=>y!==x)).map(tail=>[x,...tail]))
}
const permutations=orders(names)
const samples=Object.fromEntries(names.map(n=>[n,[]]))
const cases=[]
for(const [i,order] of permutations.entries()){
  for(const g of groups)cases.push({group:g,job:fixture(g,i%2===0),order})
}
function trial({group,job,order},warm=false){
  const results={}
  for(const name of order){
    const start=performance.now()
    results[name]=methods[name](job)
    const elapsed=performance.now()-start
    if(!warm)samples[name].push(elapsed)
  }
  const oracle=reachable(job,false),report=results.full
  assert.deepEqual(report.rows.map(r=>r.earliest),oracle.earliest)
  assert.deepEqual(report.rows.map(r=>r.latest),oracle.latest)
  assert.equal(report.latest,oracle.last)
  results.full=report.latest
  return {group,job,lastBall:results,ways:report.ways,witness:report.witness}
}
for(const item of cases.slice(0,30))trial(item,true)
const rows=cases.map(item=>trial(item))
const alternatives=names.filter(x=>x!=='full')
function summarize(items){
  const summary={cases:items.length,reachable:items.filter(x=>x.lastBall.full).length}
  for(const name of alternatives){
    const counts={falseYes:0,falseNo:0,tooEarly:0,tooLate:0,agree:0}
    for(const {lastBall} of items){
      const expected=lastBall.full,output=lastBall[name]
      if(expected===output)counts.agree++
      else if(expected===null)counts.falseYes++
      else if(output===null)counts.falseNo++
      else if(output<expected)counts.tooEarly++
      else counts.tooLate++
    }
    summary[name]=counts
  }
  return summary
}
const all=summarize(rows)
const byGroup=Object.fromEntries(groups.map(g=>[g,summarize(rows.filter(x=>x.group===g))]))
const byRival=Object.fromEntries([true,false].map(p=>[p?'playing':'fixed',summarize(rows.filter(x=>x.job.playing===p))]))
const examples={
  comfortable:rows.find(r=>r.group==='comfortable'&&Object.values(r.lastBall).every(x=>x===r.job.quota)),
  rateOnly:rows.find(r=>r.group==='lastOver'&&r.lastBall.targetRate&&!r.lastBall.full),
  overshoot:rows.find(r=>r.lastBall.full&&!r.lastBall.targetCap),
  missingPrefix:rows.find(r=>r.group==='prefixGap'&&r.lastBall.sixCaps&&!r.lastBall.full),
  roundedTie:rows.find(r=>r.group==='nearTie'&&r.lastBall.full&&!r.lastBall.rounded)
}
for(const row of Object.values(examples))assert.ok(row)
assert.equal(all.targetCap.falseYes,0)
assert.equal(all.sixCaps.falseNo,0)
assert.equal(all.rounded.falseYes,0)

const ms={}
for(const [method,times] of Object.entries(samples)){
  times.sort((a,b)=>a-b)
  const at=q=>+times[Math.ceil(q*times.length)-1].toFixed(6)
  ms[method]={p50:at(.5),p95:at(.95),max:at(1)}
}
const stress=[]
for(const target of [1800,720]){
  const job={us:[600,600,600,600],rival:[300,600,1500,600],playing:false,quota:300,first:target-1,balls:0,runs:0}
  const start=performance.now()
  const report=solve(job)
  ms['target'+target]=+(performance.now()-start).toFixed(6)
  assert.equal(report.latest,300)
  if(target===1800){
    assert.equal(report.ways,'1')
    assert.equal(report.minSix,300)
  }else{
    assert.ok(report.ways.length>=225)
    assert.equal(report.minSix,0)
  }
  assert.equal(report.next.reduce((sum,r)=>sum+BigInt(r.ways),0n),BigInt(report.ways))
  stress.push({job,ways:report.ways,digits:report.ways.length,minSix:report.minSix,latest:report.latest})
}
const rssKiB=process.resourceUsage().maxRSS
console.log(JSON.stringify({
  seed,design:'Synthetic xorshift32. 120 per group, alternating playing and fixed rivals. 30 warmups. One JS thread, no timeout. Each of 120 orders once per group. Times exclude the separate exact bitset checks. Only full returns counts, certificates, minimum sixes and next shots.',
  measures:'Latest successful absolute ball or null. False yes and false no refer to feasibility. Early and late compare deadlines only when both say yes. Rounded uses nearest thousandth, ties away from zero, per rate. Designed near-ties and prefix gaps are stress tests, not observed frequencies.',
  all,byGroup,byRival,examples,stress,ms,rssKiB
},null,2))
if(ms.target1800>=3000||ms.target720>=3000||rssKiB>=384*1024)process.exitCode=1
