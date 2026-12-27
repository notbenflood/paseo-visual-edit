import { createHash } from 'node:crypto';
import { mkdir, readFile, realpath, stat, lstat, open } from 'node:fs/promises';
import { createServer } from 'node:net';
import { constants } from 'node:fs';
import path from 'node:path';
import {homedir} from 'node:os';
import { spawnProcess, terminateProcess, execCommand } from '@getpaseo/plugin/server';
import type {ChildProcess} from 'node:child_process';
const CHILD_SOURCE="// Deliberately use the public GlideServer API, not its setup/CLI/config loader.\nimport {pathToFileURL} from 'node:url';\nconst [entry, root, portRaw, targetRaw]=process.argv.slice(1);\nconst port=Number(portRaw), target=Number(targetRaw);\nconst {GlideServer}=await import(pathToFileURL(entry).href);\nconst server=new GlideServer(port,target,undefined,root);\nlet closing=false;\nasync function shutdown(){if(closing)return;closing=true;try{await server.stop()}finally{process.exit(0)}}\nprocess.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);\nawait server.start(); console.log(`VISUAL_EDIT_READY ${port}`);\n";
const entryHash='583c030403cd6b84e5ccbac67d56434a71e4b580b927d6068cd467e1005b3725';
const lockHash='ed60726915b810fcf80c54b0b3590fcea7defcbe452d95cffc47c74ae0f39f19';
export type Started={child:ChildProcess,port:number,targetPort:number,root:string};
function overlaps(a:string,b:string){return a===b||a.startsWith(b+path.sep)||b.startsWith(a+path.sep)}
const hash=async(f:string)=>createHash('sha256').update(await readFile(f)).digest('hex');
function quoted(p:string){if(p.includes('\n')||p.includes('\0'))throw Error('Invalid path');return JSON.stringify(p)}
function scope(p:string){return `(subpath ${quoted(p)})`}
function sandbox(root:string,runtime:string,state:string,entryPort:number,targetPort:number,nodePath:string){
 const allowedRead=[root,runtime,state,path.dirname(nodePath),'/System','/usr','/bin','/sbin','/opt/homebrew','/Library/Apple','/private/etc','/dev'].map(scope).join(' ');
 return `(version 1) (allow default) (deny network*) (allow network-bind (local ip "localhost:${entryPort}")) (allow network-inbound (local ip "localhost:${entryPort}")) (allow network-outbound (remote ip "localhost:${targetPort}") (remote ip "localhost:${entryPort}")) (deny process-exec (require-not (literal ${quoted(nodePath)}))) (deny file-read-data (require-all (subpath "/Users") (require-not (require-any ${allowedRead})))) (deny file-read-data (require-all (subpath "/Volumes") (require-not (require-any ${allowedRead})))) (deny file-write* (require-not (require-any ${scope(root)} ${scope(state)}))) (deny file-read-data ${scope(path.join(root,'.git'))}) (deny file-write* ${scope(path.join(root,'.git'))} ${scope(path.join(root,'node_modules'))}) (deny file-read-data (regex #"(^|/)\\.env([^/]*)$")) (deny file-write* (regex #"(^|/)\\.env([^/]*)$"))`;
}
async function freePort(){return new Promise<number>((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const a=s.address();if(!a||typeof a==='string'){s.close();reject(Error('No local port'));return}const port=a.port;s.close(e=>e?reject(e):resolve(port));});});}
export async function provisioning():Promise<{runtimeInput:string,stateInput:string,nodeInput:string}>{
 const env=[process.env.PASEO_VISUAL_EDIT_RUNTIME,process.env.PASEO_VISUAL_EDIT_STATE,process.env.PASEO_VISUAL_EDIT_NODE];
 if(env.every(Boolean))return {runtimeInput:env[0]!,stateInput:env[1]!,nodeInput:env[2]!};
 if(env.some(Boolean))throw Error('Visual Edit runtime environment is incomplete.');
 const home=process.env.PASEO_HOME||path.join(homedir(),'.paseo');if(!path.isAbsolute(home))throw Error('Invalid Paseo home.');
 const dir=path.join(home,'plugin-data','paseo-visual-edit'),file=path.join(dir,'runtime.json');
 const uid=process.getuid?.();async function check(target:string,isDirectory:boolean,privateOnly=true){const st=await lstat(target);if(st.isSymbolicLink()||await realpath(target)!==target||st.uid!==uid||(st.mode&(privateOnly?0o077:0o022))!==0||(isDirectory?!st.isDirectory():!st.isFile())||(!isDirectory&&(st.nlink!==1||st.size>4096)))throw Error('Visual Edit runtime manifest must be private and owner-controlled.');return st;}
 try{await check(home,true,false);await check(path.dirname(dir),true,false);await check(dir,true);const expected=await check(file,false);const fh=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);let raw:string;try{const st=await fh.stat();if(st.dev!==expected.dev||st.ino!==expected.ino||st.uid!==uid||(st.mode&0o077)!==0||st.nlink!==1||st.size>4096)throw Error('Runtime manifest changed');raw=await fh.readFile('utf8');}finally{await fh.close();}const v=JSON.parse(raw);if(!v||typeof v.runtime!=='string'||typeof v.state!=='string'||typeof v.node!=='string')throw Error('Invalid manifest');return {runtimeInput:v.runtime,stateInput:v.state,nodeInput:v.node};}catch{throw Error('Create a private owner-controlled Visual Edit runtime manifest in Paseo plugin-data; see README.');}
}
export async function start(rootInput:string,targetPort:number):Promise<Started>{
 if(process.platform!=='darwin')throw Error('Visual Edit currently requires a local macOS host.');
 if(!Number.isInteger(targetPort)||targetPort<1024||targetPort>65535)throw Error('Invalid dev server port');
 const {runtimeInput,stateInput,nodeInput}=await provisioning();
 if(!runtimeInput||!stateInput||!nodeInput||!path.isAbsolute(runtimeInput)||!path.isAbsolute(stateInput)||!path.isAbsolute(nodeInput)) throw Error('An owner-installed audited Glide runtime and private state directory are required. See README.');
 const nodePath=await realpath(nodeInput);if(path.basename(nodePath)!=="node")throw Error("Select an owner-installed Node binary.");const version=await execCommand(nodePath,["--version"],{env:{PATH:"/usr/bin:/bin"},timeout:3000});const match=/^v(\d+)\.(\d+)\.\d+$/.exec(version.stdout.trim());if(!match||Number(match[1])<22||(Number(match[1])===22&&Number(match[2])<22))throw Error("Node 22.22+ required.");
 const root=await realpath(rootInput), runtime=await realpath(runtimeInput),state=await realpath(stateInput);
 const st=await stat(state);
 if(root==='/'||root===homedir()||root===path.dirname(root)||overlaps(root,runtime)||overlaps(root,state)||overlaps(runtime,state)||!(await stat(root)).isDirectory()||!st.isDirectory()||st.uid!==process.getuid?.()||(st.mode&0o077)!==0)throw Error('Workspace or state directory is not safe.');
 const manifest=path.join(root,'package.json');if(await realpath(manifest)!==manifest||!(await stat(manifest)).isFile())throw Error('Workspace must be a supported project root.');
 const entry=await realpath(path.join(runtime,'dist/index.js'));
 if(entry!==path.join(runtime,'dist/index.js')||await hash(entry)!==entryHash||await hash(path.join(runtime,'package-lock.json'))!==lockHash)throw Error('Glide runtime is not the audited pinned build.');
 const childHome=path.join(state,createHash('sha256').update(root).digest('hex').slice(0,20));await mkdir(childHome,{recursive:true,mode:0o700});
 if(await realpath(childHome)!==childHome)throw Error('Invalid state path');
 const port=await freePort();
 const child=spawnProcess('/usr/bin/sandbox-exec',['-p',sandbox(root,runtime,childHome,port,targetPort,nodePath),nodePath,"--input-type=module","--eval",CHILD_SOURCE,entry,root,String(port),String(targetPort)],{cwd:root,env:{PATH:'/usr/bin:/bin',HOME:childHome,TMPDIR:childHome,CI:'1'},stdio:'pipe',shell:false});
 child.stdout?.resume();child.stderr?.resume();
 try {await new Promise<void>((resolve,reject)=>{let data='';const timer=setTimeout(()=>reject(Error('Visual Edit startup timed out')),10000);const done=()=>clearTimeout(timer);child.once('error',e=>{done();reject(e)});child.once('exit',(code,signal)=>{done();reject(Error(`Glide exited before ready (${code}, ${signal})`))});child.stdout?.on('data',chunk=>{data=(data+String(chunk)).slice(-4096);if(data.includes(`VISUAL_EDIT_READY ${port}`)){done();resolve()}});});}
 catch(e){await terminateProcess(child).catch(()=>{});throw e;}
 return {child,port,targetPort,root};
}
export async function stop(started:Started){await terminateProcess(started.child);}
