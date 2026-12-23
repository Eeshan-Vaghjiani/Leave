import {test} from "node:test"
import assert from "node:assert/strict"
import {createVault,provision,conflict} from "../lib/vault.ts"
import {demoBook} from "../lib/leave.ts"
function state(){
 let raw=null
 return {read:async()=>raw,replace:async(old,x)=>{if(old!==raw)throw conflict();raw=x}}
}
const input={op:'login',username:'example',password:'start'}
const setup=await provision(input.username,input.password,demoBook())
const creds={...input,password:crypto.randomUUID()}
const change={op:"activate",password:creds.password,repeat:creds.password}
async function fresh(){
 const target=state(),a=createVault(target)
 const screen=await a.request({...input,file:setup})
 assert.deepEqual(screen,{setup:true,reset:true})
 return [target,a]
}
test("A temporary login grants no roster, writes, or backups",async()=>{
 const [db,a]=await fresh()
 assert.equal((await a.request()).book,undefined)
 await assert.rejects(a.request({op:"activate",password:"123"}),/12 to 128/)
 await assert.rejects(a.request({...change,repeat:'typo'}),/match/)
 assert.equal(await db.read(),null)
 await assert.rejects(a.backup())
 await assert.rejects(a.request(change))
})
test("Password replacement persists across sessions and protects the private records",async()=>{
 const [db,a]=await fresh()
 const response=await a.request(change)
 assert.equal(response.book.people.length,6)
 const disk=await db.read()
 for(const value of [response.book.people[0].name,creds.username,creds.password])assert(!disk.includes(value))
 await a.request({op:"signout"})
 assert.equal((await a.request()).book,undefined)
 const b=createVault(db)
 await assert.rejects(b.request(input))
 await assert.rejects(b.request({...input,file:setup}))
 await assert.rejects(b.request({...creds,username:'different'}))
 assert.deepEqual((await b.request(creds)).book,response.book)
})
test("Authenticated backups restore edits and audit entries on another device",async()=>{
 const [,a]=await fresh(),r=await a.request(change)
 const changed=await a.request({op:"type",name:"Family",deduct:false,revision:r.revision})
 const file=await a.backup(),b=createVault(state())
 const restore=await b.request({...creds,file})
 assert.deepEqual(restore.book,changed.book)
 assert.equal(restore.logs[0].action,"Backup restored")
 assert.equal(restore.logs[1].action,"Leave type added")
 await assert.rejects(b.request({...creds,file}))
})
test("Wrong credentials, invalid files and tampering with activation do not unlock records",async()=>{
 const a=createVault(state())
 await assert.rejects(a.request({...input,file:setup,password:"nope"}))
 await assert.rejects(a.request({...input,file:"{}"}))
 await assert.rejects(a.request({...input,file:setup.replace('activation','backup')}))
 await assert.rejects(a.request(change))
 assert.equal((await a.request()).book,undefined)
})
test("Stale tabs cannot overwrite newer entries, old password fails after update",async()=>{
 const [db,a]=await fresh(),r=await a.request(change)
 const b=createVault(db)
 await b.request(creds)
 const update={op:"type",name:"Family",deduct:true,revision:r.revision}
 const result=await a.request(update)
 await assert.rejects(b.request(update),/another tab/)
 const password=crypto.randomUUID()
 await a.request({op:"password",current:creds.password,password,revision:result.revision})
 await assert.rejects(b.request())
 const c=createVault(db)
 await assert.rejects(c.request(creds))
 assert.equal((await c.request({...creds,password})).logs[0].action,"Password changed")
})
