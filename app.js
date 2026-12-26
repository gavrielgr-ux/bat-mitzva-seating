import { signIn, watch, watchConnection, write } from './firebase.js';
import { MAX_GUESTS, META, chosenChairs, diff, emptyState, fitName, flatten, fromBackup, fromDb, pin, randomId, seating, seats, statusLabel, toCsv, validId } from './model.js';

const $=id=>document.getElementById(id),icons={plus:'M5 12h14M12 5v14',minus:'M5 12h14',search:'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0M15 15l6 6',info:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M12 11v5M12 7v.3',save:'M4 3h12l5 5v13H3V3zM8 3v6h8V3M7 21v-8h10v8',print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',undo:'M8 4L3 9l5 5M4 9h10q7 0 7 6t-7 6',fit:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',people:'M14 8a4 4 0 1 0-8 0 4 4 0 1 0 8 0M2 21v-2q0-4 8-4t8 4v2M17 4q6 4 0 8M19 15q4 1 3 6',check:'M4 12l5 5L20 6',chair:'M6 12V4h12v8M4 10v7h16v-7M4 13h16M6 17v4M18 17v4',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',list:'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',close:'M6 6l12 12M18 6L6 18',link:'M10 14a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l1-1',edit:'M4 20h4L20 8l-4-4L4 16zM14 6l4 4',msg:'M4 4h16v12H10l-5 4v-4H4z'}
const icon=k=>`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)))
const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join(''),colors=[['#ece0f3','#74467f','#c3a0d0'],['#f9e8dc','#8a4f33','#dfa98a'],['#fbe0e6','#9f3f5d','#e3a3b3'],['#f5eef0','#735c66','#cdb9c1']],style=k=>'--bg:'+colors[k][0]+';--fg:'+colors[k][1],esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')

/* ---------- state and sync ---------- */
const KEY='seating-plan-id',CACHE='seating-cache-'
const sum=g=>g.reduce((a,b)=>a+seats(b),0),invited=g=>g.reduce((a,b)=>a+b.s,0),at=id=>state.g.filter(g=>g.t===id),by=id=>state.t.find(t=>t.id===id),guestBy=id=>state.g.find(g=>g.id===id),count=t=>sum(at(t.id)),groups=()=>[state.meta.k0,state.meta.k1,state.meta.k2]
let state=emptyState(),planId=null,plan=null,replies={},ready=false,online=false,pending=0,everOnline=false
let drag=null,level=1,listing=false,view='map',filter='',timer,renderTimer
const undo=[],redo=[],watching=new Map()

function toast(s){clearTimeout(timer);$('msg').hidden=false;$('msg').textContent=s;timer=setTimeout(()=>$('msg').hidden=true,3600)}
function status(){let s=$('saved'),[k,t,bad]=!ready?['',everOnline||!navigator.onLine?'אין חיבור, לצפייה בלבד':'מתחבר…',everOnline||!navigator.onLine]:!online?['','אין חיבור'+(pending?', יש שינויים שטרם נשמרו':''),true]:pending?['','שומר…']:['check','נשמר ומסונכרן'];s.innerHTML=(k?icon(k)+' ':'')+t;s.classList.toggle('bad',!!bad)}
function rebuild(){state=fromDb(plan,replies);try{localStorage.setItem(CACHE+planId,JSON.stringify({plan,replies}))}catch{}clearTimeout(renderTimer);renderTimer=setTimeout(render,15)}
// Follows one record per family, and stops following those that were deleted.
function follow(){let live=new Set(state.g.map(g=>g.rk));for(const [k,stop] of watching)if(!live.has(k)){stop();watching.delete(k);delete replies[k]}
for(const k of live)if(!watching.has(k)){watching.set(k,()=>{});watching.set(k,watch(k,v=>{replies[k]=v||{};rebuild()},()=>{}))}}
function send(patch){pending++;status();write(patch).catch(()=>toast('השינוי לא נשמר. נסו שוב')).finally(()=>{pending--;status()})}
function editable(){if(ready)return true;toast('עדיין אין חיבור למאגר, ולכן אי אפשר לערוך');return false}
function change(fn){if(!editable())return;let before=flatten(state,planId),next=structuredClone(state);state=next;fn();let d=diff(before,flatten(state,planId));$('modal').close();if(!d.empty){undo.push(d);if(undo.length>80)undo.shift();redo.length=0;send(d.redo)}render()}
function travel(a,b,k){if(!a.length||!editable())return;let d=a.pop();b.push(d);send(d[k])}
function open(id){planId=id;try{localStorage.setItem(KEY,id)}catch{}
history.replaceState(null,'','#plan='+id+(view==='sheet'?'&view=sheet':''))
try{let c=JSON.parse(localStorage.getItem(CACHE+id));if(c?.plan){plan=c.plan;replies=c.replies||{};state=fromDb(plan,replies)}}catch{}
$('landing').hidden=true;$('app').hidden=false;render();status()
signIn().then(()=>watch(id,v=>{if(!v||v.kind!=='seating'){if(!ready){localStorage.removeItem(KEY);landing('התכנון לא נמצא. בדקו שהקישור הועתק במלואו.')}return}
plan=v;ready=true;rebuild();follow();status()},()=>toast('אין גישה לתכנון הזה'))).catch(()=>{everOnline=true;status()})}
function landing(msg=''){$('app').hidden=true;$('landing').hidden=false;$('why').textContent=msg;history.replaceState(null,'',location.pathname)}
function enter(v){let id=(v.match(/plan=([\w-]+)/)||[])[1]||v.trim();if(!validId(id))return $('why').textContent='זה לא נראה כמו קישור לתכנון.';location.hash='plan='+id;location.reload()}
async function create(){let id=randomId('plan');try{await signIn();await write(flatten(emptyState(),id));location.hash='plan='+id;location.reload()}catch{$('why').textContent='לא הצלחנו ליצור תכנון. בדקו את החיבור ונסו שוב.'}}

/* ---------- hall view ---------- */
function resetPositions(){change(()=>{let d=emptyState().t;for(const t of state.t){const b=d[t.id-1];if(b){t.x=b.x;t.y=b.y;clamp(t)}}})}
function setView(v){view=v;history.replaceState(null,'','#plan='+planId+(v==='sheet'?'&view=sheet':''));render()}
function toggle(){listing=!listing;render()}
const ZOOMS=[.75,1,1.25,1.5,2,2.5,3,4,5,6,8]
function zoom(d){if(listing)toggle();let m=$('map'),cx=(m.scrollLeft+m.clientWidth/2)/m.scrollWidth,cy=(m.scrollTop+m.clientHeight/2)/m.scrollHeight
level=d?ZOOMS[Math.min(ZOOMS.length-1,Math.max(0,ZOOMS.indexOf(level)+d))]:1;fitFloor()
m.scrollLeft=cx*m.scrollWidth-m.clientWidth/2;m.scrollTop=cy*m.scrollHeight-m.clientHeight/2;showNames()}
function fitFloor(){let m=$('map'),k=Math.min(m.clientWidth/930,m.clientHeight/780)*level;if(!k)return;$('scale').textContent=level*100+'%';$('floor').style.width=930*k+'px';$('floor').style.height=780*k+'px'}
// A phone opens close enough to read the tables, starting from table 1 on the right.
const narrow=matchMedia('(max-width:820px)');let placed=false
function place(){if(placed||view!=='map'||listing)return;placed=true;if(narrow.matches)level=2;fitFloor();$('map').scrollLeft=1e4}
// Names are drawn at about 4.5 map units, so they are shown once that is readable on this screen.
// Counts the page's own pinch zoom too, which is how people zoom on a phone.
function showNames(){let c=$('floor').getScreenCTM();$('floor').classList.toggle('names',!!c&&c.a*(window.visualViewport?.scale||1)>=1.75)}
const rsClass=g=>'rs-'+(g.rs||'none'),rsText=g=>g.rs==='yes'?'מגיעים '+g.rc:statusLabel(g.rs)
function row(g){let about=[g.rs?rsText(g):'טרם ענו',g.note==='?'?'לבירור':g.note].filter(Boolean).join(', ');return `<button draggable="true" ondragstart="event.dataTransfer.setData('text/plain','guest:${g.id}')" class="row ${rsClass(g)}" onclick="guest(${g.id})"><span style="${style(g.k)}" class="party" title="${g.s===1?'אורח אחד':g.s+' אורחים'}">${g.s}</span><span><strong>${esc(g.n)}</strong><small>${esc(about)}</small></span><span class="tag ${g.t?'':'free'}" style="${style(g.t?g.k:3)}">${g.t?'שולחן '+g.t:'לשיבוץ'}</span></button>`}
const matches=(g,q,f)=>g.n.toLowerCase().includes(q)&&(!f||(f==='?'?g.note.includes('?'):f==='in'?!!g.t:f==='out'?!g.t&&g.rs!=='no':f==='none'?!g.rs:g.rs===f))
function drawRows(){let k=$('group').value,a=state.g.filter(g=>(k===''||g.k==k)&&matches(g,$('q').value.trim().toLowerCase(),filter));$('rows').innerHTML=a.map(row).join('')||(state.g.length?'<div class="empty"><p>אף אורח לא מתאים לסינון הזה.</p><button onclick="clearFilters()">הצגת כל האורחים</button></div>':'<div class="empty"><p>הרשימה עדיין ריקה. הוסיפו את המשפחה הראשונה.</p><button class="primary" onclick="guest()">הוספת אורחים</button></div>');$('result').textContent=invited(a)+' מוזמנים ב־'+a.length+' רשומות'}
function setFilter(k){filter=k;$('status').value=k;drawRows();drawSheet();drawAnswers()}
function chip(k){setFilter(filter===k?'':k);if(narrow.matches&&view==='map'&&filter)document.querySelector('aside').scrollIntoView({behavior:'smooth'})}
function clearFilters(){$('q').value=$('sq').value=$('group').value='';setFilter('')}
// The answers as lengths of one ribbon. The parts and their names both filter the guests.
function drawAnswers(){let n={yes:0,maybe:0,none:0,no:0},over=state.t.filter(t=>count(t)>t.c),free=sum(state.g.filter(g=>!g.t&&g.rs!=='no'))
for(const g of state.g)n[g.rs||'none']+=g.rs==='yes'?g.rc:g.s
let kinds=[['yes','מגיעים'],['maybe','אולי'],['none','טרם ענו'],['no','לא מגיעים']].filter(([k])=>n[k]),press=k=>`class="rs-${k}" aria-pressed="${filter===k}" onclick="chip('${k}')"`
$('stats').innerHTML=`<div class="answers"><p class="lead"><b>${n.yes}</b><span>אישרו הגעה מתוך ${invited(state.g)} מוזמנים</span></p><div class="satin">${kinds.map(([k,l])=>`<button ${press(k)} style="--n:${n[k]}" tabindex="-1" aria-hidden="true" title="${l}: ${n[k]}"></button>`).join('')}</div><div class="keys">${kinds.map(([k,l])=>`<button ${press(k).replace('class="','class="plain ')}>${l} <b>${n[k]}</b></button>`).join('')}</div></div><div class="todo">${free?`<button onclick="chip('out')" aria-pressed="${filter==='out'}"><b>${free}</b>לשיבוץ</button>`:''}${over.length?`<div class="over"><span>חריגה בשולחן</span>${over.map(t=>`<button onclick="table(${t.id})" aria-label="שולחן ${t.id}, ${count(t)} אורחים על ${t.c} מקומות">${t.id}</button>`).join('')}</div>`:''}${sum(state.g)>MAX_GUESTS?`<span class="danger">מעל ${MAX_GUESTS} אורחים</span>`:''}</div>`}
function render(){
if(drag)return
document.body.classList.toggle('sheet',view==='sheet')
$('hall').hidden=view!=='map';$('sheet').hidden=view!=='sheet'
document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===view))
$('sub').textContent=[state.meta.name||state.meta.title,state.meta.when,state.meta.time].filter(Boolean).join(', ')
let free=state.g.filter(g=>!g.t&&g.rs!=='no'),u=sum(free),cap=state.t.reduce((s,t)=>s+t.c,0)
document.querySelectorAll('[data-undo]').forEach(b=>b.disabled=!undo.length);document.querySelectorAll('[data-redo]').forEach(b=>b.disabled=!redo.length)
let sel=$('group').value;$('group').innerHTML='<option value="">כל הקבוצות</option>'+options(groups(),-1);$('group').value=sel
$('map').hidden=listing;$('list').hidden=!listing;$('view').innerHTML=icon(listing?'grid':'list')+(listing?'מפה':'רשימה');$('heading').textContent=listing?'לפי שולחנות':'מפת האולם'
$('legend').innerHTML=groups().map((n,k)=>`<span><i class="dot" style="${style(k)}"></i>${esc(n)}</span>`).join('')+`<span class="muted">${state.t.length} שולחנות, ${cap} מקומות. התרשים משוער</span>`
drawAnswers();drawRows();floorPlan();drawSheet();place();fitFloor();showNames()
let html=[...state.t,...(free.length?[{id:0,n:'ללא שיבוץ',k:3,c:u}]:[])].map(t=>`<section class="card" style="${style(t.k)}"><button onclick="${t.id?'table('+t.id+')':'filterFree()'}">${t.id&&t.n!=='שולחן '+t.id?t.id+'. ':''}${esc(t.n)} <b dir="ltr">${t.id?count(t):u}/${t.c}</b></button>${(t.id?at(t.id):free).map(g=>`<div class="spread"><span>${esc(g.n)} <small>${esc([g.note,g.rs&&statusLabel(g.rs)].filter(Boolean).join(', '))}</small></span><b>${seats(g)}</b></div>`).join('')}</section>`).join('')
$('list').innerHTML=$('print').innerHTML=html
}
function filterFree(){$('q').value=$('group').value='';setFilter('out');$('q').focus()}
const plant=(x,y)=>`<g transform="translate(${x} ${y})"><circle r="19" fill="#e6d7c5"/>${rep(13,i=>`<ellipse transform="rotate(${137*i})" cy="-${i<8?14:8}" rx="6" ry="${i<8?15:10}" fill="${['#729884','#9db7a1','#54846e','#bad0a9'][i%4]}"/>`)}</g>`
function dims(t){let d=Math.min(440,Math.max(120,Math.ceil((t.c-2)/2)*30));return t.r==='long'?[94,d]:t.r==='round'?[106,106]:[d,82]}
function clamp(t){let [w,h]=dims(t);t.x=Math.max(50+w/2,Math.min(870-w/2,t.x));t.y=Math.max(48+h/2,Math.min(562-h/2,t.y))}
// Chair centres relative to the table, with the direction each one faces.
function spotsOf(t){let [w,h]=dims(t),v=t.r==='long',m=Math.max(0,Math.ceil((t.c-2)/2)),l=v?h:w,b=v?w:h
return Array.from({length:t.c},(_,i)=>{let x,y,a;if(t.r==='round'){a=i*360/t.c;return {x:65*Math.sin(a*Math.PI/180),y:-65*Math.cos(a*Math.PI/180),a}}
if(i<2){x=(i?1:-1)*(l/2+11);y=0;a=i?90:-90}else{let j=i-2,p=j%2?Math.floor((t.c-2)/2):m;x=((Math.floor(j/2)+.5)/p-.5)*l;y=(j%2?1:-1)*(b/2+11);a=j%2?180:0}
return v?{x:-y,y:x,a:a+90}:{x,y,a}})}
const seated=t=>seating(spotsOf(t).map(p=>[p.x,p.y]),at(t.id))
// Name labels stay upright whatever way the chair faces, and grow away from the table to stay off it.
function labelBoxes(t){let [w]=dims(t),round=t.r==='round',wide=round?Math.min(28,130*Math.sin(Math.PI/Math.max(3,t.c))-1):28
return spotsOf(t).map(({x,y})=>{let side=round?x/Math.hypot(x,y):Math.abs(x)>w/2?Math.sign(x):0;return {x:x+side*(wide-16)/2,y,w:wide,h:side?23:18}})}
function shape(t){
let [w,h]=dims(t),v=t.r==='long',round=t.r==='round',n=count(t),[bg,fg,seat]=colors[t.k]
let who=seated(t),boxes=labelBoxes(t)
let chairs=spotsOf(t).map(({x,y,a},i)=>`<g class="chair" transform="translate(${x} ${y}) rotate(${a})"><rect x="-11" y="-8" width="22" height="16" rx="5" fill="${who[i]?seat:'#fff'}" stroke="${who[i]?fg:'#d9bfc9'}" stroke-opacity=".6"/><path d="M-8 -4h16" stroke="white" opacity=".65" stroke-width="2"/></g>`).join('')
let labels=boxes.map((o,i)=>{if(!who[i])return '';let {lines,size}=fitName(who[i].n,o.w-2,16)
return `<g class="who" data-i="${i}" transform="translate(${o.x} ${o.y})"><rect x="${-o.w/2}" y="${-o.h/2}" width="${o.w}" height="${o.h}" rx="4" fill="${bg}" stroke="${fg}" stroke-width=".6"/>${lines.map((s,k)=>`<text y="${((k-(lines.length-1)/2)*1.1+.34)*size}" font-size="${size}" fill="${fg}" font-weight="bold" direction="rtl">${esc(s)}</text>`).join('')}</g>`}).join('')
return `<g class="table" data-id="${t.id}" transform="translate(${t.x} ${t.y})" tabindex="0" role="button" aria-label="${esc(t.n)}" onkeydown="if(event.key==='Enter')table(${t.id})"><title>${esc(t.n)} · ${at(t.id).map(g=>esc(g.n)).join('، ')}</title>${chairs}<rect class="top" x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="${round?53:12}" stroke="${n>t.c?'#c0202c':seat}" stroke-width="2" fill="${bg}" filter="url(#shadow)"/>${v?'<use href="#flower" y="-'+(h/2-25)+'"/><use href="#flower" y="'+(h/2-25)+'"/>':''}<text y="-10" fill="${fg}" font-weight="bold" font-size="${v?17:19}" direction="rtl">${esc(t.n.length>11?t.n.slice(0,10)+'…':t.n)}</text><text y="12" font-size="17" font-weight="bold" fill="${n>t.c?'#c0202c':fg}">${n} / ${t.c}</text><text y="31" font-size="13" fill="${fg}" direction="rtl">אישרו ${sum(at(t.id).filter(g=>g.rs==='yes'))}</text>${labels}</g>`}
function floorPlan(){$('floor').innerHTML=`<defs><filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dy="3" dx="0" stdDeviation="3" flood-color="#7c2f4e" flood-opacity=".1"/></filter><g id="flower">${rep(6,i=>'<ellipse cy="-8" rx="5" ry="8" transform="rotate('+60*i+')" fill="#e6a5b3"/>')}<circle r="5" fill="#fffbdb"/></g></defs><g text-anchor="middle" font-family="Open Sans, Arial, sans-serif" fill="#7d6570" font-size="16">
<path d="M210 26H42Q26 26 26 42V737Q26 753 42 753H878Q894 753 894 737V315M894 185V42Q894 26 878 26H324" fill="none" stroke="#d8bcb3" stroke-width="5" stroke-linecap="round"/>
<g stroke="#c5a091" stroke-width="2" fill="none"><path d="M210 26v50M324 26v50"/><path stroke-dasharray="4 3" d="M210 76a50 50 0 0 0 50-50M324 76a50 50 0 0 1-50-50"/></g>
<text x="267" y="20" font-weight="bold" direction="rtl">לחדר הפנימי</text>
<g stroke="#6799a2" stroke-width="3" fill="none"><path d="M894 185h-57M894 315h-57"/><path stroke-width="1.6" stroke-dasharray="5 3" d="M837 185a57 57 0 0 0 57 57M837 315a57 57 0 0 1 57-57"/></g>
<text transform="translate(914 250) rotate(90)" font-weight="bold" fill="#356873" direction="rtl">דלתות זכוכית</text>
<rect x="355" y="24" width="210" height="40" rx="6" fill="#f8dbe0" stroke="#d8bcb3"/><path d="M350 25h220" stroke="#813951" stroke-width="6" stroke-linecap="round"/><text x="460" y="51" font-weight="bold" direction="rtl">מסך הקרנה</text>
<rect x="605" y="33" width="125" height="45" rx="10" fill="#f3e2ee" stroke="#d9b3c8"/><text x="667" y="62" font-weight="bold" fill="#6c2f44" direction="rtl">עמדת DJ</text>
${plant(61,61)}${plant(859,61)}${plant(859,708)}${plant(61,708)}
<g id="service" direction="rtl">
<path d="M65 588H388M532 588H855" stroke="#d8bcb3" stroke-width="2" stroke-dasharray="6 7"/>
<text x="460" y="594" font-size="17">מעבר להגשה</text>
<g fill="#fff2dc" stroke="#d9b57c" stroke-width="2">
<rect x="103" y="631" width="448" height="83" rx="14"/>
<rect x="611" y="631" width="206" height="83" rx="14" fill="#f6e6de" stroke="#cda48f"/>
</g>
<g fill="#7b5234" font-size="21" font-weight="bold">
<text x="327" y="680">מזנון</text><text x="686" y="680">בר קפה</text>
</g>
<g fill="#fffbf4" stroke="#c9a06b" stroke-width="2">
${[151,215,439,503].map(x=>'<circle cx="'+x+'" cy="672" r="23"/><circle cx="'+x+'" cy="672" r="16" fill="#f8e2bd"/>').join('')}
</g>
<g fill="none" stroke="#895d47" stroke-width="3" stroke-linecap="round">
<path d="M771 666h5a8 8 0 0 1 0 16h-6M735 693h43M746 657q-5-5 0-10m11 10q-5-5 0-10"/>
<path d="M738 664h33v12a13 13 0 0 1-13 13h-7a13 13 0 0 1-13-13Z" fill="#fffaf5"/>
</g></g>
${state.t.map(shape).join('')}</g>`}

/* ---------- sheet view ---------- */
const FIELDS={n:'text',s:'number',t:'select',rs:'select',rc:'number',note:'text'}
let drawing=false,signature=''
const el=(id,f)=>$('sheet').querySelector(`[data-g="${id}"][data-f="${f}"]`)
function sheetRow(g){let a=f=>`data-g="${g.id}" data-f="${f}"`
return `<tr data-row="${g.id}"><td class="nm"><input ${a('n')} aria-label="שם" maxlength="80"></td><td data-l="נפשות"><input ${a('s')} aria-label="מספר נפשות" type="number" inputmode="numeric" min="1" max="${MAX_GUESTS}"></td><td class="tb" data-l="שולחן"><select ${a('t')} aria-label="שולחן"><option value="0">ללא</option>${state.t.map(t=>`<option value="${t.id}">${t.id}${t.n==='שולחן '+t.id?'':' · '+esc(t.n)}</option>`).join('')}</select></td><td class="st" data-l="אישור הגעה"><select ${a('rs')} aria-label="אישור הגעה"><option value="">טרם ענו</option><option value="yes">מגיעים</option><option value="maybe">אולי</option><option value="no">לא מגיעים</option></select></td><td data-l="מגיעים"><input ${a('rc')} aria-label="כמה מגיעים" type="number" inputmode="numeric" min="1" max="${MAX_GUESTS}"></td><td class="note"><input ${a('note')} aria-label="הערה" placeholder="הערה" maxlength="300"></td><td class="act"><button class="plain msg" title="הודעה מהאורחים" onclick="guest(${g.id})">${icon('msg')}</button><button class="plain" title="קישור לאישור הגעה" onclick="invite(${g.id})">${icon('link')}</button><button class="plain" title="עריכה" onclick="guest(${g.id})">${icon('edit')}</button></td></tr>`}
// The rows are rebuilt only when their structure changes. Otherwise values are updated in place, so
// a change arriving from another device never takes the cursor from someone who is typing.
function drawSheet(){
let sig=JSON.stringify([state.g.map(g=>[g.id,g.k]),state.t.map(t=>[t.id,t.n]),groups()]),active=document.activeElement,typing=active?.dataset?.g?{g:active.dataset.g,f:active.dataset.f,v:active.value}:null
if(sig!==signature){signature=sig;drawing=true
$('blocks').innerHTML=groups().map((name,k)=>`<section class="block" style="${style(k)}"><table><caption>${esc(name)}</caption><colgroup><col class="c-n"><col class="c-s"><col class="c-t"><col class="c-r"><col class="c-c"><col><col style="width:76px"></colgroup><thead><tr><th>שם</th><th>נפשות</th><th>שולחן</th><th>אישור הגעה</th><th>מגיעים</th><th>הערה</th><th class="act"></th></tr></thead><tbody>${state.g.filter(g=>g.k===k).map(sheetRow).join('')}</tbody><tfoot><tr><td colspan="4" id="total${k}"></td><td colspan="3"><button class="plain" onclick="guest(undefined,0,${k})">${icon('plus')}הוספת שורה</button></td></tr></tfoot></table></section>`).join('')
drawing=false
if(typing){let e=el(typing.g,typing.f);if(e){e.focus();active=e;e.value=typing.v}}}
let q=$('sq').value.trim().toLowerCase()
for(const g of state.g){for(const f in FIELDS){let e=el(g.id,f);if(e!==active)e.value=f==='rc'?(g.rs==='yes'?g.rc:''):g[f];if(f==='rc')e.disabled=g.rs!=='yes'}
let tr=el(g.id,'n').closest('tr'),t=by(g.t);tr.className=rsClass(g);tr.hidden=!matches(g,q,filter);tr.querySelector('.tb').classList.toggle('full',!!t&&count(t)>t.c);let m=tr.querySelector('.msg');m.hidden=!g.rm;m.title=g.rm}
groups().forEach((_,k)=>{let a=state.g.filter(g=>g.k===k);$('total'+k).textContent=`${invited(a)} מוזמנים, מגיעים ${sum(a.filter(g=>g.rs==='yes'))}`})
let shown=state.g.filter(g=>matches(g,q,filter)).length;$('chips').hidden=!q&&!filter;$('chips').innerHTML=`<span>${shown?'מוצגות '+shown+' מתוך '+state.g.length+' רשומות':'אף אורח לא מתאים לסינון'}</span><button class="plain" onclick="clearFilters()">${icon('close')}הצגת כולם</button>`
}
const fits=(g,t,need=seats(g))=>!t||count(t)-(g.t===t.id?seats(g):0)+need<=t.c||confirm('אין מספיק מקומות בשולחן '+t.id+'. להמשיך בכל זאת ולסמן חריגה?')
function setStatus(g,rs,rc){g.rs=rs;g.rc=rs==='yes'?(rc||g.s):g.s;g.ra=Date.now();if(!rs)g.rm=''}
function commit(e){let {g:id,f}=e.dataset||{};if(!f||drawing)return;let g=guestBy(+id);if(!g)return
let v=e.value.trim(),was=f==='rc'&&g.rs!=='yes'?'':String(g[f]);if(v===was){e.value=was;return}
let num=Number(v),bad=(f==='n'&&!v)||((f==='s'||f==='rc')&&!(Number.isInteger(num)&&num>=1&&num<=MAX_GUESTS))
if(f==='rc'&&g.rs!=='yes')bad=true
if(bad||!ready||(f==='t'&&!fits(g,by(num)))){e.value=was;if(!ready)editable();else if(bad)toast(f==='n'?'השם לא יכול להיות ריק':'יש להזין מספר שלם מ־1 עד '+MAX_GUESTS);return}
change(()=>{let g=guestBy(+id);if(f==='rs')setStatus(g,v);else{g[f]=FIELDS[f]==='number'||f==='t'?num:v;if(f==='s'&&g.rs!=='yes')g.rc=num}})
let t=by(guestBy(+id).t);if((f==='s'||f==='rc')&&t&&count(t)>t.c)toast('שימו לב: יש עכשיו חריגה בשולחן '+t.id)}
$('blocks').addEventListener('change',e=>commit(e.target))
$('blocks').addEventListener('focusout',e=>commit(e.target))
$('blocks').addEventListener('keydown',e=>{if(e.key!=='Enter'||e.target.tagName!=='INPUT')return;let {f}=e.target.dataset,tr=e.target.closest('tr').nextElementSibling;while(tr?.hidden)tr=tr.nextElementSibling;let n=tr?.querySelector(`[data-f="${f}"]`);if(n&&!n.disabled)n.focus();else e.target.blur()})

/* ---------- dragging ---------- */
const floor=$('floor'),modal=$('modal')
function point(e){return new DOMPoint(e.clientX,e.clientY).matrixTransform(floor.getScreenCTM().inverse())}
floor.onpointerdown=e=>{let el=e.target.closest('.table');if(!el||e.button!==0||drag)return;let who=e.target.closest('.who');if(who)return grabName(e,by(+el.dataset.id),who);let t=by(+el.dataset.id);drag={el,t,p:point(e),copy:{...t},armed:e.pointerType!=='touch',x:e.clientX,y:e.clientY}
// A finger has to hold a table before moving it, so that a swipe scrolls the map.
if(!drag.armed){let d=drag;d.timer=setTimeout(()=>{if(drag===d&&!d.stale){d.armed=true;el.classList.add('held');navigator.vibrate?.(15)}},350)}
floor.setPointerCapture(e.pointerId)}
floor.onpointermove=e=>{if(!drag)return;if(drag.name)return moveName(e);if(!drag.armed){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>8)drag.stale=true;return}let {el,t,p,copy}=drag,a=point(e),dx=a.x-p.x,dy=a.y-p.y;if(Math.hypot(dx,dy)<5&&!drag.moved)return;drag.moved=true;copy.x=Math.round(t.x+dx);copy.y=Math.round(t.y+dy);clamp(copy);el.setAttribute('transform','translate('+copy.x+' '+copy.y+')')}
floor.onpointerup=()=>{if(!drag)return;if(drag.name)return dropName();let {t,moved,copy,stale,timer,el}=drag;clearTimeout(timer);el.classList.remove('held');drag=null;if(stale)return render();if(!by(t.id))return render();if(moved)change(()=>Object.assign(by(t.id),{x:copy.x,y:copy.y}));else table(t.id);render()}
floor.onpointercancel=()=>{if(drag?.name)releaseName();else clearTimeout(drag?.timer);drag=null;render()}

/* ---------- moving a name between chairs ---------- */
// A mouse drags straight away. A finger has to hold first, because a plain swipe scrolls the map.
function grabName(e,t,el){let i=+el.dataset.i,g=seated(t)[i];if(!g)return
drag={name:true,t:t.id,i,g:g.id,el,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,touch:e.pointerType==='touch',armed:e.pointerType!=='touch'}
if(drag.touch){let d=drag;d.timer=setTimeout(()=>{if(drag===d&&!d.stale){d.armed=true;navigator.vibrate?.(15);lift()}},350)}
floor.setPointerCapture(e.pointerId)}
function lift(){let d=drag,root=d.el.closest('.table').parentNode;d.lifted=true;d.el.style.opacity=.3
d.mark=document.createElementNS(floor.namespaceURI,'rect');d.mark.setAttribute('class','mark');d.ghost=d.el.cloneNode(true);d.ghost.style.opacity='';d.ghost.setAttribute('class','who ghost');root.append(d.mark,d.ghost)
let step=()=>{if(drag!==d)return;let r=$('map').getBoundingClientRect(),near=(p,a,b)=>p<a+36?-9:p>b-36?9:0,m=$('map');m.scrollLeft+=near(d.x,r.left,r.right);m.scrollTop+=near(d.y,r.top,r.bottom);trackName();requestAnimationFrame(step)};step()}
function trackName(){let d=drag,a=point({clientX:d.x,clientY:d.y}),best=20;d.to=null
d.ghost.setAttribute('transform',`translate(${a.x} ${a.y})`)
for(const t of state.t)labelBoxes(t).forEach((o,i)=>{let far=Math.hypot(t.x+o.x-a.x,t.y+o.y-a.y);if(far<best){best=far;d.to={t:t.id,i,x:t.x+o.x-o.w/2,y:t.y+o.y-o.h/2,w:o.w,h:o.h}}})
d.mark.style.display=d.to?'':'none';if(d.to)for(const [k,v] of [['x',d.to.x],['y',d.to.y],['width',d.to.w],['height',d.to.h],['rx',4]])d.mark.setAttribute(k,v)}
function moveName(e){let d=drag;d.x=e.clientX;d.y=e.clientY;if(Math.hypot(d.x-d.x0,d.y-d.y0)<6)return;d.moved=true;if(!d.armed)d.stale=true;else if(!d.lifted)lift()}
function releaseName(){clearTimeout(drag.timer);drag.ghost?.remove();drag.mark?.remove();drag.el.style.opacity=''}
function dropName(){let d=drag;if(d.lifted)trackName();releaseName();drag=null
if(!d.lifted||!d.moved){render();if(!d.lifted&&!d.moved&&by(d.t))table(d.t);return}
let to=d.to,from=by(d.t),target=to&&by(to.t);render()
if(!target||(to.t===d.t&&to.i===d.i))return
// Someone else may have rearranged this table while the name was in the air.
if(!from||seated(from)[d.i]?.id!==d.g)return toast('הסידור השתנה בינתיים. נסו שוב')
if(target===from){change(()=>{let a=seated(by(d.t));[a[d.i],a[to.i]]=[a[to.i],a[d.i]];pin(d.t,a)});return}
let g=guestBy(d.g);if(!fits(g,target))return
change(()=>{let g=guestBy(d.g),a=seated(by(d.t)),b=seated(by(to.t)),free=!b[to.i];pin(d.t,a);pin(to.t,b);g.t=to.t;g.p=free?to.t+':'+to.i:''})
if(ready)toast(g.n+(seats(g)>1?' · כל הקבוצה עברה':' · המעבר בוצע')+' לשולחן '+to.t)}
// Once a name is held, the finger moves it and not the map.
floor.addEventListener('touchmove',e=>{if(drag?.armed)e.preventDefault()},{passive:false})
floor.addEventListener('contextmenu',e=>{if(drag)e.preventDefault()})
function autoSeat(id){change(()=>at(id).forEach(g=>g.p=''));if(ready)toast('הכיסאות סודרו מחדש לפי סדר הרשימה')}
floor.ondragover=e=>{let el=e.target.closest('.table');if(el){e.preventDefault();el.classList.add('over')}}
floor.ondragleave=e=>e.target.closest('.table')?.classList.remove('over')
floor.ondrop=e=>{e.preventDefault();let value=e.dataTransfer.getData('text/plain'),el=e.target.closest('.table');if(!el||!/^guest:\d+$/.test(value))return;let g=guestBy(+value.slice(6)),t=by(+el.dataset.id);el.classList.remove('over');if(g&&g.t!==t.id&&fits(g,t)){change(()=>guestBy(g.id).t=t.id);toast('השיבוץ עודכן')}}

/* ---------- dialogs ---------- */
function openBox(title,content){modal.innerHTML='<div class="spread top-bar"><h2 tabindex="-1" autofocus>'+esc(title)+'</h2><button class="plain" aria-label="סגירה" onclick="modal.close()">'+icon('close')+'</button></div>'+content;if(!modal.open)modal.showModal();modal.scrollTop=0}
function options(a,k){return a.map((n,i)=>'<option value="'+i+'" '+(i===k?'selected':'')+'>'+esc(n)+'</option>').join('')}
function fields(o,tableMode){return `<label>שם<input name="n" required maxlength="80" value="${esc(o.n)}" pattern=".*\\S.*"></label><div class="flex"><label>קבוצה<select name="k">${options(groups(),o.k)}</select></label><label>${tableMode?'מקומות':'מספר אורחים'}<input name="size" type="number" min="${tableMode?2:1}" max="${tableMode?32:170}" required value="${tableMode?o.c:o.s}"></label></div>`}
function actions(id){return `<div class="spread save"><button class="primary">${id==null?'הוספה':'שמירת שינויים'}</button>${id!=null?'<button class="danger plain" type="button" id="remove">מחיקה</button>':''}</div>`}
// Applies only what was changed in the form, so an edit made elsewhere while it was open survives.
const values=form=>Object.fromEntries(new FormData(form))
const changed=(a,b)=>Object.fromEntries(Object.entries(b).filter(([k,v])=>a[k]!==v))
function guest(id,tid=0,k){let g=guestBy(id)||{id:Date.now(),n:'',s:1,k:k??by(tid)?.k??0,t:tid,note:'',rk:randomId('rsvp'),p:'',rs:'',rc:1,rm:'',ra:0},isNew=id==null
openBox(isNew?'הוספת אורחים':'עריכת אורחים',`${g.rm?`<p class="msgbox"><b>הודעה מהאורחים:</b> ${esc(g.rm)}</p>`:''}${isNew?'':`<p><button onclick="invite(${g.id})">${icon('link')}שליחת קישור לאישור הגעה</button></p>`}<form id="edit">${fields(g,false)}<label>שיבוץ<select name="t"><option value="0">ללא שיבוץ</option>${state.t.map(t=>`<option value="${t.id}" ${g.t===t.id?'selected':''}>${t.n==='שולחן '+t.id?'':t.id+'. '}${esc(t.n)} (${t.c-count(t)+(g.t===t.id?seats(g):0)} פנויים)</option>`).join('')}</select></label><fieldset><legend>אישור הגעה</legend><div class="choice">${['yes','maybe','no',''].map(v=>`<label><input type="radio" name="rs" value="${v}" ${g.rs===v?'checked':''}>${statusLabel(v)}</label>`).join('')}</div></fieldset><label id="many">כמה מגיעים<input name="rc" type="number" inputmode="numeric" min="1" max="${MAX_GUESTS}" value="${g.rs==='yes'?g.rc:''}" placeholder="כולם"></label><label>הערה<input name="note" maxlength="300" value="${esc(g.note)}" placeholder="סימן שאלה (?) לסימון לבירור"></label>${actions(id)}</form>`)
let base=values($('edit')),rc=$('edit').elements.rc,rs=$('edit').elements.rs;($('edit').onchange=()=>{$('many').hidden=rc.disabled=rs.value!=='yes'})()
base=values($('edit'))
$('edit').onsubmit=e=>{e.preventDefault();if(!editable())return;let d=isNew?values(e.target):changed(base,values(e.target)),cur=isNew?g:guestBy(id);if(!cur){modal.close();return toast('הרשומה נמחקה במכשיר אחר')}
let next={...cur};if('n' in d)next.n=d.n.trim();if('note' in d)next.note=d.note.trim();if('k' in d)next.k=+d.k;if('t' in d)next.t=+d.t
if('size' in d){next.s=+d.size;if(next.rs!=='yes')next.rc=next.s}
if(('rs' in d&&(d.rs||!isNew))||'rc' in d)setStatus(next,rs.value,+rc.value)
let t=by(next.t);if((next.t!==cur.t||seats(next)>seats(cur)||isNew)&&!fits(isNew?{...next,t:-1}:cur,t,seats(next)))return
change(()=>{if(isNew)state.g.push(next);else Object.assign(guestBy(id),next)})}
if(!isNew)$('remove').onclick=()=>{if(confirm('למחוק את הרשומה של '+g.n+'? גם הקישור לאישור הגעה יפסיק לעבוד.'))change(()=>state.g=state.g.filter(a=>a.id!==id))}}
function table(id){let next=Math.max(0,...state.t.map(t=>t.id))+1,t=by(id)||{id:next,n:'שולחן '+next,k:0,c:8,x:260,y:231,r:'wide'}
let n=id?count(t):0,form=`<form id="edit">${fields(t,true)}<label>צורה וכיוון<select name="r">${['wide','long','round'].map((r,i)=>'<option value="'+r+'" '+(r===t.r?'selected':'')+'>'+['מלבן לרוחב','מלבן לאורך','עגול'][i]+'</option>').join('')}</select></label>${actions(id)}</form>`
openBox(id?(t.n==='שולחן '+id?t.n:id+'. '+t.n):'הוספת שולחן',id?`<p class="${n>t.c?'danger':'muted'}" style="margin-top:0">${n>t.c?`${n} אורחים על ${t.c} מקומות. צריך להעביר ${n-t.c}.`:`${n} מתוך ${t.c} מקומות תפוסים`}</p><div class="seats" style="${style(t.k)};--seat:${colors[t.k][2]}" aria-hidden="true">${rep(Math.max(n,t.c),i=>`<i class="${i>=t.c?'extra':i<n?'on':''}"></i>`)}</div><button class="primary" onclick="assign(${id})">${icon('plus')}שיבוץ אורחים</button>${at(id).some(g=>chosenChairs(g).length)?` <button class="plain" onclick="autoSeat(${id})">ביטול סידור הכיסאות הידני</button>`:''}<div class="rows here">${at(id).map(row).join('')||'<p class="empty">עדיין לא שובצו אורחים לשולחן הזה.</p>'}</div><details><summary>הגדרות השולחן</summary>${form}</details>`:form)
let base=values($('edit'))
$('edit').onsubmit=e=>{e.preventDefault();let d=id?changed(base,values(e.target)):values(e.target);if(id&&!by(id)){modal.close();return toast('השולחן נמחק במכשיר אחר')}
change(()=>{let o=id?by(id):t;if(id&&'r' in d&&(d.r==='round')!==(o.r==='round'))at(id).forEach(g=>g.p='');if('n' in d)o.n=d.n.trim();if('size' in d)o.c=+d.size;if('k' in d)o.k=+d.k;if('r' in d)o.r=d.r;clamp(o);if(!id)state.t.push(o)});if(!id&&ready)toast('גררו את השולחן למקום הרצוי')}
if(id)$('remove').onclick=()=>{if(confirm('למחוק את השולחן? האורחים יישארו ברשימה ללא שיבוץ.'))change(()=>{at(id).forEach(g=>g.t=0);state.t=state.t.filter(a=>a.id!==id)})}}
function assign(id){let t=by(id);openBox('שיבוץ ל'+t.n,`<p style="margin-top:0">לחיצה על משפחה תעביר את כולה לשולחן הזה.</p><div class="flex"><div class="search" style="flex:1">${icon('search')}<input id="find" type="search" placeholder="חיפוש ברשימה" aria-label="חיפוש ברשימה"></div><button onclick="guest(undefined,${id})">אורח חדש</button></div><div class="rows" id="choices"></div>`);$('find').oninput=()=>{$('choices').innerHTML=state.g.filter(g=>g.t!==id&&g.n.includes($('find').value)).sort((a,b)=>!!a.t-!!b.t).map(g=>row(g).replace('onclick="guest('+g.id+')','onclick="move('+g.id+','+id+')')).join('')};$('find').oninput()}
function move(gid,id){let g=guestBy(gid);if(!g||!fits(g,by(id)))return;change(()=>guestBy(gid).t=id);if(ready)table(id)}
// Guests always get this address, wherever the organiser opened the planner.
const GUEST_PAGE='https://batmitzva.netlify.app/rsvp',linkFor=g=>GUEST_PAGE+'#'+g.rk
// The map link comes last: WhatsApp previews the first link, which should be the invitation.
function inviteText(g){let m=state.meta;return `שלום ${g.n}!\nהוזמנתם ל${m.title||'אירוע שלנו'}${m.when?'\nמתי: '+[m.time,m.when,m.heb].filter(Boolean).join(', '):''}${m.where?'\nאיפה: '+m.where:''}${m.bye?'\n'+m.bye:''}\n\nנשמח לאישור הגעה בקישור האישי שלכם:\n${linkFor(g)}${/^https:\/\//.test(m.map)?'\n\nניווט לאירוע:\n'+m.map:''}`}
function invite(id){let g=guestBy(id);openBox('קישור עבור '+g.n,`<p>קישור אישי לרשומה הזו בלבד. מי שמקבל אותו רואה רק את השם הזה ואת פרטי האירוע, והתשובה מופיעה כאן מיד.</p><input class="linkbox" id="link" readonly value="${esc(linkFor(g))}" onclick="this.select()"><div class="send"><a id="wa" target="_blank" rel="noopener"><button class="primary" tabindex="-1">שליחה בוואטסאפ</button></a><button onclick="copy($('link').value)">העתקת קישור</button><button onclick="copyInvite(${id})">העתקת הזמנה מלאה</button></div>`);$('wa').href='https://wa.me/?text='+encodeURIComponent(inviteText(g))}
async function copy(s){try{await navigator.clipboard.writeText(s);toast('הועתק')}catch{toast('ההעתקה נחסמה. סמנו את הטקסט והעתיקו ידנית')}}
const copyInvite=id=>copy(inviteText(guestBy(id)))
function info(){let m=state.meta,link=/^https:\/\//.test(m.link)?m.link:'';openBox('פרטי האירוע',`<div class="flex portrait"><img id="face" alt="הדיוקן הנוכחי בהזמנה" hidden><div><p>הדיוקן שכל האורחים רואים. החלפה מתעדכנת מיד בכל הקישורים.</p><button onclick="if(editable())$('portrait').click()">החלפת דיוקן</button></div></div><form id="edit"><h3>מה כתוב בהזמנה</h3><label>פסוק בראש ההזמנה<input name="verse" maxlength="200" value="${esc(m.verse)}"></label><div class="flex"><label>שם החוגגת<input name="name" maxlength="60" value="${esc(m.name)}"></label><label>שורה מתחת לשם<input name="sub" maxlength="100" value="${esc(m.sub)}"></label></div><div class="flex"><label>תאריך<input name="when" maxlength="100" value="${esc(m.when)}"></label><label>תאריך עברי<input name="heb" maxlength="100" value="${esc(m.heb)}"></label></div><label>יום ושעה<input name="time" maxlength="100" value="${esc(m.time)}"></label><label>איפה<input name="where" maxlength="200" value="${esc(m.where)}"></label><label>שורת סיום<input name="bye" maxlength="100" value="${esc(m.bye)}"></label><h3>הודעת הוואטסאפ</h3><label>שם האירוע<input name="title" maxlength="200" value="${esc(m.title)}"></label><label>קישור ניווט, Google Maps או Waze<input name="map" type="url" pattern="https://.*" title="קישור שמתחיל ב־https://" dir="ltr" maxlength="500" value="${esc(m.map)}"></label><h3>התכנון שלכם</h3><div class="flex">${[0,1,2].map(i=>`<label>קבוצה ${i+1}<input name="k${i}" required maxlength="40" value="${esc(m['k'+i])}"></label>`).join('')}</div><label>הערות על האולם<textarea name="notes" rows="3" maxlength="3000">${esc(m.notes)}</textarea></label><div class="save"><button class="primary">שמירת שינויים</button></div></form><details><summary>איך עובדים עם המפה</summary><p>לחצו על שולחן כדי לראות מי יושב בו. כדי להזיז אותו גררו, ובטלפון לחצו לחיצה ארוכה ואז גררו.</p><p>בהגדלה מופיעים השמות על הכיסאות. גררו שם לכיסא אחר כדי להזיז או להחליף.</p><p>כל משפחה עוברת יחד. לפיצול, הקטינו את מספר האורחים והוסיפו רשומה נפרדת.</p><p>אחרי אישור הגעה נספרים רק המגיעים. מי שלא מגיע מפנה את מקומו. מי שטרם ענה נספר במלואו.</p><button onclick="resetPositions()">שחזור מיקומי השולחנות בלבד</button></details>${link?`<p><a href="${esc(link)}" target="_blank" rel="noopener">אתר האולם</a></p>`:''}`)
if(validId(m.art)&&m.art.startsWith('art-')){let face=$('face'),stop=watch(m.art,d=>{if(PICTURE.test(d)){face.src=d;face.hidden=false}},()=>{});modal.addEventListener('close',()=>stop(),{once:true})}
let base=values($('edit'));$('edit').onsubmit=e=>{e.preventDefault();let d=changed(base,values(e.target));change(()=>{for(const k in d)if(k in META)state.meta[k]=d[k].trim()||(k[0]==='k'?state.meta[k]:'')})}}
// The portrait gets a new record each time, so undo can return to the previous one.
const PICTURE=/^data:image\/(webp|png|jpeg);base64,/
async function shrink(file){let img=new Image(),url=URL.createObjectURL(file);try{img.src=url;await img.decode();let k=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height)
// Safari cannot write WebP and answers with PNG, which keeps the transparency too.
return c.toDataURL('image/webp',.9)}finally{URL.revokeObjectURL(url)}}
$('portrait').onchange=async e=>{let file=e.target.files[0],data;e.target.value='';if(!file||!editable())return;try{data=await shrink(file)}catch{}if(!PICTURE.test(data)||data.length>3e6)return toast('לא הצלחנו לקרוא את התמונה. נסו קובץ PNG או JPG')
let id=randomId('art');toast('שומר את הדיוקן…');try{await write({[id]:data})}catch{return toast('הדיוקן לא נשמר. נסו שוב')}change(()=>state.meta.art=id);toast('הדיוקן הוחלף')}
function backup(){openBox('שיתוף וגיבוי',`<p>השינויים נשמרים אוטומטית ומופיעים בכל מכשיר שפתוח בו הקישור הפרטי.</p><p class="msgbox"><b>מי שמחזיק בקישור הזה יכול לראות ולערוך הכול.</b> שלחו אותו רק למי שעוזר בתכנון. לאורחים שולחים את הקישור האישי מתוך הגיליון.</p><div class="flex"><button class="primary" onclick="copy(location.href)">העתקת קישור לתכנון</button></div><p>גיבוי הוא עותק של הנתונים לקובץ. אפשר לטעון גם גיבוי מהגרסה הקודמת.</p><div class="flex" style="flex-wrap:wrap"><button onclick="download()">הורדת גיבוי</button><button onclick="if(editable())$('upload').click()">טעינת גיבוי</button><button onclick="downloadCsv()">ייצוא לאקסל (CSV)</button><button onclick="modal.close();print()">הדפסה</button></div>${state.initial?'<p><button class="plain danger" onclick="restoreInitial()">חזרה לשולחנות ולשיבוץ המקוריים</button></p>':''}`)}
function restoreInitial(){if(!confirm('להחזיר את השולחנות והשיבוץ להצעה המקורית? האורחים ואישורי ההגעה יישארו.'))return;let d;try{d=JSON.parse(state.initial)}catch{return}change(()=>{state.t=d.t;for(const g of state.g){g.p='';let o=d.g.find(a=>a[0]===g.id);if(o)g.t=o[1];else if(!by(g.t))g.t=0}})}
function saveFile(body,type,ext){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type}));a.download='seating-'+new Date().toISOString().slice(0,16).replace(':','-')+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
const download=()=>saveFile(JSON.stringify(state),'application/json','.json'),downloadCsv=()=>saveFile(toCsv(state,linkFor),'text/csv;charset=utf-8','.csv')
$('upload').onchange=async e=>{let file=e.target.files[0],next;e.target.value='';if(!file)return;try{next=fromBackup(JSON.parse(await file.text()),state)}catch{}if(!next)return alert('הקובץ אינו גיבוי תקין');if(confirm('להחליף את התכנון הנוכחי בגיבוי?'))change(()=>state=next)}

/* ---------- start ---------- */
// The markup uses inline handlers, which only see globals.
Object.assign(window,{autoSeat,$,modal,render,drawRows,drawSheet,guest,table,assign,move,invite,copy,copyInvite,info,backup,restoreInitial,download,downloadCsv,editable,resetPositions,toggle,zoom,filterFree,chip,setView,enter,create,setFilter,clearFilters,undoStep:()=>travel(undo,redo,'undo'),redoStep:()=>travel(redo,undo,'redo')})
watchConnection(v=>{online=v;everOnline||=v;status()})
addEventListener('resize',()=>{fitFloor();showNames()});window.visualViewport?.addEventListener('resize',showNames)
addEventListener('online',status);addEventListener('offline',status)
addEventListener('beforeunload',e=>{if(pending)e.preventDefault()})
addEventListener('hashchange',()=>{let id=new URLSearchParams(location.hash.slice(1)).get('plan');if(id&&id!==planId)location.reload()})
const params=new URLSearchParams(location.hash.slice(1));if(params.get('view')==='sheet')view='sheet'
let saved=null;try{saved=localStorage.getItem(KEY)}catch{}
const start=params.get('plan')||saved
if(validId(start))open(start);else landing(params.get('plan')?'הקישור אינו תקין.':'')
