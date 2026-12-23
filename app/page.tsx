"use client"
import {useState,useEffect,useRef} from "react"
import {LayoutDashboard,CalendarDays,ChartColumn,History,Settings2,LogOut,Check,Users,TreePalm,CalendarCheck,Wallet,Search,ChevronRight,Upload,UserPlus,ChevronsUpDown,Info,RotateCw,Download,ShieldCheck} from "lucide-react"
import {today,balance,dateText,norm,num,type Book,type View,type Person,type Leave} from "@/lib/leave"
import {AsOf,Avatar,Brand,Empty,ExportMenu,Login,Record,Switcher,request,type Gate,type Commit} from "./ui"
import {download,type Grid} from "@/lib/files"
import {downloadBackup} from "@/lib/device"
import {Profile,Calendar,Reports} from "./views"
import {Settings,HistoryView,Forms,type FormState} from "./forms"

const menu=[["Dashboard",LayoutDashboard],["Calendar",CalendarDays],["Reports",ChartColumn],["Audit log",History],["Settings",Settings2]] as const
function ledger(b:Book,p:Person,d:string){return {p,...balance(b,p,d)}}
type Row=ReturnType<typeof ledger>
function totals(rows:Row[],as:string){
 const items=rows.filter(r=>r.total!==null)
 const average=items.length?items.reduce((a,r)=>a+r.total!,0)/items.length:null
 const office=rows.filter(r=>r.p.group==="Office").length,away=rows.filter(r=>r.absent).length
 const used=rows.filter(r=>!r.before)
 const n=used.reduce((a,r)=>a+r.taken,0)
 return <section className="stats">
  <div className="stat hero"><div className="statlabel"><Users/>Employees</div><strong>{rows.length}</strong><small>{rows.length-office} house · {office} office</small></div>
  <div className="stat"><div className="statlabel"><span className="staticon peach"><TreePalm/></span>On leave</div><strong>{away}</strong><small>{as===today()?"Away today":"On "+dateText(as)}</small></div>
  <div className="stat"><div className="statlabel"><span className="staticon lilac"><CalendarCheck/></span>Days taken</div><strong>{used.length?num(n):"—"}</strong><small>Deducted since cut-off</small></div>
  <div className="stat"><div className="statlabel"><span className="staticon sage"><Wallet/></span>Average balance</div><strong>{average===null?"—":Number(average.toFixed(1))}<em> days</em></strong><small>{items.length===rows.length?"Per employee":items.length+" with a known balance"}</small></div>
 </section>
}
export function balanceGrid(rows:Row[],at:string):Grid{
 return [["Name","Group","Joined","As of","Cut-off","Opening days","Accrued days","Taken days","Balance days","Last working day away","Status"],...rows.map(r=>[r.p.name,r.p.group,r.p.joined,at,r.p.cutoff,r.before?null:r.p.opening,r.before?null:r.earned,r.before?null:r.taken,r.total,r.last,r.before?(r.total===null?"Before cut-off":"Archived total"):"Calculated"])]
}
export default function App(){
 const [gate,setGate]=useState<Gate|null>(null),[view,setView]=useState<View|null>(null)
 const [screen,go]=useState("Dashboard"),[key,setKey]=useState(""),[form,dialog]=useState<FormState|null>(null)
 const [as,setAs]=useState(""),now=useRef(""),[term,search]=useState(""),[group,filter]=useState("All staff")
 const [sort,order]=useState({field:"Employee",dir:1}),[busy,block]=useState(false),[notice,alert]=useState("")
 const [err,fail]=useState(""),[toast,tell]=useState(""),[expanded,show]=useState(false)
 const seq=useRef(0)
 function lock(){
  seq.current++;setView(null);setGate({setup:false});dialog(null);go("Dashboard");setKey("");search("");filter("All staff");setAs(today());tell("");alert("");fail("")
 }
 async function load(){
  const id=++seq.current
  try{
   const v=await request()
   if(id!==seq.current)return
   if(v.book){setView(v);alert("")}
   else {lock();setGate(v)}
  }catch(e){if(view)alert((e as Error).message);else setGate({setup:false,error:(e as Error).message})}
 }
 useEffect(()=>{
  now.current=today();setAs(now.current);load()
  const tick=setInterval(()=>{const current=today(),prev=now.current;if(current!==prev){setAs(s=>s===prev?current:s);now.current=current}},30000)
  window.addEventListener("locked",lock)
  let idle:ReturnType<typeof setTimeout>
  const stop=()=>{if(document.querySelector(".mast")){void request({op:"signout"});lock()}}
  const restart=()=>{clearTimeout(idle);idle=setTimeout(stop,30*60*1000)}
  const events=["keydown","pointerdown","touchstart","wheel"]
  events.forEach(k=>document.addEventListener(k,restart,{passive:true}))
  restart()
  window.addEventListener("pagehide",stop)
  const onReturn=()=>{if(document.visibilityState==="visible"&&!document.querySelector("dialog[open]"))load()}
  document.addEventListener("visibilitychange",onReturn)
  return()=>{events.forEach(k=>document.removeEventListener(k,restart));window.removeEventListener("pagehide",stop);clearTimeout(idle);clearInterval(tick);window.removeEventListener("locked",lock);document.removeEventListener("visibilitychange",onReturn)}
 },[])
 useEffect(()=>{if(!toast)return;const token=setTimeout(()=>tell(""),3700);return()=>clearTimeout(token)},[toast])
 useEffect(()=>{if(!view)return;const token=setInterval(async()=>{try{const check=await request();if(!check.book){lock();return}if(check.revision!==view.revision)alert("Records changed in another window. Refresh for the latest balances.")}catch{}},120000);return()=>clearInterval(token)},[view])
 if(!view)return <Login gate={gate} open={v=>{seq.current++;setView(v);setAs(today())}}/>
 const {book:b}=view
 const p=b.people.find(x=>x.key===key)
 const open=(d:FormState)=>{fail("");dialog(d)}
 const leave=(who?:Person,date=today())=>open({type:"entry",p:who,date})
 const edit=(p:Person,l:Leave)=>open({type:"entry",p,l,date:l.start})
 const person=(p?:Person)=>open({type:"person",p})
 const navigate=(s:string,p?:Person)=>{go(s);setKey(p?.key||"");window.scrollTo(0,0)}
 const profile=(p:Person)=>navigate("Dashboard",p)
 const commit:Commit=async(payload,message)=>{
  if(busy)return
  block(true);fail("");seq.current++
  try{
   const v=await request({...payload,revision:view.revision})
   setView(v);dialog(null);tell(message);alert("")
   if((payload as {op:string}).op==="archive")navigate("Dashboard")
  }catch(e){const m=(e as Error).message;fail(m);if(!form||m.includes("Refresh"))alert(m)}
  finally{block(false)}
 }
 const rows=b.people.filter(x=>!x.inactive&&(group==="All staff"||group.startsWith(x.group))&&norm(x.name).includes(norm(term))).map(x=>ledger(b,x,as))
 const columns=["Employee","Group","Opening","Accrued","Taken","Balance","Last leave"]
 const val=(r:Row):string|number=>[r.p.name,r.p.group,r.p.opening,r.earned,r.taken,r.total??-Infinity,r.last][columns.indexOf(sort.field)]
 rows.sort((a,b)=>sort.dir*(val(a)<val(b)?-1:val(a)>val(b)?1:0))
 return <>
 <header className="top noprint"><div className="container mast">
  <button className="brandbtn" onClick={()=>navigate("Dashboard")}><Brand/></button>
  <nav>{menu.map(([name,Icon])=><button key={name} className={screen===name?"current":""} onClick={()=>navigate(name)}><Icon/>{name}</button>)}</nav>
  <div className="account"><span>Admin</span><button className="icon" aria-label="Refresh" title="Refresh" onClick={()=>load()}><RotateCw/></button><button className="icon" title="Sign out" aria-label="Sign out" onClick={async()=>{try{await request({op:"signout"});lock()}catch{location.reload()}}}><LogOut/></button></div>
 </div></header>
 <main className="container">
 {notice&&<div className="notice warn noprint">{notice}<button className="textbtn" onClick={()=>load()}>Refresh</button><button className="icon" onClick={()=>alert("")}>×</button></div>}
 {screen==="Dashboard"&&!p&&<>
  <div className="heading"><h1>Leave dashboard</h1><div className="actions"><AsOf value={as} set={setAs}/><Record onClick={()=>leave()}/></div></div>
  {totals(rows,as)}
  <section className="panel directory">
   <div className="panelhead"><h2>Employee balances</h2><div className="actions">
    <button className="ghost" onClick={()=>open({type:"import"})}><Upload/>Import</button>
    <ExportMenu disabled={!rows.length} save={excel=>download("balances-"+as,{Balances:balanceGrid(rows,as)},excel)}/>
    <button className="outline" onClick={()=>person()}><UserPlus/>Add employee</button></div></div>
   <div className="tools"><label className="search"><Search/><input type="search" aria-label="Search employees" value={term} placeholder="Search employees…" onChange={e=>search(e.target.value)}/></label>
    <Switcher opts={["All staff","House staff","Office staff"]} value={group} set={filter}/>
   </div>
   {rows.some(r=>r.before)&&<div className="notice warn inset">This date precedes some opening balances. Only recorded year-end totals are available for those employees.</div>}
   <div className="tablewrap staff"><table><thead><tr>{columns.map((name,i)=><th className={i>=2&&i<=5?"right":""} key={name}><button className="sort" onClick={()=>order({field:name,dir:sort.field===name?-sort.dir:1})}>{name}<ChevronsUpDown className={name===sort.field?"sorted":""}/></button></th>)}<th/></tr></thead>
    <tbody>{rows.map(r=><tr key={r.p.key} onClick={()=>profile(r.p)}>
     <td><button className="person" onClick={e=>{e.stopPropagation();profile(r.p)}}><Avatar p={r.p}/><span>{r.p.name}{r.absent&&<small>On leave</small>}</span></button></td>
     <td><span className={"group "+r.p.group}>{r.p.group}</span></td>
     <td className="right" data-title="Opening">{r.before?"—":num(r.p.opening)}</td>
     <td className="right" data-title="Accrued">{r.before?"—":num(r.earned)}</td>
     <td className="right" data-title="Taken">{r.before?"—":num(r.taken)}</td>
     <td className="right" data-title="Balance"><b className={(r.total??0)<0?"negative":"positive"}>{num(r.total)}</b></td>
     <td className="subtle" data-title="Last leave">{dateText(r.last)}</td><td><ChevronRight size={17}/></td>
    </tr>)}</tbody></table></div>
   {!rows.length&&<Empty>No employees match your filters. <button className="textbtn" onClick={()=>{search("");filter("All staff")}}>Clear filters</button></Empty>}
   <div className="panelbottom"><span>{rows.length} of {b.people.filter(p=>!p.inactive).length} employees</span><button className="textbtn" onClick={()=>show(!expanded)}><Info size={16}/>How balances work</button></div>
   {expanded&&<div className="note inset">Opening balance plus 2.5 days per completed month, less recorded deductions after each cut-off. House staff start from 31 May 2025 and office staff from 30 April 2026 unless a profile specifies another date. Last leave shows the last working day away by the selected date.</div>}
  </section>
  <section className="backup noprint">
   <div><ShieldCheck/><div><b>Saved on this device</b><small>Download an encrypted backup after changes. You’ll need it if you clear browser data or switch devices.</small></div></div>
   <button className="outline" onClick={async()=>{try{await downloadBackup();tell("Backup prepared. Keep the file and password safe.")}catch(e){alert((e as Error).message)}}}><Download/>Save backup</button>
  </section>
  <p className="sourcenote">Only recorded absences count. Add any missing leave since the cut-offs before relying on these balances.</p>
 </>}
 {p&&<Profile {...{b,p,as,setAs,leave,edit,person}} back={()=>navigate("Dashboard")}/>}
 {screen==="Calendar"&&<Calendar {...{b,leave,profile}}/>}
 {screen==="Reports"&&<Reports {...{b,as,setAs,profile}} rows={(group:string,date:string)=>balanceGrid(b.people.filter(x=>!x.inactive&&(!group||x.group===group)).map(x=>ledger(b,x,date)),date)}/>}
 {screen==="Settings"&&<Settings {...{b,open,profile,busy,commit}}/>}
 {screen==="Audit log"&&<HistoryView view={view}/>}
 </main>
 {form&&<Forms {...{b,form,commit,busy,err,open}} close={()=>{if(!busy)dialog(null)}}/>}
 {toast&&<div className="toast" role="status"><Check/>{toast}</div>}
 </>
}

