/* ── SERVER URL ─────────────────────────────────────────── */
const SERVER = window.location.port === '3000' ? '' : 'http://localhost:3000';

/* ── THEME INIT ─────────────────────────────────────────── */
(function(){
  const t = localStorage.getItem('theme')||'dark';
  document.documentElement.setAttribute('data-theme',t);
})();

/* ── AUTH GUARD ─────────────────────────────────────────── */
const TOKEN = localStorage.getItem('token');
const ME = JSON.parse(localStorage.getItem('user')||'null');
if(!TOKEN||!ME){ window.location.href='/'; }

/* ── STATE ──────────────────────────────────────────────── */
let socket, rooms=[], activeRoom=null, activeDM=null;
let onlineUsers=new Map(), typingTimer=null, pendingFile=null;
let membersOpen=true;

/* ── UTILS ──────────────────────────────────────────────── */
const $ = id => document.getElementById(id);
function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function fmt(bytes){ if(bytes<1024)return bytes+'B'; if(bytes<1048576)return (bytes/1024).toFixed(1)+'KB'; return (bytes/1048576).toFixed(1)+'MB'; }
function timeStr(ts){
  const d=new Date(ts*1000), now=new Date();
  if(d.toDateString()===now.toDateString()) return d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  return d.toLocaleDateString([],{month:'short',day:'numeric'})+' '+d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
}
function initials(name){ return name.slice(0,2).toUpperCase(); }
function avatarEl(username,color,size='md'){
  const d=document.createElement('div');
  d.className=`avatar avatar-${size}`;
  d.style.background=color||'#6366f1';
  d.textContent=initials(username);
  return d;
}
function showToast(msg,type='info'){
  const c=$('toast-container'), t=document.createElement('div');
  t.className=`toast ${type}`;
  t.innerHTML=`<div class="toast-icon"></div><span>${esc(msg)}</span>`;
  c.appendChild(t);
  setTimeout(()=>{ t.classList.add('removing'); t.addEventListener('animationend',()=>t.remove(),{once:true}); },3500);
}

/* ── THEME TOGGLE ───────────────────────────────────────── */
function initTheme(){
  const btn=$('theme-toggle');
  const di=$('theme-icon-dark'), li=$('theme-icon-light');
  function apply(th){
    document.documentElement.setAttribute('data-theme',th);
    localStorage.setItem('theme',th);
    if(th==='dark'){ di?.classList.remove('hidden'); li?.classList.add('hidden'); }
    else { di?.classList.add('hidden'); li?.classList.remove('hidden'); }
  }
  apply(localStorage.getItem('theme')||'dark');
  btn?.addEventListener('click',()=>apply(document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark'));
}
initTheme();

/* ── SOCKET ─────────────────────────────────────────────── */
socket = io(SERVER, { auth:{ token: TOKEN } });

socket.on('connect',()=>{ console.log('connected'); fetchRooms(); });
socket.on('connect_error', e=>{ if(e.message==='Authentication required'||e.message==='Invalid token'){ localStorage.clear(); window.location.href='/'; } });

/* ── FETCH ROOMS ────────────────────────────────────────── */
async function fetchRooms(){
  const res = await fetch(`${SERVER}/api/rooms`,{headers:{'Authorization':'Bearer '+TOKEN}});
  const data = await res.json();
  rooms = data.rooms||[];
  renderRoomList();
  if(rooms.length){ joinRoom(rooms[0]); }
}

/* ── RENDER ROOMS ───────────────────────────────────────── */
function renderRoomList(){
  const list=$('rooms-list');
  list.innerHTML='';
  rooms.forEach(r=>{
    const item=document.createElement('div');
    item.className='channel-item'+(activeRoom?.id===r.id?' active':'');
    item.dataset.id=r.id;
    item.innerHTML=`<span class="channel-hash">#</span><span class="channel-name">${esc(r.name)}</span>`;
    item.addEventListener('click',()=>joinRoom(r));
    list.appendChild(item);
  });
}

/* ── JOIN ROOM ──────────────────────────────────────────── */
function joinRoom(room){
  if(activeRoom?.id===room.id) return;
  if(activeRoom) socket.emit('leave_room',{roomId:activeRoom.id});
  activeDM=null;
  activeRoom=room;
  showChat();
  $('chat-header-name').textContent='#'+room.name;
  $('chat-header-meta').textContent=room.description||'';
  $('msg-input').placeholder='Message #'+room.name;
  const ha=$('chat-header-avatar');
  ha.textContent='#'; ha.style.background='var(--accent)';
  $('messages-area').innerHTML='';
  renderRoomList();
  renderDMList();
  socket.emit('join_room',{roomId:room.id});
  fetchMembers(room.id);
}

/* ── JOIN DM ────────────────────────────────────────────── */
function openDM(user){
  if(activeDM?.id===user.id) return;
  if(activeRoom){ socket.emit('leave_room',{roomId:activeRoom.id}); activeRoom=null; }
  activeDM=user;
  showChat();
  $('chat-header-name').textContent=user.username;
  $('chat-header-meta').textContent=onlineUsers.has(user.id)?'Online':'Offline';
  $('msg-input').placeholder='Message '+user.username;
  const ha=$('chat-header-avatar');
  ha.textContent=initials(user.username); ha.style.background=user.avatar_color||'#6366f1';
  $('messages-area').innerHTML='';
  renderRoomList(); renderDMList();
  socket.emit('load_dm_history',{withUserId:user.id});
  $('members-list').innerHTML='';
}

/* ── SHOW CHAT / WELCOME ────────────────────────────────── */
function showChat(){
  const ws=$('welcome-screen');
  ws.style.display='none';
  ws.classList.add('hidden');
  const ac=$('active-chat');
  ac.style.display='flex';
  ac.classList.remove('hidden');
}

/* ── ROOM HISTORY ───────────────────────────────────────── */
socket.on('room_history',({messages})=>{ $('messages-area').innerHTML=''; messages.forEach(m=>appendMessage(m,false)); scrollBottom(); });
socket.on('new_message', m=>{ if(activeRoom&&m.room_id===activeRoom.id){ appendMessage(m,true); notifyIfHidden(m.sender_name,m.content); } });

/* ── DM HISTORY ─────────────────────────────────────────── */
socket.on('dm_history',({withUserId,messages})=>{
  if(activeDM?.id!==withUserId) return;
  $('messages-area').innerHTML='';
  messages.forEach(m=>appendMessage({...m,is_dm:true},false));
  scrollBottom();
});
socket.on('new_private_message',m=>{
  if(!activeDM) return;
  const other=m.sender_id===ME.id?m.receiver_id:m.sender_id;
  if(activeDM.id===other){ appendMessage({...m,is_dm:true},true); }
});
socket.on('dm_notification',({from,preview})=>{
  if(!activeDM||activeDM.id!==from.id) showToast(`${from.username}: ${preview}`,'info');
});

/* ── PRESENCE ───────────────────────────────────────────── */
socket.on('online_users',list=>{ list.forEach(u=>onlineUsers.set(u.id,u)); renderDMList(); });
socket.on('presence_update',({userId,status,username,avatar_color})=>{
  if(status==='online') onlineUsers.set(userId,{id:userId,username,avatar_color});
  else onlineUsers.delete(userId);
  renderDMList();
  if(activeDM?.id===userId) $('chat-header-meta').textContent=status==='online'?'Online':'Offline';
});

/* ── TYPING ─────────────────────────────────────────────── */
socket.on('typing_update',({typingUsers})=>{
  const ind=$('typing-indicator'), txt=$('typing-text');
  if(!typingUsers||typingUsers.length===0){ ind.classList.add('hidden'); return; }
  ind.classList.remove('hidden');
  txt.textContent=typingUsers.length===1?`${typingUsers[0]} is typing…`:`${typingUsers.slice(0,-1).join(', ')} and ${typingUsers.slice(-1)} are typing…`;
});

/* ── MEMBERS ────────────────────────────────────────────── */
socket.on('room_online_members',({members})=>renderMembers(members));
socket.on('user_joined_room',({user})=>{ const el=document.getElementById('member-'+user.id); if(!el) addMember(user); });
socket.on('user_left_room',({userId})=>{ document.getElementById('member-'+userId)?.remove(); });

async function fetchMembers(roomId){
  const res=await fetch(`${SERVER}/api/rooms/`+roomId+`/members`,{headers:{'Authorization':'Bearer '+TOKEN}});
  const data=await res.json();
  renderMembers(data.members||[]);
}
function renderMembers(members){
  const list=$('members-list'); list.innerHTML='';
  members.forEach(addMember);
}
function addMember(u){
  const list=$('members-list');
  if(document.getElementById('member-'+u.id)) return;
  const item=document.createElement('div');
  item.className='member-item'; item.id='member-'+u.id;
  const wrap=document.createElement('div'); wrap.className='member-avatar-wrap';
  wrap.appendChild(avatarEl(u.username,u.avatar_color,'sm'));
  const dot=document.createElement('div'); dot.className='status-dot online'; wrap.appendChild(dot);
  const name=document.createElement('span'); name.className='member-name'; name.textContent=u.username;
  item.appendChild(wrap); item.appendChild(name);
  item.addEventListener('click',()=>{ if(u.id!==ME.id){ addDMToList(u); openDM(u); closeSidebar(); } });
  list.appendChild(item);
}

/* ── DM LIST ────────────────────────────────────────────── */
const dmUsers=new Map();
function addDMToList(user){ dmUsers.set(user.id,user); renderDMList(); }
function renderDMList(){
  const list=$('dms-list');
  if(dmUsers.size===0){ list.innerHTML='<div class="empty-list">Search people above to start a DM</div>'; return; }
  list.innerHTML='';
  dmUsers.forEach(u=>{
    const item=document.createElement('div');
    item.className='dm-item'+(activeDM?.id===u.id?' active':'');
    const wrap=document.createElement('div'); wrap.className='dm-avatar-wrap';
    wrap.appendChild(avatarEl(u.username,u.avatar_color,'sm'));
    const dot=document.createElement('div'); dot.className='status-dot '+(onlineUsers.has(u.id)?'online':'offline'); wrap.appendChild(dot);
    const name=document.createElement('span'); name.className='dm-name'; name.textContent=u.username;
    item.appendChild(wrap); item.appendChild(name);
    item.addEventListener('click',()=>{ openDM(u); closeSidebar(); });
    list.appendChild(item);
  });
}

/* ── RENDER MESSAGE ─────────────────────────────────────── */
let lastSenderId=null, lastDate=null;
function appendMessage(msg, animate){
  const area=$('messages-area');
  const mine=msg.sender_id===ME.id;
  const ts=new Date(msg.created_at*1000);
  const dateStr=ts.toDateString();

  if(dateStr!==lastDate){
    lastDate=dateStr;
    lastSenderId=null;
    const div=document.createElement('div'); div.className='date-divider';
    div.textContent=ts.toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'});
    area.appendChild(div);
  }

  const isConsec=lastSenderId===msg.sender_id;
  lastSenderId=msg.sender_id;

  const group=document.createElement('div');
  group.className='msg-group'+(mine?' is-me':'')+(isConsec?' consecutive':'');

  // Avatar wrap (only for others and if not consecutive)
  const aw=document.createElement('div'); aw.className='msg-avatar-wrap';
  if(!mine && !isConsec){
    aw.appendChild(avatarEl(msg.sender_name,msg.sender_color,'sm'));
  }
  group.appendChild(aw);

  // Content wrapper
  const content=document.createElement('div'); content.className='msg-content';

  // Header
  if(!isConsec){
    const hdr=document.createElement('div'); hdr.className='msg-header';
    const nm=document.createElement('span'); nm.className='msg-author'; nm.textContent=msg.sender_name;
    const tm=document.createElement('span'); tm.className='msg-time'; tm.textContent=timeStr(msg.created_at);
    if(!mine) hdr.appendChild(nm); // Only show name for others
    hdr.appendChild(tm);
    content.appendChild(hdr);
  }

  // Bubble / Media
  if(msg.type==='image'&&msg.file_url){
    const img=document.createElement('img'); img.className='msg-image'; img.src=msg.file_url; img.alt=msg.file_name||'Image';
    img.addEventListener('click',()=>openLightbox(msg.file_url)); content.appendChild(img);
  } else if(msg.type==='file'&&msg.file_url){
    const a=document.createElement('a'); a.className='msg-file'; a.href=msg.file_url; a.target='_blank'; a.rel='noopener';
    a.innerHTML=`<div class="msg-file-icon"><svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg></div><div class="msg-file-info"><div class="msg-file-name">${esc(msg.file_name||'File')}</div><div class="msg-file-size">${msg.file_size?fmt(msg.file_size):''}</div></div>`;
    content.appendChild(a);
  } else {
    const bbl=document.createElement('div'); bbl.className='msg-bubble'; bbl.textContent=msg.content; content.appendChild(bbl);
  }

  group.appendChild(content);
  area.appendChild(group);

  const wrap=$('messages-wrap');
  const nearBottom=wrap.scrollHeight-wrap.scrollTop-wrap.clientHeight<120;
  if(nearBottom) scrollBottom();
  else $('scroll-to-bottom').classList.add('visible');
}

/* ── SCROLL ─────────────────────────────────────────────── */
function scrollBottom(){ const w=$('messages-wrap'); w.scrollTop=w.scrollHeight; $('scroll-to-bottom').classList.remove('visible'); }
$('messages-wrap').addEventListener('scroll',()=>{
  const w=$('messages-wrap');
  const near=w.scrollHeight-w.scrollTop-w.clientHeight<80;
  $('scroll-to-bottom').classList.toggle('visible',!near);
});
$('scroll-to-bottom').addEventListener('click',scrollBottom);

/* ── SEND MESSAGE ───────────────────────────────────────── */
function sendMessage(){
  const input=$('msg-input');
  const text=input.value.trim();

  if(pendingFile){
    const f=pendingFile;
    pendingFile=null;
    $('file-preview-area').innerHTML='';
    if(activeRoom) socket.emit('send_message',{roomId:activeRoom.id,content:f.name,type:f.msgType,fileUrl:f.url,fileName:f.name,fileSize:f.size});
    else if(activeDM) socket.emit('send_private',{toUserId:activeDM.id,content:f.name,type:f.msgType,fileUrl:f.url,fileName:f.name,fileSize:f.size});
    input.value=''; updateSendBtn(); return;
  }

  if(!text) return;
  if(activeRoom) socket.emit('send_message',{roomId:activeRoom.id,content:text});
  else if(activeDM) socket.emit('send_private',{toUserId:activeDM.id,content:text});
  input.value=''; input.style.height=''; updateSendBtn();
  if(activeRoom){ socket.emit('typing_stop',{roomId:activeRoom.id}); clearTimeout(typingTimer); }
}

$('send-btn').addEventListener('click',sendMessage);
$('msg-input').addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMessage(); } });
$('msg-input').addEventListener('input',function(){
  updateSendBtn();
  this.style.height='auto'; this.style.height=Math.min(this.scrollHeight,120)+'px';
  if(activeRoom){
    socket.emit('typing_start',{roomId:activeRoom.id});
    clearTimeout(typingTimer);
    typingTimer=setTimeout(()=>socket.emit('typing_stop',{roomId:activeRoom.id}),2000);
  }
});

function updateSendBtn(){ $('send-btn').disabled=!$('msg-input').value.trim()&&!pendingFile; }

/* ── FILE UPLOAD ────────────────────────────────────────── */
$('attach-btn').addEventListener('click',()=>$('file-input').click());
$('file-input').addEventListener('change',async function(){
  const file=this.files[0]; if(!file) return;
  this.value='';
  const fd=new FormData(); fd.append('file',file);
  showToast('Uploading…','info');
  try{
    const res=await fetch(`${SERVER}/api/upload`,{method:'POST',headers:{'Authorization':'Bearer '+TOKEN},body:fd});
    if(!res.ok){ showToast('Upload failed','error'); return; }
    const data=await res.json();
    pendingFile={url:data.url,name:data.name,size:data.size,msgType:data.type};
    showFilePreview(file,data); updateSendBtn();
  } catch{ showToast('Upload failed','error'); }
});

function showFilePreview(file,data){
  const area=$('file-preview-area'); area.innerHTML='';
  const bar=document.createElement('div'); bar.className='file-preview-bar';
  if(data.type==='image'){
    const img=document.createElement('img'); img.className='file-preview-thumb'; img.src=data.url; img.alt=file.name;
    bar.appendChild(img);
  }
  bar.innerHTML+=`<div class="file-preview-info"><div class="file-preview-name">${esc(file.name)}</div><div class="file-preview-size">${fmt(file.size)}</div></div>`;
  const rm=document.createElement('button'); rm.className='file-preview-remove'; rm.innerHTML='✕'; rm.title='Remove';
  rm.addEventListener('click',()=>{ pendingFile=null; area.innerHTML=''; updateSendBtn(); });
  bar.appendChild(rm); area.appendChild(bar);
}

/* ── LIGHTBOX ───────────────────────────────────────────── */
function openLightbox(src){ const lb=$('lightbox'); $('lightbox-img').src=src; lb.classList.add('open'); }
$('lightbox').addEventListener('click',()=>$('lightbox').classList.remove('open'));

/* ── USER SEARCH ────────────────────────────────────────── */
const searchInput=$('user-search-input');
const searchResults=$('user-search-results');
let searchTimer;
searchInput.addEventListener('input',function(){
  clearTimeout(searchTimer);
  const q=this.value.trim();
  if(!q){ searchResults.classList.add('hidden'); return; }
  searchTimer=setTimeout(async()=>{
    const res=await fetch(`${SERVER}/api/auth/users/search?q=`+encodeURIComponent(q),{headers:{'Authorization':'Bearer '+TOKEN}});
    const data=await res.json();
    renderSearch(data.users||[]);
  },300);
});
searchInput.addEventListener('blur',()=>setTimeout(()=>searchResults.classList.add('hidden'),200));

function renderSearch(users){
  searchResults.innerHTML='';
  if(!users.length){ searchResults.classList.add('hidden'); return; }
  searchResults.classList.remove('hidden');
  users.forEach(u=>{
    if(u.id===ME.id) return;
    const item=document.createElement('div');
    item.style.cssText='display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:pointer;transition:background 0.15s;font-size:0.875rem;color:var(--text);';
    item.addEventListener('mouseover',()=>item.style.background='var(--surface2)');
    item.addEventListener('mouseout',()=>item.style.background='');
    const av=avatarEl(u.username,u.avatar_color,'sm'); item.appendChild(av);
    const nm=document.createElement('span'); nm.textContent=u.username; item.appendChild(nm);
    item.addEventListener('mousedown',()=>{ addDMToList(u); openDM(u); searchInput.value=''; searchResults.classList.add('hidden'); });
    searchResults.appendChild(item);
  });
}

/* ── CREATE ROOM ────────────────────────────────────────── */
$('create-room-btn').addEventListener('click',()=>$('create-room-modal').classList.add('open'));
$('close-room-modal').addEventListener('click',()=>$('create-room-modal').classList.remove('open'));
$('cancel-room-modal').addEventListener('click',()=>$('create-room-modal').classList.remove('open'));
$('create-room-modal').addEventListener('click',e=>{ if(e.target===$('create-room-modal')) $('create-room-modal').classList.remove('open'); });

$('create-room-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const name=$('room-name-input').value.trim();
  const desc=$('room-desc-input').value.trim();
  if(!name){ $('room-name-error').textContent='Name required'; $('room-name-error').classList.remove('hidden'); return; }
  $('room-name-error').classList.add('hidden');
  const res=await fetch(`${SERVER}/api/rooms`,{method:'POST',headers:{'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'},body:JSON.stringify({name,description:desc})});
  const data=await res.json();
  if(!res.ok){ $('room-name-error').textContent=data.error; $('room-name-error').classList.remove('hidden'); return; }
  rooms.push(data.room); renderRoomList(); joinRoom(data.room);
  $('create-room-modal').classList.remove('open');
  $('room-name-input').value=''; $('room-desc-input').value='';
  showToast('Room created!','success');
});

/* ── MEMBERS TOGGLE ─────────────────────────────────────── */
$('toggle-members-btn').addEventListener('click',()=>{
  membersOpen=!membersOpen;
  $('right-panel').classList.toggle('collapsed',!membersOpen);
});

/* ── SIDEBAR MY PROFILE ─────────────────────────────────── */
(function(){
  const av=$('sidebar-my-avatar');
  av.textContent=initials(ME.username);
  av.style.background=ME.avatar_color||'#6366f1';
  $('sidebar-my-name').textContent=ME.username;
})();

/* ── LOGOUT ─────────────────────────────────────────────── */
$('logout-btn').addEventListener('click',()=>{ localStorage.clear(); window.location.href= SERVER ? SERVER+'/' : '/'; });

/* ── MOBILE SIDEBAR ─────────────────────────────────────── */
$('mobile-menu-btn').addEventListener('click',()=>$('sidebar').classList.toggle('mobile-open'));
function closeSidebar(){ if(window.innerWidth<=680) $('sidebar').classList.remove('mobile-open'); }

/* ── EMOJI PICKER ───────────────────────────────────────── */
const EMOJIS=['😀','😂','😍','🥰','😎','🤔','😴','😭','🤣','😊','👍','👎','❤️','🔥','✨','🎉','🙏','💯','🚀','💡','👋','🤝','😅','🤗','😏','🥳','😤','🤩','😬','🙃','💀','🫡','👀','🎯','💬','⚡','🌟','😇','🥹','🫶'];
const picker=$('emoji-picker');
EMOJIS.forEach(em=>{
  const b=document.createElement('button');
  b.style.cssText='background:none;border:none;font-size:1.3rem;cursor:pointer;padding:4px;border-radius:6px;transition:background 0.12s;';
  b.textContent=em; b.title=em;
  b.addEventListener('mouseover',()=>b.style.background='var(--surface2)');
  b.addEventListener('mouseout',()=>b.style.background='none');
  b.addEventListener('click',()=>{ const inp=$('msg-input'); inp.value+=em; inp.focus(); updateSendBtn(); picker.classList.add('hidden'); });
  picker.appendChild(b);
});

$('emoji-btn').addEventListener('click',e=>{
  e.stopPropagation();
  const r=$('emoji-btn').getBoundingClientRect();
  picker.style.bottom=(window.innerHeight-r.top+8)+'px';
  picker.style.right=(window.innerWidth-r.right)+'px';
  picker.classList.toggle('hidden');
});
document.addEventListener('click',()=>picker.classList.add('hidden'));

/* ── BROWSER NOTIFICATIONS ──────────────────────────────── */
if('Notification' in window && Notification.permission==='default') Notification.requestPermission();
function notifyIfHidden(from,body){
  if(!document.hidden) return;
  if(Notification.permission==='granted') new Notification('ChatFlow — '+from,{body:body.slice(0,80),icon:'/favicon.ico'});
}
