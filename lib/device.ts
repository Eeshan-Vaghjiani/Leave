import {createVault,conflict,type Gate,type Store} from "./vault.ts"
import {today,type View} from "./leave.ts"

function database(){
 return new Promise<IDBDatabase>((resolve,reject)=>{
  const open=indexedDB.open("lavington-leave-v1",1)
  open.onupgradeneeded=()=>open.result.createObjectStore("data")
  open.onerror=()=>reject(Error("Allow site storage in this browser to use Lavington Leave."))
  open.onsuccess=()=>resolve(open.result)
 })
}
export const storage:Store={
 async read(){
  const db=await database()
  try{return await new Promise<string|null>((resolve,reject)=>{
   const q=db.transaction("data").objectStore("data").get("workspace")
   q.onsuccess=()=>resolve(q.result??null)
   q.onerror=()=>reject(Error("The browser could not open your workspace."))
  })}finally{db.close()}
 },
 async replace(previous,next){
  const db=await database()
  try{await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction("data","readwrite")
   const table=tx.objectStore("data"),q=table.get("workspace")
   let changed=false
   q.onsuccess=()=>{
    if((q.result??null)!==previous){changed=true;tx.abort();return}
    table.put(next,"workspace")
   }
   tx.oncomplete=()=>resolve()
   tx.onabort=()=>reject(changed?conflict():Error("Could not save in this browser. Check available storage and try again."))
  })}finally{db.close()}
 }
}
const desk=createVault(storage,()=>window.dispatchEvent(new Event("locked")))
export async function request(payload?:object,before?:number){
 if(!globalThis.crypto?.subtle||!globalThis.indexedDB)throw Error("Use a modern browser with HTTPS and site storage enabled.")
 return await desk.request(payload,before) as Gate & View
}
export async function downloadBackup(){
 const raw=await desk.backup()
 const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}))
 const link=document.createElement("a")
 link.href=url;link.download="Lavington-Backup-"+today()+"-"+new Date().toISOString().slice(11,19).replaceAll(":","")+".json"
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
