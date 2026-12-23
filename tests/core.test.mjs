import {test} from "node:test"
import assert from "node:assert/strict"
import {apply,stage} from "../lib/changes.ts"
import {defaults,fresh,work,months,balance,holiday,checkLeave,validDate,sourceBook} from "../lib/leave.ts"

const initial=JSON.stringify([[["Test Person","","House",[30,30,0,30,18,12,12.5,12,12.5]]],[["Test Person",[["2025-01-10","2025-01-15",6],["2026-03-09","2026-03-15",7],["2026-04-28","2026-04-30",3]]]]])
function fixture(group="House",opening=0){
 const b=fresh(),p={...defaults(group),name:"Sample Name",opening,key:"p",inactive:false,archive:[]}
 b.people.push(p)
 return [b,p]
}
const leave=(start,end=start,kind="Annual",part="Full")=>({start,end,kind,part,staff:"p"})
const add=(b,value)=>apply(b,{op:"entry",key:"",value,confirm:false})
test("month-end, leap day and boundary",()=>{
 for(const [d,m] of [["2025-05-31",0],["2025-06-29",0],["2025-06-30",1],["2026-12-23",18]])assert.equal(months("2025-05-31",d),m)
 assert.equal(months("2024-01-31","2024-02-29"),1)
 assert(!validDate("2026-02-29"))
})
test("different staff groups and negative openings",()=>{
 for(const [g,credit] of [["House",45],["Office",17.5]]){
  const [b,p]=fixture(g,-5)
  assert.equal(balance(b,p,"2026-12-23").total,credit-5)
  assert.equal(balance(b,p,p.cutoff).total,-5)
  assert.equal(balance(b,p,"2024-02-01").total,null)
 }
})
test("dated card history does not double count the opening",()=>{
 const b=sourceBook(initial),p=b.people[0]
 assert.equal(balance(b,p,"2024-12-31").total,12)
 assert.equal(balance(b,p,"2026-12-23").taken,8)
 assert.equal(balance(b,p,"2026-12-23").total,49.5)
 assert.equal(b.entries[1].card,7)
})
test("Sunday substitution, special dates, Easter and Saturday",()=>{
 const b=fresh()
 for(const date of ["2025-06-02","2025-10-17","2022-12-27","2026-03-20","2026-05-27"])assert(holiday(b,date))
 assert(!holiday(b,"2026-12-28"))
 assert.equal(work(b,leave("2026-04-02","2026-04-07")),2)
})
test("future, partial, weekend and last working day",()=>{
 const [b,p]=fixture();add(b,leave("2026-12-23","2026-12-29"))
 assert.equal(balance(b,p,"2026-12-22").taken,0)
 assert.equal(balance(b,p,"2026-12-25").taken,2)
 assert.equal(balance(b,p,"2026-12-26").last,"2026-12-24")
 assert.equal(balance(b,p,"2026-12-29").taken,4)
})
test("AM and PM can coexist, conflicting leave blocked",()=>{
 const [b,p]=fixture(),am=leave("2026-12-23",undefined,"Annual","AM")
 add(b,am);assert.throws(()=>add(b,am),/Overlaps/);assert.throws(()=>add(b,leave(am.start)),/Overlaps/)
 add(b,{...am,kind:"Sick",part:"PM"})
 assert.equal(balance(b,p,am.start).taken,.5)
})
test("negative dip before month-end requires acknowledgement",()=>{
 const [b]=fixture("Office"),value=leave("2026-05-28","2026-05-31")
 assert(checkLeave(b,value).negative);assert.throws(()=>add(b,value),/negative/)
 apply(b,{op:"entry",value,confirm:true,key:""})
 assert.equal(b.entries.length,1)
})
test("cut-off portion excluded",()=>{
 const [b,p]=fixture("Office",3);add(b,leave("2026-04-28","2026-05-04"))
 assert.equal(balance(b,p,p.cutoff).taken,0)
 assert.equal(balance(b,p,"2026-05-04").taken,1)
})
test("rule changes preserve saved entries and allow removal",()=>{
 const [b,p]=fixture()
 add(b,leave("2026-12-21"));apply(b,{op:"type",name:"Annual",deduct:false})
 apply(b,{op:"entry",key:b.entries[0].key,value:leave("2026-12-22"),confirm:false})
 add(b,leave("2026-12-23"))
 assert.equal(balance(b,p,"2026-12-23").taken,1)
 apply(b,{op:"remove",key:b.entries[0].key})
 assert.equal(balance(b,p,"2026-12-23").taken,0)
})
test("holiday overrides recalculate affected leave",()=>{
 const [b,p]=fixture();add(b,leave("2026-12-21","2026-12-22"))
 for(const [name,n] of [["Special day",1],[null,2]]){
  apply(b,{op:"holiday",name,date:"2026-12-22"})
  assert.equal(balance(b,p,"2026-12-22").taken,n)
 }
})
test("IDs, multi-day halves and spans with no working days rejected",()=>{
 const [b]=fixture()
 assert.throws(()=>add(b,leave("2026-12-26")),/no working/)
 assert.throws(()=>add(b,leave("2026-12-21","2026-12-23","Annual","AM")))
 for(const v of [{name:"Name",id:"x"},{name:"Staff 2"}])assert.throws(()=>apply(b,{op:"person",key:"",value:{...defaults("House"),...v}}))
})
test("atomic imports detect overlap within file",()=>{
 const [b]=fixture(),{staff,...v}=leave("2026-12-23"),row={...v,name:"New Name"}
 const file={employees:[{...defaults("Office"),name:row.name}],leave:[row,row]}
 assert.throws(()=>stage(b,file),/Overlaps/)
 assert.equal(b.people.length,1);file.leave.pop()
 assert.equal(stage(b,file).next.entries.length,1);assert.equal(b.entries.length,0)
})
test('Employee creation, updating, archiving, restoring and deleting one employee only',()=>{
 const [b,other]=fixture("House",8)
 const v={...defaults("Office"),name:"Test Employee",opening:4}
 apply(b,{op:"person",value:v,key:""})
 const p=b.people.at(-1)
 apply(b,{op:"person",value:{...v,name:"Sample Employee",opening:9},key:p.key})
 assert.equal(p.name,"Sample Employee")
 assert.equal(p.opening,9)
 const value={...leave("2026-12-22"),staff:p.key}
 add(b,value);add(b,leave(value.start))
 assert.equal(balance(b,p,value.start).taken,1)
 apply(b,{op:"entry",key:b.entries[0].key,value:{...value,part:"PM"},confirm:false})
 assert.equal(balance(b,p,value.start).taken,.5)
 const archive={op:"archive",key:p.key}
 apply(b,archive);assert(p.inactive)
 assert.equal(b.entries.length,2)
 apply(b,archive);assert(!p.inactive)
 const erase={op:"deleteEmployee",key:p.key,confirmName:p.name,count:1}
 assert.throws(()=>apply(b,{...erase,confirmName:"other"}),/full name/)
 assert.throws(()=>apply(b,{...erase,count:0}),/history changed/)
 assert.equal(b.people.length,2)
 assert.equal(apply(b,erase)[0],"Employee deleted")
 assert.equal(b.people.length,1)
 assert.equal(b.people[0].key,other.key)
 assert.equal(b.entries.length,1)
 assert.equal(b.entries[0].staff,other.key)
 assert.throws(()=>apply(b,erase),/not found/)
})
