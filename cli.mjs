import {statSync,readFileSync} from 'node:fs'
import {solve,overs} from './core.mjs'
import {parse,csv} from './formats.mjs'

function read(file){
  const s=statSync(file)
  if(!s.isFile()||s.size>1048576)throw Error('Expected a regular file of at most 1 MiB')
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(readFileSync(file))
}
function main([op,file,extra,...rest]){
  const error='Usage: node cli.mjs demo | plan FILE | csv FILE | verify FILE REPORT'
  if(rest.length)throw Error(error)
  if(op==='demo'&&file===undefined){
    for(const name of ['club','cup']){
      const r=solve(parse(read(new URL('./examples/'+name+'.json',import.meta.url))))
      console.log(name,'target',r.job.first+1,'paths',r.ways,'minimum sixes',r.minSix??'—')
      console.log('Score / rate cutoff / latest reachable / paths')
      for(const x of r.rows)console.log(x.score,x.deadline?overs(x.deadline):'—',x.latest?overs(x.latest):'—',x.ways)
      if(r.witness)console.log('One finish',r.witness.join(' '))
    }
    return
  }
  if(!file||!['plan','csv','verify'].includes(op)||(op==='verify')!==!!extra)throw Error(error)
  const report=solve(parse(read(file)))
  if(op==='csv')return process.stdout.write(csv(report))
  const data=JSON.stringify(report)+'\n'
  if(op==='plan')return process.stdout.write(data)
  if(data!==read(extra))throw Error('Report mismatch')
  console.log('Verified')
}
try{main(process.argv.slice(2))}catch(err){
  console.error(err instanceof SyntaxError?'Invalid JSON':err.message)
  process.exitCode=1
}
