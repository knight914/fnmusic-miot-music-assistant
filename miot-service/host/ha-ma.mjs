import WebSocket from 'ws';
export async function readMAPlayers(url,token){
 const u=new URL(url);
 if(!['ws:','wss:'].includes(u.protocol)||!(u.hostname==='localhost'||/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(u.hostname))||u.username||u.password||u.search||u.hash)throw Error('private_ma_url_required');
 if(typeof token!=='string'||token.length>8192||token.split('.').length!==3)throw Error('ordinary_jwt_required');
 let claims;try{claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());}catch{throw Error('ordinary_jwt_required');}
 // Local shape checks are not authentication; the MA server validates the signature.
 if(claims.exp&&claims.exp*1000<Date.now())throw Error('jwt_expired');
 if(claims.is_system===true||claims.system===true||claims.token_type==='system')throw Error('system_token_forbidden');
 const ws=new WebSocket(url,{handshakeTimeout:8000,maxPayload:1024*1024});
 try{return await new Promise((resolve,reject)=>{
  let phase=1,parts=[];const timer=setTimeout(()=>reject(Error('ma_read_timeout')),10000);
  const fail=()=>{clearTimeout(timer);reject(Error('ma_validation_failed'));};
  ws.once('error',fail);ws.once('close',fail);
  ws.once('open',()=>ws.send(JSON.stringify({message_id:1,command:'auth',args:{token}})));
  ws.on('message',data=>{let m;try{m=JSON.parse(data.toString());}catch{return;}
   if(String(m.message_id)!==String(phase))return;if(m.error_code!==undefined)return fail();
   if(phase===1){
    // Official websocket_client.py auth result includes server-authenticated User.
    // Never authorize using unsigned JWT claims. Unknown/old servers fail closed.
    const user=m.result?.user;
    if(m.result?.authenticated!==true||!user||typeof user.user_id!=='string'||!user.user_id||user.enabled!==true||!['user','admin'].includes(user.role))return fail();
    phase=2;ws.send(JSON.stringify({message_id:2,command:'players/all',args:{}}));return;
   }
   if(Array.isArray(m.result))parts.push(...m.result);if(m.partial)return;
   clearTimeout(timer);resolve(parts.filter(p=>p&&typeof p.player_id==='string'&&!p.synced_to&&!(p.group_members?.length>1)).map(p=>({player_id:p.player_id,name:typeof p.name==='string'?p.name:p.player_id})));
  });
 });}finally{ws.terminate();}
}
