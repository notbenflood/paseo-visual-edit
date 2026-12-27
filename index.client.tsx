import React,{useState} from 'react';
import {View,Text,TextInput,Pressable} from 'react-native';
import {type PluginClientContext,type PluginWorkspacePanelProps,useRpc} from '@getpaseo/plugin/client';
import {startRpc,stopRpc} from './shared/rpc';
function Panel({workspaceId,navigation,theme}:PluginWorkspacePanelProps){
 const [port,setPort]=useState('3000'),[url,setUrl]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[trusted,setTrusted]=useState(false);
 const start=useRpc(startRpc),stop=useRpc(stopRpc);
 const open=navigation?.openBrowser;
 return <View style={{padding:20,gap:12,flex:1,backgroundColor:theme.colors.surface0}}>
  <Text style={{fontSize:22,fontWeight:'600',color:theme.colors.foreground}}>Visual Edit</Text>
  <Text style={{color:theme.colors.foreground}}>Edit your running app visually. Start its registered workspace development service first. Only use a checkout you trust. This opens a local-only editor in a native browser tab on the same Mac as your workspace.</Text>
  {!open?<Text style={{color:theme.colors.foreground}}>Visual Edit requires the desktop app on the workspace host; remote or mobile editing is not enabled.</Text>:<>
   <Pressable accessibilityRole="checkbox" accessibilityState={{checked:trusted}} onPress={()=>setTrusted(!trusted)}><Text style={{color:theme.colors.foreground}}>{trusted?"☑":"☐"} I am on this workspace’s Mac and trust this checkout.</Text></Pressable>
   <Text style={{color:theme.colors.foreground}}>Development-server port</Text>
   <TextInput editable={!busy&&!url} value={port} onChangeText={setPort} keyboardType="number-pad" style={{padding:10,borderWidth:1,borderColor:theme.colors.foreground,color:theme.colors.foreground,borderRadius:6}} />
   <Pressable disabled={busy||!trusted} onPress={async()=>{if(url){open({url,workspaceId});return;}setBusy(true);setMessage('');try{if(!/^\d+$/.test(port))throw Error('Enter a port number.');const result=await start({workspaceId,targetPort:Number(port),trustedLocal:true});setUrl(result.url);open({url:result.url,workspaceId});}catch(e){setMessage(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}}><Text style={{color:theme.colors.foreground,fontWeight:'600'}}>{busy?'Starting…':url?'Open editor tab':'Start Visual Edit'}</Text></Pressable>
   <Pressable disabled={busy} onPress={async()=>{setBusy(true);try{await stop({workspaceId});setUrl('');setMessage('Editor stopped.')}catch(e){setMessage(String(e))}finally{setBusy(false)}}}><Text style={{color:theme.colors.foreground}}>Stop editor</Text></Pressable>
  </>}
  {!!message&&<Text selectable style={{color:theme.colors.foreground}}>{message}</Text>}
 </View>
}
export default function contribute(client:PluginClientContext){return client.addWorkspacePanel({id:'visual-edit',title:'Visual Edit',icon:'PanelsTopLeft',Component:Panel});}
