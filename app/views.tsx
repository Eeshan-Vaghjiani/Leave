"use client"
import {useState} from "react"
import {ChevronLeft,ChevronRight,Printer,Pencil,CalendarDays,Info} from "lucide-react"
import {today,day,dates,monthEnd,monthStart,pad,validDate,dateText,period,num,jump,monthText,work,working,weekend,holiday,provisional,entriesFor,balance,away,type Person,type Book,type Leave} from "@/lib/leave"
import {AsOf,Avatar,Badge,Empty,ExportMenu,Legend,Modal,Move,Record,Switcher,type Start} from "./ui"
import {download,type Grid} from "@/lib/files"
type Snapshot={b:Book,as:string,setAs:(s:string)=>void}
const weekdays=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
function cells(m:string){
 const a=monthStart(m)
 return [...Array((day(a).getUTCDay()+6)%7).fill("") as string[],...dates(a,monthEnd(a))]
}
const dayLabel=(d:string,h:string,on:Leave[])=>[dateText(d),h,...on.map(l=>l.kind+(l.part==="Full"?"":" "+l.part))].filter(Boolean).join(" · ")
const cls=(d:string,h:string)=>(h?"festive":weekend(d)?"weekend":"")+(d===today()?" now":"")
function Year({b,p,es,as,leave}:{b:Book,p:Person,es:Leave[],as:string,leave:Start}){
 const [sel,pick]=useState(""),[year,choose]=useState(+as.slice(0,4))
 const active=sel?es.filter(l=>away(b,l,sel)):[]
 return <section className="panel padded noprint">
 <div className="line"><h2>Year at a glance</h2><Move label={String(year)} go={i=>choose(Math.min(2199,Math.max(1900,year+i)))}/></div><Legend b={b}/>
 <div className="year">{Array.from({length:12},(_,i)=>{
  const m=year+"-"+pad(i+1)+"-01"
  return <div key={i} className="mini"><b>{monthText(m).split(" ")[0]}</b><div className="minigrid">{weekdays.map(d=><span key={d}>{d[0]}</span>)}{cells(m).map((s,j)=>{
   if(!s)return <span key={j}/>
   const h=holiday(b,s),on=es.filter(l=>away(b,l,s)),colors=on.map(l=>b.types.find(t=>t.name===l.kind)!.color)
   const style=on.length?{background:on.length===2?"linear-gradient(135deg,"+colors[0]+" 50%,"+colors[1]+" 50%)":on[0].part==="Full"?colors[0]:"linear-gradient(135deg,"+colors[0]+" 65%, #afc4bc 65%)",color:"white"}:{}
   return <button key={j} style={style} title={dayLabel(s,h,on)} aria-label={dayLabel(s,h,on)} onClick={()=>pick(s)} className={cls(s,h)}>{Number(s.slice(-2))}</button>
  })}</div></div>
 })}</div>
 {sel&&<Modal title={dateText(sel)} close={()=>pick("")}><div className="form">{holiday(b,sel)&&<span>{holiday(b,sel)}</span>}{active.map(l=><div key={l.key} className="line"><Badge b={b} kind={l.kind}/>{l.part} · {period(l.start,l.end)}</div>)}{!active.length&&<p>{weekend(sel)?"Weekend":"No leave recorded."}</p>}{!p.inactive&&working(b,sel)&&!active.length&&<Record onClick={()=>{pick("");leave(p,sel)}}/>}</div></Modal>}
 </section>
}
function historyGrid(b:Book,entries:Leave[],from:string,to:string):Grid{
 return [["Name","Group","Type","Start","End","Part","Workdays in range","Deducted in range","Card days (full entry)","Deducting type","From","Through"],...entries.map(l=>{
  const p=b.people.find(p=>p.key===l.staff)!,since=jump(p.cutoff,1)
  return [p.name,p.group,l.kind,l.start,l.end,l.part,work(b,l,from,to),l.deduct?work(b,l,from>since?from:since,to):0,l.card??null,l.deduct?"Yes":"No",from,to]
 })]
}
function archiveGrid(people:Person[]):Grid{return [["Name","Group","Through","Credited","Taken","Closing"],...people.flatMap(p=>p.archive.map(r=>[p.name,p.group,r.date,r.credit,r.used,r.closing]))]}
export function Profile({b,p,as,setAs,leave,edit,person,back}:Snapshot&{p:Person,leave:Start,edit:(p:Person,l:Leave)=>void,person:(p:Person)=>void,back:()=>void}){
 const r=balance(b,p,as),es=entriesFor(b,p)
 const [show,filter]=useState("All entries")
 const cards=es.filter(l=>l.card&&l.start>p.cutoff&&l.end<=as)
 const used=cards.reduce((v,l)=>v+work(b,l),0),stated=cards.reduce((v,l)=>v+l.card!,0)
 const mapped=es.filter(l=>show==="All entries"||l.end>p.cutoff)
 return <>
 <div className="heading noprint"><button className="textbtn" onClick={back}><ChevronLeft/>All employees</button>
 <div className="actions"><AsOf value={as} set={setAs}/><button className="outline" onClick={()=>window.print()}><Printer/>Print statement</button>{!p.inactive&&<Record onClick={()=>leave(p)}/>}</div></div>
 <div className="printonly"><h2>Lavington Leave · Employee statement</h2><p>As of {dateText(as)}</p></div>
 <section className="panel padded profile">
 <div className="line"><div className="identity"><Avatar p={p}/><div><h1>{p.name}</h1><p>{p.group} staff {p.inactive?"· Archived":""}{p.joined?" · Joined "+dateText(p.joined):""}</p></div></div>
 <button className="ghost noprint" onClick={()=>person(p)}><Pencil/>Edit details</button></div>
 <div className="breakdown">
 <div><span>Opening</span><strong>{r.before?"—":num(p.opening)}</strong><small>{dateText(p.cutoff)}</small></div>
 <div><span>Accrued</span><strong>{r.before?"—":"+"+num(r.earned)}</strong><small>{r.count} months × 2.5</small></div>
 <div><span>Taken</span><strong>{r.before?"—":(r.taken?"−":"")+num(r.taken)}</strong><small>Deducted days</small></div>
 <div><span>Balance</span><strong className={(r.total??0)<0?"negative":"positive"}>{num(r.total)}</strong><small>{dateText(as)}</small></div>
 </div>
 {r.before&&<div className="notice warn">This date is before the cut-off. {r.total===null?"No exact historical balance is available.":"The year-end balance comes from the workbook."}</div>}
 {cards.length>0&&<div className="notice"><Info/>The original card shows {stated} calendar days for {cards.length} completed entries after the cut-off. The tracker counts {used} working days for those entries.</div>}
 </section>
 <section className="panel section"><div className="panelhead"><h2>Leave history</h2>
 <div className="actions noprint"><Switcher opts={["All entries","After cut-off"]} value={show} set={filter}/><ExportMenu save={x=>download("staff-history",{History:historyGrid(b,mapped,"1900-01-01","2199-12-31"),Archive:archiveGrid([p])},x)}/></div></div>
 <div className="tablewrap"><table><thead><tr><th>Dates</th><th>Type</th><th>Duration</th><th className="right">Working days</th><th className="right">Card days</th><th className="right">Deducted by {dateText(as)}</th><th className="noprint"/></tr></thead>
 <tbody>{es.map(l=><tr className={(mapped.includes(l)?"":"printrow ")+(l.start>as?"noprint":"")} key={l.key}><td>{period(l.start,l.end)}<small>{l.start>as?"After selected date":l.end<=p.cutoff?"Included in opening":l.end>as?"In progress":""}</small></td>
 <td><Badge b={b} kind={l.kind}/></td><td>{l.part==="Full"?"Full days":"½ day · "+l.part}</td><td className="right">{num(work(b,l))}</td><td className="right">{l.card??"—"}</td><td className="right">{l.deduct?num(work(b,l,jump(p.cutoff,1),as)):"0"}</td>
 <td className="noprint">{!p.inactive&&<button className="icon" aria-label={"Edit "+l.start} onClick={()=>edit(p,l)}><Pencil/></button>}</td></tr>)}</tbody></table></div>
 {!mapped.length&&<div className="noprint"><Empty>No dated leave records for this selection.</Empty></div>}
 {!es.some(l=>l.start<=as)&&<div className="printonly">No dated entries through this date.</div>}
 <div className="panelbottom">Only working days after the cut-off affect the balance. The printed statement includes all entries up to the selected date.</div>
 </section>
 {!!p.archive.length&&<section className="panel section"><div className="panelhead"><h2>Workbook history</h2></div>
 <div className="tablewrap"><table><thead><tr><th>Period through</th><th className="right">Credited</th><th className="right">Taken</th><th className="right">Closing balance</th></tr></thead>
 <tbody>{p.archive.map(r=><tr key={r.date} className={r.date>as?"noprint":""}><td>{dateText(r.date)}</td><td className="right">{num(r.credit)}</td><td className="right">{num(r.used)}</td><td className="right">{num(r.closing)}</td></tr>)}</tbody></table></div>
 <div className="panelbottom">These totals are already included in the original opening balance. Year allocations may differ from a dated leave card.</div></section>}
 <Year key={as.slice(0,4)} {...{b,p,es,as,leave}}/>
 <div className="printonly"><p>Employee signature _________________________　　 Admin _________________________</p></div>
 </>
}
export function Calendar({b,leave,profile}:{b:Book,leave:Start,profile:(p:Person)=>void}){
 const [m,set]=useState(monthStart(today())),[group,filter]=useState("All staff"),[sel,pick]=useState("")
 const people=b.people.filter(p=>!p.inactive&&(group==="All staff"||group.startsWith(p.group)))
 const who=(l:Leave)=>people.find(p=>p.key===l.staff)!
 const entries=b.entries.filter(l=>who(l)&&l.start<=monthEnd(m)&&l.end>=m).sort((a,b)=>a.start.localeCompare(b.start))
 const on=(d:string)=>entries.filter(l=>away(b,l,d))
 const color=(l:Leave)=>b.types.find(t=>t.name===l.kind)!.color
 return <><div className="heading"><h1>Staff calendar</h1><Record onClick={()=>leave()}/></div>
 <section className="panel padded">
 <div className="line"><div className="actions"><Move label={monthText(m)} go={n=>{const next=monthStart(m,n);if(validDate(next))set(next)}}/><button className="ghost" onClick={()=>set(monthStart(today()))}>Today</button><label className="monthpicker icon" title="Jump to month"><CalendarDays/><input aria-label="Jump to month" type="month" value={m.slice(0,7)} onClick={e=>{try{e.currentTarget.showPicker()}catch{}}} onChange={e=>{const d=e.target.value+"-01";if(validDate(d))set(d)}}/></label></div>
 <Switcher opts={["All staff","House staff","Office staff"]} value={group} set={filter}/></div>
 <Legend b={b}/>
 {provisional(m)&&<div className="notice warn">Check movable and special holidays for this year in Settings.</div>}
 <div className="month">{weekdays.map(d=><b key={d}>{d}</b>)}{cells(m).map((d,j)=>{
  if(!d)return <div key={j} className="blank"/>
  const off=on(d),h=holiday(b,d)
  return <button className={cls(d,h)} key={j} onClick={()=>pick(d)} aria-label={dayLabel(d,h,off)}>
  <span>{Number(d.slice(-2))}</span>{h&&<small>{h}</small>}{off.slice(0,3).map(l=><em key={l.key} style={{color:color(l),background:color(l)+"13"}}><i style={{background:color(l)}}/>{who(l).name.split(" ")[0]}{l.part==="Full"?"":" · "+l.part}</em>)}{off.length>3&&<small>+{off.length-3} more</small>}</button>
 })}</div>
 </section>
 <section className="panel section padded"><h2>Leave in {monthText(m)}</h2>
 {!entries.length&&<Empty>No scheduled leave this month.</Empty>}
 {entries.map(l=><div className="setting" key={l.key}><button onClick={()=>profile(who(l))} className="textbtn">{who(l).name}</button><Badge b={b} kind={l.kind}/><span>{period(l.start,l.end)}{l.part!=="Full"?" · "+l.part:""}</span></div>)}
 </section>
 {sel&&<Modal title={dateText(sel)} close={()=>pick("")}><div className="form">
 {holiday(b,sel)&&<div className="notice warn">{holiday(b,sel)}</div>}
 {on(sel).map(l=><button className="line dayentry" key={l.key} onClick={()=>profile(who(l))}>{who(l).name} <Badge b={b} kind={l.kind}/>{l.part==="Full"?"Full day":l.part}<ChevronRight/></button>)}
 {!on(sel).length&&<p>{weekend(sel)?"Weekend":"No one is scheduled to be away."}</p>}{working(b,sel)&&<Record onClick={()=>{pick("");leave(undefined,sel)}}/>}</div></Modal>}
 </>
}
export function Reports({b,as,setAs,profile,rows}:Snapshot&{profile:(p:Person)=>void,rows:(g:string,d:string)=>Grid}){
 const [g,filter]=useState(""),[kind,type]=useState(""),[a,start]=useState(as.slice(0,4)+"-01"),[z,end]=useState(as)
 const people=b.people.filter(p=>!p.inactive&&(!g||p.group===g))
 const who=(l:Leave)=>people.find(p=>p.key===l.staff)!
 const ok=validDate(a)&&validDate(z)&&a<=z
 const list=ok?b.entries.filter(l=>who(l)&&(!kind||kind===l.kind)&&work(b,l,a,z)>0).sort((x,y)=>y.start.localeCompare(x.start)):[]
 const history=historyGrid(b,list,a,z)
 const parts=b.types.filter(t=>!kind||kind===t.name).map(t=>({...t,total:list.filter(l=>l.kind===t.name).reduce((v,l)=>v+work(b,l,a,z),0)}))
 const sum=parts.reduce((v,t)=>v+t.total,0)
 return <><div className="heading"><h1>Reports</h1><select aria-label="Staff group" value={g} onChange={e=>filter(e.target.value)}><option value="">All staff</option><option value="House">House staff</option><option value="Office">Office staff</option></select></div>
 <section className="panel padded"><div className="line"><h2>Balance report</h2><div className="actions"><AsOf value={as} set={setAs}/><ExportMenu save={x=>download("balances-"+as,{Balances:rows(g,as)},x)}/></div></div>
 <div className="tablewrap"><table><thead><tr><th>Staff group</th><th className="right">Known balances</th><th className="right">Below zero</th><th className="right">Total days</th><th className="right">Average days</th></tr></thead>
 <tbody>{["House","Office"].filter(group=>!g||group===g).map(group=>{
  const groupRows=people.filter(p=>p.group===group),values=groupRows.map(p=>balance(b,p,as).total).filter((n):n is number=>n!==null)
  const sum=values.reduce((a,v)=>a+v,0)
  return <tr key={group}><td>{group}</td><td className="right">{values.length} of {groupRows.length}</td><td className="right">{values.filter(x=>x<0).length}</td><td className="right">{values.length?num(sum):"—"}</td><td className="right">{values.length?num(sum/values.length):"—"}</td></tr>})}</tbody></table></div>
 </section>
 <section className="panel padded section"><div className="line"><h2>Leave history</h2><ExportMenu disabled={!ok} save={x=>download("history-"+a+"-to-"+z,{History:history},x)}/></div>
 <div className="range"><label>From<input type="date" value={a} onChange={e=>start(e.target.value)}/></label><label>Through<input type="date" value={z} onChange={e=>end(e.target.value)}/></label><label>Leave type<select value={kind} onChange={e=>type(e.target.value)}><option value="">All types</option>{b.types.map(t=><option key={t.name}>{t.name}</option>)}</select></label><button className="textbtn" onClick={()=>{start("1900-01-01");end("2199-12-31")}}>All dates</button></div>
 {!ok?<div className="notice warn">Select a valid date range.</div>:<>
 <div className="summary"><strong>{num(sum)} working days</strong><div>{list.length} entries · {num(history.slice(1).reduce<number>((v,r)=>v+Number(r[7]),0))} days deducted</div>
 {!!sum&&<><div className="strip">{parts.map(t=>t.total>0&&<i key={t.name} style={{width:t.total*100/sum+"%",background:t.color}}/>)}</div><div className="legend">{parts.map(t=>t.total>0&&<span key={t.name}><i style={{background:t.color}}/>{t.name} · {num(t.total)}</span>)}</div></>}</div>
 {!list.length?<Empty>No dated leave in this range.</Empty>:<div className="tablewrap"><table><thead><tr><th>Employee</th><th>Dates</th><th>Type</th><th className="right">Working days</th><th className="right">Deducted</th></tr></thead><tbody>{list.map((l,i)=><tr key={l.key}><td><button className="textbtn" onClick={()=>profile(who(l))}>{who(l).name}</button></td><td>{period(l.start,l.end)} {l.part==="Full"?"":l.part}</td><td><Badge b={b} kind={l.kind}/></td><td className="right">{history[i+1][6]}</td><td className="right">{history[i+1][7]}</td></tr>)}</tbody></table></div>}</>}
 </section>
 <section className="panel padded section"><div className="line"><h2>Original workbook totals</h2><ExportMenu save={x=>download("opening-history",{Archive:archiveGrid(people)},x)}/></div><p>Yearly credits, days taken and closing balances for active employees. The original totals are kept separate from dated leave to avoid counting days twice.</p></section></>
}
