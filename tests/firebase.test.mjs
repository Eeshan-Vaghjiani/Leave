import {test} from "node:test"
import assert from "node:assert/strict"
import {endpoints,createCloud,temporaryPassword} from "../lib/cloud.ts"
import {demoBook} from "../lib/leave.ts"
const project="demo-lavington-leave",cfg={project,apiKey:"emulator",emulate:true}
const root="http://127.0.0.1:8787/v1/projects/"+project+"/databases/(default)/documents"
const api=endpoints(cfg)
const prefix=()=>("u"+crypto.randomUUID().replaceAll("-","").slice(0,18))
const testCloud=process.env.FIREBASE_AUTH_EMULATOR_HOST?test:test.skip
testCloud("Firebase first login, password change, separate devices, audit, stale edits and restricted access",async()=>{
 const user=prefix(),secret=crypto.randomUUID(),initial="short",pw=crypto.randomUUID(),newPw=crypto.randomUUID()
 const created=await api.auth('signUp',api.credentials(user,temporaryPassword(secret,initial)))
 const token=created.idToken,uid=created.localId,b=demoBook()
 const writes=[api.write("access/"+uid,{enabled:{booleanValue:false},since:{integerValue:"0"}}),api.write("workspaces/"+uid,{book:{stringValue:JSON.stringify(b)},revision:{integerValue:"0"}})]
 const provision=await fetch(root+":commit",{method:"POST",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},body:JSON.stringify({writes})})
 assert.equal(provision.status,200)
 const status=async(t)=> (await fetch(root+"/workspaces/"+uid,{headers:t?{Authorization:"Bearer "+t}:{}})).status
 assert.equal(await status(),403);assert.equal(await status(token),403)
 const q={op:"login",username:user,password:initial},a=createCloud(cfg,secret)
 await assert.rejects(createCloud(cfg,"").request(q),/private welcome/)
 await assert.rejects(createCloud(cfg,prefix()).request(q))
 await assert.rejects(a.request({...q,username:prefix()}))
 assert.deepEqual(await a.request(q),{setup:true,reset:true})
 assert.equal((await a.request()).book,undefined)
 await assert.rejects(a.request({op:"activate",password:pw,repeat:"other"}),/match/)
 await assert.rejects(a.request({op:"type",name:"Family",deduct:false}))
 const v=await a.request({op:"activate",password:pw,repeat:pw})
 assert.equal(v.book.people.length,6);assert.equal(v.logs[0].action,"Account activated")
 assert.equal(await status(token),403)
 const another=await api.auth("signUp",api.credentials(prefix(),crypto.randomUUID()))
 assert.equal(await status(another.idToken),403)
 await assert.rejects(createCloud(cfg,secret).request(q))
 const b2=createCloud(cfg,"")
 const v2=await b2.request({...q,password:pw})
 assert.deepEqual(v2.book,v.book)
 const add={op:"type",name:"Family",deduct:false,revision:v2.revision}
 const done=await a.request(add)
 await assert.rejects(b2.request(add),/another device/)
 assert.deepEqual((await b2.request()).book,done.book)
 assert.equal((await b2.request()).logs.length,2)
 const v3=await a.request({op:"password",password:newPw,current:pw})
 assert.equal(v3.logs[0].action,"Password changed")
 await assert.rejects(b2.request())
 await assert.rejects(createCloud(cfg,"").request({...q,password:pw}))
 const final=await createCloud(cfg,"").request({...q,password:newPw})
 assert.deepEqual(final.book,done.book)
 assert.equal(final.logs.length,3)
 await a.request({op:"signout"})
 assert(!("book" in await a.request()))
})

import {seed,importRoster} from "../scripts/provision.mjs"
import {randomBytes} from "node:crypto"
const rows=[[["Example Name","","House",[10,5,5,25,4,26,12.5,0,38.5]]],[["Example Name",[[20260401,20260402,2]]]]]
test("provisioner validates opening totals, normalizes dates and rejects extra personal columns",()=>{
 const b=importRoster(rows)
 assert.equal(b.people[0].opening,38.5)
 assert.equal(b.entries[0].start,"2026-04-01")
 const extra=structuredClone(rows);extra[0][0].push("extra")
 assert.throws(()=>importRoster(extra))
 const wrong=structuredClone(rows);wrong[0][0][3][2]+=1
 assert.throws(()=>importRoster(wrong))
})
testCloud("provisioning refuses to overwrite records and gates the first session",async()=>{
 const u=prefix(),pass='short',code=randomBytes(32).toString('base64url'),book=importRoster(rows)
 await seed(cfg,u,pass,book,code)
 await assert.rejects(seed(cfg,u,pass,book,code),/existing/)
 const a=createCloud(cfg,code)
 const p={op:'login',username:u,password:pass}
 await assert.rejects(a.request({...p,password:temporaryPassword(code,pass)}),/welcome/)
 assert.deepEqual(await a.request(p),{setup:true,reset:true})
 const fresh=crypto.randomUUID()
 const v=await a.request({op:'activate',password:fresh,repeat:fresh})
 assert.deepEqual(v.book,book)
 await assert.rejects(createCloud(cfg,code).request(p))
})

testCloud('Employee and leave changes sync across two sessions and protect unrelated staff',async()=>{
 const user=prefix(),code=randomBytes(32).toString("base64url"),initial='short',pwd=crypto.randomUUID()
 const full=importRoster(rows)
 const uid=await seed(cfg,user,initial,full,code)
 const login={op:'login',username:user,password:initial}
 const first=createCloud(cfg,code),second=createCloud(cfg,'')
 const token=await api.signIn(user,temporaryPassword(code,initial))
 const s=api.session(user,token,true),access=await api.get(s,'access/'+uid)
 const since=JSON.parse(Buffer.from(token.idToken.split('.')[1],'base64url')).auth_time
 await assert.rejects(api.commit(s,[api.write("access/"+uid,{enabled:{booleanValue:true},since:{integerValue:String(since)}},access.updateTime)]))
 await first.request(login)
 let v=await first.request({op:'activate',password:pwd,repeat:pwd})
 await second.request({...login,password:pwd})
 const save=async(x)=>{
  const revision=v.revision
  assert.equal((await second.request({op:"sync",revision})).book,undefined)
  v=await first.request({...x,revision})
  assert.deepEqual((await second.request({op:"sync",revision})).book,v.book)
 }
 const value={name:"Synthetic Person",group:"Office",cutoff:"2026-04-30",opening:8,joined:""}
 await save({op:"person",key:"",value})
 const key=v.book.people[1].key
 await save({op:"person",key,value:{...value,opening:9}})
 const leave={start:"2026-12-22",end:"2026-12-22",part:"Full",kind:"Annual",staff:key}
 await save({op:"entry",key:"",value:leave,confirm:false})
 const target=v.book.entries[1].key
 await save({op:"entry",key:target,value:{...leave,part:"AM"},confirm:false})
 await save({op:"remove",key:target})
 await save({op:"entry",key:"",value:leave,confirm:false})
 await save({op:"archive",key})
 await save({op:"archive",key})
 await save({op:"deleteEmployee",key,confirmName:value.name,count:1})
 assert.deepEqual(v.book,full)
 assert.equal(v.logs[0].action,"Employee deleted")
 assert.equal(v.logs.length,10)
})
