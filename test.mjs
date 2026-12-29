import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {advance,comparison,cutoff,overs,solve} from './core.mjs'
import {parse,csv} from './formats.mjs'

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const cli=(...args)=>spawnSync(process.execPath,['cli.mjs',...args],{encoding:'utf8',cwd:new URL('.',import.meta.url)})
const club=parse(read('examples/club.json')),cup=parse(read('examples/cup.json'))
const easy={us:[100,6,0,6],rival:[0,6,100,6],playing:false,quota:2,first:6,balls:0,runs:0}
const bench=JSON.parse(read('evidence/benchmark.json'))
const ratio=s=>{const [n,d]=s.split('/').map(Number);return n/d}

test('6 valid balls per over, not decimals',()=>{
  assert.deepEqual([0,5,6,22,101,109,2138,2114].map(overs),['0.0','0.5','1.0','3.4','16.5','18.1','356.2','352.2'])
})
test('Match 44 ledger, first innings 337, all-out chase charged 300 balls',()=>{
  const [u,b,a,d]=cup.us
  assert.deepEqual([u+244,b+300,a+337,d+300],[2328,2438,2385,2414])
  assert.equal((6*(u/b-a/d)).toFixed(3),'0.036')
  const final=comparison(cup,244,300)
  assert.equal(ratio(final.us).toFixed(3),'-0.199')
  assert.equal(ratio(final.rival).toFixed(3),'0.743')
  const r=solve(cup)
  assert.deepEqual(r.rows.map(x=>x.deadline),[40,41,42,43,44,44])
  assert.equal(r.ways,'0')
  assert.equal(overs(cutoff({...cup,first:150},151)),'3.4')
})
test('A winning match may fall short of the rate',()=>{
  const x=solve(club)
  assert.equal(x.ways,'362')
  assert.deepEqual(x.rows.map(r=>r.ways),['0','0','0','0','6','356'])
  assert.deepEqual(x.next.map(b=>b.ways),['6','6','21','37','72','220'])
  assert.equal(x.latest,109)
  assert.equal(x.minSix,4)
  const j=x.witness.slice(0,-1).reduce(advance,club)
  assert.equal(advance(j,1).end,'short')
  assert.equal(advance(j,6).end,'clear')
})
test('A moving rival can change the verdict',()=>{
  const r=solve({...club,playing:false})
  assert.notEqual(r.latest,109)
  assert.equal(r.ways,'0')
})
test('Separate objectives need not share one witness',()=>{
  const r=solve({...club,us:[418,360,430,360],runs:133})
  assert.equal(r.latest,112)
  assert.equal(r.minSix,0)
  assert.equal(r.witness.length+r.job.balls,110)
})
test('Tie is not strictly ahead, even for large totals',()=>{
  const j={...easy,us:[999999,999999,1000000,999999],rival:[0,6,0,6],first:0,quota:1}
  assert.equal(comparison(j,1,1).gap,'0/1')
  assert.equal(cutoff(j,1),null)
  assert.equal(advance(j,1).end,'short')
  assert.equal(advance(j,4).end,'clear')
})
test('One to get, no run-through after winning, full boundaries count',()=>{
  const j={...easy,first:0,quota:1}
  const r=solve(j)
  assert.deepEqual(r.next.map(x=>x.ways),['0','1','0','0','1','1'])
  assert.deepEqual(r.rows.map(x=>x.ways),['1','0','0','1','0','1'])
  for(const v of [2,3,5,7,-1,null,'1'])assert.throws(()=>advance(j,v))
  assert.equal(advance(j,0).end,'tie')
  assert.equal(advance({...j,first:4},3).end,'lost')
})
test('Dots before the winner count, suffixes after it do not',()=>{
  const x=solve({...easy,first:0,quota:300})
  assert.equal(x.ways,'900')
  assert.equal(x.rows[0].earliest,1)
  assert.equal(x.rows[0].latest,300)
  assert.equal(x.witness.length,300)
})
test('Counterexample to six per ball as a sufficient test',()=>{
  const j=bench.examples.missingPrefix.job
  assert.equal(j.first+1-j.runs,6)
  assert.equal(j.quota-j.balls,2)
  assert.equal(solve(j).ways,'0')
  assert.equal(cutoff(j,j.first+6),120)
})
test('Rounding suppresses a real lead',()=>{
  const j=bench.examples.roundedTie.job
  const r=advance(j,6)
  assert.equal(r.rate.gap,'95441/462764624')
  assert.equal(ratio(r.rate.us).toFixed(3),ratio(r.rate.rival).toFixed(3))
  assert.equal(r.end,'clear')
})
test('Total routes beyond safe integer precision',()=>{
  const r=solve(bench.stress[1].job)
  assert.equal(r.ways.length,231)
  assert.equal(r.ways,bench.stress[1].ways)
  assert.equal(String(r.next.reduce((a,x)=>a+BigInt(x.ways),0n)),r.ways)
})
test('Branch counts, costs, deadlines and witness replay after any legal next shot',()=>{
  let seed=31968
  function rand(n){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%n}
  for(let i=0;i<400;i++){
    const job={...club,balls:80+rand(40),first:166,runs:90+rand(77),playing:rand(7)<4}
    const r=solve(job)
    for(const row of r.rows){
      if(row.edge)assert.ok(ratio(row.edge.gap)>0)
      if(row.after)assert.ok(ratio(row.after.gap)<=0)
      if(row.witness){
        const end=row.witness.reduce(advance,job)
        assert.deepEqual([end.end,end.runs,end.balls],['clear',row.score,row.latest])
        assert.equal(row.minSix,row.witness.filter(v=>v===6).length)
      }
    }
    for(const {shot,ways,minSix,latest} of r.next){
      if(shot<4 && job.runs+shot>job.first+1){assert.equal(ways,'0');continue}
      const j=advance(job,shot)
      if(j.end){
        assert.equal(ways,j.end==='clear'?'1':'0')
      }else{
        const child=solve(j)
        assert.equal(ways,child.ways)
        assert.equal(latest,child.latest)
        assert.equal(minSix,ways==='0'?null:child.minSix+Number(shot===6))
      }
    }
  }
})
for(const [key,value] of Object.entries({us:[1,0,1,1],rival:[1,1,1,1000001],quota:301,first:1801,
  runs:167,balls:120,playing:1,unknown:'text'}))
  test('Reject '+key,()=>assert.throws(()=>solve({...club,[key]:value})))
test('Reject duplicate keys, rounded numbers and ambiguous JSON',()=>{
  const raw=JSON.stringify(club)
  for(const x of [raw.replace('{','{"quota":12,'),raw.replace('410','410.00000000000001'),
    raw.replace('410','4.1e2'),raw.replace('101','-0'),'null','[]','{}','bad'])
    assert.throws(()=>parse(x))
})
test('Saved input, plan, CSV and verified report',()=>{
  for(const [name,input] of [['plan','club'],['cup','cup']]){
    const file='examples/'+input+'.json',output='evidence/'+name+'.json'
    const r=cli('plan',file)
    assert.equal(r.status,0)
    assert.equal(r.stdout,read(output))
    assert.equal(cli('verify',file,output).status,0)
    assert.equal(cli('csv',file).stdout,csv(JSON.parse(r.stdout)))
  }
})
test('CLI rejects a one-count corruption, missing input and malformed usage',()=>{
  const bad=cli('verify','examples/club.json','evidence/damaged.json')
  assert.equal(bad.status,1)
  assert.match(bad.stderr,/Report mismatch/)
  for(const args of [['demo','file'],['plan','examples'],['bad'],['csv','missing'],['plan','examples/club.json','bad']])
    assert.equal(cli(...args).status,1)
})
