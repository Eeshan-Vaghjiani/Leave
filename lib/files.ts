import {zipSync,strToU8} from "fflate"
import {clean,norm,iso,type Batch,type Part} from "./leave.ts"
export type Grid=(string|number|null)[][]
type Sheets=Record<string,Grid>
const esc=(s:string)=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")
const doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships"
function xmlSheet(rows:Grid){
 const columns=rows[0].map((_,i)=>{
  const w=Math.min(48,Math.max(i?15:29,...rows.slice(0,150).map(r=>String(r[i]??"").length+5)))
  return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>'
 }).join("")
 const data=rows.map((row,r)=>'<row r="'+(r+1)+'" ht="'+(r?18:24)+'" customHeight="1">'+row.map((v,i)=>{
  const attrs=' r="'+String.fromCharCode(65+i)+(r+1)+'" s="'+(r?0:1)+'"'
  return typeof v==="number"?'<c'+attrs+'><v>'+v+'</v></c>':'<c'+attrs+' t="inlineStr"><is><t xml:space="preserve">'+esc(v??"")+'</t></is></c>'
 }).join("")+'</row>').join("")
 return doc+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+columns+'</cols><sheetData>'+data+'</sheetData><autoFilter ref="A1:'+String.fromCharCode(64+rows[0].length)+rows.length+'"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>'
}
export function xlsx(sheets:Sheets){
 const out:Record<string,Uint8Array>={}
 const put=(file:string,s:string)=>out[file]=strToU8(s)
 let types="",list="",rels=""
 Object.entries(sheets).forEach(([name,grid],i)=>{
  const n=i+1,f="worksheets/sheet"+n+".xml"
  put("xl/"+f,xmlSheet(grid))
  types+='<Override PartName="/xl/'+f+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
  list+='<sheet name="'+esc(name)+'" sheetId="'+n+'" r:id="rId'+n+'"/>'
  rels+='<Relationship Id="rId'+n+'" Type="'+rel+'/worksheet" Target="'+f+'"/>'
 })
 put("[Content_Types].xml",doc+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+types+'</Types>')
 put("_rels/.rels",doc+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>')
 put("xl/workbook.xml",doc+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+list+'</sheets></workbook>')
 put("xl/_rels/workbook.xml.rels",doc+'<Relationships xmlns="'+pkg+'">'+rels+'<Relationship Id="style" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>')
 put("xl/styles.xml",doc+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF116550"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
 return zipSync(out,{level:4})
}
export function csv(grid:Grid){
 return "\uFEFF"+grid.map(r=>r.map(v=>{
  if(typeof v==="number")return String(v)
  const s=v??""
  return '"'+(/^\s*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"'
 }).join(",")).join("\r\n")
}
export function download(name:string,sheets:Sheets,excel=true){
 const content=excel?new Uint8Array(xlsx(sheets)):csv(Object.values(sheets)[0])
 const url=URL.createObjectURL(new Blob([content],{type:excel?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"text/csv;charset=utf-8"}))
 const link=document.createElement("a");link.href=url;link.download="Lavington-"+name+(excel?".xlsx":".csv")
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
export const template={Employees:[["Name","Group","Opening","Cut-off","Joined"]],Leave:[["Name","Type","Start","End","Part"]]}
export function parseCSV(s:string){
 const grid:string[][]=[]
 let row:string[]=[],v="",q=false
 s=s.replace(/^\uFEFF/,"")
 for(let i=0;i<s.length;i++){
  const c=s[i]
  if(c==='"'){if(q&&s[i+1]==='"'){v+='"';i++}else q=!q}
  else if(!q&&(c===","||c==="\n"||c==="\r")){
   row.push(v);v=""
   if(c!==","){grid.push(row);row=[];if(c==="\r"&&s[i+1]==="\n")i++}
  }else v+=c
 }
 if(q)throw Error("Unclosed quote in CSV.")
 if(v||row.length)grid.push([...row,v])
 return grid
}
// Expand only workbook parts in memory. Bound the actual bytes read, regardless of ZIP size claims.
async function parts(buf:ArrayBuffer){
 const dv=new DataView(buf),u16=(n:number)=>dv.getUint16(n,true),u32=(n:number)=>dv.getUint32(n,true)
 let end=buf.byteLength-22
 while(end>=0&&u32(end)!==0x06054b50)end--
 if(end<0||u16(end+10)>200)throw Error("Use a standard .xlsx workbook.")
 const dec=new TextDecoder(),out=new Map<string,string>()
 let left=8*1024*1024,p=u32(end+16)
 for(let i=0;i<u16(end+10);i++){
  if(u32(p)!==0x02014b50)throw Error("Invalid Excel archive.")
  const size=u32(p+20),local=u32(p+42),method=u16(p+10),path=dec.decode(buf.slice(p+46,p+46+u16(p+28)))
  p+=46+u16(p+28)+u16(p+30)+u16(p+32)
  if(!/^xl\/(sharedStrings|workbook|worksheets\/sheet\d+)\.xml$/.test(path))continue
  const start=local+30+u16(local+26)+u16(local+28)
  if(![0,8].includes(method)||start+size>end)throw Error("Unsupported workbook compression.")
  const blob=new Blob([buf.slice(start,start+size)])
  const reader=(method===0?blob.stream():blob.stream().pipeThrough(new DecompressionStream("deflate-raw"))).getReader()
  let xml=""
  for(;;){const r=await reader.read();if(r.done)break
   left-=r.value.length;if(left<0){await reader.cancel();throw Error("Excel data exceeds 8 MB. Split the file.")}
   xml+=dec.decode(r.value,{stream:true})
  }
  xml+=dec.decode()
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("Unsupported XML.")
  out.set(path,xml)
 }
 return out
}
// Only value cells from the supplied template are supported. Never evaluate formulas or relationships.
const decode=(v:string)=>v.replace(/&#(x[0-9a-f]+|\d+);/gi,(_,n:string)=>String.fromCodePoint(n[0]==="x"?parseInt(n.slice(1),16):Number(n))).replaceAll("&apos;","'").replaceAll("&quot;",'"').replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&")
const textContent=(s:string)=>Array.from(s.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g),m=>decode(m[1])).join("")
async function readExcel(buf:ArrayBuffer){
 const map=await parts(buf)
 const ss=Array.from((map.get("xl/sharedStrings.xml")||"").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g),m=>textContent(m[1]))
 if(/date1904="(1|true)"/.test(map.get("xl/workbook.xml")||""))throw Error("Use the template’s 1900 date system.")
 const grids:string[][][]=[]
 for(const [path,xml] of map)if(path.includes("/worksheets/")){
  const rows:string[][]=[]
  if(/<f[\s>\/]/.test(xml))throw Error("Paste values only, without formulas.")
  for(const match of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)){
   const cols:string[]=[]
   for(const c of match[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
    const k=c[1].match(/\br="([A-Z]+)\d+"/)?.[1],type=c[1].match(/\bt="(\w+)"/)?.[1],inside=c[2]||""
    if(!inside)continue
    if(!k||k.length!==1)throw Error("Use the unmodified template columns.")
    const v=inside.match(/<v>([^<]*)<\/v>/)?.[1]||""
    cols[k.charCodeAt(0)-65]=type==="s"?ss[Number(v)]||"":type==="inlineStr"?textContent(inside):decode(v)
   }
   if(cols.some(x=>x.trim()))rows.push(cols)
  }
  if(rows.length)grids.push(rows)
 }
 return grids
}
const asDate=(s:string)=>/^\d{1,6}$/.test(s)?iso(new Date(Date.UTC(1899,11,30)+86400000*Number(s))):s
export function toBatch(grids:string[][][]){
 const v:Batch={employees:[],leave:[]}
 for(const grid of grids){
  if(!grid.length)continue
  const cols=Array.from(grid[0],x=>norm(x||"")),employees=cols.includes("opening")
  const expected=(employees?template.Employees:template.Leave)[0].map(norm)
  if(cols.some(c=>c&&!expected.includes(c))||expected.some(k=>cols.filter(x=>x===k).length!==1))throw Error("Use the original template headers. Extra columns and ID fields are not accepted.")
  for(const r of grid.slice(1)){
   if(!r.some(x=>x.trim()))continue
   if(r.some((x,i)=>x.trim()&&!cols[i]))throw Error("Remove data outside the template columns.")
   const get=(k:string)=>clean(r[cols.indexOf(k)]||""),name=get("name")
   if(employees){
    const g=norm(get("group"))
    if(!get("opening")||!["office","house"].includes(g))throw Error("Each employee needs an opening balance and a House or Office group.")
    v.employees.push({name,group:g==="office"?"Office":"House",joined:asDate(get("joined")),opening:Number(get("opening")),cutoff:asDate(get("cut-off"))})
   }else v.leave.push({name,kind:get("type"),start:asDate(get("start")),end:asDate(get("end")||get("start")),part:(norm(get("part")||"full")==="full"?"Full":get("part").toUpperCase()) as Part})
  }
 }
 return v
}
export async function loadFile(file:File){
 if(file.size>3*1024*1024)throw Error("Please use a file under 3 MB.")
 if(/\.csv$/i.test(file.name))return toBatch([parseCSV(await file.text())])
 if(!/\.xlsx$/i.test(file.name))throw Error("Select an .xlsx or .csv file.")
 return toBatch(await readExcel(await file.arrayBuffer()))
}
