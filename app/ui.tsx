"use client"
import {useEffect,useRef,useState,type ReactNode} from "react"
import {AlertCircle,UserRound,FileUp,CalendarDays,ChevronLeft,ChevronRight,ChevronDown,Eye,EyeOff,LockKeyhole,ShieldCheck,X,Download,Sheet,FileText,Plus} from "lucide-react"
import {dateText,today,validDate,type Book,type Person,type View} from "@/lib/leave"
import {request} from "@/lib/device"
import {fileLimit,type Gate} from "@/lib/vault"
export {request,type Gate}
export type Commit=(payload:object,message:string)=>Promise<void>
export type Start=(p?:Person,date?:string)=>void
export function Brand(){return <div className="brand"><img src="./favicon.svg" width={37} height={37} alt=""/><span>Lavington <b>Leave</b></span></div>}
export function Secret({label,name="password",create=false}:{label:string,name?:string,create?:boolean}){
 const [reveal,show]=useState(false)
 return <label>{label}<div className="pass"><LockKeyhole/><input required autoComplete={create?"new-password":"current-password"} minLength={create?12:1} maxLength={128} type={reveal?"text":"password"} placeholder={create?"At least 12 characters":"Enter your password"} name={name}/><button type="button" className="icon" aria-label={reveal?"Hide password":"Show password"} onClick={()=>show(!reveal)}>{reveal?<EyeOff/>:<Eye/>}</button></div></label>
}
export function Login({gate,open}:{gate:Gate|null,open:(v:View)=>void}){
 const [busy,setBusy]=useState(false),[err,setErr]=useState(""),[reset,setReset]=useState(false),[file,pick]=useState<File|null>(null)
 const change=reset||!!gate?.reset
 const first=!!gate?.setup
 return <div className="gate"><div className="login"><div className="scenery" aria-hidden="true"/>
 <section><Brand/>{!gate?<div className="spinner" role="status" aria-label="Opening workspace"/>:gate.error?<div><h1>Workspace unavailable</h1><p>{gate.error}</p><button className="primary" onClick={()=>location.reload()}>Try again</button></div>:<>
 <div><h1>{change?"Set a new password":first?"Open your workspace":"Welcome back"}</h1>
 <p>{change?"Replace your temporary password before you can view staff records. Keep the new password safe. Only you can unlock your records.":first?"Choose the private setup file for your first sign-in or an encrypted backup to restore your records.":"Sign in to view staff leave and balances on this device."}</p></div>
 <form className="form" key={change?"change":"sign-in"} autoComplete="on" onSubmit={async e=>{
  e.preventDefault()
  const form=new FormData(e.currentTarget),password=String(form.get("password")||"")
  setErr("");setBusy(true)
  try{
   if(change&&password!==form.get("repeat"))throw Error("The passwords don’t match.")
   if(!change&&first&&!file)throw Error("Choose your private setup file or a backup.")
   if(file&&file.size>fileLimit)throw Error("That file is too large. Choose a Lavington setup or backup file.")
   const response=await request(change?{op:"activate",password,repeat:form.get("repeat")}:{op:"login",username:form.get("username"),password,file:first?await file?.text():undefined})
   if(response.reset){setReset(true);pick(null);return}
   if(!response.book)throw Error("Reload the page and sign in again.")
   try{void navigator.storage?.persist?.().catch(()=>{})}catch{}
   open(response)
  }catch(ex){setErr((ex as Error).message)}finally{setBusy(false)}
 }}>
 {change?<><Secret label="New password" create/><Secret label="Confirm new password" name="repeat" create/></>:<>
 {first&&<label className={"filepick"+(file?" picked":"")}><input aria-label="Setup or backup file" type="file" accept=".json,application/json" onChange={e=>{pick(e.currentTarget.files?.[0]||null);setErr("")}}/>
 <span><FileUp/><b>{file?file.name:"Choose setup or backup file"}</b><small>{file?"Change":".json"}</small></span></label>}
 <label>Username<div className="pass"><UserRound/><input required autoCapitalize="none" spellCheck={false} name="username" maxLength={80} autoComplete="username" placeholder="Enter your username"/></div></label>
 <Secret label="Password"/>
 </>}
 {err&&<ErrorBox text={err}/>}
 <button type="submit" className="primary big" disabled={busy}>{busy?"Opening…":change?"Save password and continue":"Sign in"}</button>
 {change&&<button type="button" disabled={busy} className="textbtn" onClick={()=>location.reload()}>Back to sign in</button>}
 </form>
 <div className="gateinfo"><ShieldCheck/>Encrypted in this browser</div>
 </>}</section></div></div>
}
export function ErrorBox({text}:{text:string}){return <div role="alert" className="notice error"><AlertCircle/>{text}</div>}
export function Modal({title,children,close,wide=false}:{title:string,children:ReactNode,close:()=>void,wide?:boolean}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const d=ref.current!;d.showModal();return()=>d.close()},[])
 return <dialog ref={ref} className={wide?"wide":""} onCancel={e=>{e.preventDefault();close()}} aria-label={title}>
 <div className="modalhead"><h2>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={close}><X/></button></div>
 <div className="modalbody">{children}</div></dialog>
}
export function Foot({save,close,busy,disabled=false,danger=false}:{save:string,close:()=>void,busy:boolean,disabled?:boolean,danger?:boolean}){
 return <div className="foot"><button className="ghost" type="button" onClick={close} disabled={busy}>Cancel</button><button className={danger?"danger":"primary"} disabled={busy||disabled}>{busy?"Saving…":save}</button></div>
}
export function AsOf({value,set}:{value:string,set:(d:string)=>void}){
 return <>{value!==today()&&<button className="textbtn" onClick={()=>set(today())}>Today</button>}<label className="calinput"><CalendarDays/><span>As of</span> <b>{dateText(value)}</b><ChevronDown/><input type="date" aria-label="As of" value={value} min="1900-01-01" max="2199-12-31" onChange={e=>{if(validDate(e.target.value))set(e.target.value)}} onClick={e=>{try{e.currentTarget.showPicker()}catch{}}}/></label></>
}
export function Switcher({opts,value,set}:{opts:string[],value:string,set:(x:string)=>void}){
 return <div className="tabs">{opts.map(x=><button type="button" key={x} aria-pressed={value===x} className={value===x?"active":""} onClick={()=>set(x)}>{x}</button>)}</div>
}
export function Move({label,go}:{label:string,go:(n:number)=>void}){return <div className="move"><button className="icon" onClick={()=>go(-1)} aria-label="Previous"><ChevronLeft/></button><b>{label}</b><button className="icon" onClick={()=>go(1)} aria-label="Next"><ChevronRight/></button></div>}
export function Record({onClick}:{onClick:()=>void}){return <button onClick={onClick} className="primary"><Plus/>Record leave</button>}
export function Avatar({p}:{p:Person}){
 const names=p.name.split(" "),palette=["sage","peach","lilac","blue","gold","rose"]
 return <span className={"avatar "+palette[(p.name.charCodeAt(0)+p.name.length)%palette.length]}>{(names[0][0]+(names.length>1?names[names.length-1][0]:"")).toUpperCase()}</span>
}
export function Badge({b,kind}:{b:Book,kind:string}){
 const color=b.types.find(t=>t.name===kind)?.color||"#555555"
 return <span className="badge" style={{color,background:color+"12"}}><i style={{background:color}}/>{kind}</span>
}
export function Legend({b}:{b:Book}){return <div className="legend">{b.types.map(t=><span key={t.name}><i style={{background:t.color}}/>{t.name}</span>)}<span><i className="holmark"/>Holiday</span></div>}
export function ExportMenu({save,disabled=false}:{save:(xlsx:boolean)=>void,disabled?:boolean}){
 const ref=useRef<HTMLDetailsElement>(null)
 useEffect(()=>{const close=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node)) ref.current.open=false};document.addEventListener("click",close);return()=>document.removeEventListener("click",close)},[])
 return <details className="pop" ref={ref} onKeyDown={e=>{if(e.key==="Escape")ref.current!.open=false}}><summary className="btn"><Download/>Export<ChevronDown/></summary><div className="popup">{[true,false].map(x=><button key={String(x)} disabled={disabled} onClick={()=>{ref.current!.open=false;save(x)}}>{x?<Sheet/>:<FileText/>}{x?"Excel (.xlsx)":"CSV (.csv)"}</button>)}</div></details>
}
export function Empty({children}:{children:ReactNode}){return <div className="empty">{children}</div>}
