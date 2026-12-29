import {validate,overs} from './core.mjs'
export function parse(raw){
  const job=validate(JSON.parse(raw))
  if(raw.replace(/[ \t\r\n]+/g,'')!==JSON.stringify(job))
    throw Error('Use unique plain keys and integers without exponents or negative zero')
  return job
}
export function csv(report){
  const data=['score,rate_deadline_ball,earliest_ball,latest_ball,latest_overs_notation,paths,min_sixes']
  for(const r of report.rows){
    data.push([r.score,r.deadline,r.earliest,r.latest,r.latest?overs(r.latest):null,r.ways,r.minSix].join(','))
  }
  return data.join('\r\n')+'\r\n'
}
