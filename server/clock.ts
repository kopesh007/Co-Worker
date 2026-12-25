import {loadEnv} from './db.js'
import {day,type Session} from '../shared/model.js'

loadEnv()
const option=process.argv[2]
if(!['morning','evening','live'].includes(option)){
 console.error('Choose morning, evening or live.')
 process.exit(1)
}
const origin='http://127.0.0.1:'+Number(process.env.API_PORT||4174)+'/api'
try{
 const session=await fetch(origin+'/session')
 const cookie=session.headers.get('set-cookie')?.split(';')[0]
 const state=await session.json() as Session
 if(!state.demo||!cookie)throw new Error()
 const today=day(new Date())
 const now=option==='live'?null:today+'T'+(option==='morning'?'08:00':'17:15')+':00+05:30'
 const result=await fetch(origin+'/demo/time',{method:'POST',headers:{cookie,'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:JSON.stringify({now})})
 if(!result.ok)throw new Error()
 console.log('Demo clock set to '+(now??'live time')+'. Refresh each demo window.')
}catch{
 console.error('Start the local demo API first. Time controls require a seeded development database on loopback.')
 process.exitCode=1
}
