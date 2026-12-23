import {z} from "zod"
import {apply} from "./changes.ts"
import {validDate,type Book,type View,type Log} from "./leave.ts"

const codec=new TextEncoder()
const format="Lavington Leave v1"
const binary=(len:number)=>z.string().min(len).max(len).regex(/^[A-Za-z0-9+/]+={0,2}$/)
const envelope=z.object({
 format:z.literal(format),purpose:z.enum(["activation","backup"]),salt:binary(24),iv:binary(16),
 data:z.string().min(24).max(12582912).regex(/^[A-Za-z0-9+/]+={0,2}$/)
}).strict()
type Envelope=z.infer<typeof envelope>
const id=z.string().uuid(),date=z.string().refine(validDate)
const name=z.string().max(90).regex(/^[\p{L}][\p{M}\p{L} .’'&()-]*$/u)
const amount=z.number().min(-9999).max(9999)
const archive=z.object({date,credit:amount,used:amount,closing:amount}).strict()
const person=z.object({name,group:z.enum(["House","Office"]),opening:amount,cutoff:date,joined:z.union([date,z.literal("")]),key:id,inactive:z.boolean(),archive:z.array(archive)}).strict()
const entry=z.object({key:id,staff:id,kind:name,start:date,end:date,part:z.enum(["Full","AM","PM"]),card:z.number().int().positive().max(732).optional(),deduct:z.boolean()}).strict()
const type=z.object({name,color:z.string().regex(/^#[a-f\d]{6}$/i),deduct:z.boolean()}).strict()
const book=z.object({people:z.array(person),entries:z.array(entry),types:z.array(type),special:z.record(date,z.union([z.literal(""),name]))}).strict()
const log=z.object({seq:z.number().int().positive(),time:z.number().int().nonnegative(),action:z.string().max(100),detail:z.string().max(100000)}).strict()
const schema=z.object({user:z.string().min(1).max(80),book,revision:z.number().int().nonnegative(),logs:z.array(log)}).strict()
type RecordSet={user:string,book:Book,revision:number,logs:Log[]}
type Access={key:CryptoKey,salt:string}
export type Gate={setup:boolean,error?:string,reset?:boolean}
export type ResponseData=Gate & Partial<View>
export type Store={read():Promise<string|null>,replace(was:string|null,next:string):Promise<void>}
type Form={op?:string,username?:string,password?:string,current?:string,repeat?:string,file?:string,revision?:number}
const limit=12582912
export const fileLimit=limit+1024
const normalize=(s="")=>s.trim().toLowerCase()
function pack(a:Uint8Array){
 let s=""
 for(let i=0;i<a.length;i+=16384)s+=String.fromCharCode(...a.subarray(i,i+16384))
 return btoa(s)
}
function unpack(s:string){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
const entropy=(n:number)=>pack(crypto.getRandomValues(new Uint8Array(n)))
async function derive(user:string,password:string,salt=entropy(16)):Promise<Access>{
 const root=await crypto.subtle.importKey("raw",codec.encode(JSON.stringify([user,password])),"PBKDF2",false,["deriveKey"])
 const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:unpack(salt),iterations:600000,hash:"SHA-256"},root,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])
 return {key,salt}
}
function params(purpose:string,iv:string){return {name:"AES-GCM",iv:unpack(iv),additionalData:codec.encode(format+"/"+purpose),tagLength:128}}
async function seal(secret:Access,record:RecordSet,purpose:Envelope["purpose"]){
 const iv=entropy(12)
 const data=pack(new Uint8Array(await crypto.subtle.encrypt(params(purpose,iv),secret.key,codec.encode(JSON.stringify(record)))))
 if(data.length>limit)throw Error("This workspace is full. Save an encrypted backup before continuing.")
 return JSON.stringify({format,purpose,salt:secret.salt,iv,data})
}
function parse(text:string){
 try{
  if(text.length>fileLimit)throw Error()
  const e=envelope.parse(JSON.parse(text))
  if(unpack(e.salt).length!==16||unpack(e.iv).length!==12)throw Error()
  return e
 }catch{throw Error("Choose your Lavington Leave setup or backup file (.json).")}
}
async function unseal(access:Access,e:Envelope){
 try{
  const bytes=await crypto.subtle.decrypt(params(e.purpose,e.iv),access.key,unpack(e.data))
  const record=schema.parse(JSON.parse(new TextDecoder().decode(bytes)))
  const people=new Set(record.book.people.map(p=>p.key)),types=new Set(record.book.types.map(t=>t.name))
  if(record.book.entries.some(l=>!people.has(l.staff)||!types.has(l.kind)||l.start>l.end))throw Error()
  return record
 }catch{throw Error("Check your username, password and workspace file.")}
}
// Invoked only by the private provisioning step. No roster or temporary password is bundled.
export async function provision(user:string,password:string,b:Book){
 const data=schema.parse({user:normalize(user),book:b,logs:[],revision:0})
 return seal(await derive(data.user,password),data,"activation")
}
function track(data:RecordSet,action:string,detail:string){
 data.logs.unshift({seq:(data.logs[0]?.seq||0)+1,time:Date.now(),action,detail})
 data.revision++
}
function view(data:RecordSet):ResponseData{
 return {setup:false,book:data.book,revision:data.revision,logs:data.logs.slice(0,100)}
}
const checkPassword=(value:string,repeat?:string)=>{
 if(value.trim().length<12||value.length>128)throw Error("Use a new password of 12 to 128 characters.")
 if(repeat!==undefined&&value!==repeat)throw Error("The passwords don’t match.")
}
const stale="Changes were saved in another tab. Refresh and try again."
export const conflict=()=>Error(stale)
export function createVault(store:Store,onLock:()=>void=()=>{}){
 let active:{access:Access,expires:number}|null=null
 let pending:{user:string,secret:Access,raw:string,expires:number}|null=null
 let epoch=0
 function lock(){epoch++;active=null;pending=null}
 function invalidate():never{lock();onLock();throw Error("Sign in again to unlock this workspace.")}
 function open(a:Access){pending=null;active={access:a,expires:Date.now()+8*3600000}}
 async function request(x:Form={},before?:number):Promise<ResponseData>{
  if(x.op==="signout"){lock();return {setup:false}}
  const tag=epoch,old=await store.read()
  const assertCurrent=()=>{if(epoch!==tag)throw Error("Sign in again.")}
  assertCurrent()
  if(x.op==="login"){
   const user=normalize(x.username)
   if(!user||!x.password)throw Error("Enter your username and password.")
   if(old&&x.file)throw Error("This browser already has a workspace. Sign in with your current password.")
   const raw=old||x.file
   if(!raw)throw Error("Choose your private setup or backup file to continue.")
   const e=parse(raw),access=await derive(user,x.password,e.salt)
   const data=await unseal(access,e)
   if(user!==data.user)throw Error("Check the username and password.")
   assertCurrent()
   if(e.purpose==="activation"){
    if(old)throw Error("This workspace is already set up.")
    pending={user,secret:access,raw,expires:Date.now()+5*60000}
    active=null
    return {setup:true,reset:true}
   }
   if(!old){
    track(data,"Backup restored","Restored encrypted records on this device.")
    const updated=await seal(access,data,"backup")
    assertCurrent();await store.replace(null,updated)
   }
   assertCurrent();open(access)
   return view(data)
  }
  if(x.op==="activate"){
   if(old)throw Error("This browser is already set up. Reload and sign in.")
   if(!pending||pending.expires<=Date.now())return invalidate()
   const {secret,user,raw}=pending
   const pass=x.password||""
   checkPassword(pass,x.repeat??"")
   const original=parse(raw)
   const same=await unseal(await derive(user,pass,original.salt),original).then(()=>true,()=>false)
   if(same)throw Error("Choose a different password.")
   const data=await unseal(secret,original)
   const access=await derive(user,pass)
   track(data,"Workspace activated","Temporary password replaced. "+data.book.people.length+" employees and "+data.book.entries.length+" leave entries loaded.")
   const sealed=await seal(access,data,"backup")
   assertCurrent();await store.replace(null,sealed);assertCurrent();open(access)
   return view(data)
  }
  if(pending&&!old&&!x.op&&pending.expires>Date.now())return {setup:true,reset:true}
  if(!active||!old||active.expires<=Date.now()){
   lock()
   if(x.op||before)throw Error("Sign in again to continue.")
   return {setup:!old}
  }
  const e=parse(old)
  if(e.salt!==active.access.salt||e.purpose!=="backup")return invalidate()
  let access=active.access
  const data=await unseal(access,e)
  assertCurrent()
  if(before)return {setup:false,logs:data.logs.filter(l=>l.seq<before).slice(0,100)}
  if(!x.op)return view(data)
  if(data.revision!==x.revision)throw conflict()
  if(x.op==="password"){
   const pass=x.password||""
   checkPassword(pass)
   if(x.current===pass)throw Error("Choose a different password.")
   await unseal(await derive(data.user,x.current||"",e.salt),e)
   access=await derive(data.user,pass)
   track(data,"Password changed","Updated the password for this browser.")
  }else{
   const [action,detail]=apply(data.book,x)
   track(data,action,detail)
  }
  const result=await seal(access,data,"backup")
  assertCurrent();await store.replace(old,result);assertCurrent()
  if(x.op==="password")open(access)
  return view(data)
 }
 async function backup(){
  const raw=await store.read()
  if(!raw||!active||active.expires<=Date.now())return invalidate()
  const e=parse(raw)
  if(e.purpose!=="backup"||e.salt!==active.access.salt)return invalidate()
  return raw
 }
 return {request,backup,lock}
}
