export type Group="House"|"Office"
export type Part="Full"|"AM"|"PM"
export const cutoffs={House:"2025-05-31",Office:"2026-04-30"}
export type Snapshot={date:string,credit:number,used:number,closing:number}
export type NewPerson={name:string,group:Group,opening:number,cutoff:string,joined:string}
export type Person=NewPerson&{key:string,inactive:boolean,archive:Snapshot[]}
export type NewLeave={staff:string,kind:string,start:string,end:string,part:Part}
export type Leave=NewLeave&{key:string,deduct:boolean,card?:number}
export type Book={people:Person[],entries:Leave[],types:{name:string,color:string,deduct:boolean}[],special:Record<string,string>}
export type Batch={employees:NewPerson[],leave:(Omit<NewLeave,"staff">&{name:string})[]}
export type Log={seq:number,time:number,action:string,detail:string}
export type View={book:Book,revision:number,logs:Log[]}
export const colors=["#08785c","#b85224","#835cbe","#3669bf","#b43868","#596b78","#987526","#12869c","#aa442c"]
export const fresh=():Book=>({people:[],entries:[],special:{},types:["Annual","Sick","Maternity","Paternity","Compassionate","Unpaid","Study","Other"].map((name,i)=>({name,deduct:i===0,color:colors[i]}))})
export const key=()=>crypto.randomUUID()
export const defaults=(group:Group):NewPerson=>({name:"",joined:"",opening:0,group,cutoff:cutoffs[group]})
export const clean=(s:string)=>s.trim().replace(/\s+/g," ")
export const norm=(s:string)=>clean(s).toLowerCase()
export const num=(n:number|null)=>n===null?"—":String(+n.toFixed(2))
export const iso=(d:Date)=>d.toISOString().slice(0,10)
export const day=(s:string)=>new Date(s+"T00:00:00Z")
export const jump=(s:string,n:number)=>iso(new Date(+day(s)+86400000*n))
export const today=()=>iso(new Date(Date.now()+10800000))
export const pad=(i:number)=>String(i).padStart(2,"0")
export const monthStart=(s:string,n=0)=>iso(new Date(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1+n,1)))
export const monthEnd=(s:string)=>jump(monthStart(s,1),-1)
export const validDate=(s:string)=>/^\d{4}-\d\d-\d\d$/.test(s)&&s>="1900-01-01"&&s<="2199-12-31"&&Number.isFinite(+day(s))&&iso(day(s))===s
export const dateText=(s:string,year=true)=>s?day(s).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:year?"numeric":undefined,timeZone:"UTC"}):"—"
export const monthText=(s:string)=>day(s).toLocaleDateString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"})
export const period=(a:string,b:string)=>a===b?dateText(a):dateText(a,a.slice(0,4)!==b.slice(0,4))+" – "+dateText(b)
export function* dates(a:string,b:string){for(let t=+day(a),z=+day(b);t<=z;t+=86400000)yield iso(new Date(t))}
function easter(y:number){
 const f=Math.floor,a=y%19,b=f(y/100),c=y%100,d=f(b/4),e=b%4,g=f((b-f((b+8)/25)+1)/3)
 const h=(19*a+b-d-g+15)%30,i=f(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=f((a+11*h+22*l)/451),q=h+l-7*m+114
 return iso(new Date(Date.UTC(y,f(q/31)-1,q%31+1)))
}
const special:Record<number,Record<string,string>>={
 2023:{"04-21":"Idd-ul-Fitr","06-28":"Eid-ul-Adha","11-13":"National Tree Planting Day"},
 2024:{"04-10":"Idd-ul-Fitr","05-10":"National Tree Planting Day","06-17":"Eid-ul-Adha","11-01":"Swearing-in of the Deputy President"},
 2025:{"03-31":"Idd-ul-Fitr","06-06":"Eid-ul-Adha","10-17":"National day of mourning"},
 2026:{"03-20":"Idd-ul-Fitr","05-27":"Eid-ul-Adha"},
 2027:{"03-10":"Idd-ul-Fitr (tentative)","05-17":"Eid-ul-Adha (tentative)"}
}
const cache=new Map<number,Record<string,string>>()
export function official(y:number){
 const old=cache.get(y);if(old)return old
 const out:Record<string,string>={},e=easter(y)
 out[jump(e,-2)]="Good Friday";out[jump(e,1)]="Easter Monday"
 for(const [d,n] of Object.entries({"01-01":"New Year’s Day","05-01":"Labour Day","06-01":"Madaraka Day","10-10":y>=2024?"Mazingira Day":"Huduma Day","10-20":"Mashujaa Day","12-12":"Jamhuri Day","12-25":"Christmas Day","12-26":"Boxing Day",...special[y]}))out[y+"-"+d]=n
 for(const [d,n] of Object.entries(out))if(day(d).getUTCDay()===0){
  let next=jump(d,1);while(out[next])next=jump(next,1)
  out[next]=n+" (observed)"
 }
 cache.set(y,out);return out
}
export const weekend=(s:string)=>[0,6].includes(day(s).getUTCDay())
export const holiday=(b:Book,s:string)=>b.special[s]??official(+s.slice(0,4))[s]??""
export const working=(b:Book,s:string)=>!weekend(s)&&!holiday(b,s)
export const provisional=(s:string)=>s.slice(0,4)<"2023"||s.slice(0,4)>"2026"
export function work(b:Book,l:Pick<Leave,"start"|"end"|"part">,a=l.start,z=l.end){
 let days=0
 for(const d of dates(l.start>a?l.start:a,l.end<z?l.end:z))if(working(b,d))days+=l.part==="Full"?1:.5
 return days
}
export function months(cut:string,as:string){
 if(as<=cut)return 0
 const a=day(cut),b=day(as)
 return (b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth()-(as===monthEnd(as)?0:1)
}
export const entriesFor=(b:Book,p:Person)=>b.entries.filter(l=>l.staff===p.key).sort((a,b)=>b.start.localeCompare(a.start))
export const away=(b:Book,l:Leave,d:string)=>l.start<=d&&l.end>=d&&working(b,d)
export function balance(b:Book,p:Person,as:string){
 const before=as<p.cutoff,count=months(p.cutoff,as),earned=count*2.5
 let taken=0,last="",absent=false
 for(const l of entriesFor(b,p)){
  if(l.start>as)continue
  if(away(b,l,as))absent=true
  if(l.deduct&&l.end>p.cutoff)taken+=work(b,l,jump(p.cutoff,1),as)
  if(l.end>last)for(let d=l.end<as?l.end:as;d>=l.start&&d>last;d=jump(d,-1))if(working(b,d)){last=d;break}
 }
 const total=before?(p.archive.find(a=>a.date===as)?.closing??null):p.opening+earned-taken
 return {earned,taken,count,before,absent,last,total}
}
export const overlap=(b:Book,l:NewLeave,skip="")=>b.entries.find(o=>o.staff===l.staff&&o.key!==skip&&o.start<=l.end&&o.end>=l.start&&(o.part==="Full"||l.part==="Full"||o.part===l.part)&&work(b,l,o.start,o.end)>0)
export function checkLeave(b:Book,l:NewLeave,skip=""){
 const p=b.people.find(x=>x.key===l.staff&&!x.inactive),t=b.types.find(x=>x.name===l.kind)
 if(!p||!t)throw Error("Choose an employee and leave type.")
 if(!validDate(l.start)||!validDate(l.end)||l.start>l.end)throw Error("Choose a valid date range in order.")
 if(+day(l.end)- +day(l.start)>731*86400000)throw Error("Split periods longer than two years into separate entries.")
 if(p.joined&&p.joined>l.start)throw Error("Leave starts before the joining date.")
 if(l.part!=="Full"&&l.start!==l.end)throw Error("Select a single day for AM or PM.")
 const units=work(b,l)
 if(!units)throw Error("This period has no working days.")
 const clash=overlap(b,l,skip)
 if(clash)throw Error("Overlaps "+clash.kind.toLowerCase()+" leave on "+period(clash.start,clash.end)+".")
 const old=b.entries.find(x=>x.key===skip)
 const deduct=old?.kind===l.kind?old.deduct:t.deduct
 const current={...b,entries:[...b.entries.filter(x=>x.key!==skip),{...l,key:skip,deduct}]}
 const effect=deduct?work(b,l,jump(p.cutoff,1)):0,projected=balance(current,p,l.end).total
 let low=projected
 if(effect){
  // A month-end credit can hide a negative balance earlier in the period.
  const events=new Map<string,number>()
  for(const r of current.entries)if(r.staff===p.key&&r.deduct&&r.end>p.cutoff){
   for(const d of dates(r.start>p.cutoff?r.start:jump(p.cutoff,1),r.end))if(working(b,d))events.set(d,(events.get(d)||0)+(r.part==="Full"?1:.5))
  }
  let used=0
  for(const d of [...events.keys()].sort()){
   used+=events.get(d)!
   if(d>=l.start)low=Math.min(low??Infinity,p.opening+2.5*months(p.cutoff,d)-used)
  }
 }
 return {units,effect,deduct,projected,low,negative:!!(effect&&low!==null&&low<0),priorToCutoff:l.start<=p.cutoff}
}
export function sourceBook(raw:string){
 const [people,cards]=JSON.parse(raw) as [[string,string,Group,number[]][],[string,[string,string,number][]][]]
 const b=fresh()
 for(const [name,joined,group,values] of people){
  const cutoff=cutoffs[group],archive:Snapshot[]=[]
  for(let i=0;i<values.length;i+=3)archive.push({date:i+3===values.length?cutoff:(2023+i/3)+"-12-31",credit:values[i],used:values[i+1],closing:values[i+2]})
  b.people.push({key:key(),name,joined,group,opening:values.at(-1)!,cutoff,archive,inactive:false})
 }
 for(const [name,items] of cards)for(const [start,end,card] of items)b.entries.push({key:key(),staff:b.people.find(p=>p.name===name)!.key,kind:"Annual",part:"Full",start,end,card,deduct:true})
 return b
}
export function demoBook(){
 const b=fresh()
 b.people=["Alex Otieno","Ben Ahmed","Leah Omondi","Zara Mwangi","Noah Otieno","Talia Okello"].map((name,i)=>({...defaults(i%2?"Office":"House"),name,opening:12+i,key:key(),inactive:false,archive:[]}))
 let d=today();while(!working(b,d))d=jump(d,1)
 b.entries.push({key:key(),staff:b.people[0].key,start:d,end:d,part:"AM",kind:"Annual",deduct:true})
 return b
}
