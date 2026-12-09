(()=>{
const BL=['Satyam','Shivam','Sundaram','Whitehouse','Suite','Up Hall','Down Hall'];
const VENUE=(window.SHEETS_CONFIG&&window.SHEETS_CONFIG.venue)||'Kashi Vishwanath',DEF='Kashi Vishwanath',short=v=>v==='Biswanath Seva Samity'?'Biswanath':(v||'');
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=a=>a.reduce((x,y)=>x+y,0),msg=e=>(e&&e.message)||String(e),pct=(a,b)=>b?Math.round(a/b*100):0;
let rooms=[],people=[],payments=[],meta={},user=null,started=false,view='find',cur=null,tab='ready',ptab='pending',limit=60,navSig='';
function toast(m,t){const e=$('#toast');e.textContent=m;e.className='show '+(t||'');clearTimeout(toast.h);toast.h=setTimeout(()=>e.className='',4500)}
const tot=r=>r.beds+r.floor+r.max,isAl=g=>g.allocation==='Allocated'&&!!g.roomId,here=g=>isAl(g)&&(g.venue||DEF)===VENUE;
const occ=id=>people.filter(g=>isAl(g)&&g.roomId===id),left=r=>tot(r)-occ(r.id).length,roomOf=id=>rooms.find(r=>r.id===id);
const state=g=>g.dayOnly==='Yes'?'dayonly':g.nonStay?'nonstay':here(g)?'allocated':isAl(g)?'elsewhere':g.pay==='approved'?'ready':g.pay==='cancelled'?'cancelled':'pending';
const chip=g=>({nonstay:'<span class="chip no">Non stay</span>',dayonly:'<span class="chip no">Puja day only</span>',allocated:'<span class="chip dk">Allocated</span>',elsewhere:`<span class="chip or">At ${esc(short(g.venue))}</span>`,ready:'<span class="chip ok">Payment approved</span>',pending:'<span class="chip wait">Awaiting payment</span>',cancelled:'<span class="chip no">Cancelled</span>'})[state(g)];
const payTag=g=>g.pay==='approved'?'<span class="chip ok">Payment approved</span>':g.pay==='cancelled'?'<span class="chip no">Cancelled</span>':'<span class="chip wait">Awaiting payment</span>';
const noRoom=g=>g.dayOnly==='Yes'||!!g.nonStay,grpName=g=>g.dayOnly==='Yes'?'Puja Day Only':g.nonStay==='Yuva'?'Non Stay Yuva Shakti':g.nonStay==='General'?'Non Stay General':'';
const gkey=m=>m.dayOnly==='Yes'?'day':m.nonStay==='Yuva'?'ny':m.nonStay?'ng':'stay';
const GN={stay:'Staying (room needed)',ng:'Non Stay General',ny:'Non Stay Yuva Shakti',day:'Puja Day Only'},GO=['stay','ng','ny','day'];
const brk=c=>GO.map(k=>c[k]?c[k]+' '+({stay:'staying',ng:'Non Stay General',ny:'Non Stay Yuva Shakti',day:'Puja Day Only'})[k]:'').filter(Boolean).join(' · ');
const ageCtr=a=>[a.age?a.age+' yrs':'',a.center||a.district||''].filter(Boolean).join(' · ');
function memGroups(mem){return GO.map(k=>{const ms=mem.filter(m=>gkey(m)===k);if(!ms.length)return '';
 return '<div class="mh">'+GN[k]+' ('+ms.length+')</div>'+ms.map(m=>{const st=m.allocation==='Allocated'?'<span class="roompill">'+esc(m.building)+' &middot; '+esc(m.room)+'</span>':k==='stay'?(m.pay==='approved'?'<span class="chip ok">Approved</span>':'<span class="chip wait">Awaiting payment</span>'):'';
  return '<a class="mem" data-view="'+esc(m.pid)+'"><span>'+esc(m.name)+' <small class="mut">'+esc([m.gender,ageCtr(m)].filter(Boolean).join(' · '))+'</small></span>'+st+'</a>'}).join('')}).join('')}
function peopleBox(m){const num=x=>parseFloat(String(x).replace(/,/g,''))||0,c={stay:0,ng:0,ny:0,day:0};m.forEach(x=>c[gkey(x)]++);
 const row=x=>`<tr><td>${esc(x.pid)}</td><td><b>${esc(x.name)}</b></td><td>${esc(x.age)}</td><td>${esc(x.gender)}</td><td>${esc(x.category)}</td><td>${esc(x.stay)}</td><td>${esc(x.blanket)}</td><td>${esc(x.mobile)}</td><td>${x.pAmount?'&#8377;'+esc(x.pAmount):''}</td><td>${x.dayOnly==='Yes'?'Puja day only':x.nonStay?'Non stay':x.allocation==='Allocated'?esc(x.building)+' &middot; '+esc(x.room):'-'}</td></tr>`;
 const body=GO.map(k=>{const ms=m.filter(x=>gkey(x)===k);if(!ms.length)return '';const amt=sum(ms.map(x=>num(x.pAmount)));
  return `<tr class="gh"><td colspan="10"><b>${GN[k]}</b> &middot; ${ms.length} ${ms.length>1?'people':'person'}${amt?' &middot; &#8377;'+amt.toLocaleString('en-IN'):''}</td></tr>`+ms.map(row).join('')}).join('');
 return `<div class="box"><h4>People (${m.length})</h4><p class="hint" style="margin:0 0 8px">${esc(brk(c))}</p><div class="scroll"><table class="mt"><thead><tr><th>ID</th><th>Name</th><th>Age</th><th>Gender</th><th>Category</th><th>Stay</th><th>Blanket</th><th>Mobile</th><th>Amount</th><th>Room</th></tr></thead><tbody>${body}</tbody></table></div></div>`}
const rlabel=r=>r.room==='Hall'?(/hall$/i.test(r.building)?r.building:r.building+' Hall'):r.building+' Room '+r.room;
const blds=()=>[...new Set(rooms.map(r=>r.building))];
const opts=(l,first)=>(first?`<option value="">${first}</option>`:'')+l.map(x=>`<option>${esc(x)}</option>`).join('');
const sel=(el,first)=>{const v=el.value;el.innerHTML=opts(blds(),first);el.value=v};
const fmt=d=>{if(!d)return '';const t=new Date(d);return isNaN(t)?String(d):t.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})};
const ago=t=>{if(!t)return 'never';const m=Math.round((Date.now()-new Date(t))/60000);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const nowTxt=()=>new Date().toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}),slug=s=>String(s).replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'');
// ---------- PDF (built in, no external library; Latin text) ----------
const HW=[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const tw=(s,z,b)=>{let w=0;for(const ch of String(s)){const c=ch.charCodeAt(0);w+=c>=32&&c<=126?HW[c-32]:556}return w*z/1000*(b?1.06:1)};
const fit=(s,w,z,b)=>{s=String(s??'');if(tw(s,z,b)<=w)return s;while(s.length>1&&tw(s+'...',z,b)>w)s=s.slice(0,-1);return s+'...'};
const pe=s=>{let o='';for(const ch of String(s??'')){const c=ch.charCodeAt(0);if(ch==='\\'||ch==='('||ch===')')o+='\\'+ch;else if(c>=32&&c<=126)o+=ch;else if(c>=160&&c<=255)o+='\\'+c.toString(8).padStart(3,'0');else o+='?'}return o};
function makePdf(o){const land=!!o.land,W=land?842:595,H=land?595:842,M=36,rh=17,sub=o.sub||[],hdrY=H-M-26-sub.length*12-8;
 const sc=(W-2*M)/sum(o.cols.map(c=>c.w)),cw=o.cols.map(c=>c.w*sc),per=Math.max(1,Math.floor((hdrY-M-8)/rh)-1),pages=Math.max(1,Math.ceil(o.rows.length/per));
 const T=(f,z,x,y,s)=>`BT /${f} ${z} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${pe(s)}) Tj ET\n`;let out='%PDF-1.4\n';const offs=[];
 const add=s=>{offs.push(out.length);out+=offs.length+' 0 obj\n'+s+'\nendobj\n'};
 add('<< /Type /Catalog /Pages 2 0 R >>');add(`<< /Type /Pages /Kids [${Array.from({length:pages},(_,i)=>(5+2*i)+' 0 R').join(' ')}] /Count ${pages} >>`);
 add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
 for(let p=0;p<pages;p++){let c='0.06 0.3 0.36 rg '+M+' '+(H-M-6)+' '+(W-2*M)+' 3 re f\n0.06 0.3 0.36 rg\n'+T('F2',15,M,H-M-26,fit(o.title,W-2*M,15,true));
  c+='0.35 0.42 0.45 rg\n';sub.forEach((t,i)=>{c+=T('F1',9,M,H-M-26-(i+1)*12,fit(t,W-2*M,9))});
  c+=`0.06 0.3 0.36 rg ${M} ${hdrY} ${W-2*M} ${rh} re f\n1 1 1 rg\n`;let x=M;o.cols.forEach((col,i)=>{c+=T('F2',8.5,x+3,hdrY+5,fit(col.h,cw[i]-6,8.5,true));x+=cw[i]});
  const slice=o.rows.slice(p*per,(p+1)*per);slice.forEach((row,i)=>{const y=hdrY-(i+1)*rh;if(i%2)c+=`0.95 0.94 0.9 rg ${M} ${y} ${W-2*M} ${rh} re f\n`;
   c+='0.1 0.16 0.18 rg\n';let xx=M;row.forEach((v,j)=>{c+=T('F1',8.5,xx+3,y+5,fit(v,cw[j]-6,8.5));xx+=cw[j]});c+=`0.85 0.83 0.78 RG 0.5 w ${M} ${y} m ${W-M} ${y} l S\n`});
  if(!o.rows.length)c+='0.35 0.42 0.45 rg\n'+T('F1',10,M+3,hdrY-rh+5,'Nobody is allocated yet.');
  c+='0.35 0.42 0.45 rg\n'+T('F1',8,M,M-14,VENUE+' Accommodation Manager  |  Generated '+nowTxt())+T('F1',8,W-M-60,M-14,'Page '+(p+1)+' of '+pages);
  add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6+2*p} 0 R >>`);add(`<< /Length ${c.length} >>\nstream\n${c}endstream`)}
 const n=offs.length,x0=out.length;out+=`xref\n0 ${n+1}\n0000000000 65535 f \n`+offs.map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${n+1} /Root 1 0 R >>\nstartxref\n${x0}\n%%EOF`;
 return new Blob([out],{type:'application/pdf'})}
function roomPdf(r){const o=occ(r.id).sort((a,b)=>a.pid.localeCompare(b.pid,undefined,{numeric:true})),k=o.find(x=>x.pid===r.keyPid);
 down('room-'+slug(rlabel(r))+'-'+stamp()+'.pdf',makePdf({title:rlabel(r),sub:[VENUE+'  |  Christmas Puja 2026 at Maliya','Capacity '+tot(r)+'   Staying '+o.length+'   Places left '+left(r)+'   Floor: '+(r.level||'-')+'   Geyser: '+(r.geyser||'-'),'Key handed over first to: '+(k?k.name:'not yet')+(r.remarks?'   |   '+r.remarks:'')],
  cols:[{h:'#',w:20},{h:'Name',w:120},{h:'Participant ID',w:62},{h:'Reg. ID',w:42},{h:'Gender',w:44},{h:'Age',w:28},{h:'Centre',w:92},{h:'Mobile',w:72},{h:'Key',w:30}],
  rows:o.map((a,i)=>[i+1,a.name,a.pid,a.regId,a.gender,a.age,a.center,a.mobile||a.contact,r.keyPid===a.pid?'Yes':''])}));toast('PDF downloaded for '+rlabel(r)+'.')}
function exportPdf(k){if(k==='p'){down('people-'+stamp()+'.pdf',makePdf({land:1,title:'People',sub:[VENUE+'  |  '+new Set(people.map(g=>g.regId)).size+' registrations, '+people.length+' people'],
  cols:[{h:'Reg.',w:36},{h:'ID',w:50},{h:'Name',w:130},{h:'Gender',w:44},{h:'Age',w:28},{h:'Centre',w:100},{h:'District',w:70},{h:'Contact',w:70},{h:'Payment',w:58},{h:'Allocation',w:150}],
  rows:people.map(g=>[g.regId,g.pid,g.name,g.gender,g.age,g.center,g.district,g.contact||g.mobile,g.pay,g.dayOnly==='Yes'?'Puja day only':g.nonStay?grpName(g):isAl(g)?(here(g)?'':short(g.venue)+' - ')+g.building+' '+g.room:'Not allocated'])}));toast('People PDF downloaded.')}
 else{down('rooms-'+stamp()+'.pdf',makePdf({land:1,title:'Room inventory',sub:[VENUE+'  |  '+rooms.length+' rooms/halls, capacity '+sum(rooms.map(tot))+', allocated '+sum(rooms.map(r=>occ(r.id).length))],
  cols:[{h:'Building',w:76},{h:'Room',w:44},{h:'Floor',w:40},{h:'Geyser',w:40},{h:'Capacity',w:44},{h:'Allocated',w:46},{h:'Left',w:32},{h:'Key handed to',w:88},{h:'Staying',w:260},{h:'Remarks',w:90}],
  rows:rooms.map(r=>{const o=occ(r.id),k=o.find(x=>x.pid===r.keyPid);return [r.building,r.room,r.level||'',r.geyser||'',tot(r),o.length,left(r),k?k.name:'',o.map(x=>x.name).join(', '),r.remarks]})}));toast('Room inventory PDF downloaded.')}}

const stamp=()=>new Date().toISOString().slice(0,10);
const down=(n,b)=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();URL.revokeObjectURL(a.href)};

$('#top').innerHTML='<div class="jai">Jai Shree Mataji</div><div class="ev">Christmas Puja 2026 at Maliya</div><h1>Accommodation Manager at Kashi Vishwanath</h1>';
$('#foot').textContent='Jai Shree Mataji  |  Christmas Puja 2026 at Maliya';
const cfg=window.SHEETS_CONFIG;
if(!cfg||!cfg.url||cfg.url.startsWith('PASTE')){$('#nav').innerHTML='';$('#load').innerHTML='<div class="findcard"><h2>Setup needed</h2><p class="mut">Open config.js, paste your web app URL and reload. See SETUP.md.</p></div>';return}

// ---------- data ----------
let token='';try{token=localStorage.getItem('ams_token')||''}catch(e){}
const setToken=t=>{token=t;try{t?localStorage.setItem('ams_token',t):localStorage.removeItem('ams_token')}catch(e){}};
const post=async(action,body)=>(await fetch(cfg.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,token,venue:VENUE,...body})})).json();
const apply=j=>{rooms=j.rooms;people=j.people;payments=j.payments||[];meta=j.meta||{}};
const lost=()=>{setToken('');user=null;started=false;rooms=[];people=[];payments=[];meta={};navSig='';show()};
async function pull(){if(!token){user=null;return false}
 const j=await post('data',{ver:started?meta.ver:''});if(j.error==='auth'){lost();return false}if(j.error)throw new Error(j.error);
 user={name:j.admin};if(j.same)return false;apply(j);return true}
async function call(action,body){const j=await post(action,body);if(j.error==='auth'){lost();throw new Error('Your admin session ended. Please sign in again.')}if(j.error)throw new Error(j.error);if(j.rooms){apply(j);redraw()}return j}

// ---------- shell: views, nav, login, export ----------
function show(){if(!user)loadB();view=!user?'find':(location.hash==='#rooms'?'rooms':location.hash==='#payments'?'pay':'people');
 $('#load').hidden=view==='find'||started;
 $('#vFind').hidden=view!=='find';$('#vPeople').hidden=view!=='people'||!started;$('#vRooms').hidden=view!=='rooms'||!started;$('#vPay').hidden=view!=='pay'||!started;
 const rd=people.filter(g=>state(g)==='ready'&&g.needs!=='No').length,pp=payments.filter(x=>x.pay==='pending').length,sig=[view,user&&user.name,rd,pp,meta.masterUrl].join('|');
 if(sig!==navSig){navSig=sig;$('#nav').innerHTML=user?`<a class="np${view==='people'?' on':''}" href="#people">People${rd?`<i title="Approved and waiting for a room">${rd}</i>`:''}</a><a class="np${view==='pay'?' on':''}" href="#payments">Payments${pp?`<i title="Registrations awaiting approval">${pp}</i>`:''}</a><a class="np${view==='rooms'?' on':''}" href="#rooms">Rooms</a><span class="sep"></span>`+(meta.masterUrl?`<a class="np" target="_blank" rel="noopener" href="${esc(meta.masterUrl)}">Master sheet &#8599;</a>`:'')+'<details class="exp" id="exp"><summary class="np">Export</summary><div><button data-x="p">People list (PDF)</button><button data-x="r">Room inventory (PDF)</button></div></details><button class="np" id="so">Sign out</button>':'<span class="np on">Find my room</span><button class="np solid" id="si">Admin sign in</button>';
  if(user){$('#so').onclick=()=>{setToken('');user=null;started=false;navSig='';show()};$('#exp').onclick=e=>{const k=e.target.dataset.x;if(k){exportPdf(k);$('#exp').open=false}}}else $('#si').onclick=()=>{$('#lm').textContent='';lgd.showModal()}}
 if(started)redraw(true)}
window.addEventListener('hashchange',show);
document.addEventListener('click',e=>{const x=$('#exp');if(x&&!e.target.closest('#exp'))x.open=false});
const lgd=document.createElement('dialog');lgd.innerHTML='<div class="dw"><div class="dh"><h3>Admin sign in</h3><button class="x" data-c aria-label="Close">&times;</button></div><form id="lf" style="margin-top:14px"><div class="row"><div><label for="le">Admin name</label><input id="le" class="soft" required autocomplete="username"></div><div><label for="lp">Password</label><input id="lp" class="soft" type="password" required autocomplete="current-password"></div></div><button class="pill" type="submit">Sign in</button> <span id="lm" class="hint warn"></span></form></div>';document.body.append(lgd);
lgd.addEventListener('click',e=>{if(e.target===lgd||e.target.closest('[data-c]'))lgd.close()});
$('#lf').onsubmit=async e=>{e.preventDefault();$('#lm').textContent='Signing in...';
 try{const j=await post('login',{name:$('#le').value.trim(),password:$('#lp').value});if(j.error)throw 0;setToken(j.token);$('#lp').value='';started=false;await pull();lgd.close();await begin();toast('Welcome, '+j.name+'.')}
 catch(x){$('#lm').textContent='Sign-in failed. Check the name and password.'}};

// ---------- public: find my room ----------
$('#ff').onsubmit=async e=>{e.preventDefault();const q=$('#fq').value.trim(),btn=e.target.querySelector('button'),out=$('#fres');if(q.length<2)return;
 btn.disabled=true;out.innerHTML='<div class="sk"></div>';
 try{const j=await(await fetch(cfg.url+'?action=find&q='+encodeURIComponent(q))).json();if(j.error)throw new Error(j.error);
  out.innerHTML=j.results&&j.results.length?j.results.map(r=>`<div class="res"><div class="who"><b>${esc(r.name)}</b><small>Reg. ${esc(r.regId)}${r.center?' &middot; '+esc(r.center):''}</small><span class="chip ${r.status==='Allocated'?'ok':r.status==='Pending allocation'?'or':r.status==='Not eligible'?'no':'wait'}">${esc(r.status)}</span></div>${r.room?`<div class="rb"><small>${r.venue&&r.venue!==VENUE?esc(short(r.venue))+' &middot; ':''}${esc(r.building)}</small><b>Room ${esc(r.room)}</b></div>`:'<div class="rb none"><small>Room</small><b>Not yet</b></div>'}</div>`).join(''):`<p class="empty">${esc(j.hint||'No match found. Check the spelling or the registration number.')}</p>`}
 catch(err){out.innerHTML='<p class="empty">Could not search right now. Please try again.</p>'}finally{btn.disabled=false}};

// ---------- public: who is staying where (view only) ----------
let bData=[],bSel='',bAt=0;
async function loadB(force){if(!force&&Date.now()-bAt<20000)return;bAt=Date.now();
 try{const j=await(await fetch(cfg.url+'?action=buildings&venue='+encodeURIComponent(VENUE))).json();if(j.buildings){bData=j.buildings;if(!bData.some(b=>b.name===bSel))bSel=bData[0]?bData[0].name:'';drawB()}}catch(e){}}
function drawB(){const b=bData.find(x=>x.name===bSel);
 $('#bsum').innerHTML='<table class="bt"><thead><tr><th>Building</th><th>Rooms</th><th>Capacity</th><th>Allocated</th><th>Left</th></tr></thead><tbody>'+bData.map(x=>`<tr data-b="${esc(x.name)}" class="${x.name===bSel?'sel':''}"><td><b>${esc(x.name)}</b></td><td>${x.rooms}</td><td>${x.capacity}</td><td>${x.allocated}</td><td>${x.left}</td></tr>`).join('')+'</tbody></table>';
 $('#btabs').innerHTML=bData.map(x=>`<button class="tab${x.name===bSel?' on':''}" data-b="${esc(x.name)}">${esc(x.name)}<b>${x.allocated}</b></button>`).join('');
 $('#bhead').textContent=b?`${b.name}: ${b.allocated} allocated, ${b.left} places left, ${b.rooms} rooms`:'';
 $('#btb').innerHTML=b&&b.people.length?b.people.map(p=>`<tr><td><b>${esc(p.room)}</b></td><td>${esc(p.name)}</td><td>${esc(p.id)}</td></tr>`).join(''):`<tr><td colspan="3" class="empty">Nobody is allocated${b?' in '+esc(b.name):''} yet.</td></tr>`}
$('#bcard').addEventListener('click',e=>{const t=e.target.closest('[data-b]');if(t){bSel=t.dataset.b;drawB()}});

// ---------- admin: person dialog ----------
const dlg=document.createElement('dialog');dlg.id='dlg';document.body.append(dlg);let others=[];
const roomOpts=(g,need)=>'<option value="">Select a room</option>'+blds().map(b=>`<optgroup label="${esc(b)}">`+rooms.filter(r=>r.building===b).map(r=>{const mine=isAl(g)&&g.roomId===r.id,off=(!mine&&left(r)<need)||(r.gender&&r.gender!==g.gender);
 return `<option value="${r.id}"${off?' disabled':''}${mine?' selected':''}>Room ${esc(r.room)} - ${left(r)>0?left(r)+' of '+tot(r)+' free':'FILLED UP'}${r.gender?' - '+r.gender+' only':''}</option>`}).join('')+'</optgroup>').join('');
async function renderDlg(focus){const g=people.find(x=>x.pid===cur);if(!g){dlg.close();return}
 let d={};try{d=await post('detail',{pid:cur});if(d.error)d={}}catch(e){}
 const reg=d.reg||{},mem=d.members||[],al=isAl(g),st=state(g);others=mem.filter(m=>m.pid!==g.pid&&m.pay==='approved'&&m.allocation!=='Allocated'&&m.dayOnly!=='Yes'&&!m.nonStay);
 const proofP=u=>/^https?:\/\//i.test(u)?`<a href="${esc(u)}" target="_blank" rel="noopener">View proof &#8599;</a>`:esc(u);
 const kv=[['Type',reg.type],['District',reg.district],['Center',reg.center],['Contact',reg.contact||reg.mobile],['Members',reg.members],['Payment',[reg.payStatus,reg.verification].filter(Boolean).join(' / ')],['Stay',reg.stay],['Blanket / bag',reg.blanket],['Category',reg.category]].filter(x=>x[1]).map(x=>`<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join('');
 dlg.innerHTML=`<div class="dw"><div class="dh"><div><small>REG. ${esc(g.regId)} &middot; ${esc(g.pid)}</small><h3>${esc(g.name)}</h3></div><button class="x" data-close aria-label="Close">&times;</button></div>
<div style="margin:8px 0">${chip(g)} ${g.gender?`<span class="chip no">${esc(g.gender)}${g.age?', '+esc(g.age):''}</span>`:''}${g.needs==='No'?' <span class="chip no">No stay needed</span>':''} <button class="pill sm ghost" data-reg="${esc(g.regId)}">Registration details</button></div>
<div class="box"><h4>Payment</h4><div style="display:flex;justify-content:space-between;align-items:center;gap:8px">${chip(g)}${g.pay==='pending'?`<button class="pill sm gn" data-approve="${esc(g.regId)}">Approve payment</button>`:g.pay==='approved'?`<button class="pill sm rd" data-unapprove="${esc(g.regId)}">Undo approval</button>`:''}</div>
<p class="hint">${reg.amount?'Amount &#8377;'+esc(reg.amount)+' &middot; ':''}Received &#8377;${esc(reg.received||0)}${reg.txn?' &middot; Txn '+esc(reg.txn):''}${reg.shot?' &middot; '+proofP(reg.shot):''}${reg.payBy?'<br>'+(g.pay==='approved'?'Approved':'Updated')+' by '+esc(reg.payBy)+(reg.payAt?' on '+fmt(reg.payAt):''):''}</p></div>
<div class="box" id="sa"><h4>Room</h4>${al?`<p class="place">${here(g)?'':esc(short(g.venue))+' &middot; '}${esc(g.building)} &middot; Room ${esc(g.room)}</p>`:''}
${st==='ready'||st==='allocated'||st==='elsewhere'?`<label for="dr">${al?'Move to':'Allocate to'}</label><select id="dr" class="soft">${roomOpts(g,1)}</select>${others.length?`<label class="chk"><input type="checkbox" id="og"> Also allocate the other ${others.length} approved member${others.length>1?'s':''} of this registration</label>`:''}
<div class="tools" style="margin-top:10px"><button class="pill gn" data-do="alloc">${al?'Move':'Allocate'}</button>${al?'<button class="pill rd" data-do="unalloc">Unallocate</button>':''}</div>`:`<p class="hint warn" style="margin:0">${st==='dayonly'?'Coming for Puja Day Only: no room is allocated.':st==='nonstay'?grpName(g)+': no room is allocated.':st==='cancelled'?'This registration is cancelled.':'Payment is not approved yet, so a room cannot be allocated.'}</p>`}</div>
${kv?`<div class="box"><h4>Registration</h4><dl class="kv">${kv}</dl></div>`:''}
${mem.length>1?`<div class="box"><h4>Same registration</h4>${memGroups(mem)}</div>`:''}</div>`;
 if(focus==='alloc')setTimeout(()=>{const s=$('#sa');if(s&&s.scrollIntoView)s.scrollIntoView({block:'center'})},0)}
function openDetails(pid,focus){cur=pid;renderDlg(focus);if(!dlg.open)dlg.showModal()}
dlg.addEventListener('change',e=>{if(e.target.id==='og'){const g=people.find(x=>x.pid===cur),v=$('#dr').value;$('#dr').innerHTML=roomOpts(g,1+(e.target.checked?others.length:0));$('#dr').value=v}});
dlg.addEventListener('click',async e=>{if(e.target===dlg||e.target.closest('[data-close]')){dlg.close();return}
 const b=e.target.closest('[data-do]');if(!b||!user)return;const g=people.find(x=>x.pid===cur);
 try{if(b.dataset.do==='alloc'){const rid=$('#dr').value;if(!rid)return toast('Choose a room first.','err');const pids=[g.pid,...($('#og')&&$('#og').checked?others.map(o=>o.pid):[])];
   const j=await call('allocate',{pids,roomId:rid});toast(j.count+' allocated. '+j.rem+' place(s) left in that room.')}
  else if(b.dataset.do==='unalloc'){if(!confirm('Remove the room for '+g.name+'?'))return;await call('unallocate',{pids:[g.pid]});toast('Room freed for '+g.name+'.')}}
 catch(err){toast(msg(err),'err')}});
document.addEventListener('click',e=>{if(e.target.closest('[data-approve],[data-unapprove],[data-reg],[data-key],[data-dl]'))return;const v=e.target.closest('[data-view]');if(v&&user){e.preventDefault();openDetails(v.dataset.view,v.dataset.focus)}});

// ---------- admin: People (grouped by registration; Center and Individual shown separately) ----------
const tabs=[['ready','Ready'],['allocated','Allocated'],['pending','Awaiting payment'],['all','All']];
let ptype='';const isCenter=g=>/cent(er|re)|group/i.test(g.regType||'');
const inTab=(g,t)=>t==='all'||(t==='ready'&&state(g)==='ready'&&g.needs!=='No')||(t==='allocated'&&state(g)==='allocated')||(t==='pending'&&state(g)==='pending');
const rupee=x=>x?'&#8377;'+esc(x):'';
const memRow=g=>`<div class="mr" data-view="${esc(g.pid)}"><span class="mid">${esc(g.pid)}</span><span class="mn"><b>${esc(g.name)}</b><small>${[g.gender,g.age].filter(Boolean).map(esc).join(' &middot; ')}${g.needs==='No'?' &middot; no stay needed':''}</small></span><span class="ms">${isAl(g)?`<span class="roompill">${here(g)?'':esc(short(g.venue))+' &middot; '}${esc(g.building)} &middot; ${esc(g.room)}</span>`:state(g)==='ready'?`<button class="pill sm" data-view="${esc(g.pid)}" data-focus="alloc">Allocate</button>`:noRoom(g)?payTag(g):chip(g)}</span></div>`;
function regCard(id,ms,pmap){const f=ms[0],p=pmap.get(id)||{},cen=isCenter(f),all=people.filter(g=>g.regId===id).length,pend=f.pay==='pending';
 return `<article class="rc ${noRoom(f)?'day':cen?'center':'indiv'}"><div class="rh2"><div class="rid"><small>REG.</small><b>${esc(id)}</b></div><div class="rinfo"><b>${esc(f.center||f.district||(cen?'Center':f.name))}</b><span>${[f.district&&f.center?f.district:'',f.contact||f.mobile].filter(Boolean).map(esc).join(' &middot; ')}</span></div>
<div class="rchips"><span class="chip ${noRoom(f)?'no':cen?'dk':'or'}">${noRoom(f)?grpName(f):cen?'Center':'Individual'}</span><span class="chip ${f.pay==='approved'?'ok':f.pay==='cancelled'?'no':'wait'}">${f.pay==='approved'?'Payment approved':f.pay==='cancelled'?'Cancelled':'Awaiting payment'}</span></div></div>
<div class="rsub"><b>${ms.length}</b> ${ms.length>1?'people':'person'} in this group${all>ms.length?' &middot; '+all+' in the registration':''}${p.amount?' &middot; registration total '+rupee(p.amount):''}</div>
<div class="mems">${ms.map(memRow).join('')}</div>
<div class="rf"><button class="pill sm ghost" data-reg="${esc(id)}">Registration details</button>${pend?`<button class="pill sm gn" data-reg="${esc(id)}">Review payment</button>`:''}</div></article>`}
function drawPeople(){const q=$('#pq').value.trim().toLowerCase(),gn=$('#pg').value;
 const N=people.length,A=people.filter(g=>state(g)==='allocated').length,rd=people.filter(g=>inTab(g,'ready')).length,cap=sum(rooms.map(tot)),R=new Set(people.map(g=>g.regId)).size,pr=new Set(people.filter(g=>state(g)==='pending').map(g=>g.regId)).size;
 $('#stats').innerHTML=`<div class="stat hi"><b>${R}</b><span>Registrations</span><small>${N} people in total</small></div><div class="stat"><b>${rd}</b><span>Ready to allocate</span><small>payment approved</small></div><div class="stat"><b>${A}</b><span>Allocated</span><small>${sum(rooms.map(left))} places left of ${cap}</small></div><div class="stat"><b>${pr}</b><span>Awaiting payment</span><small>registrations</small></div><div class="stat"><b>${people.filter(g=>g.dayOnly==='Yes').length}</b><span>Puja Day Only</span><small>no room needed</small></div><div class="stat"><b>${people.filter(g=>g.dayOnly!=='Yes'&&g.nonStay).length}</b><span>Non Stay</span><small>General ${people.filter(g=>g.dayOnly!=='Yes'&&g.nonStay==='General').length}, Yuva Shakti ${people.filter(g=>g.dayOnly!=='Yes'&&g.nonStay==='Yuva').length}</small></div>`;
 const day=people.filter(g=>g.dayOnly==='Yes'),nsg=people.filter(g=>g.dayOnly!=='Yes'&&g.nonStay==='General'),nsy=people.filter(g=>g.dayOnly!=='Yes'&&g.nonStay==='Yuva'),cen=people.filter(g=>g.dayOnly!=='Yes'&&!g.nonStay&&isCenter(g)),ind=people.filter(g=>g.dayOnly!=='Yes'&&!g.nonStay&&!isCenter(g)),cnt=l=>[new Set(l.map(g=>g.regId)).size,l.length];
 if(!ptype)ptype=cen.length||!ind.length?'center':'individual';
 $('#types').innerHTML=[['center','Center registrations',cnt(cen)],['individual','Individual registrations',cnt(ind)],['dayonly','Puja Day Only',cnt(day)],['nsgen','Non Stay General',cnt(nsg)],['nsyuva','Non Stay Yuva Shakti',cnt(nsy)]].map(t=>`<button class="ty${ptype===t[0]?' on':''}${['dayonly','nsgen','nsyuva'].includes(t[0])?' nr':''}" data-ty="${t[0]}"><b>${t[2][0]}</b><span>${t[1]}</span><small>${t[2][1]} people</small></button>`).join('');
 const base=people.filter(g=>(ptype==='dayonly'?g.dayOnly==='Yes':ptype==='nsgen'?(g.dayOnly!=='Yes'&&g.nonStay==='General'):ptype==='nsyuva'?(g.dayOnly!=='Yes'&&g.nonStay==='Yuva'):(g.dayOnly!=='Yes'&&!g.nonStay&&(ptype==='center')===isCenter(g)))&&(!gn||g.gender===gn)&&(!q||`${g.name} ${g.regId} ${g.pid} ${g.center} ${g.district} ${g.room} ${g.contact||''}`.toLowerCase().includes(q)));
 $('#tabs').innerHTML=tabs.map(t=>`<button class="tab${tab===t[0]?' on':''}" data-t="${t[0]}">${t[1]}<b>${base.filter(g=>inTab(g,t[0])).length}</b></button>`).join('');
 const nr=['dayonly','nsgen','nsyuva'].includes(ptype);$('#tabs').hidden=nr;const l=base.filter(g=>inTab(g,nr?'all':tab)),grp=new Map();l.forEach(g=>{if(!grp.has(g.regId))grp.set(g.regId,[]);grp.get(g.regId).push(g)});
 const regs=[...grp.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([id,ms])=>[id,ms.sort((a,b)=>a.pid.localeCompare(b.pid,undefined,{numeric:true}))]),pmap=new Map(payments.map(x=>[x.regId,x]));
 $('#pcount').textContent=(N?regs.length+' registrations, '+l.length+' people shown. Last synced '+ago(meta.lastSync):'');
 $('#pcards').className='cards rg '+ptype;
 $('#pcards').innerHTML=regs.length?regs.slice(0,limit).map(([id,ms])=>regCard(id,ms,pmap)).join(''):`<p class="empty">${N?'Nobody here.':'No registrations yet. They appear after the next sync.'}</p>`;
 $('#pmore').innerHTML=regs.length>limit?`<button class="pill ghost" id="mb">Show more (${regs.length-limit})</button>`:''}
$('#types').onclick=e=>{const b=e.target.closest('[data-ty]');if(b){ptype=b.dataset.ty;limit=40;drawPeople()}};
$('#tabs').onclick=e=>{const b=e.target.closest('[data-t]');if(b){tab=b.dataset.t;limit=40;drawPeople()}};
$('#pmore').onclick=e=>{if(e.target.id==='mb'){limit+=40;drawPeople()}};
$('#pq').oninput=$('#pg').onchange=()=>{limit=40;drawPeople()};
$('#syncb').onclick=async e=>{const b=e.currentTarget;b.disabled=true;b.textContent='Syncing...';try{const j=await call('sync',{});toast('Synced '+j.synced.total+' people ('+j.synced.added+' new).')}catch(err){toast(msg(err),'err')}finally{b.disabled=false;b.textContent='Sync'}};

// ---------- registration details dialog (view everything before approving) ----------
const rdlg=document.createElement('dialog');rdlg.id='rdlg';rdlg.style.width='min(880px,96vw)';document.body.append(rdlg);let curReg=null;
rdlg.addEventListener('click',e=>{if(e.target===rdlg||e.target.closest('[data-rclose]'))rdlg.close()});
function openReg(id){curReg=id;renderReg();if(!rdlg.open)rdlg.showModal()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-reg]');if(b&&user){e.preventDefault();if(dlg.open)dlg.close();openReg(b.dataset.reg)}});
async function renderReg(){const id=curReg;let d={};try{d=await post('regDetail',{regId:id});if(d.error)d={}}catch(e){}
 const rg=d.reg||{},m=d.members||[],num=x=>parseFloat(String(x).replace(/,/g,''))||0,sp=sum(m.map(x=>num(x.pAmount))),warn=[];
 if(rg.members&&+rg.members!==m.length)warn.push('The form says '+esc(rg.members)+' members, but '+m.length+' are listed.');
 if(rg.amount&&sp&&sp!==num(rg.amount))warn.push('Participant amounts add up to &#8377;'+sp+', but the registration total is &#8377;'+esc(rg.amount)+'.');
 if(rg.pay==='pending'&&num(rg.received)<num(rg.amount))warn.push('Received &#8377;'+esc(rg.received||0)+' of &#8377;'+esc(rg.amount||0)+'. Please check the proof before approving.');
 const kv=a=>a.filter(x=>x[1]!==undefined&&x[1]!=='').map(x=>`<dt>${x[0]}</dt><dd>${x[1]}</dd>`).join('');
 const proofL=rg.shot?(/^https?:\/\//i.test(rg.shot)?`<a class="pill sm ghost" href="${esc(rg.shot)}" target="_blank" rel="noopener">Open payment proof &#8599;</a>`:esc(rg.shot)):'<span class="hint">No proof link was submitted.</span>';
 rdlg.innerHTML=`<div class="dw"><div class="dh"><div><small>REGISTRATION</small><h3>${esc(id)}</h3></div><button class="x" data-rclose aria-label="Close">&times;</button></div>
<div style="margin:8px 0"><span class="chip ${/cent(er|re)|group/i.test(rg.type||'')?'dk':'or'}">${esc(rg.type||'Registration')}</span> <span class="chip ${rg.pay==='approved'?'ok':rg.pay==='cancelled'?'no':'wait'}">${rg.pay==='approved'?'Payment approved':rg.pay==='cancelled'?'Cancelled':'Awaiting payment'}</span> <span class="chip no">${m.length} people</span></div>
${warn.length?`<div class="box" style="background:#FFF1CC">${warn.map(w=>`<p style="margin:2px 0">&#9888; ${w}</p>`).join('')}</div>`:''}
<div class="two"><div class="box"><h4>Registration</h4><dl class="kv">${kv([['Center',esc(rg.center)],['District',esc(rg.district)],['Contact',esc(rg.contact)],['Members (form)',esc(rg.members)],['Submitted',fmt(rg.regAt)],['Status',esc(rg.regStatus)],['Remarks',esc(rg.remarks)]])}</dl></div>
<div class="box"><h4>Payment</h4><dl class="kv">${kv([['Total amount',rg.amount?'&#8377;'+esc(rg.amount):''],['Received','&#8377;'+esc(rg.received||0)],['Method',esc(rg.method)],['Payment status',esc(rg.payStatus)],['Verification',esc(rg.verification)],['Transaction ID',esc(rg.txn)],['Payment date',fmt(rg.payDate)],['Updated by',rg.payBy?esc(rg.payBy)+(rg.payAt?' on '+fmt(rg.payAt):''):'']])}</dl><div class="tools" style="margin-top:10px">${proofL}</div></div></div>
${peopleBox(m)}
<div class="tools" style="margin-top:14px;justify-content:flex-end">${rg.pay==='pending'?`<span class="hint" style="margin:0">Review the details above, then:</span><button class="pill gn" data-approve="${esc(id)}">Approve payment</button>`:rg.pay==='approved'?`<button class="pill rd" data-unapprove="${esc(id)}">Undo approval</button>`:''}<button class="pill ghost" data-rclose>Close</button></div></div>`}

// ---------- admin: Payments ----------
const num=x=>parseFloat(String(x).replace(/,/g,''))||0,ptabs=[['pending','Awaiting approval'],['approved','Approved'],['all','All']];
document.addEventListener('click',async e=>{const a=e.target.closest('[data-approve],[data-unapprove]');if(!a||!user)return;e.preventDefault();
 const id=a.dataset.approve||a.dataset.unapprove,ap=!!a.dataset.approve,n=people.filter(g=>g.regId===id).length;
 if(!confirm((ap?'Approve the payment':'Set the payment back to pending')+' for registration '+id+' ('+n+' people)?'))return;
 a.disabled=true;try{const j=await call('setPayment',{regId:id,status:ap?'approved':'pending'});
  toast((ap?'Payment approved. ':'Payment set to pending. ')+(j.wb==='ok'?'Registration sheet updated.':String(j.wb).indexOf('failed')===0?'Could not update the registration sheet.':''))}catch(err){toast(msg(err),'err');a.disabled=false}});
const proof=u=>/^https?:\/\//i.test(u)?`<a href="${esc(u)}" target="_blank" rel="noopener">Proof &#8599;</a>`:esc(u);
function drawPay(){const pend=payments.filter(x=>x.pay==='pending'),app=payments.filter(x=>x.pay==='approved'),q=$('#yq').value.trim().toLowerCase();
 $('#pstats').innerHTML=(()=>{const inr=x=>'&#8377;'+Math.round(x).toLocaleString('en-IN'),amt=x=>num(x.amount)||num(x.pSum),live=payments.filter(x=>x.pay!=='cancelled'),apAmt=sum(app.map(amt)),pdAmt=sum(pend.map(amt)),ppl=l=>sum(l.map(x=>x.names.length)),rec=sum(live.map(x=>num(x.received)));return `<div class="stat hi"><b>${inr(apAmt)}</b><span>Total amount approved</span><small>${app.length} registrations &middot; ${ppl(app)} people</small></div><div class="stat"><b>${inr(pdAmt)}</b><span>Yet to be approved</span><small>${pend.length} registrations &middot; ${ppl(pend)} people</small></div><div class="stat"><b>${inr(apAmt+pdAmt)}</b><span>Total (approved + yet to be approved)</span><small>cancelled registrations excluded</small></div><div class="stat"><b>${inr(rec)}</b><span>Recorded as received</span><small>as entered in the Payments sheet</small></div>`})();
 const base=payments.filter(x=>!q||`${x.regId} ${x.center} ${x.district} ${x.txn} ${x.names.join(' ')}`.toLowerCase().includes(q));
 $('#ptabs').innerHTML=ptabs.map(t=>`<button class="tab${ptab===t[0]?' on':''}" data-p="${t[0]}">${t[1]}<b>${base.filter(x=>t[0]==='all'||x.pay===t[0]).length}</b></button>`).join('');
 const l=base.filter(x=>ptab==='all'||x.pay===ptab);$('#ycount').textContent=l.length+' registrations';
 $('#ycards').innerHTML=l.length?l.map(x=>{const cen=/cent(er|re)|group/i.test(x.type||'');return `<article class="pc pay"><div class="pt"><b>Reg. ${esc(x.regId)}</b><span class="chip ${x.pay==='approved'?'ok':x.pay==='cancelled'?'no':'wait'}">${x.pay==='approved'?'Approved':x.pay==='cancelled'?'Cancelled':'Awaiting approval'}</span></div>
<div class="pm"><span class="chip ${cen?'dk':'or'}">${cen?'Center':'Individual'}</span> ${esc(x.center||'')}${x.district?', '+esc(x.district):''}</div>
<div class="pm"><b>${x.names.length}</b> ${x.names.length>1?'people':'person'}${x.c?' ('+esc(brk(x.c))+')':''}: ${esc(x.names.slice(0,4).join(', '))}${x.names.length>4?' +'+(x.names.length-4):''}</div>
<div class="pm">Amount &#8377;${esc(x.amount||x.pSum||0)} &middot; Received &#8377;${esc(x.received||0)}${x.txn?' &middot; Txn '+esc(x.txn):''}</div>
<div class="pf"><button class="pill sm ghost" data-reg="${esc(x.regId)}">View details</button>${x.pay==='pending'?`<button class="pill sm gn" data-approve="${esc(x.regId)}">Approve payment</button>`:x.pay==='approved'?`<button class="pill sm rd" data-unapprove="${esc(x.regId)}">Undo</button>`:''}</div></article>`}).join(''):'<p class="empty">Nothing here.</p>'}
$('#ptabs').onclick=e=>{const b=e.target.closest('[data-p]');if(b){ptab=b.dataset.p;drawPay()}};$('#yq').oninput=drawPay;

// ---------- admin: Rooms ----------
const rlist=()=>{const q=$('#rq').value.trim().toLowerCase(),b=$('#rb').value,a=$('#ra').value,fl=$('#rf').value,gy=$('#rg').value;return rooms.filter(r=>(!b||r.building===b)&&(!a||(a==='free')===(left(r)>0))&&(!fl||r.level===fl)&&(!gy||r.geyser===gy)&&`${r.room} ${r.category} ${r.remarks} ${occ(r.id).map(x=>x.name).join(' ')}`.toLowerCase().includes(q))};
function drawRooms(){sel($('#rb'),'All buildings');const l=rlist();
 const T=sum(rooms.map(tot)),O=sum(rooms.map(r=>occ(r.id).length));
 $('#rstats').innerHTML=`<div class="stat hi"><b>${T-O}</b><span>Places left to allocate</span><small>of ${T} total capacity</small></div><div class="stat"><b>${rooms.length}</b><span>Rooms</span><small>${sum(rooms.map(r=>r.beds))} beds + ${sum(rooms.map(r=>r.floor))} floor + ${sum(rooms.map(r=>r.max))} maximum</small></div><div class="stat"><b>${rooms.filter(x=>x.level==='Ground').length}/${rooms.filter(x=>x.level==='First').length}</b><span>Ground / first floor</span><small>${rooms.filter(x=>x.geyser==='Yes').length} with geyser, ${rooms.filter(x=>x.geyser==='No').length} without</small></div><div class="stat"><b>${O}</b><span>Allocated</span><small>${pct(O,T)}% of capacity</small></div><div class="stat"><b>${rooms.filter(r=>left(r)>0).length}</b><span>Rooms with space</span><small>${rooms.filter(r=>left(r)<=0).length} filled up, ${rooms.filter(r=>!occ(r.id).length).length} empty</small></div>`;
 $('#rbld').innerHTML=blds().map(b=>{const rs=rooms.filter(r=>r.building===b),t=sum(rs.map(tot)),o=sum(rs.map(r=>occ(r.id).length));return `<div class="bc"><h4>${esc(b)}</h4><p>${rs.length} rooms &middot; capacity ${t}</p><div class="bar2"><i style="width:${pct(o,t)}%"></i></div><p><b>${t-o}</b> left &middot; ${o} allocated &middot; ${rs.filter(r=>left(r)<=0).length} filled up</p></div>`}).join('');$('#rcount').textContent=l.length+' rooms, '+sum(l.map(left))+' places left';
 $('#rcards').innerHTML=l.length?l.map(r=>{const o=occ(r.id).length,full=left(r)<=0;return `<article class="room"><div class="rt"><div class="ring${full?' full':''}" style="--p:${pct(o,tot(r))}"><b>${o}/${tot(r)}</b></div><div><small>${esc(r.building)}</small><h4>${r.room==='Hall'?'Hall':'Room '+esc(r.room)}</h4></div></div>
<div class="caps"><i>${r.ac}</i><i>${esc(r.category)}</i>${r.level?`<i>${esc(r.level)} floor</i>`:''}${r.geyser?`<i>Geyser: ${esc(r.geyser)}</i>`:''}${r.gender?`<i>${r.gender} only</i>`:''}<i>${r.beds} beds</i>${r.floor?`<i>${r.floor} floor</i>`:''}${r.max?`<i>${r.max} max</i>`:''}</div>
<ul class="occ">${occ(r.id).map(a=>`<li><a data-view="${esc(a.pid)}">${esc(a.name)}<i>${esc(ageCtr(a))}</i></a>${r.keyPid===a.pid?'<span class="chip or" style="margin-left:4px">Key</span>':''}</li>`).join('')||'<li class="mut">Empty</li>'}</ul>
${occ(r.id).length?`<div class="keyrow"><label for="k${r.id}">Key handed over first to</label><select id="k${r.id}" class="soft" data-key="${r.id}"><option value="">Not handed over yet</option>${occ(r.id).map(a=>`<option value="${esc(a.pid)}"${r.keyPid===a.pid?' selected':''}>${esc(a.name)} (${esc(ageCtr(a))})</option>`).join('')}</select></div>`:''}
<div class="pf"><span class="chip ${full?'bad':left(r)<=2?'wait':'ok'}">${full?'FILLED UP':left(r)+' left'}</span><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="pill sm" data-fill="${r.id}"${full?' disabled':''}>Allocate people</button>${occ(r.id).length?`<button class="pill sm ${full?'gn':'ghost'}" data-dl="${r.id}">Download PDF</button>`:''}<button class="pill sm ghost" data-edit="${r.id}">Edit</button></span></div></article>`}).join(''):'<p class="empty">No rooms match.</p>'}
[$('#rq'),$('#rb'),$('#ra'),$('#rf'),$('#rg')].forEach(e=>e.oninput=drawRooms);$('#bb').innerHTML=opts(BL);
const ed=$('#edlg');ed.addEventListener('click',e=>{if(e.target===ed)ed.close()});
document.addEventListener('click',e=>{const id=e.target.dataset.edit;if(!id||!user)return;const r=roomOf(id);
 $('#eid').value=id;$('#et').textContent=rlabel(r);$('#eb').innerHTML=opts([...new Set([...BL,r.building])]);$('#eb').value=r.building;$('#eg').value=r.gender||'';
 $('#e1').value=r.beds;$('#e2').value=r.floor;$('#e3').value=r.max;$('#er').value=r.remarks||'';$('#eL').value=r.level||'';$('#eY').value=r.geyser||'';ed.showModal()});
$('#ec').onclick=()=>ed.close();
$('#ef').onsubmit=async e=>{e.preventDefault();const r=roomOf($('#eid').value),n=k=>Math.max(0,Math.floor(Number($(k).value)||0)),gr=$('#eg').value;
 if(gr&&occ(r.id).some(a=>a.gender!==gr))return toast('Current guests do not match that gender rule.','err');
 try{await call('editRoom',{id:r.id,building:$('#eb').value,beds:n('#e1'),floor:n('#e2'),max:n('#e3'),gender:gr,level:$('#eL').value,geyser:$('#eY').value,remarks:$('#er').value.trim()});ed.close();toast('Room '+r.room+' updated.')}catch(err){toast(msg(err),'err')}};
$('#bapply').onclick=async()=>{const l=rlist(),b=$('#bb').value;if(!l.length||!confirm('Set building to "'+b+'" for the '+l.length+' rooms shown?'))return;
 try{await call('bulkBuilding',{ids:l.map(r=>r.id),building:b});$('#rb').value='';toast('Building updated for '+l.length+' rooms.')}catch(err){toast(msg(err),'err')}};

// ---------- admin: pick people for a room ----------
const pdlg=$('#pdlg');let pr=null,pick=new Set();pdlg.addEventListener('click',e=>{if(e.target===pdlg||e.target.closest('[data-pclose]'))pdlg.close()});
function openPick(id){pr=id;pick=new Set();const r=roomOf(id);$('#pbody').innerHTML=`<div class="dh"><div><small>${esc(r.building)}</small><h3>${esc(r.room==='Hall'?'Hall':'Room '+r.room)}</h3></div><button class="x" data-pclose aria-label="Close">&times;</button></div><p class="hint" id="pkn"></p><input id="pks" class="soft" type="search" placeholder="Search approved people" aria-label="Search people"><div class="pick" id="pkl"></div><button class="pill gn" id="pkgo">Allocate</button>`;
 $('#pks').oninput=drawPick;$('#pkl').onchange=e=>{const c=e.target;if(c.checked)pick.add(c.value);else pick.delete(c.value);drawPick(true)};
 $('#pkgo').onclick=async()=>{try{const j=await call('allocate',{pids:[...pick],roomId:pr});pdlg.close();toast(j.count+' allocated to '+rlabel(r)+'. '+j.rem+' place(s) left.')}catch(err){toast(msg(err),'err')}};drawPick();pdlg.showModal()}
function drawPick(keep){const r=roomOf(pr);if(!r)return;const lf=left(r),q=$('#pks').value.trim().toLowerCase();
 const cand=people.filter(g=>state(g)==='ready'&&(!r.gender||g.gender===r.gender)&&(!q||`${g.name} ${g.regId} ${g.center}`.toLowerCase().includes(q))).sort((a,b)=>(a.needs==='No')-(b.needs==='No')||a.regId.localeCompare(b.regId)||a.pid.localeCompare(b.pid)).slice(0,200);
 $('#pkn').innerHTML=`<b>${lf}</b> place(s) left &middot; <b>${pick.size}</b> selected${r.gender?' &middot; '+r.gender+' only':''}`;
 $('#pkl').innerHTML=cand.length?cand.map(g=>`<label class="pk${!pick.has(g.pid)&&pick.size>=lf?' off':''}"><input type="checkbox" value="${esc(g.pid)}"${pick.has(g.pid)?' checked':''}${!pick.has(g.pid)&&pick.size>=lf?' disabled':''}><span><b>${esc(g.name)}</b>${g.age?` <i class="pka">${esc(g.age)} yrs</i>`:''} <i class="pkc">${esc(g.center||g.district||'-')}</i><small>${esc(g.pid)}${g.gender?' &middot; '+esc(g.gender):''}</small></span></label>`).join(''):'<p class="empty">No approved people waiting for a room.</p>';
 $('#pkgo').disabled=!pick.size||pick.size>lf;$('#pkgo').textContent=pick.size?'Allocate '+pick.size+' to this room':'Allocate'}
document.addEventListener('click',e=>{const b=e.target.closest('[data-fill]');if(b&&user&&!b.disabled)openPick(b.dataset.fill)});
document.addEventListener('click',e=>{const b=e.target.closest('[data-dl]');if(b&&user)roomPdf(roomOf(b.dataset.dl))});
document.addEventListener('change',async e=>{const id=e.target.dataset&&e.target.dataset.key;if(!id||!user)return;
 try{await call('setKey',{roomId:id,pid:e.target.value});toast(e.target.value?'Key hand-over saved.':'Key hand-over cleared.')}catch(err){toast(msg(err),'err')}});
function redraw(fromShow){if(!started||!user)return;if(view==='people')drawPeople();else if(view==='rooms')drawRooms();else if(view==='pay')drawPay();if(!fromShow)show();if(dlg.open)renderDlg();if(rdlg.open)renderReg();if(pdlg.open)drawPick()}

// ---------- start ----------
async function begin(){if(!user){show();return}
 if(!rooms.length){$('#load').hidden=false;$('#load').innerHTML='<div class="findcard"><h2>Not set up yet</h2><p class="mut">Run <b>setup</b> in the Google Sheet script. See SETUP.md.</p></div>';return}
 started=true;$('#load').hidden=true;show()}
let busy=false;
async function tick(){if(busy||!user||document.hidden)return;busy=true;try{if(await pull())redraw()}catch(e){}finally{busy=false}}
(async()=>{try{if(token)await pull()}catch(e){if(token)toast('Could not reach the server. '+msg(e),'err')}await begin();setInterval(tick,10000);setInterval(()=>{if(!user&&!document.hidden)loadB(true)},30000)})();
})();
