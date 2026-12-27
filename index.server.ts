import type {PluginServerContext,PluginHandlerContext} from '@getpaseo/plugin/server';
import {startRpc,stopRpc} from './shared/rpc';
import {start,stop,type Started} from './server/runner';
export default function contribute(server:PluginServerContext){
 const sessions=new Map<string,Started>(), pending=new Map<string,{cancelled:boolean,done:Promise<void>,finish:()=>void}>();let disposed=false;
 async function close(workspaceId:string){const p=pending.get(workspaceId);if(p){p.cancelled=true;await p.done;}const session=sessions.get(workspaceId);if(!session)return Boolean(p);sessions.delete(workspaceId);await stop(session);return true}
 async function workspace(workspaceId:string,targetPort:number,{paseo}:PluginHandlerContext){
  const w=await paseo.workspaces.ref(workspaceId).refresh();if(!w||!w.workspaceDirectory||w.archivingAt||w.internal||w.background)throw Error('Select an active trusted development workspace.');
  if(!w.scripts.some(s=>s.type==="service"&&s.port===targetPort&&s.lifecycle==="running"&&s.health!=="unhealthy"&&!s.tunnel&&!s.publicProxyUrl))throw Error('Select a localhost development service registered in this workspace.');return w;
 }
 server.handle(startRpc,async({workspaceId,targetPort},ctx)=>{
  if(disposed||pending.has(workspaceId)||sessions.has(workspaceId))throw Error('Stop the previous Visual Edit session first.');
  let finish!:()=>void;const done=new Promise<void>(r=>{finish=r});const job={cancelled:false,done,finish};pending.set(workspaceId,job);
  let s:Started|undefined;
  try{const w=await workspace(workspaceId,targetPort,ctx);if(job.cancelled||disposed)throw Error('Visual Edit cancelled.');
   s=await start(w.workspaceDirectory,targetPort);const latest=await workspace(workspaceId,targetPort,ctx);
   if(job.cancelled||disposed||latest.workspaceDirectory!==w.workspaceDirectory||s.child.exitCode!==null)throw Error('Workspace changed while starting Visual Edit.');
   const session=s;sessions.set(workspaceId,session);session.child.once('exit',()=>{if(sessions.get(workspaceId)===session)sessions.delete(workspaceId)});s=undefined;
   return {url:`http://127.0.0.1:${session.port}/`};
  } finally{if(s)await stop(s).catch(()=>{});pending.delete(workspaceId);job.finish();}
 });
 server.handle(stopRpc,async({workspaceId})=>({stopped:await close(workspaceId)}));
 const remove=server.addHook('workspace.archive.after',async({workspace})=>{await close(workspace.id)});
 return async()=>{disposed=true;remove();await Promise.all([...pending.keys(),...sessions.keys()].map(close));await Promise.all([...pending.values()].map(p=>p.done));};
}
