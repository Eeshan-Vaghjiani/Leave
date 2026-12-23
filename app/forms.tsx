"use client"
import {useEffect,useState,type FormEvent} from "react"
import {Archive,Download,FileUp,KeyRound,Plus,RotateCcw,Trash2,TriangleAlert,Info,ChevronRight} from "lucide-react"
import {norm,jump,defaults,checkLeave,dateText,validDate,period,monthEnd,cutoffs,today,official,holiday,provisional,dates,weekend,num,type NewLeave,type NewPerson,type Book,type Person,type Group,type Leave,type View,type Part,type Batch} from "@/lib/leave"
import {stage} from "@/lib/changes"
import {download,template,loadFile} from "@/lib/files"
import {Modal,ErrorBox,Foot,Secret,Move,Badge,Empty,request,type Commit} from "./ui"
export type FormState={type:"entry",p?:Person,l?:Leave,date:string}|{type:"person",p?:Person}|{type:"remove",p:Person,l:Leave}|{type:"archive",p:Person}|{type:"deleteEmployee",p:Person}|{type:"type"|"import"|"password"}|{type:"holiday",date?:string,reset?:boolean}
type Shared={b:Book,commit:Commit,busy:boolean,err:string,close:()=>void,open:(x:FormState)=>void}
function Employee({p,close,commit,open,busy,err}:Shared&{p?:Person}){
 const [v,update]=useState<NewPerson>(p?{name:p.name,group:p.group,cutoff:p.cutoff,joined:p.joined,opening:p.opening}:defaults("House"))
 const [amount,setAmount]=useState(String(v.opening))
 const [manual,setManual]=useState(!!p)
 function adjust(group:Group,joined:string){
  const cutoff=manual?v.cutoff:joined&&validDate(joined)&&joined>jump(cutoffs[group],1)?monthEnd(joined):cutoffs[group]
  update({...v,group,joined,cutoff})
 }
 return <Modal title={p?"Edit employee":"Add employee"} close={close}>
 <form className="form" onSubmit={e=>{e.preventDefault();commit({op:"person",key:p?.key||"",value:{...v,opening:Number(amount)}},"Employee saved")}}>
 <label>Full name<input value={v.name} required maxLength={90} autoComplete="off" onChange={e=>update({...v,name:e.target.value})} placeholder="Employee name"/></label>
 <div className="pair"><label>Staff group<select value={v.group} onChange={e=>{const group=e.target.value as Group;adjust(group,v.joined)}}><option>House</option><option>Office</option></select></label>
 <label>Joined (optional)<input type="date" value={v.joined} onChange={e=>adjust(v.group,e.target.value)}/></label></div>
 <div className="pair"><label>Opening balance<input required value={amount} type="number" step="0.5" min="-9999" max="9999" onChange={e=>setAmount(e.target.value)}/></label>
 <label>Cut-off month<input type="month" required value={v.cutoff.slice(0,7)} onChange={e=>{setManual(true);update({...v,cutoff:validDate(e.target.value+"-01")?monthEnd(e.target.value+"-01"):""})}}/></label></div>
 <div className="note">Use the balance at {v.cutoff?dateText(v.cutoff):"month-end"}. Accrual starts the next month at 2.5 days per month. Changing these values recalculates balances.</div>
 {p&&<div className="employee-actions">
 <button type="button" className="textbtn" disabled={busy} onClick={()=>open({type:"archive",p})}><Archive/>{p.inactive?"Restore employee":"Archive employee"}</button>
 <button type="button" className="textbtn red" disabled={busy} onClick={()=>open({type:"deleteEmployee",p})}><Trash2/>Delete employee</button>
 </div>}
 {err&&<ErrorBox text={err}/>}<Foot {...{close,busy}} save={p?"Save changes":"Add employee"}/>
 </form></Modal>
}
function DeleteEmployee({b,p,close,commit,open,busy,err}:Shared&{p:Person}){
 const [name,setName]=useState("")
 const count=b.entries.filter(l=>l.staff===p.key).length
 const matched=norm(name)===norm(p.name)
 return <Modal title="Delete employee" close={close}>
 <form className="form" onSubmit={e=>{
  e.preventDefault()
  if(matched&&!busy)commit({op:"deleteEmployee",key:p.key,confirmName:name,count},"Employee deleted")
 }}>
 <div className="notice warn"><TriangleAlert/><div>This permanently removes <strong>{p.name}</strong>, their balance history and <strong>{count} leave {count===1?"entry":"entries"}</strong>. The audit log stays. You cannot undo this.</div></div>
 {!p.inactive&&<p>If this employee has left, <button type="button" disabled={busy} className="textbtn" onClick={()=>open({type:"archive",p})}>archive them</button> to keep their history.</p>}
 <label>Type {p.name} to confirm<input required value={name} onChange={e=>setName(e.target.value)} maxLength={90} autoComplete="off" spellCheck={false} placeholder="Full name"/></label>
 {err&&<ErrorBox text={err}/>}
 <Foot {...{close,busy}} disabled={!matched} save="Delete employee" danger/>
 </form></Modal>
}
function LeaveForm({p,l,date,b,open,commit,busy,close,err}:Shared&{p?:Person,l?:Leave,date:string}){
 const [v,change]=useState<NewLeave>({staff:p?.key||"",kind:l?.kind||"Annual",start:l?.start||date,end:l?.end||date,part:l?.part||"Full"})
 const [confirm,check]=useState(false)
 function set(diff:Partial<NewLeave>){change({...v,...diff});check(false)}
 let info:ReturnType<typeof checkLeave>|undefined,issue=""
 const current=b.people.find(x=>x.key===v.staff)
 if(current){try{info=checkLeave(b,v,l?.key)}catch(e){issue=(e as Error).message}}
 const usable=validDate(v.start)&&validDate(v.end)&&v.start<=v.end&&Date.parse(v.end)-Date.parse(v.start)<=731*86400000
 const days=usable?Array.from(dates(v.start,v.end)):[]
 const off=days.filter(s=>!weekend(s)&&holiday(b,s))
 const units=(days.filter(s=>!weekend(s)).length-off.length)*(v.part==="Full"?1:.5)
 return <Modal title={l?"Edit leave":"Record leave"} close={close}>
 <form className="form" onSubmit={e=>{e.preventDefault();if(info)commit({op:"entry",key:l?.key||"",value:v,confirm},l?"Leave updated":"Leave recorded")}}>
 <label>Employee<select required value={v.staff} disabled={!!l} onChange={e=>set({staff:e.target.value})}><option value="">Select employee</option>{b.people.filter(x=>!x.inactive).sort((a,b)=>a.name.localeCompare(b.name)).map(x=><option key={x.key} value={x.key}>{x.name}</option>)}</select></label>
 <div className="pair"><label>Leave type<select value={v.kind} onChange={e=>set({kind:e.target.value})}>{b.types.map(t=><option key={t.name}>{t.name}</option>)}</select></label>
 <label>Duration<select value={v.part} onChange={e=>set({part:e.target.value as Part,...(e.target.value!=="Full"?{end:v.start}:{})})}><option value="Full">Full days</option><option value="AM">Half day · AM</option><option value="PM">Half day · PM</option></select></label></div>
 <div className="pair"><label>Start date<input type="date" value={v.start} required onChange={e=>{const start=e.target.value;set({start,end:v.part!=="Full"||v.end===v.start||v.end<start?start:v.end})}}/></label>
 <label>End date<input type="date" value={v.end} required min={v.start} disabled={v.part!=="Full"} onChange={e=>set({end:e.target.value})}/></label></div>
 <div className="calc" aria-live="polite"><div><span>Working days</span><b>{usable?num(units):"—"}</b></div><div><span>Deducted</span><b>{info?num(info.effect):"—"}</b></div><div><span>End balance</span><b>{info?num(info.projected):"—"}</b></div></div>
 <small>Excludes weekends and Kenyan public holidays.{off.length?" Skipped "+off.map(s=>dateText(s)+" ("+holiday(b,s)+")").join(", ")+".":""}</small>
 {info&&!info.deduct&&<div className="note">This leave type does not reduce annual leave.</div>}
 {info?.priorToCutoff&&<div className="notice warn"><Info/>Days through {dateText(current!.cutoff)} are already covered by the opening balance. They appear in history only.</div>}
 {usable&&(provisional(v.start)||provisional(v.end))&&<div className="notice warn">Check movable and newly gazetted holidays in Settings for this year.</div>}
 {issue&&<ErrorBox text={issue}/>}
 {info?.negative&&<label className="notice warn check"><input type="checkbox" required checked={confirm} onChange={e=>check(e.target.checked)}/>I understand that the balance can reach {num(info.low)} days, including later bookings.</label>}
 {l&&p&&<button type="button" className="textbtn red" onClick={()=>open({type:"remove",p,l})}><Trash2/>Remove entry</button>}
 {err&&<ErrorBox text={err}/>}<Foot {...{close,busy}} save={l?"Save changes":"Save leave"} disabled={!info||info.negative&&!confirm}/>
 </form></Modal>
}
function Import({b,close,commit,busy,err}:Shared){
 const [file,select]=useState<Batch|null>(null),[problem,issue]=useState(""),[warnings,show]=useState<string[]>([]),[yes,check]=useState(false),[reading,wait]=useState(false)
 return <Modal title="Import records" close={close} wide><form className="form" onSubmit={e=>{e.preventDefault();if(file)commit({op:"import",value:file,confirm:yes},"Records imported")}}>
 <div className="line"><b>1. Fill in the Excel template</b><button type="button" className="outline" onClick={()=>download("template",template)}><Download/>Template</button></div>
 <div className="note">Use Employees for new staff only. Enter House or Office, an opening balance and a month-end cut-off. Joined is optional. Use Leave for existing or new staff, matching the full name. Enter dates as YYYY-MM-DD and use Full, AM or PM. Leave unused tabs empty. Omit all ID and payroll fields.</div>
 <label className="drop"><FileUp/>2. Choose an Excel or CSV file<input type="file" disabled={reading||busy} accept=".xlsx,.csv" onChange={async e=>{
  const f=e.target.files?.[0];select(null);issue("");show([]);check(false)
  if(!f)return
  wait(true)
  try{const data=await loadFile(f);const preview=stage(b,data);show(preview.warnings);select(data)}catch(ex){issue((ex as Error).message)}finally{wait(false)}
 }}/></label>
 {reading&&<span>Checking rows…</span>}{problem&&<ErrorBox text={problem}/>}
 {file&&<>
 <b>3. Review {file.employees.length} new employees and {file.leave.length} leave entries</b>
 <div className="review">{file.employees.map((x,i)=><div key={i}>{x.name} · {x.group} · {x.opening} days at {x.cutoff}</div>)}{file.leave.map((x,i)=><div key={i}>{x.name} · {x.kind} · {period(x.start,x.end)} · {x.part}</div>)}</div>
 {!!warnings.length&&<><div className="review notice warn">{warnings.join(" ")}</div><label className="check"><input type="checkbox" checked={yes} required onChange={e=>check(e.target.checked)}/>I accept the balance warnings.</label></>}</>}
 {err&&<ErrorBox text={err}/>}<Foot {...{close,busy}} save="Import records" disabled={!file||!!warnings.length&&!yes}/>
 </form></Modal>
}
export function Forms(props:Shared&{form:FormState}){
 const {form:f,close,commit,busy,err}=props
 const [message,warning]=useState("")
 if(f.type==="entry")return <LeaveForm {...props} {...f}/>
 if(f.type==="deleteEmployee")return <DeleteEmployee {...props} p={f.p}/>
 if(f.type==="person")return <Employee {...props} {...f}/>
 if(f.type==="import")return <Import {...props}/>
 const title=f.type==="archive"?(f.p.inactive?"Restore employee":"Archive employee"):f.type==="remove"?"Remove leave":f.type==="type"?"Add leave type":f.type==="holiday"?(f.reset?"Reset holiday":"Edit holiday"):"Change password"
 function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.currentTarget).entries())
  if(f.type==="password"&&data.password!==data.repeat)return warning("The passwords don’t match.")
  const payload=f.type==="password"?{op:"password",password:data.password,current:data.current}:f.type==="archive"?{op:"archive",key:f.p.key}:f.type==="remove"?{op:"remove",key:f.l.key}:f.type==="type"?{op:"type",name:data.name,deduct:!!data.deduct}:{op:"holiday",date:data.date,name:f.type==="holiday"&&f.reset?null:data.name||""}
  warning("");commit(payload,f.type==="password"?"Password changed":"Changes saved")
 }
 return <Modal title={title} close={close}><form className="form" onSubmit={save}>
 {f.type==="archive"&&<p>{f.p.inactive?"Restore "+f.p.name+" to the dashboard?":"Archive "+f.p.name+"? Their history will be kept. You can restore them from Settings."}</p>}
 {f.type==="remove"&&<p>Remove {f.p.name}’s {f.l.kind.toLowerCase()} leave for {period(f.l.start,f.l.end)}? The balance will be recalculated and the action logged.</p>}
 {f.type==="password"&&<><Secret name="current" label="Current password"/><Secret create label="New password"/><Secret name="repeat" create label="Confirm password"/><small>Use the new password on all your devices.</small></>}
 {f.type==="type"&&<><label>Leave type<input name="name" required maxLength={60}/></label><label className="check"><input type="checkbox" name="deduct"/>Deduct from annual balance</label></>}
 {f.type==="holiday"&&<><label>Date<input name="date" type="date" required readOnly={!!f.date} defaultValue={f.date||today()}/></label>
 {f.reset?<p>Restore the original holiday rule for this date?</p>:<label>Holiday name<input name="name" defaultValue={f.date?holiday(props.b,f.date):""} maxLength={70} placeholder="Leave blank to remove holiday"/></label>}
 <div className="note">This recalculates all affected working days. Weekends are always excluded.</div></>}
 {(err||message)&&<ErrorBox text={err||message}/>}<Foot {...{close,busy}} danger={f.type==="remove"||f.type==="archive"&&!f.p.inactive} save={["remove","archive"].includes(f.type)?title:"Save changes"}/>
 </form></Modal>
}
export function Settings({b,open,profile,commit,busy}:{b:Book,open:Shared["open"],profile:(p:Person)=>void,commit:Commit,busy:boolean}){
 const [y,set]=useState(+today().slice(0,4))
 const all={...official(y),...b.special}
 return <>
 <div className="heading"><h1>Settings</h1><button className="outline" onClick={()=>open({type:"password"})}><KeyRound/>Change password</button></div>
 <div className="settingsgrid">
 <div className="stack"><section className="panel padded"><div className="line"><h2>Leave types</h2><button className="textbtn" onClick={()=>open({type:"type"})}><Plus/>Add type</button></div>
 <p>Switch on to deduct from the annual balance. Changes apply to new entries. Existing entries keep their original rule.</p>
 {b.types.map(t=><div className="setting" key={t.name}><Badge b={b} kind={t.name}/><label className="check">{t.deduct?"Deduct":"No deduction"}<input role="switch" aria-label={"Deduct "+t.name} type="checkbox" checked={t.deduct} disabled={busy} onChange={()=>commit({op:"type",name:t.name,deduct:!t.deduct},"Rule updated")}/></label></div>)}</section>
 <section className="panel padded quickhelp"><h2>Managing staff</h2>
 <p>Choose <b>Add employee</b> on the dashboard. To make changes, open a name and choose <b>Edit details</b>.</p>
 <p><b>Archive employee</b> hides a person from the dashboard and keeps their history. You can restore them below. <b>Delete employee</b> permanently removes their records from the tracker.</p>
 <p>Use <b>Record leave</b> to add an absence. The pencil beside an entry lets you edit it or choose <b>Remove entry</b>.</p>
 </section>
 <section className="panel padded"><h2>Balance rules</h2><p>2.5 days accrue at each month-end after the cut-off. Edit an employee to change their opening record.</p>
 <div className="setting">House staff<b>31 May 2025</b></div><div className="setting">Office staff<b>30 April 2026</b></div></section>
 <section className="panel padded"><h2>Archived staff</h2>{!b.people.some(p=>p.inactive)&&<p>No archived employees.</p>}{b.people.filter(p=>p.inactive).map(p=><div className="setting" key={p.key}><button className="textbtn" onClick={()=>profile(p)}>{p.name}</button><button className="ghost" onClick={()=>open({type:"archive",p})}>Restore</button></div>)}</section></div>
 <section className="panel padded"><div className="line"><h2>Kenyan holidays</h2><button className="textbtn" onClick={()=>open({type:"holiday"})}><Plus/>Add date</button></div>
 <p>Saturday and Sunday are excluded. Add newly gazetted dates here. Select a holiday to change it or clear its name to remove it.</p>
 <Move label={String(y)} go={n=>set(Math.min(2199,Math.max(1900,y+n)))}/>
 {provisional(String(y))&&<div className="notice warn"><TriangleAlert/>Check Eid and special holidays against gazette notices. Dates outside 2023–2026 may be provisional or absent.</div>}
 {Object.keys(all).filter(x=>x.startsWith(y+"-")).sort().map(d=><div className="setting" key={d}><button className="holidaybtn" onClick={()=>open({type:"holiday",date:d})}><span>{dateText(d,false)}</span>{all[d]||"Holiday removed"}<ChevronRight/></button>{d in b.special&&<button className="icon" title="Restore default" aria-label="Restore default" onClick={()=>open({type:"holiday",date:d,reset:true})}><RotateCcw/></button>}</div>)}</section>
 </div></>
}
export function HistoryView({view}:{view:View}){
 const [logs,set]=useState(view.logs),[end,finish]=useState(false),[err,issue]=useState("")
 useEffect(()=>{set(view.logs);finish(false)},[view])
 return <><div className="heading"><h1>Audit log</h1><span className="subtle">Nairobi time (EAT)</span></div>
 <section className="panel padded">{logs.map(l=><div className="event" key={l.seq}><span className="subtle">{new Date(l.time).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Nairobi"})}</span><b>{l.action}</b><span>{l.detail}</span></div>)}
 {!logs.length&&<Empty>No activity yet.</Empty>}
 {logs.length>=100&&!end&&<button className="outline" onClick={async()=>{try{const r=await request(undefined,logs[logs.length-1].seq);set([...logs,...r.logs]);finish(r.logs.length<100)}catch(e){issue((e as Error).message)}}}>Load older activity</button>}{err&&<ErrorBox text={err}/>}</section></>
}
