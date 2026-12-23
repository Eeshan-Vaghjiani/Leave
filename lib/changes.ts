import {z} from "zod"
import {clean,norm,validDate,checkLeave,colors,monthEnd,jump,key,period,work,holiday,overlap,type Book,type Batch,type Leave,type NewPerson} from "./leave.ts"

const name=z.string().max(90).transform(clean).refine(v=>/^[\p{L}][\p{M}\p{L} .’'&()-]*$/u.test(v))
const d=z.string().refine(validDate)
const person=z.object({name,group:z.enum(["House","Office"]),cutoff:d,opening:z.number().min(-9999).max(9999).multipleOf(.5),joined:z.union([d,z.literal("")])}).strict()
const span={kind:z.string().max(90),start:d,end:d,part:z.enum(["Full","AM","PM"])}
const batch=z.object({employees:z.array(person).max(300),leave:z.array(z.object({...span,name}).strict()).max(500)}).strict()
const command=z.discriminatedUnion("op",[
 z.object({op:z.literal("person"),key:z.string(),value:person}),
 z.object({op:z.literal("archive"),key:z.string()}),
 z.object({op:z.literal("deleteEmployee"),key:z.string(),confirmName:z.string().min(1).max(90),count:z.number().int().nonnegative()}).strict(),
 z.object({op:z.literal("entry"),key:z.string(),value:z.object({...span,staff:z.string()}).strict(),confirm:z.boolean()}),
 z.object({op:z.literal("remove"),key:z.string()}),
 z.object({op:z.literal("type"),name,deduct:z.boolean()}),
 z.object({op:z.literal("holiday"),date:d,name:z.union([name,z.literal(""),z.null()])}),
 z.object({op:z.literal("import"),value:batch,confirm:z.boolean()})
])
function savePerson(b:Book,k:string,v:NewPerson){
 const p=b.people.find(p=>p.key===k)
 if(k&&!p)throw Error("Unknown employee.")
 if(b.people.some(p=>p.key!==k&&norm(p.name)===norm(v.name)))throw Error("Employee already exists. Use a distinct full name.")
 if(v.cutoff!==monthEnd(v.cutoff))throw Error("Cut-off must be the last day of a month.")
 if(v.joined&&v.joined>jump(v.cutoff,1))throw Error("Use a cut-off at or after the day before joining.")
 if(v.joined&&k&&b.entries.some(l=>l.staff===k&&l.start<v.joined))throw Error("A recorded absence predates the joining date.")
 if(p)Object.assign(p,v)
 else b.people.push({...v,key:key(),archive:[],inactive:false})
}
export function stage(b:Book,input:Batch){
 const parsed=batch.safeParse(input)
 if(!parsed.success)throw Error("Check "+parsed.error.issues[0].path.join(" / ")+". Use valid dates, half-day amounts and names without numbers.")
 const v=parsed.data
 if(!v.employees.length&&!v.leave.length)throw Error("No records found.")
 const next={...b,people:[...b.people],entries:[...b.entries]},warnings:string[]=[]
 for(const [i,x] of v.employees.entries())try{savePerson(next,"",x)}catch(e){throw Error("Employees row "+(i+2)+". "+(e as Error).message)}
 for(const [i,{name,...l}] of v.leave.entries())try{
  const p=next.people.find(p=>!p.inactive&&norm(p.name)===norm(name)),t=b.types.find(t=>norm(t.name)===norm(l.kind))
  if(!p||!t)throw Error("Unknown employee or leave type.")
  const item={...l,kind:t.name,staff:p.key},check=checkLeave(next,item)
  if(check.negative)warnings.push(p.name+" would reach "+check.low+" days.")
  if(check.priorToCutoff)warnings.push(p.name+" has days covered by the opening balance.")
  next.entries.push({...item,key:key(),deduct:check.deduct})
 }catch(e){throw Error("Leave row "+(i+2)+". "+(e as Error).message)}
 return {next,warnings}
}
export function apply(b:Book,input:unknown):[string,string]{
 const result=command.safeParse(input)
 if(!result.success)throw Error("Check the required fields. Use valid dates, half-day amounts and names without numbers.")
 const c=result.data
 const desc=(p:NewPerson)=>p.name+", "+p.group+", "+p.opening+" days at "+p.cutoff+(p.joined?", joined "+p.joined:"")
 const show=(l:Leave)=>[l.kind,period(l.start,l.end),l.part,work(b,l)+" working days",l.deduct?"deducting":"non-deducting"].join(", ")
 switch(c.op){
 case "person":{
  const old=b.people.find(x=>x.key===c.key),prior=old?desc(old)+" → ":""
  savePerson(b,c.key,c.value)
  return [old?"Employee updated":"Employee added",prior+desc(c.value)]
 }
 case "archive":{
  const p=b.people.find(p=>p.key===c.key)
  if(!p)throw Error("Employee not found.")
  p.inactive=!p.inactive
  return [p.inactive?"Employee archived":"Employee restored",p.name]
 }
 case "deleteEmployee":{
  const p=b.people.find(p=>p.key===c.key)
  if(!p)throw Error("Employee not found.")
  if(norm(c.confirmName)!==norm(p.name))throw Error("Type the employee’s full name to confirm deletion.")
  const count=b.entries.filter(l=>l.staff===p.key).length
  if(count!==c.count)throw Error("Leave history changed. Refresh and review the entries before deleting.")
  b.entries=b.entries.filter(l=>l.staff!==p.key)
  b.people=b.people.filter(x=>x.key!==p.key)
  return ["Employee deleted",p.name+" · "+count+" leave "+(count===1?"entry":"entries")+" removed."]
 }
 case "entry":{
  const p=b.people.find(p=>p.key===c.value.staff&&!p.inactive),old=b.entries.find(l=>l.key===c.key)
  if(!p||(c.key&&(!old||old.staff!==p.key)))throw Error("Employee or record unavailable.")
  const check=checkLeave(b,c.value,c.key)
  if(check.negative&&!c.confirm)throw Error("Confirm the negative balance before saving.")
  const keep=old?.card&&old.start===c.value.start&&old.end===c.value.end&&old.part===c.value.part&&old.kind===c.value.kind
  const l={...c.value,key:old?.key||key(),deduct:check.deduct,...(keep?{card:old!.card}:{})}
  b.entries=b.entries.filter(x=>x.key!==c.key).concat(l)
  return [old?"Leave updated":"Leave recorded",p.name+" · "+(old?show(old)+" → ":"")+show(l)+(check.negative?" · Negative balance confirmed":"")]
 }
 case "remove":{
  const l=b.entries.find(x=>x.key===c.key)
  if(!l)throw Error("Unknown record.")
  b.entries=b.entries.filter(x=>x.key!==c.key)
  return ["Leave removed",b.people.find(p=>p.key===l.staff)!.name+" · "+show(l)+(l.card?" · Card days "+l.card:"")]
 }
 case "type":{
  const t=b.types.find(t=>norm(t.name)===norm(c.name))
  if(t)t.deduct=c.deduct
  else b.types.push({name:c.name,deduct:c.deduct,color:colors[b.types.length%colors.length]})
  return [t?"Leave rule updated":"Leave type added",c.name+(c.deduct?" deducts from annual leave":" does not deduct from annual leave")]
 }
 case "holiday":{
  const before=holiday(b,c.date)||"Working calendar"
  if(c.name===null)delete b.special[c.date];else b.special[c.date]=c.name
  for(const l of b.entries)if(l.start<=c.date&&l.end>=c.date&&overlap(b,l,l.key))throw Error("This would cause overlapping leave. Edit the affected entries first.")
  return ["Holiday updated",c.date+" · "+before+" → "+(holiday(b,c.date)||"Working calendar")]
 }
 case "import":{
  const {next,warnings}=stage(b,c.value)
  if(warnings.length&&!c.confirm)throw Error("Confirm the warnings before importing.")
  Object.assign(b,next)
  return ["File imported",c.value.employees.length+" employees and "+c.value.leave.length+" leave entries. "+warnings.length+" warnings confirmed. "+[...new Set([...c.value.employees,...c.value.leave].map(p=>p.name))].join(", ")]
 }
 }
}
