import {readFileSync,writeFileSync,statSync} from 'node:fs'
import {resolve,dirname,sep} from 'node:path'
import {randomBytes} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {GoogleAuth} from 'google-auth-library'
import {endpoints,temporaryPassword} from '../lib/cloud.ts'
import {sourceBook,validDate,norm} from '../lib/leave.ts'
import {z} from 'zod'

const label=z.string().min(1).max(90).regex(/^[\p{L}][\p{M}\p{L} .’'&()-]*$/u)
const amount=z.number().min(-9999).max(9999).multipleOf(.5)
const date=z.preprocess(v=>Number.isInteger(v)?String(v).replace(/^(\d{4})(\d\d)(\d\d)$/,"$1-$2-$3"):v,z.string().refine(validDate))
const rows=z.array(z.tuple([label,z.union([date,z.literal('')]),z.enum(['House','Office']),z.array(amount).min(3).max(12)])).min(1).max(300)
const cards=z.array(z.tuple([label,z.array(z.tuple([date,date,z.number().int().positive().max(732)])).max(500)]))
export function importRoster(source){
 const input=z.tuple([rows,cards]).safeParse(source)
 if(!input.success)throw Error('Invalid roster. Only names, joining dates, groups, balance figures and dated leave are allowed.')
 const [staff,history]=input.data
 if(new Set(staff.map(r=>norm(r[0]))).size!==staff.length)throw Error('Duplicate name in roster.')
 for(const [,,group,sums] of staff){
  if(sums.length!==(group==='House'?9:12))throw Error('Missing year in balance history.')
  for(let n=0;n<sums.length;n+=3)if(sums[n+2]!==((n?sums[n-1]:0)+sums[n]-sums[n+1]))throw Error('Source totals do not balance.')
 }
 for(const [name,items] of history){
  if(!staff.some(r=>r[0]===name)||items.some(([start,end])=>start>end))throw Error('Check leave names and dates.')
 }
 return sourceBook(JSON.stringify(input.data))
}

const localProject='demo-lavington-leave'
const portal='https://eeshan-vaghjiani.github.io/Leave/'
export async function seed({project,apiKey,emulate=false},username,initial,book,secret){
 if(!/^[a-z][a-z0-9._-]{0,63}$/.test(username)||!initial||initial.length>=12||!/^[\w-]{43}$/.test(secret))throw Error('Invalid account details.')
 if(emulate ? project!==localProject : (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)||project.startsWith('demo-')||!/^AIza[\w-]{35}$/.test(apiKey)))throw Error('Invalid Firebase project settings.')
 const api=endpoints({project,apiKey,emulate})
 const root=(emulate?'http://127.0.0.1:8787':'https://firestore.googleapis.com')+'/v1/projects/'+project+'/databases/(default)/documents'
 const json=JSON.stringify(book)
 if(Buffer.byteLength(json)>=980000)throw Error('Source data exceeds the size limit.')
 const owner=emulate?'owner':await new GoogleAuth({projectId:project,scopes:['https://www.googleapis.com/auth/datastore']}).getAccessToken()
 if(!owner)throw Error('Missing Firebase administrative access.')
 const password=temporaryPassword(secret,initial)
 let user
 try{user=await api.auth('signUp',api.credentials(username,password))}
 catch{user=await api.signIn(username,password)}
 const {localId:uid,idToken}=user
 const claims=JSON.parse(Buffer.from(idToken.split('.')[1],'base64url'))
 if(claims.aud!==project||claims.sub!==uid||!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('The identity does not belong to this project.')
 const path='workspaces/'+uid
 async function status(token){
  const r=await fetch(root+'/'+path,{headers:token?{Authorization:'Bearer '+token}:{},redirect:'error'})
  await r.body?.cancel()
  return r.status
 }
 async function verifyClosed(){
  if(await status()!==403||await status(idToken)!==403)throw Error('Access checks failed. Inspect Firestore rules before continuing.')
 }
 if(await status(owner)!==404)throw Error('Cannot create a new workspace. Check permissions and existing data.')
 await verifyClosed()
 const writes=[api.write('access/'+uid,{enabled:{booleanValue:false},since:{integerValue:'0'}}),api.write(path,{book:{stringValue:json},revision:{integerValue:'0'}})]
 const r=await fetch(root+':commit',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+owner,'Content-Type':'application/json'},body:JSON.stringify({writes})})
 if(!r.ok)throw Error('New workspace creation failed. No existing workspace was replaced.')
 await verifyClosed()
 if(await status(owner)!==200)throw Error('Could not confirm the new workspace.')
 return uid
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const {FIREBASE_PROJECT:project,FIREBASE_WEB_KEY:apiKey,LEAVE_USER:user,LEAVE_TEMPORARY:temp,LEAVE_INVITE:out}=process.env
  if(!project||!apiKey||!user||!temp||!out||!out.endsWith('.private'))throw Error('Supply the project, web key, login, temporary password and private invite destination.')
  if(resolve(out).startsWith(resolve(dirname(fileURLToPath(import.meta.url)),'..')+sep))throw Error('The private welcome link must be saved outside the app.')
  const book=importRoster(JSON.parse(readFileSync(0,'utf8')))
  const prefix=portal+'#start='
  let secret=randomBytes(32).toString('base64url')
  try{writeFileSync(out,prefix+secret+'\n',{mode:0o600,flag:'wx'})}
  catch(e){
   if(e.code!=='EEXIST'||statSync(out).mode&0o077)throw Error('Choose a protected invitation destination.')
   const saved=readFileSync(out,'utf8').trim()
   if(!saved.startsWith(prefix))throw Error('The welcome file has an unexpected format.')
   secret=saved.slice(prefix.length)
  }
  await seed({project,apiKey},user,temp,book,secret)
  console.log('Verified a private workspace with %d employees and %d dated periods. The welcome link is in the protected destination.',book.people.length,book.entries.length)
 }catch(e){
  console.error(e instanceof SyntaxError?'Invalid private input format.':e.message)
  process.exitCode=1
 }
}
