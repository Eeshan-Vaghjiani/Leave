import {createCloud,type Gate} from "./cloud.ts"
import type {View} from "./leave.ts"

declare const FIREBASE_PROJECT:string
declare const FIREBASE_WEB_KEY:string
const locationURL=new URL(location.href)
let invitation=new URLSearchParams(locationURL.hash.slice(1)).get("start")||""
if(locationURL.hash){
 locationURL.hash=""
 history.replaceState(null,"",locationURL.pathname+locationURL.search)
}
export let firstVisit=!!invitation
const app=createCloud({project:FIREBASE_PROJECT,apiKey:FIREBASE_WEB_KEY},invitation,()=>window.dispatchEvent(new Event("locked")))
invitation=""
export async function request(payload?:object,before?:number){
 const v=await app.request(payload,before)
 if(v.book)firstVisit=false
 return v as Gate & View
}
