import {test} from "node:test"
import assert from "node:assert/strict"
import {loadFile,xlsx,csv,template} from "../lib/files.ts"
import {fresh,balance} from "../lib/leave.ts"
import {stage} from "../lib/changes.ts"
const sheets={Employees:[...template.Employees,["New Person","House",-2.5,"2025-05-31",""]],Leave:[...template.Leave,["New Person","Annual","2026-12-23","2026-12-23","AM"]]}
test("Excel template round-trip, two tabs, one half day",async()=>{
 const raw=new File([xlsx(sheets)],"example.xlsx")
 const v=await loadFile(raw)
 const b=stage(fresh(),v).next
 assert.equal(b.people.length,1);assert.equal(b.entries[0].part,"AM")
 assert.equal(balance(b,b.people[0],"2026-12-23").total,42)
})
test("CSV imports preserve negative openings",async()=>{
 const v=await loadFile(new File([csv(sheets.Employees)],"employees.csv"))
 assert.equal(v.employees[0].opening,-2.5)
})
test("extra Excel columns are rejected",async()=>{
 const raw=new File([xlsx({Employees:[[...template.Employees[0],"ID"]]})],"example.xlsx")
 await assert.rejects(()=>loadFile(raw),/Extra columns/)
})
