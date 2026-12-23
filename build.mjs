import {build} from "esbuild"
import {readFileSync,writeFileSync,mkdirSync,rmSync,copyFileSync} from "node:fs"
import {createHash} from "node:crypto"
const read=p=>readFileSync(p,"utf8")
const project=process.env.FIREBASE_PROJECT,apiKey=process.env.FIREBASE_WEB_KEY
if(!project||!apiKey||!/^[a-z][a-z0-9-]{4,29}$/.test(project)||!/^AIza[A-Za-z0-9_-]{35}$/.test(apiKey))throw Error("Supply the registered Firebase project ID and Web API key.")
const out="docs/"
rmSync(out,{recursive:true,force:true});mkdirSync(out)
const result=await build({entryPoints:["app/main.tsx"],bundle:true,write:false,platform:"browser",format:"iife",target:["es2022","safari16"],charset:"utf8",minify:true,legalComments:"none",define:{FIREBASE_PROJECT:JSON.stringify(project),FIREBASE_WEB_KEY:JSON.stringify(apiKey),"process.env.NODE_ENV":'"production"'}})
const js=result.outputFiles[0].text
const css=read("app/globals.css").replaceAll("url(/grove.svg)","url(./grove.svg)").replace(/url\(\/(DMSans_[^)]+\.ttf)\)/g,(_,font)=>"url(data:font/ttf;base64,"+readFileSync("public/"+font).toString("base64")+")")
function emit(type,data){
 const hash=createHash("sha256").update(data).digest("base64")
 const name="leave-"+hash.replace(/[^a-zA-Z0-9]/g,"").slice(0,12)+"."+type
 writeFileSync(out+name,data)
 return {name,integrity:"sha256-"+hash}
}
const script=emit("js",js),style=emit("css",css)
for(const file of ["favicon.svg","grove.svg","OFL.txt"])copyFileSync("public/"+file,out+file)
const notices=["react","react-dom","scheduler","lucide-react","fflate","zod"].map(n=>n+"\n"+read("node_modules/"+n+"/LICENSE")).join("\n\n")
writeFileSync(out+"LICENSES.txt",notices)
writeFileSync(out+".nojekyll","\n")
writeFileSync(out+"index.html",`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src data:; connect-src https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com; object-src 'none'; form-action 'none'; base-uri 'none'">
<title>Lavington Leave</title>
<link rel="icon" href="./favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="./${style.name}" integrity="${style.integrity}">
<script src="./${script.name}" integrity="${script.integrity}" defer></script>
</head>
<body>
<div id="root"><noscript>Turn on JavaScript to use the leave tracker.</noscript></div>
</body>
</html>
`)
