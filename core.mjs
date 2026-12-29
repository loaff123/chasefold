// All counts and rate comparisons are exact. Ball numbers are one based.
export const strokes = Object.freeze([0,1,2,3,4,6])
export const overs = b => Math.floor(b/6)+'.'+b%6
function integer(n,lo,hi){
  return Number.isSafeInteger(n) && n>=lo && n<=hi
}
export function validate(j){
  if(!j || Object.keys(j).sort().join('|')!=='balls|first|playing|quota|rival|runs|us' ||
    Object.keys(j).length!==7 || typeof j.playing!=='boolean') throw Error('fields')
  for(const key of ['us','rival']){
    const a=j[key]
    if(!Array.isArray(a)||a.length!==4||![...a].every((x,i)=>integer(x,i%2,1000000)))throw Error(key)
  }
  if(!integer(j.quota,1,300)||!integer(j.first,0,1800))throw Error('innings')
  if(!integer(j.balls,0,j.quota-1)||!integer(j.runs,0,j.first))throw Error('live')
  return j
}

function rate([f,b,a,c]){
  return [6n*(BigInt(f)*BigInt(c)-BigInt(a)*BigInt(b)),BigInt(b)*BigInt(c)]
}
function fraction([x,y]){
  let a=x<0n?-x:x,b=y
  while(b)[a,b]=[b,a%b]
  return (x/a)+'/'+(y/a)
}
function rates(j,score,ball){
  const [f,b,a,c]=j.us,[g,d,h,e]=j.rival
  const us=rate([f+score,b+ball,a+j.first,c+j.quota])
  const rival=rate(j.playing?[g+j.first,d+j.quota,h+score,e+ball]:j.rival)
  return {us,rival,gap:[us[0]*rival[1]-rival[0]*us[1],us[1]*rival[1]]}
}
export function comparison(job,score,ball){
  const {us,rival,gap}=rates(job,score,ball)
  return {us:fraction(us),rival:fraction(rival),gap:fraction(gap)}
}
export function cutoff(j,score){
  // More balls lower our scoring rate and cannot lower the opponent's NRR.
  let lo=0,hi=j.quota+1
  while(hi>lo+1){
    const mid=(lo+hi)>>1
    if(rates(j,score,mid).gap[0]>0n)lo=mid
    else hi=mid
  }
  return lo||null
}
function blank(){
  return {ways:0n,minSix:null,latest:null}
}
function include(out,n,sixes,ball){
  out.ways+=n
  if(out.minSix===null||out.minSix>sixes)out.minSix=sixes
  out.latest=ball
}
function complete(out){
  out.ways=String(out.ways)
  return out
}
// A prefix with k sixes can make every integer in [6k,6k+4(n-k)].
// Only called for a reachable prefix.
function minimum(n,runs){
  return Math.max(0,Math.ceil((runs-4*n)/2))
}
function construct(n,runs){
  const k=minimum(n,runs)
  runs-=6*k
  return Array.from({length:n},(_,i)=>{
    if(i<k)return 6
    const shot=Math.min(4,runs)
    runs-=shot
    return shot
  })
}

export function solve(input){
  const job=structuredClone(validate(input))
  const {first,runs,balls}=job
  const need=first+1-runs
  const next=strokes.map(shot=>({shot,...blank()}))
  const rows=Array.from({length:6},(_,i)=>{
    const score=first+1+i,deadline=cutoff(job,score)
    const edge=deadline?comparison(job,score,deadline):null
    const after=deadline===job.quota?null:comparison(job,score,(deadline||0)+1)
    return {score,deadline,earliest:null,...blank(),witness:null,edge,after}
  })
  // For each winning stroke reserve its last ball. Nonnegative scores mean
  // that every ordering of the smaller prefix is safe until that last ball.
  const endings=[]
  for(const row of rows)for(const last of strokes){
    const prefix=row.score-runs-last
    if(prefix<0 || prefix>=need || (last<4 && row.score!==first+1))continue
    endings.push({row,last,prefix})
  }
  // coeff[k] counts strings of length n-1 scoring k. Condition on the first
  // shot for the next-ball breakdown, then sum to recover each whole prefix.
  let coeff=[1n]
  const stop=Math.max(...rows.map(r=>r.deadline||0))
  for(let ball=balls+1;ball<=stop;ball++){
    const n=ball-balls-1
    for(const {row,last,prefix} of endings){
      if(ball>row.deadline || prefix>6*n)continue
      const cost=Number(last===6)
      let count=0n
      if(n===0){
        include(next[strokes.indexOf(last)],1n,cost,ball)
        count=1n
      }else for(const branch of next){
        const left=prefix-branch.shot
        const ways=coeff[left]
        if(!ways)continue
        include(branch,ways,cost+Number(branch.shot===6)+minimum(n-1,left),ball)
        count+=ways
      }
      if(!count)continue
      const sixes=cost+minimum(n,prefix)
      row.earliest??=ball
      if(row.minSix===null || sixes<row.minSix || (sixes===row.minSix && ball>row.latest))
        row.witness={n,prefix,last}
      include(row,count,sixes,ball)
    }
    if(n>0 && ball<stop){
      const out=new Array(Math.min(need,6*n+1)).fill(0n)
      for(let i=0;i<coeff.length;i++)for(const s of strokes){
        if(i+s>=out.length)break
        out[i+s]+=coeff[i]
      }
      coeff=out
    }
  }
  let best=null,ways=0n,latest=null
  for(const row of rows){
    if(row.witness){
      const {n,prefix,last}=row.witness
      row.witness=[...construct(n,prefix),last]
      if(!best||row.minSix<best.minSix||(row.minSix===best.minSix&&row.latest>best.latest))best=row
      latest=Math.max(latest||0,row.latest)
    }
    ways+=row.ways
    complete(row)
  }
  return {job,rows,ways:String(ways),minSix:best?.minSix??null,latest,next:next.map(complete),witness:best?.witness??null}
}

// One valid ball, scored as credited runs. Running cannot continue after a win.
export function advance(input,shot){
  const job=validate(input)
  if(!strokes.includes(shot)||(shot<4&&job.runs+shot>job.first+1))throw Error('shot')
  const runs=job.runs+shot,balls=job.balls+1
  if(runs>job.first){
    return {end:balls<=cutoff(job,runs)?'clear':'short',runs,balls,rate:comparison(job,runs,balls)}
  }
  if(balls===job.quota)return {end:runs===job.first?'tie':'lost',runs,balls}
  return {...job,runs,balls}
}
