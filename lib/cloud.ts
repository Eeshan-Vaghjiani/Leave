import {apply} from "./changes.ts"
import type {Book,Log,View} from "./leave.ts"
export type Gate={setup:boolean,error?:string,reset?:boolean}
type Result=Gate & Partial<View>
type Op={op?:string,username?:string,password?:string,current?:string,repeat?:string,revision?:number}
type Endpoint={project:string,apiKey:string,emulate?:boolean}
type Identity={idToken:string,refreshToken:string,localId:string,expiresIn:string}
type Session={user:string,id:string,token:string,refresh:string,until:number,opened:number,temporary:boolean}
type Snapshot={updateTime:string,fields:Record<string,{integerValue?:string,stringValue?:string,booleanValue?:boolean}>}
const stale="Records changed on another device. Refresh before trying again."
const failure="Could not reach the service. Check your internet connection and refresh."
const expired="Your session has expired. Please sign in again."
const repeat=(v:string)=>{if(v.length>128||v.trim().length<12)throw Error("Use 12 to 128 characters for your new password.")}
const pause=(delay:number)=>new Promise<void>(resolve=>setTimeout(resolve,delay))
const keyTime=(token:string)=>Number(JSON.parse(atob(token.split(".")[1].replaceAll("-","+").replaceAll("_","/"))).auth_time)
const integer=(v:number)=>({integerValue:String(v)})
const string=(v:string)=>({stringValue:v})
class Rejected extends Error{status:number;constructor(message:string,status:number){super(message);this.status=status}}
export function endpoints(c:Endpoint){
 const host=c.emulate?"http://127.0.0.1:9099/identitytoolkit.googleapis.com":"https://identitytoolkit.googleapis.com"
 const refresh=c.emulate?"http://127.0.0.1:9099/securetoken.googleapis.com":"https://securetoken.googleapis.com"
 const path="projects/"+c.project+"/databases/(default)/documents"
 const db=(c.emulate?"http://127.0.0.1:8787":"https://firestore.googleapis.com")+"/v1/"+path
 const credentials=(user:string,password:string)=>({email:user+"@"+c.project+".firebaseapp.com",password,returnSecureToken:true})
 const post=(body:object)=>({method:"POST",body:JSON.stringify(body)})
 async function http(url:string,init:RequestInit={},token?:string){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000)
  try{
   const headers=new Headers(init.headers)
   if(token)headers.set("Authorization","Bearer "+token)
   if(init.body&&!headers.has("Content-Type"))headers.set("Content-Type","application/json")
   const r=await fetch(url,{...init,headers,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:ctrl.signal})
   const result=await r.json()
   if(!r.ok){
    const reason=String(result.error?.message||"")
    const msg=r.status===409||/FAILED_PRECONDITION|ABORTED|ALREADY_EXISTS/.test(result.error?.status||"")?stale:
      r.status===429||reason.includes("TOO_MANY")?"Too many attempts. Try again later.":
      reason.includes("WEAK_PASSWORD")||reason.includes("PASSWORD_DOES_NOT_MEET")?"Choose a longer password with a mix of letters, numbers and symbols.":
      reason.includes("INVALID_LOGIN_CREDENTIALS")||reason.includes("INVALID_PASSWORD")||reason.includes("EMAIL_NOT_FOUND")||reason.includes("USER_DISABLED")?"Check your username and password.":
      r.status===401||r.status===403||reason.includes("INVALID_ID_TOKEN")||reason.includes("INVALID_REFRESH_TOKEN")||reason.includes("TOKEN_EXPIRED")?expired:
      r.status===404?"Account setup is incomplete. Contact the administrator.":failure
    throw new Rejected(msg,r.status)
   }
   return result
  }catch(e){if(e instanceof Rejected)throw e;throw Error(failure)}finally{clearTimeout(timer)}
 }
 const auth=async(method:string,body:object):Promise<Identity>=>http(host+"/v1/accounts:"+method+"?key="+c.apiKey,post(body))
 const signIn=(user:string,password:string)=>auth("signInWithPassword",credentials(user,password))
 function session(user:string,v:Identity,temporary:boolean):Session{
  return {user,id:v.localId,token:v.idToken,refresh:v.refreshToken,until:Date.now()+Number(v.expiresIn)*1000,opened:Date.now(),temporary}
 }
 async function renew(s:Session){
  if(s.until>Date.now()+60000)return
  const v=await http(refresh+"/v1/token?key="+c.apiKey,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"refresh_token",refresh_token:s.refresh})})
  if(v.user_id!==s.id)throw new Rejected(expired,401)
  s.token=v.id_token;s.refresh=v.refresh_token;s.until=Date.now()+Number(v.expires_in)*1000
 }
 const get=(s:Session,name:string):Promise<Snapshot>=>http(db+"/"+name,{},s.token)
 const write=(name:string,fields:object,prior?:string)=>({update:{name:path+"/"+name,fields},currentDocument:prior?{updateTime:prior}:{exists:false}})
 const commit=(s:Session,writes:object[])=>http(db+":commit",post({writes}),s.token)
 async function logs(s:Session,before:number):Promise<Log[]>{
  const q={from:[{collectionId:"events"}],where:{fieldFilter:{field:{fieldPath:"seq"},op:"LESS_THAN",value:integer(before)}},orderBy:[{field:{fieldPath:"seq"},direction:"DESCENDING"}],limit:100}
  const list=await http(db+"/workspaces/"+s.id+":runQuery",post({structuredQuery:q}),s.token)
  return list.filter((x:{document?:Snapshot})=>x.document).map(({document:{fields:f}}:{document:Snapshot})=>({seq:Number(f.seq.integerValue),time:Number(f.time.integerValue),action:f.action.stringValue!,detail:f.detail.stringValue!}))
 }
 return {get,write,commit,logs,auth,signIn,session,renew,credentials}
}
export const temporaryPassword=(secret:string,pw:string)=>"Start!"+secret+"_"+pw
export function createCloud(config:Endpoint,welcome:string,locked:()=>void=()=>{}){
 const api=endpoints(config)
 let active:Session|null=null,epoch=0,serial=Promise.resolve()
 const end=()=>{epoch++;active=null}
 const assertActive=(s:Session)=>{if(s!==active)throw Error(expired)}
 const getState=(s:Session)=>api.get(s,"workspaces/"+s.id)
 const load=(s:Session)=>api.get(s,"access/"+s.id)
 async function unlock(s:Session,force=false){
  const meta=await load(s)
  if(!meta.fields.enabled.booleanValue||force){
   const after=keyTime(s.token)
   await api.commit(s,[api.write("access/"+s.id,{enabled:{booleanValue:true},since:integer(after)},meta.updateTime)])
  }
 }
 async function read(s:Session,doc?:Snapshot):Promise<Result>{
  const state=doc||await getState(s),revision=Number(state.fields.revision.integerValue)
  const book=JSON.parse(state.fields.book.stringValue!) as Book
  const logs=await api.logs(s,revision+1)
  assertActive(s)
  return {setup:false,book,revision,logs}
 }
 async function signin(user:string,pass:string,tag:number){
  const isTemp=pass.length<12
  if(/^Start![\w-]{43}_/.test(pass))throw Error("Open the private welcome link and enter your temporary password.")
  if(!/^[a-z][a-z0-9._-]{0,63}$/.test(user)||!pass)throw Error("Enter your username and password.")
  if(isTemp&&!welcome)throw Error("For your first sign-in, open the private welcome link.")
  const result=await api.signIn(user,isTemp?temporaryPassword(welcome,pass):pass)
  const s=api.session(user,result,isTemp)
  if(tag!==epoch)throw Error(expired)
  if(isTemp){
   const profile=await load(s)
   if(profile.fields.enabled.booleanValue||tag!==epoch)throw Error("Please sign in with your new password.")
   active=s
   return {setup:true,reset:true}
  }
  await unlock(s)
  if(tag!==epoch)throw Error(expired)
  active=s;welcome=""
  return read(s)
 }
 async function change(s:Session,x:Op){
  const pass=x.password||""
  repeat(pass)
  if(/^Start![\w-]{43}_/.test(pass))throw Error("Choose a different password.")
  if(s.temporary&&x.repeat!==pass)throw Error("The passwords don’t match.")
  if(!s.temporary&&pass===x.current)throw Error("Choose a different password.")
  const recent=s.temporary?s.token:(await api.signIn(s.user,x.current||"")).idToken
  assertActive(s)
  await api.auth("update",{idToken:recent,password:pass,displayName:"Leave administrator",returnSecureToken:true})
  welcome=""
  await pause(1100)
  try{
   const fresh=api.session(s.user,await api.signIn(s.user,pass),false)
   assertActive(s)
   if(fresh.id!==s.id)throw Error(expired)
   await unlock(fresh,true)
   assertActive(s);active=fresh
   const data=await getState(fresh)
   return await save(fresh,data,JSON.parse(data.fields.book.stringValue!),[s.temporary?"Account activated":"Password changed","The password was updated."])
  }catch{
   end();locked()
   throw Error("Your password was changed. Sign in with the new password to continue.")
  }
 }
 async function save(s:Session,state:Snapshot,book:Book,[action,detail]:[string,string]):Promise<Result>{
  const json=JSON.stringify(book)
  if(new TextEncoder().encode(json).length>=980000)throw Error("This workspace has reached its size limit. Contact the administrator.")
  const revision=Number(state.fields.revision.integerValue)+1,seq=integer(revision),time=Date.now(),route="workspaces/"+s.id
  const entry={seq,time:integer(time),action:string(action),detail:string(detail)}
  const writes=[api.write(route,{book:string(json),revision:seq},state.updateTime),api.write(route+"/events/"+revision,entry)]
  assertActive(s);await api.commit(s,writes);assertActive(s)
  let logs:Log[]
  try{logs=await api.logs(s,revision+1)}catch{logs=[{seq:revision,time,action,detail}]}
  assertActive(s);return {setup:false,book,revision,logs}
 }
 async function execute(tag:number,x:Op,before?:number):Promise<Result>{
  if(tag!==epoch)throw Error(expired)
  if(x.op==="login")return signin((x.username||"").trim().toLowerCase(),x.password||"",tag)
  const s=active
  if(!s){if(x.op)throw Error(expired);return {setup:false}}
  if(Date.now()-s.opened>(s.temporary?300000:28800000))throw new Rejected(expired,401)
  if(s.temporary){
   if(!x.op&&!before)return {setup:true,reset:true}
   if(x.op!=="activate")throw Error("Change your temporary password to continue.")
   return change(s,x)
  }
  await api.renew(s);assertActive(s)
  if(before)return {setup:false,logs:await api.logs(s,before)}
  if(x.op==="sync"){
   const state=await getState(s)
   assertActive(s)
   if(Number(state.fields.revision.integerValue)===x.revision)return {setup:false,revision:x.revision}
   return read(s,state)
  }
  if(!x.op)return read(s)
  if(x.op==="password")return change(s,x)
  const doc=await getState(s)
  if(Number(doc.fields.revision.integerValue)!==x.revision)throw Error(stale)
  const book=JSON.parse(doc.fields.book.stringValue!) as Book
  const {revision,...command}=x
  return save(s,doc,book,apply(book,command))
 }
 function request(x:Op={},before?:number):Promise<Result>{
  if(x.op==="signout"){end();return Promise.resolve({setup:false})}
  const tag=epoch
  const op=serial.then(()=>execute(tag,x,before)).catch(e=>{
   if(e instanceof Rejected&&e.message===expired&&tag===epoch){end();locked()}
   throw e
  })
  serial=op.then(()=>{},()=>{})
  return op
 }
 return {request}
}
