// Two-player, host-authoritative, data-only WebRTC room. No media permissions.
;(function(){
 'use strict';
 var peer=null,conn=null,info={status:'idle',role:-1,code:''},seq=0,lastGuestSeq=0,closing=false;
 var allowed=['P_GIFT','P_BUY','P_SHAKE','P_DISH','P_SHOP','P_FUSE','P_SELL','P_READY','P_AIM'],lastPulse=0,told=null,heard=0,SILENCE=4000;
 function publish(patch){info=Object.assign({},info,patch);store.dispatch('ROOM_STATUS',JSON.parse(JSON.stringify(info)));}
 function active(){return info.role>=0&&!!peer;}
 function role(){return info.role;}
 function connected(){return !!conn&&conn.open;}
 // A closed tab or a sleeping phone says nothing: after a few silent seconds the friend counts as away.
 function present(){return connected()&&performance.now()-heard<SILENCE;}
 function viewer(g){return g.mode==='room'&&info.role>0?1:0;}
 // Whether my gestures reach the game: always at home, only with a living link in a room.
 function ready(){return store.state.petri.mode!=='room'||present();}
 function send(data){if(connected())conn.send(Object.assign({protocol:37},data));}
 // The host lives through the match and shows it to the friend ten times a second.
 function snapshot(){var g=store.state.petri;if(info.role===0&&g&&g.mode==='room')send({type:'STATE',game:Object.assign({},g,{events:g.events.slice(-45),log:g.phase==='over'?g.log:[[0,0]]})});}
 function pulse(t){if(info.role<0||t-lastPulse<(info.role?1000:100))return;lastPulse=t;if(info.role===1){send({type:'HERE'});return;}var g=store.state.petri;if(g.mode!=='room'||g.phase==='over'&&told===g)return;told=g.phase==='over'?g:null;snapshot();}
 // Only whole numbers of places and samples pass, whatever the other side sends.
 function whole(n){return Number.isInteger(n)&&n>=0&&n<64?n:undefined;}
 function execute(type,payload,owner){var g=store.state.petri;if(allowed.indexOf(type)<0||g.phase!=='play'||!payload||typeof payload!=='object')return;store.dispatch(type,{o:owner,i:whole(payload.i),a:whole(payload.a),b:whole(payload.b)});}
 function dispatch(type,payload){if(!active()||store.state.petri.mode!=='room'){store.dispatch(type,payload);return;}if(info.role===0)execute(type,payload,0);else send({type:'ACTION',seq:++seq,action:type,payload:payload});}
 function friendly(error){var type=error&&error.type;return type==='peer-unavailable'?'Комната не найдена. Проверь код и попроси хозяина оставить игру открытой.':type==='unavailable-id'?'Этот код уже занят. Создай другую комнату.':'Связь не установилась. Попробуйте снова или другую сеть; с доктором можно играть без комнаты.';}
 function bind(c){conn=c;lastGuestSeq=0;heard=performance.now();
  c.on('open',function(){publish({status:'connected',message:info.role===0?'Друг подключился. Можно начинать.':'Связь есть. Ждём начала партии.'});if(info.role===1)send({type:'HELLO'});});
  c.on('data',function(data){if(!data||typeof data!=='object'||data.protocol!==37||JSON.stringify(data).length>2000000)return;
   heard=performance.now();
   if(info.role===0){
    if(data.type==='HELLO'){if(store.state.petri.mode==='room'){publish({status:'playing',message:'Друг вернулся.'});snapshot();return;}start();}
    else if(data.type==='ACTION'&&Number.isInteger(data.seq)&&data.seq>lastGuestSeq){lastGuestSeq=data.seq;execute(data.action,data.payload,1);}
   }else{
    var ok=data.type==='STATE'&&data.game&&data.game.mode==='room'&&Array.isArray(data.game.events)&&Array.isArray(data.game.players)&&data.game.players.length===2&&Array.isArray(data.game.tiles)&&data.game.tiles.length<=60&&data.game.players.every(function(p){return Array.isArray(p.cells)&&p.cells.length===petriDish.ALL&&Array.isArray(p.rot)&&p.rot.length===petriDish.ALL&&Array.isArray(p.shelf)&&Array.isArray(p.gifts);});
    if(ok&&Array.isArray(data.game.units)&&Array.isArray(data.game.pools)){if(info.status!=='playing')publish({status:'playing',message:'В комнате двое.'});store.dispatch('P_ROOM_STATE',{game:data.game});store.history.length=0;}
   }
  });
  c.on('close',function(){if(closing||conn!==c)return;conn=null;publish({status:'disconnected',message:'Друг отключился, партия на паузе. Он может вернуться по той же ссылке.'});});
  c.on('error',function(){if(!closing)publish({status:'disconnected',message:'Связь с другом прервалась. Попробуйте подключиться снова.'});});
 }
 function leave(){closing=true;if(conn)conn.close();if(peer)peer.destroy();peer=null;conn=null;seq=0;lastGuestSeq=0;info={status:'idle',role:-1,code:''};closing=false;store.dispatch('ROOM_STATUS',info);}
 function attachErrors(){peer.on('error',function(e){if(!closing)publish({status:'error',message:friendly(e)});});peer.on('disconnected',function(){if(!closing&&!connected())publish({status:'disconnected',message:'Соединение комнаты прервалось. Открой ссылку ещё раз.'});});}
 function code(){var values=new Uint32Array(6);crypto.getRandomValues(values);var letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from(values,function(n){return letters[n%letters.length];}).join('');}
 function create(){leave();if(typeof Peer==='undefined'){publish({status:'error',message:'Не удалось загрузить комнату. Можно играть с доктором.'});return;}info={role:0,status:'connecting',code:code(),message:'Открываю комнату…'};publish({});peer=new Peer('smash-room37-'+info.code,{debug:0});attachErrors();peer.on('open',function(){publish({status:'waiting',message:'Комната открыта. Отправь ссылку другу.'});});peer.on('connection',function(c){if(connected()||!c.metadata||c.metadata.protocol!==37){c.close();return;}bind(c);});}
 function join(raw){var value=String(raw||'').toUpperCase().replace(/[^A-Z2-9]/g,'');if(!/^[A-Z2-9]{6}$/.test(value)){publish({status:'error',message:'В коде комнаты шесть букв и цифр.'});return;}leave();if(typeof Peer==='undefined'){publish({status:'error',message:'Комната недоступна. Можно сыграть с доктором.'});return;}info={role:1,status:'connecting',code:value,message:'Подключаюсь к другу…'};publish({});peer=new Peer(undefined,{debug:0});attachErrors();peer.on('open',function(){bind(peer.connect('smash-room37-'+value,{reliable:true,serialization:'binary',metadata:{protocol:37}}));});}
 function start(){if(info.role!==0||!connected())return;store.dispatch('P_START',{mode:'room'});publish({status:'playing',message:'В комнате двое.'});snapshot();}
 function link(){var url=new URL(location.protocol==='file:'?'https://evidday.github.io/paleo-microhabitat/':location.href);url.search='';url.searchParams.set('room',info.code);url.searchParams.set('seed',store.state.seed);url.searchParams.set('v','37');return url.href;}
 function init(){store.state.room=Object.assign({},info);store.register('ROOM_STATUS',function(s,a){s.room=Object.assign({},a);},'room');addEventListener('pagehide',function(){closing=true;if(conn)conn.close();if(peer)peer.destroy();});}
 window.petriRoom={init:init,create:create,join:join,start:start,leave:leave,link:link,active:active,connected:connected,present:present,role:role,viewer:viewer,ready:ready,pulse:pulse,dispatch:dispatch,info:function(){return Object.assign({},info);}};
})();
