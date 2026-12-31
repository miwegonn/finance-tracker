import { firebaseConfig } from './config.js?v=6';
import { firebaseStore, memoryStore, sampleBooks } from './store.js?v=6';
import { readFiles } from './importer.js?v=6';

const $=i=>document.getElementById(i);
const el=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p)){if(a==='on')e.onclick=v;else if(a==='w')e.style.width=v;else if(a==='h')e.style.height=v;else if(a in e&&a!=='list')e[a]=v;else e.setAttribute(a,v)}e.append(...k.filter(x=>x!=null));return e};
const MF=['January','February','March','April','May','June','July','August','September','October','November','December'];
const MS=MF.map(m=>m.slice(0,3));
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DEF={exp:['FOOD','COFFEE','SNACK/BEVERAGE','INVEST','MOVIE','PETROL','STUFF','BOOK','DONATION','TRANSPORT','TRAVEL','SELF CARE'],inc:['Salary','Bank Interest','Gov Bond','Stock Dividend','Earn','Cash back'],bank:['Cash']};
const LN={exp:'Expense categories',inc:'Income categories',bank:'Accounts and cards'};
const p2=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const PL=(n,o,m=o+'s')=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(n)+' '+(n===1?o:m);
const today=()=>iso(new Date());
const nf=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const r2=n=>Math.round(n*100)/100;
const B=n=>(n<0?'−':'')+'฿'+nf.format(Math.abs(r2(n)));
const addM=(m,k)=>{const[y,o]=m.split('-').map(Number);const d=new Date(y,o-1+k,1);return d.getFullYear()+'-'+p2(d.getMonth()+1)};
const mName=(m,s)=>{const[y,o]=m.split('-').map(Number);return(s?MS:MF)[o-1]+' '+y};
const dim=m=>{const[y,o]=m.split('-').map(Number);return new Date(y,o,0).getDate()};
const dName=d=>{const[y,o,k]=d.split('-').map(Number);return WD[new Date(y,o-1,k).getDay()]+' '+k+' '+MS[o-1]};

let col=null,docs=new Map(),all=[],inv=[],vals={},lists={...DEF},settled=false,mine={};
let cur=today().slice(0,7),flt=null,type='e',edit=null,dateSet=false,catSet=false,bankSet=false,busy=false,backY=0;

/* ---------- saving ---------- */
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const WHYNOT=e=>e?.code==='permission-denied'?'Not saved. The database rules are blocking this account':e?.code==='resource-exhausted'?'Not saved. The free daily limit is used up, try again tomorrow':'Not saved, something went wrong';
const patch=g=>col.write(g.map(([m,items])=>[m==='inv'||m==='trash'?m:'m-'+m,items]));
const saveSettings=d=>col.settings(d);
function group(entries){const g=new Map();for(const[m,id,v]of entries){if(!g.has(m))g.set(m,{});g.get(m)[id]=v}return[...g]}
/* a change is [month, 'inv' or 'trash', id, new value, old value]; swapping the two undoes it */
async function commit(ch,msg,undo){
  toast(msg,undo?'Undo':null,undo&&(()=>commit(ch.map(([m,id,a,b])=>[m,id,b??null,a]).reverse(),'Undone')));
  try{await patch(group(ch))}
  catch(e){toast(WHYNOT(e),'Retry',()=>commit(ch,msg,undo),true)}
}
/* deleting moves entries to the trash doc in the same write; one trash item holds an entry and its linked twin */
const KEEP=30,DAY=864e5;let trash=[],purged=false;
const bin=ch=>[...ch,['trash',ch[0][1],{at:Date.now(),e:ch.map(([m,id,,v])=>({m,id,v}))},null]];
function unbin(id){const t=trash.find(x=>x.id===id);if(!t||!col)return;const v=t.e[0].v;commit([...t.e.map(x=>[x.m,x.id,x.v,null]),['trash',id,null,{at:t.at,e:t.e}]],'Restored '+(v.n||v.c||PN[v.p])+(t.e.length>1?' here and in Portfolio':''),1)}
function purge(){const old=trash.filter(t=>t.at<Date.now()-KEEP*DAY);trash=trash.filter(t=>!old.includes(t));if(purged||!old.length)return;purged=true;patch([['trash',Object.fromEntries(old.map(t=>[t.id,null]))]]).catch(()=>{})}
function drawTrash(){
  $('trash').replaceChildren(...(trash.length?trash.map(t=>{const{m,v}=t.e[0],left=Math.max(1,Math.ceil(KEEP-(Date.now()-t.at)/DAY));
    return el('div',{className:'tr'},el('span',{},el('b',{},v.n||v.c||PN[v.p]||'No name'),el('small',{},[m==='inv'?PN[v.p]:v.c,B(v.a),dName(v.d)+' '+v.d.slice(0,4)].filter(Boolean).join(' · ')),el('small',{},PL(left,'day','days')+' left')),el('button',{type:'button',on:()=>unbin(t.id)},'Restore'))}):[el('p',{className:'mute'},'Trash is empty.')]));
}
let tt;function toast(m,b,f,stay){const t=$('toast');clearTimeout(tt);t.hidden=false;t.firstElementChild.textContent=m;const x=t.lastElementChild;x.hidden=!b;x.textContent=b||'';x.onclick=()=>{t.hidden=true;f?.()};if(!stay)tt=setTimeout(()=>t.hidden=true,7000)}
function sync(t,c){const s=$('sync');s.textContent=t;s.className=c||''}

/* totals for the iPhone widget: this month and the next one, and capital. Never names or entries. */
let wk=null,sent='';
function totals(){
  const of=m=>{const l=all.filter(x=>x.d.startsWith(m)),e=l.filter(x=>x.t==='e');return{m,i:r2(sum(l,'i')),e:r2(sum(l,'e')),v:r2(sum(e.filter(x=>x.c==='INVEST'),'e'))}};
  const m=today().slice(0,7);return{n:[of(m),of(addM(m,1))],c:Object.fromEntries(CAP.map(p=>[p,r2(capOf(p))]))};
}
function publish(s){
  if(!wk||!settled||(s.fromCache&&!s.pending))return;
  const t=JSON.stringify(totals()),k=wk+t;if(k===sent)return;sent=k;
  store.publish(wk,JSON.stringify({...JSON.parse(t),at:Date.now()})).catch(()=>{sent=''});
}
function drawWidget(){$('won').hidden=!!wk;$('wlink').hidden=$('woff').hidden=!wk;$('wstate').textContent=wk?'On. The totals update each time you save something.':'Off.'}
$('won').onclick=()=>{if(!col||!settled)return;const key=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');saveSettings({wk:key}).catch(e=>toast(WHYNOT(e)))};
$('woff').onclick=()=>{const k=wk;if(!k)return;sent='';store.unpublish(k).catch(e=>toast(WHYNOT(e)));saveSettings({wk:null}).catch(e=>toast(WHYNOT(e)));toast('Widget link turned off')};
$('wlink').onclick=()=>navigator.clipboard.writeText(store.link(wk)).then(()=>toast('Link copied'),()=>toast('Could not copy'));

function ingest(snap){
  docs=new Map();all=[];inv=[];trash=[];wk=null;vals={};lists={...DEF};mine={};
  for(const d of snap.docs){
    const v=d.data||{};
    if(d.id==='settings'){for(const k in DEF)if(Array.isArray(v[k]))lists[k]=v[k].map(String);vals=v.val||{};wk=typeof v.wk==='string'?v.wk:null;for(const t of['e','i'])if(Array.isArray(v.quick?.[t]))mine[t]=v.quick[t].filter(q=>q&&typeof q.n==='string'&&q.n&&typeof q.c==='string')}
    else if(d.id==='trash'){for(const[id,t]of Object.entries(v.items||{}))if(t?.e?.[0]?.v)trash.push({...t,id})}
    else if(d.id==='inv'){const items=v.items||{};docs.set('inv',items);for(const id in items){const x=items[id];if(x&&typeof x.d==='string'&&isFinite(x.a)&&x.p)inv.push({...x,a:+x.a,n:String(x.n||''),id})}}
    else if(d.id.startsWith('m-')){const items=v.items||{};docs.set(d.id.slice(2),items);
      for(const id in items){const x=items[id];if(x&&typeof x.d==='string'&&isFinite(x.a))all.push({...x,a:+x.a,n:String(x.n||''),c:String(x.c||''),b:String(x.b||''),id})}}
  }
  const o=(a,b)=>a.d<b.d?1:a.d>b.d?-1:(b.k||0)-(a.k||0);all.sort(o);inv.sort(o);trash.sort((a,b)=>b.at-a.at);purge();
  draw();
}

/* ---------- drawing ---------- */
const sum=(l,t)=>l.reduce((s,x)=>x.t===t?s+x.a:s,0);
function by(l,key){const g={};for(const x of l)g[x[key]||'Unspecified']=(g[x[key]||'Unspecified']||0)+x.a;return Object.entries(g).sort((a,b)=>b[1]-a[1])}
function bars(box,rows,key){
  const max=rows[0]?.[1]||1,tot=rows.reduce((s,r)=>s+r[1],0);
  box.replaceChildren(...(rows.length?rows.map(([k,v])=>el('button',{type:'button',disabled:!key,style:key?'':'opacity:1',on:()=>{flt=[key,k];$('q').value='';toList=true;location.hash='add'}},el('em',{},k),el('span',{className:'amt'},B(v)+' ',el('span',{className:'mute small'},Math.round(v/tot*100)+'%')),el('span',{className:'t'},el('i',{className:k==='INVEST'?'isinv':'',w:Math.max(1,v/max*100)+'%'})))):[el('p',{className:'mute'},'No expenses yet')]));
}
function rowsInto(box,l){
  const out=[];let d=null;
  const tot={};for(const x of l)if(x.t==='e')tot[x.d]=(tot[x.d]||0)+x.a;
  const y=l.some(x=>x.d.slice(0,4)!==l[0].d.slice(0,4))||$('q').value;
  for(const x of l){
    if(x.d!==d){d=x.d;out.push(el('div',{className:'day'},el('span',{},dName(d)+(y?' '+d.slice(0,4):'')+(d===today()?' (today)':d>today()?' (upcoming)':'')),el('span',{className:'amt'},tot[d]?B(tot[d]):'')))}
    out.push(el('button',{type:'button',className:'row',title:'Edit',on:()=>startEdit(x.id)},el('span',{},el('b',{},x.n||x.c||'No name'),el('small',{},[x.c,x.b].filter(Boolean).join(' · '))),el('span',{className:'amt'+(x.t==='i'?' in':'')},(x.t==='i'?'+':'')+B(x.a))));
  }
  box.replaceChildren(...out);
}
const big=(id,s)=>{$(id).textContent=s;$(id).style.setProperty('--n',Math.max(8,s.length))};
function draw(){
  const m=all.filter(x=>x.d.startsWith(cur)),ex=m.filter(x=>x.t==='e'),I=sum(m,'i'),E=sum(m,'e'),invx=ex.reduce((s,x)=>x.c==='INVEST'?s+x.a:s,0),now=today(),isNow=cur===now.slice(0,7);
  for(const e of document.querySelectorAll('.mname'))e.textContent=mName(cur);
  const ready=settled||all.length;
  const N=r2(I-E);big('net',ready?B(N):'–');$('net').className='num'+(ready&&N>0?' pos':ready&&N<0?' neg':'');$('net').setAttribute('aria-label',(N<0?'Overspent ':'Remaining ')+B(Math.abs(N)));
  $('inc').textContent=ready?B(I):'–';$('exp').textContent=ready?B(E):'–';$('expx').textContent=ready?B(invx):'–';
  drawFlow(ready?I:0,ready?E:0,ready?invx:0);
  let note='';const left=dim(cur)-(+now.slice(8))+1;
  if(ready){
    if(isNow&&I>E)note=B(Math.floor((I-E)/left))+(left>1?' a day for the next '+left+' days':' for today');
    else{const P=sum(all.filter(x=>x.d.startsWith(addM(cur,-1))),'e');if(P&&E)note='Spent '+B(Math.abs(E-P))+(E>=P?' more':' less')+' than the month before'}
  }
  $('netnote').textContent=note||'\u00a0';
  const n=dim(cur),ds=Array(n).fill(0);for(const x of ex)ds[+x.d.slice(8,10)-1]+=x.a;
  const mx=Math.max(...ds,1),hi=ds.indexOf(Math.max(...ds));
  $('days').replaceChildren(...ds.map((v,i)=>{const d=cur+'-'+p2(i+1);return el('i',{h:v?Math.max(2,v/mx*100)+'%':'0',className:d===now?'now':d>now?'later':'',title:dName(d)+' '+B(v)})}));
  $('axis').replaceChildren(...ds.map((v,i)=>el('span',{},i===0||(i+1)%5===0&&i+1<=n?String(i+1):'')));
  $('dayscap').textContent=E?'Daily spending, highest on '+(hi+1)+' '+MS[+cur.slice(5)-1]+' at '+B(ds[hi]):'Daily spending';
  $('days').setAttribute('aria-label',$('dayscap').textContent);
  bars($('bycat'),by(ex,'c'),'c');bars($('bybank'),by(ex,'b'),'b');
  drawList(m);drawForm();
  $('empty').hidden=!(settled&&!all.length&&!inv.length)||busy;
  $('cnt').textContent=all.length?PL(all.length,'entry','entries')+' since '+mName(all[all.length-1].d.slice(0,7)):'No entries yet';
  if(inv.length)$('cnt').textContent+=', plus '+PL(inv.length,'investment entry','investment entries');
  $('csv').disabled=!all.length;$('icsv').disabled=!inv.length;
  drawDash();drawIForm();if(!$('p-portfolio').hidden)drawInvest();
  if(!$('p-trend').hidden)drawTrend();
  if(!$('p-data').hidden){drawQuick();drawLists();drawTrash();drawWidget()}
}
function seg(box,parts,label){const t=parts.reduce((s,p)=>s+p[1],0);box.replaceChildren(...parts.filter(p=>p[1]>0).map(([c,v])=>el('i',{className:c,style:'flex-grow:'+v/t})));box.setAttribute('aria-label',label);box.classList.toggle('none',!t)}
function drawFlow(I,E,v){seg($('flow'),[['f-inv',v],['f-exp',Math.max(0,E-v)],['f-left',Math.max(0,I-E)]],'Of '+B(I)+' income: '+B(v)+' invested, '+B(E-v)+' other spending, '+(I>=E?B(I-E)+' remaining':B(E-I)+' overspent'));$('flow').classList.toggle('over',E>I);if(E>I&&I>0)$('flow').style.setProperty('--at',I/E*100+'%')}
function drawList(m){
  const q=$('q').value.trim().toLowerCase();let l,t;$('lmon').hidden=!!q;
  if(q){l=all.filter(x=>(x.n+' '+x.c+' '+x.b).toLowerCase().includes(q));t=PL(l.length,'match','matches')+' across all months, '+B(sum(l,'e'))+' spent'+(l.length>200?', showing the latest 200':'')}
  else if(flt){l=m.filter(x=>x.t==='e'&&(x[flt[0]]||'Unspecified')===flt[1]);t=null}
  else{l=m;t=l.length?PL(l.length,'entry','entries')+'. Tap one to edit or delete':settled?'No entries this month':'Loading entries'}
  if(flt&&!q)$('sum').replaceChildren(flt[1]+' only: '+PL(l.length,'entry','entries')+', '+B(sum(l,'e'))+' ',el('button',{type:'button',className:'link',on:()=>{flt=null;draw()}},'Show all'));
  else $('sum').textContent=t;
  rowsInto($('list'),l.slice(0,q?200:1e4));
}
function drawTrend(){
  const end=today().slice(0,7),ms=Array.from({length:12},(_,i)=>addM(end,i-11));
  const st=ms.map(m=>{const l=all.filter(x=>x.d.startsWith(m));return{m,i:sum(l,'i'),e:sum(l,'e'),l}}).filter(s=>s.l.length);
  const I=st.reduce((s,x)=>s+x.i,0),E=st.reduce((s,x)=>s+x.e,0),k=st.length||1,ex=st.flatMap(s=>s.l.filter(x=>x.t==='e')),inv=ex.reduce((s,x)=>x.c==='INVEST'?s+x.a:s,0),mx=Math.max(1,...st.flatMap(s=>[s.i,s.e]));
  $('thead').textContent=!st.length?'Nothing to summarise yet':(I>=E?'Saved ':'Overspent by ')+B(Math.abs(I-E))+' in the last '+PL(st.length,'month');
  $('kf').replaceChildren(...[['Average income a month',I/k],['Average spending a month',E/k],['Total INVEST',inv]].map(([a,v])=>el('div',{},el('dt',{},a),el('dd',{className:'num'},B(Math.round(v))))));
  $('yr').replaceChildren(...st.map(s=>el('div',{title:mName(s.m)+' in '+B(s.i)+', out '+B(s.e)},el('i',{h:s.i/mx*100+'%'}),el('i',{className:'e',h:s.e/mx*100+'%'}))));
  $('yrx').replaceChildren(...st.map(s=>el('span',{},MS[+s.m.slice(5)-1])));
  $('tb').replaceChildren(...[...st].reverse().map(s=>el('tr',{},el('td',{},el('button',{type:'button',on:()=>{cur=s.m;flt=null;location.hash='month'}},mName(s.m,1))),el('td',{className:'amt'},nf.format(r2(s.i))),el('td',{className:'amt'},nf.format(r2(s.e))),el('td',{className:'amt'+(s.i<s.e?' neg':'')},(s.i<s.e?'−':'')+nf.format(Math.abs(r2(s.i-s.e)))))));
  bars($('ycat'),by(ex,'c'));
}
function drawLists(){
  if($('lists').contains(document.activeElement)&&document.activeElement.tagName==='INPUT'&&document.activeElement.value)return;
  $('lists').replaceChildren(...Object.keys(DEF).map(k=>{
    const inp=el('input',{id:'new-'+k,maxLength:40,'aria-label':'Add to '+LN[k].toLowerCase(),placeholder:'Add new'});
    const go=v=>saveSettings({[k]:v}).catch(()=>toast('Not saved'));
    const add=()=>{const v=inp.value.trim();if(!v||lists[k].includes(v))return;inp.value='';go([...lists[k],v])};
    inp.onkeydown=e=>{if(e.key==='Enter')add()};
    return el('div',{},el('b',{},LN[k]),el('div',{className:'tags'},...lists[k].map(v=>el('button',{type:'button',disabled:!settled,'aria-label':'Remove '+v,on:()=>{const old=lists[k];go(old.filter(x=>x!==v));toast('Removed '+v,'Undo',()=>go(old))}},v))),el('div',{className:'addt'},inp,el('button',{type:'button',disabled:!settled,on:add},'Add')));
  }));
}

/* shortcuts: tap one to change it, or fill in the row to add one */
let qe=null;
function drawQuick(force){
  if(!force&&$('quick').contains(document.activeElement)&&/INPUT|SELECT/.test(document.activeElement.tagName))return;
  $('quick').replaceChildren(...[['e','Expense shortcuts','exp'],['i','Income shortcuts','inc']].map(([t,title,k])=>{
    const Q=quick(t),i=qe?.t===t&&qe.i<Q.length?qe.i:-1,cur=i<0?['','',0]:Q[i];
    const n=el('input',{maxLength:24,value:cur[0],placeholder:'Name','aria-label':'Shortcut name'}),a=el('input',{inputMode:'decimal',value:cur[2]||'',placeholder:'Amount','aria-label':'Amount, optional'});
    const c=el('select',{'aria-label':'Shortcut category'});opts(c,lists[k]);if(cur[1])setSel(c,cur[1],lists[k]);
    const go=(l,msg)=>{if(!settled){toast('Still loading your settings. Try again in a moment');return}const old=mine[t]?Q:null,put=v=>saveSettings({quick:{[t]:v&&v.map(([n,c,a])=>a?{n,c,a}:{n,c})}}).catch(e=>toast(WHYNOT(e)));qe=null;put(l);drawQuick(1);toast(msg,'Undo',()=>put(old))};
    const save=()=>{const name=n.value.trim(),v=a.value.trim()?num(a.value):0;
      if(!name){toast('Enter a name');n.focus();return}
      if(v===null||!(v>=0)){toast('Enter the amount as a number, or leave it empty');a.focus();return}
      if(Q.some((q,j)=>j!==i&&q[0].toLowerCase()===name.toLowerCase())){toast('You already have a shortcut called '+name);n.focus();return}
      if(i<0&&Q.length>=12){toast('12 shortcuts at most. Remove one first');return}
      const l=[...Q];l[i<0?l.length:i]=[name,c.value,r2(v)];go(l,(i<0?'Added ':'Changed ')+name)};
    for(const x of[n,a])x.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save()}};
    const B2=(label,on)=>el('button',{type:'button',on},label);
    return el('div',{},el('b',{},title),
      el('div',{className:'tags'},...Q.map((q,j)=>el('button',{type:'button','aria-pressed':String(j===i),on:()=>{qe=j===i?null:{t,i:j};drawQuick(1)}},q[0]+(q[2]?' '+nf.format(q[2]):'')))),
      el('div',{className:'qf'},n,c,a),
      el('div',{className:'acts wrap'},B2(i<0?'Add shortcut':'Save',save),...(i<0?[]:[...(i?[B2('Move earlier',()=>{const l=[...Q];[l[i-1],l[i]]=[l[i],l[i-1]];go(l,'Moved '+cur[0])})]:[]),B2('Remove',()=>go(Q.filter((_,j)=>j!==i),'Removed '+cur[0])),B2('Cancel',()=>{qe=null;drawQuick(1)})])));
  }));
}

/* ---------- form ---------- */
function opts(s,l){const v=s.value,full=[...l];if(v&&!full.includes(v)&&s.dataset.keep===v)full.push(v);const sig=full.join('|');if(s.dataset.sig===sig)return;s.dataset.sig=sig;s.replaceChildren(...full.map(x=>el('option',{value:x},x)));if(full.includes(v))s.value=v}
function setSel(s,v,l){s.dataset.keep=v;if(v&&!l.includes(v)){s.dataset.sig='';s.replaceChildren(...[...l,v].map(x=>el('option',{value:x},x)))}s.value=v}
const cats=()=>lists[type==='e'?'exp':'inc'];
// Shortcuts above the form: name, category, and an amount only where it is always the same.
const QUICK={e:[['Coffee','COFFEE'],['Snack','SNACK/BEVERAGE'],['Breakfast','FOOD'],['Lunch','FOOD'],['Dinner','FOOD'],['Protein','FOOD']],i:[['Salary','Salary',1000]]};
// An account that has not changed them gets the set above; its own set lives in its settings.
const quick=t=>mine[t]?mine[t].map(q=>[q.n,q.c,q.a>0?q.a:0]):QUICK[t];
let lastPre='';
function drawForm(){
  opts($('cat'),cats());opts($('bank'),lists.bank);
  if(!edit&&!bankSet){const n=today(),x=all.find(x=>x.t===type&&x.b&&x.d<=n);if(x)setSel($('bank'),x.b,lists.bank)}
  $('te').setAttribute('aria-pressed',type==='e');$('ti').setAttribute('aria-pressed',type==='i');
  $('timesw').hidden=type==='i'||!!edit;
  $('del').hidden=$('cancel').hidden=!edit;
  $('ftitle').textContent=edit?'Edit entry':'Add entry';
  $('save').disabled=!col;$('save').textContent=!col?'Connecting':edit?'Save changes':'Save';
  if(!dateSet&&!edit&&$('date').value!==today())$('date').value=today();
  hint();
  $('pre').hidden=!!edit||!quick(type).length;
  const Q=quick(type),sig=type+all.length+(all[0]?.id||'')+JSON.stringify(Q);
  if(sig!==lastPre){lastPre=sig;
    $('pre').replaceChildren(...Q.map(([n,c,v])=>el('button',{type:'button',on:()=>{$('name').value=n;if(v)$('amt').value=v;setSel($('cat'),c,cats());catSet=true;topSet=false;drawTop();$('amt').focus();}},el('b',{},n),v?el('span',{},nf.format(v)):'')));
    const seen=new Set();for(const x of all){if(x.t===type&&x.n)seen.add(x.n);if(seen.size>=150)break}
    $('names').replaceChildren(...[...seen].map(v=>el('option',{value:v})));
  }
  drawTop();
}
let topSet=false;
function drawTop(){quick(type).forEach(([n,c],i)=>$('pre').children[i]?.setAttribute('aria-pressed',$('name').value.trim()===n&&$('cat').value===c));const on=type==='e'&&!edit&&$('cat').value==='INVEST'&&(+$('times').value||1)===1;$('toplw').hidden=!on;if(on&&!topSet){const v=$('name').value;$('topl').value=/dime/i.test(v)?'dime':/btc|bitcoin/i.test(v)?'btc':/bond/i.test(v)?'bond':''}}
$('topl').onchange=()=>{topSet=true};
function hint(){
  const h=$('fhint'),n=+$('times').value||1,k=[];
  if(!edit&&type==='e'&&n>1)k.push('Adds one entry a month for '+n+' months. The amount above is per instalment.');
  h.replaceChildren(...k);
  if(!edit&&dateSet&&$('date').value!==today())h.append(k.length?' ':'','This date stays set so you can keep adding past entries. ',el('button',{type:'button',className:'link',on:()=>{dateSet=false;drawForm();}},'Back to today'));
  h.hidden=!h.childNodes.length;
  $('amtl').textContent=!edit&&type==='e'&&n>1?'Amount per instalment (THB)':'Amount (THB)';
}
function clearForm(){$('amt').value='';$('name').value='';$('times').value=1;edit=null;catSet=bankSet=topSet=false}
function setType(t){if(type===t)return;type=t;catSet=false;$('cat').dataset.keep='';$('cat').dataset.sig='';$('cat').replaceChildren();drawForm();}
function startEdit(id){
  const x=all.find(a=>a.id===id);if(!x)return;
  backY=scrollY;edit=id;type=x.t;$('cat').dataset.sig='';drawForm();
  $('amt').value=x.a;$('name').value=x.n;setSel($('cat'),x.c,cats());setSel($('bank'),x.b,lists.bank);$('date').value=x.d;dateSet=false;
  $('form').scrollIntoView({block:'start'});$('amt').focus({preventScroll:true});
}
function endEdit(){edit=null;clearForm();drawForm();scrollTo(0,backY)}
const strip=x=>{const{id,...o}=x;return o};
$('form').onsubmit=e=>{
  e.preventDefault();if(!col)return;
  const a=r2(+$('amt').value.replace(/[,\s฿]/g,''));
  if(!(a>0)){toast('Enter an amount above 0');$('amt').focus();return}
  const d=(dateSet||edit)&&$('date').value||today(),base={n:$('name').value.trim(),a,t:type,c:$('cat').value,b:$('bank').value};
  if(edit){
    const old=all.find(x=>x.id===edit);if(!old){toast('This entry was deleted on another device');return endEdit()}
    const m0=old.d.slice(0,7),m1=d.slice(0,7),now={...base,d,k:old.k||0,x:1},en=[],pair=inv.find(v=>v.l===edit);
    if(m0!==m1)en.push([m0,edit,null,strip(old)],[m1,edit,now,null]);else en.push([m1,edit,now,strip(old)]);
    if(pair)en.push(['inv',pair.id,{...strip(pair),a,d,x:1},strip(pair)]);
    commit(en,pair?'Updated here and in Portfolio':'Updated',1);return endEdit();
  }
  const n=type==='e'?Math.min(60,Math.max(1,Math.floor(+$('times').value||1))):1,en=[];
  for(let i=0;i<n;i++){const m=addM(d.slice(0,7),i),day=Math.min(+d.slice(8),dim(m));en.push([m,'w'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)+i,{...base,n:n>1?base.n+' ('+(i+1)+')':base.n,d:m+'-'+p2(day),k:Date.now()},null])}
  const pl=$('toplw').hidden?'':$('topl').value;
  if(pl)en.push(['inv','w'+en[0][1],{p:pl,t:'d',n:pl==='bond'?base.n:'Monthly',a,d,k:Date.now(),l:en[0][1]},null]);
  commit(en,'Saved '+(base.n||base.c)+' '+B(a)+(n>1?' × '+n+' months':'')+(pl?', also counted as '+PN[pl]+' capital':''),1);
  cur=d.slice(0,7);clearForm();draw();$('amt').focus({preventScroll:true});
};
$('del').onclick=()=>{const x=all.find(a=>a.id===edit);if(x){const v=inv.find(v=>v.l===x.id),ch=[[x.d.slice(0,7),x.id,null,strip(x)]];if(v)ch.push(['inv',v.id,null,strip(v)]);commit(bin(ch),'Deleted '+(x.n||x.c)+(v?' here and in Portfolio':''),1)}endEdit()};
$('cancel').onclick=endEdit;
$('te').onclick=()=>setType('e');$('ti').onclick=()=>setType('i');
$('cat').onchange=()=>{catSet=true;drawTop();};$('bank').onchange=()=>{bankSet=true};
$('times').oninput=()=>{drawTop();hint();};
$('date').onchange=()=>{dateSet=!!$('date').value&&$('date').value!==today();hint();};
$('name').oninput=()=>{const v=$('name').value.trim().toLowerCase();if(!catSet&&!edit&&v){const x=all.find(a=>a.t===type&&a.n.toLowerCase()===v);if(x){setSel($('cat'),x.c,cats());setSel($('bank'),x.b,lists.bank);bankSet=true}}drawTop();};
$('amt').oninput=()=>{};
$('q').oninput=()=>drawList(all.filter(x=>x.d.startsWith(cur)));
for(const b of document.querySelectorAll('[data-m]'))b.onclick=()=>{cur=addM(cur,+b.dataset.m);flt=null;draw();};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)draw()});

/* ---------- investments ---------- */
const PN={dime:'Dime',btc:'BTC',bond:'TH Gov Bond',th:'Thai stocks'},TN={d:'Deposit',w:'Withdraw',s:'Sell',v:'Dividend'},FEE=0.00168;
const num=v=>{v=String(v).replace(/[,\s฿]/g,'').replace('−','-');return v===''?null:+v};
const CAP=['dime','btc','bond'],tn=(p,t)=>p==='bond'?{d:'Buy',w:'Redeemed'}[t]:TN[t],auto=(p,t)=>t==='d'&&(p==='dime'||p==='btc')?'Monthly':'';
const S=n=>(n>0?'+':'')+B(n);
let ip='dime',ity='d',iedit=null,idSet=false,amtSet=false,iflt='',ibSet=false,iback=0;
const capOf=(p,f=()=>1)=>inv.reduce((s,x)=>x.p===p&&f(x)?s+(x.t==='w'?-x.a:x.t==='d'?x.a:0):s,0);
const capAll=f=>CAP.reduce((s,p)=>s+capOf(p,f),0),interest=()=>all.filter(x=>x.t==='i'&&x.c==='Gov Bond');
const press=(b,v)=>b.forEach(x=>x.setAttribute('aria-pressed',x.dataset.v===v));
function drawDash(){
  const ready=settled||inv.length;
  for(const p of['dime','btc']){const c=capOf(p),v=vals[p],k=v&&isFinite(v.v)&&c>0?v.v-c:null,l=inv.find(x=>x.p===p&&x.t==='d');
    $('d-'+p).textContent=ready?B(Math.round(c)):'–';$('ds-'+p).textContent=k!==null?'Worth '+B(v.v)+' ('+S(k)+')':l?'Last deposit '+B(l.a)+' on '+dName(l.d):'\u00a0'}
  const T=capAll();$('d-cap').textContent=ready?B(Math.round(T)):'–';for(const b of document.querySelectorAll('.alloc'))seg(b,CAP.map(p=>['c-'+p+'x',capOf(p)]),'Capital: '+CAP.map(p=>PN[p]+' '+B(capOf(p))).join(', '));
  const bi=interest();$('d-bond').textContent=ready?B(Math.round(capOf('bond'))):'–';$('ds-bond').textContent=bi.length?'Interest received '+B(Math.round(bi.reduce((s,x)=>s+x.a,0))):'\u00a0';
}
for(const x of document.querySelectorAll('.dash a'))x.addEventListener('click',()=>{iflt=x.dataset.v});
function drawInvest(){
  const ready=settled||inv.length,y=today().slice(0,4),T=capAll(),th=inv.filter(x=>x.p==='th'),ps=sum2(th,'s'),pv=sum2(th,'v');
  big('cap',ready?B(T):'–');$('capy').textContent=ready?B(capAll(x=>x.d.startsWith(y))):'–';
  $('thp').textContent=ready?S(ps):'–';$('thd').textContent=ready?B(pv):'–';
  const ca=inv.filter(x=>x.p!=='th'),end=today().slice(0,7);let first=ca.length?ca[ca.length-1].d.slice(0,7):end;if(first<addM(end,-35))first=addM(end,-35);
  const ms=[];for(let m=first;m<=end;m=addM(m,1))ms.push(m);
  const cs=ms.map(m=>capAll(x=>x.d.slice(0,7)<=m)),mx=Math.max(1,...cs),gap=Math.max(1,Math.ceil(ms.length/6));
  $('cum').replaceChildren(...cs.map((v,i)=>el('i',{h:Math.max(0,v/mx*100)+'%',className:i===cs.length-1?'now':'',title:mName(ms[i])+' '+B(v)})));
  $('cumx').replaceChildren(...ms.map((m,i)=>el('span',{},i%gap===0&&i<ms.length-1||ms.length===1?MS[+m.slice(5)-1]+' '+m.slice(2,4):'')));
  $('cumcap').textContent='Total capital at each month end since '+mName(first,1);$('cum').setAttribute('aria-label',$('cumcap').textContent+', now '+B(T));
  {const n=interest(),t=n.reduce((s,x)=>s+x.a,0);$('c-bond').textContent=ready?B(capOf('bond')):'–';$('g-bond').textContent=n.length?'Interest received '+B(t)+', last '+B(n[0].a)+' on '+dName(n[0].d)+' '+n[0].d.slice(0,4):'Interest you log as Gov Bond income is added up here'}
  for(const p of['dime','btc']){const c=capOf(p);
    $('c-'+p).textContent=ready?B(c):'–';const v=vals[p],g=$('g-'+p),last=inv.find(x=>x.p===p&&x.t==='d');
    if(v&&isFinite(v.v)&&c>0){const k=v.v-c;g.replaceChildren('Worth '+B(v.v)+' ',el('span',{className:k<0?'dn':'up'},S(k)+' ('+(k>0?'+':k<0?'−':'')+Math.abs(k/c*100).toFixed(1)+'%)'),' as of '+dName(v.d)+' '+v.d.slice(0,4));if(document.activeElement!==$('v-'+p)&&!$('v-'+p).value)$('v-'+p).placeholder=nf.format(v.v)}
    else g.textContent=last?'Last deposit '+B(last.a)+' on '+dName(last.d)+' '+last.d.slice(0,4):'No entries yet';
  }
  const roll=f=>{const g=new Map();for(const x of th){const k=f(x);const o=g.get(k)||{k,s:0,v:0};o[x.t]+=x.a;g.set(k,o)}return[...g.values()]};
  const cell=v=>el('td',{className:'amt'+(v<0?' neg':'')},v?(v<0?'−':'')+nf.format(Math.abs(r2(v))):'–'),tr=o=>el('tr',{},el('td',{},o.k),cell(o.s),cell(o.v),cell(o.s+o.v)),none=()=>[el('tr',{},el('td',{colSpan:4,className:'mute'},'No entries yet'))];
  const ys=roll(x=>x.d.slice(0,4)).sort((a,b)=>b.k-a.k),ss=roll(x=>x.n.toUpperCase()).sort((a,b)=>a.s+a.v-b.s-b.v);
  $('thy').replaceChildren(...(ys.length?ys.map(tr):none()));$('ths').replaceChildren(...(ss.length?ss.map(tr):none()));
  press($('if').childNodes,iflt);
  const l=inv.filter(x=>!iflt||x.p===iflt),out=[];let yy='';
  for(const x of l){
    if(x.d.slice(0,4)!==yy){yy=x.d.slice(0,4);const q=l.filter(z=>z.d.startsWith(yy)),c=q.reduce((s,z)=>z.t==='d'?s+z.a:z.t==='w'?s-z.a:s,0),g=q.reduce((s,z)=>z.p==='th'?s+z.a:s,0),t=q.some(z=>z.p==='th');
      out.push(el('div',{className:'day',style:'flex-wrap:wrap'},el('span',{},yy),el('span',{className:'amt'},[q.some(z=>z.p!=='th')&&'Added '+B(c),t&&'Thai stocks '+S(g)].filter(Boolean).join(' · '))))}
    const det=x.p==='th'?[TN[x.t],x.q?PL(x.q,'share'):'',x.t==='s'&&x.sp?(x.bp?nf.format(x.bp)+' → ':'at ')+nf.format(x.sp):'']:[PN[x.p],tn(x.p,x.t)];
    out.push(el('button',{type:'button',className:'row p-'+x.p,title:'Edit',on:()=>iStart(x.id)},el('span',{},el('b',{},x.n||PN[x.p]),el('small',{},[dName(x.d),...det].filter(Boolean).join(' · '))),el('span',{className:'amt'+(x.p==='th'?x.a<0?' dn':' up':'')},x.p==='th'?S(x.a):(x.t==='w'?'−':'')+B(x.a))));
  }
  $('ilist').replaceChildren(...(out.length?out:[el('p',{className:'mute'},settled?'No investments yet':'Loading entries')]));
}
const sum2=(l,t)=>l.reduce((s,x)=>x.t===t?s+x.a:s,0);
const partner=()=>ip==='th'?ity==='v'?'inc':null:ity==='d'?'exp':null;
const pastTx=()=>ip==='th'?all.find(x=>x.t==='i'&&x.c==='Stock Dividend'):all.find(x=>x.t==='e'&&x.c==='INVEST'&&(ip==='dime'?/dime/i:ip==='btc'?/btc|bitcoin/i:/bond/i).test(x.n));
function drawIForm(){
  press($('ip').childNodes,ip);
  const ks=ip==='th'?['s','v']:['d','w'];[...$('it').children].forEach((b,i)=>{b.textContent=tn(ip,ks[i]);b.dataset.v=ks[i]});press($('it').childNodes,ity);
  const th=ip==='th',sell=ity==='s',pr=partner(),old=iedit&&inv.find(x=>x.id===iedit);
  $('ibsw').hidden=!sell;$('iqtyw').hidden=!th;$('inamel').textContent=th?'Ticker':ip==='bond'?'Bond name (optional)':'Source';$('iamtl').textContent=sell?'Net profit or loss (THB), minus for a loss':th?'Dividend received (THB)':'Amount (THB)';
  $('ipairw').hidden=!pr||!!iedit;$('ipairl').textContent=pr==='inc'?'Also add as Stock Dividend income':'Also add as INVEST expense';
  opts($('ibank'),lists.bank);if(pr&&!ibSet&&!iedit){const x=pastTx();if(x?.b)setSel($('ibank'),x.b,lists.bank)}
  $('ibankw').hidden=!pr||!!iedit||!$('ipair').checked;
  const h=$('ihint');h.hidden=!(sell&&!iedit)&&!(old?.l&&all.some(x=>x.id===old.l));h.textContent=sell&&!iedit?'Worked out from the prices, less 0.168% commission on both the buy and the sell. You can change it.':'Linked to a monthly entry. Editing or deleting this one changes both.';
  $('iamt').inputMode=sell?'text':'decimal';
  $('idel').hidden=$('icancel').hidden=!iedit;$('ititle').textContent=iedit?'Edit investment':'Add investment';
  $('isave').disabled=!col;$('isave').textContent=!col?'Connecting':iedit?'Save changes':'Save';
  if(!idSet&&!iedit&&$('idate').value!==today())$('idate').value=today();
  const ns=[...new Set(inv.filter(x=>(x.p==='th')===th&&x.n).map(x=>x.n))].slice(0,80),sig=ns.join('|');if($('inames').dataset.sig!==sig){$('inames').dataset.sig=sig;$('inames').replaceChildren(...ns.map(v=>el('option',{value:v})))}
}
function calc(){if(ity!=='s'||amtSet)return;const q=num($('iqty').value),b=num($('ibuy').value),s=num($('isell').value);if(q>0&&b>0&&s>0)$('iamt').value=r2((s-b)*q-(s+b)*q*FEE)}
function iClear(){for(const i of['iname','ibuy','isell','iqty','iamt'])$(i).value='';iedit=null;amtSet=false}
function iMode(p,t){const was=ip==='th';ip=p;ity=t;if(was!==(p==='th')){$('iname').value='';if(!iedit)$('iamt').value=''}amtSet=false;ibSet=false;if(!iedit){if($('iname').value==='Monthly')$('iname').value='';if(!$('iname').value)$('iname').value=auto(p,t);$('ipair').checked=p!=='bond'}drawIForm();calc();}
for(const b of $('ip').children)b.onclick=()=>iMode(b.dataset.v,b.dataset.v==='th'?(ip==='th'?ity:'s'):(ip==='th'?'d':ity));
for(const b of $('it').children)b.onclick=()=>iMode(ip,b.dataset.v);
for(const b of $('if').children)b.onclick=()=>{iflt=b.dataset.v;drawInvest()};
for(const i of['iqty','ibuy','isell'])$(i).oninput=()=>{calc();};
$('iamt').oninput=()=>{amtSet=$('iamt').value.trim()!=='';};$('iname').oninput=()=>{};
$('idate').onchange=()=>{idSet=!!$('idate').value&&$('idate').value!==today();};
$('ipair').onchange=()=>{drawIForm();};$('ibank').onchange=()=>{ibSet=true;};
function iStart(id){const x=inv.find(a=>a.id===id);if(!x)return;iback=scrollY;iedit=id;ip=x.p;ity=x.t;drawIForm();$('iname').value=x.n;$('iamt').value=x.a;$('iqty').value=x.q??'';$('ibuy').value=x.bp??'';$('isell').value=x.sp??'';$('idate').value=x.d;idSet=false;amtSet=true;$('iform').scrollIntoView({block:'start'});$('iamt').focus({preventScroll:true});}
function iEnd(){iClear();$('iname').value=auto(ip,ity);drawIForm();scrollTo(0,iback)}
$('iform').onsubmit=e=>{
  e.preventDefault();if(!col)return;
  let a=num($('iamt').value),n=$('iname').value.trim();const sell=ity==='s';
  if(a===null||!isFinite(a)||(!sell&&a<=0)){toast(sell?'Enter the profit or loss as a number':'Enter an amount above 0');$('iamt').focus();return}
  if(ip==='th'){if(!n){toast('Enter a ticker first');$('iname').focus();return}n=n.toUpperCase()}
  a=r2(a);const d=(idSet||iedit)&&$('idate').value||today(),v={p:ip,t:ity,n,a,d};
  if(ip==='th'){const q=num($('iqty').value),bp=num($('ibuy').value),sp=num($('isell').value);if(q>0)v.q=q;if(sell&&bp>0)v.bp=bp;if(sell&&sp>0)v.sp=sp}
  if(iedit){
    const old=inv.find(x=>x.id===iedit);if(!old){toast('This entry was deleted on another device');return iEnd()}
    for(const k of['q','bp','sp'])if(k in old&&!(k in v))v[k]=null;
    const tx=old.l&&all.find(x=>x.id===old.l),ok=tx&&partner()&&(tx.t==='i')===(partner()==='inc');
    const ch=[['inv',iedit,{...v,k:old.k||0,x:1,...(old.l?{l:ok?old.l:null}:{})},strip(old)]];
    if(ok){const m0=tx.d.slice(0,7),m1=d.slice(0,7),nw={...strip(tx),a,d,x:1};if(m0!==m1)ch.push([m0,tx.id,null,strip(tx)],[m1,tx.id,nw,null]);else ch.push([m1,tx.id,nw,strip(tx)])}
    commit(ch,ok?'Updated here and in your monthly entries':'Updated',1);return iEnd();
  }
  const id='w'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),k=Date.now(),pr=$('ipair').checked&&partner(),ch=[];
  if(pr){const t=id+'t',x=pastTx();ch.push([d.slice(0,7),t,{n:ip==='th'?n:(x?.n||PN[ip]),a,t:pr==='inc'?'i':'e',c:pr==='inc'?'Stock Dividend':'INVEST',b:$('ibank').value,d,k},null]);v.l=t}
  ch.unshift(['inv',id,{...v,k},null]);
  commit(ch,'Saved '+(ip==='th'?n:PN[ip])+' '+(sell?S(a):B(a))+(pr?', also added to '+(pr==='inc'?'income':'expenses'):''),1);
  iClear();$('iname').value=auto(ip,ity);drawIForm();
};
$('idel').onclick=()=>{const x=inv.find(a=>a.id===iedit);if(x){const tx=x.l&&all.find(t=>t.id===x.l),ch=[['inv',x.id,null,strip(x)]];if(tx)ch.push([tx.d.slice(0,7),tx.id,null,strip(tx)]);commit(bin(ch),'Deleted'+(tx?' here and in your monthly entries':''),1)}iEnd()};
$('icancel').onclick=iEnd;
for(const f of document.querySelectorAll('.acc form'))f.onsubmit=e=>{e.preventDefault();const p=f.dataset.p,i=$('v-'+p),v=num(i.value);if(!col)return;if(v===null||!(v>=0)){toast('Enter the value as a number');return}i.value='';i.blur();saveSettings({val:{[p]:{v:r2(v),d:today()}}}).catch(e=>{i.value=v;toast(WHYNOT(e))});toast(PN[p]+' value updated')};

/* ---------- pages ---------- */
let toList=false;
function route(){
  const h=['month','add','portfolio','trend','data'].includes(location.hash.slice(1))?location.hash.slice(1):'month';
  for(const p of document.querySelectorAll('.page'))p.hidden=p.id!=='p-'+h;
  for(const a of document.querySelectorAll('.bar a'))a.hash==='#'+h?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
  if(h!=='add')flt=null;draw();scrollTo(0,0);
  if(toList&&h==='add')$('list').parentElement.scrollIntoView({block:'start'});toList=false;
}
addEventListener('hashchange',()=>{if(!busy)say('');route()});

/* ---------- import and backup ---------- */
function say(t){for(const b of document.querySelectorAll('.impbox')){b.hidden=!t;b.textContent=t||''}}
const BAD={'no-tables':'No income, expense or investment tables were found in that file. Export the Finance Tracker page from Notion as Markdown & CSV with subpages included.','not-backup':'That file is not a Finance Tracker backup.'};
async function runImport(files){
  if(busy||!files.length)return;
  if(!col||!settled){toast('Still loading your entries. Try again in a moment');return}
  busy=true;draw();say('Reading your file');
  try{
    const f=await readFiles([...files]);
    if(f.books){const g=Object.entries(f.books).filter(([id,v])=>v?.items).map(([id,v])=>[id,v.items]);const w=[col.write(g)];if(f.books.settings)w.push(col.settings(f.books.settings));await Promise.race([Promise.all(w),wait(20000)]);say('Backup restored.')}
    else{
      const have=new Set();for(const[,it]of docs)for(const id in it)have.add(id);
      const en=f.entries.filter(e=>!have.has(e[1])),n=en.filter(e=>e[0]!=='inv').length,k=en.length-n;
      if(en.length){
        const more={exp:new Set(lists.exp),inc:new Set(lists.inc),bank:new Set(lists.bank)};
        for(const[m,,v]of en)if(m!=='inv'){if(v.c)more[v.t==='i'?'inc':'exp'].add(v.c);if(v.b)more.bank.add(v.b)}
        await Promise.race([Promise.all([patch(group(en)),saveSettings({exp:[...more.exp],inc:[...more.inc],bank:[...more.bank]})]),wait(20000)]);
      }
      const names={tx:'income and expenses',dime:'Dime',btc:'BTC',th:'Thai stocks'},miss=Object.keys(names).filter(x=>!f.found.includes(x));
      say('Import finished. Added '+PL(n,'income or expense entry','income and expense entries')+' and '+PL(k,'investment entry','investment entries')+(f.entries.length-en.length?', '+nf.format(f.entries.length-en.length)+' were already here':'')+(f.skipped?', skipped '+PL(f.skipped,'row')+' with no amount or date':'')+'.'+(miss.length?' Not in this file: '+miss.map(x=>names[x]).join(', ')+'.':''));
    }
  }catch(e){say(BAD[e?.code]||(e?.code?WHYNOT(e):'That file could not be read'+(e?.message?': '+String(e.message).slice(0,140):'')+'.'))}
  busy=false;draw();
}
for(const i of document.querySelectorAll('input[type=file]'))i.onchange=async()=>{await runImport(i.files);i.value=''};
for(const z of document.querySelectorAll('.drop')){
  z.ondragover=e=>{e.preventDefault();z.classList.add('on')};z.ondragleave=()=>z.classList.remove('on');
  z.ondrop=e=>{e.preventDefault();z.classList.remove('on');runImport(e.dataTransfer.files)};
}
function download(name,type,text){const a=el('a',{href:URL.createObjectURL(new Blob([text],{type})),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
const cq=v=>{v=String(v??'');return/[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
const saveCsv=(name,rows)=>download(name+'-'+today()+'.csv','text/csv','\ufeff'+rows.map(r=>r.map(cq).join(',')).join('\r\n'));
$('csv').onclick=()=>saveCsv('finance-tracker',[['Date','Name','Type','Amount','Category','Bank'],...all.map(x=>[x.d,x.n,x.t==='i'?'Income':'Expense',x.a,x.c,x.b])]);
$('icsv').onclick=()=>saveCsv('investments',[['Date','Portfolio','Type','Name','Amount','Shares','Buy','Sell'],...inv.map(x=>[x.d,x.p==='th'?'TH Stocks':PN[x.p],x.p==='bond'?tn(x.p,x.t):{d:'Deposit',w:'Withdraw',s:'SELL',v:'DIVIDEND'}[x.t],x.n,x.a,x.q,x.bp,x.sp])]);
$('json').onclick=()=>{const books={settings:{...lists,val:vals,...(Object.keys(mine).length?{quick:mine}:{})}};for(const[k,v]of docs)books[k==='inv'?'inv':'m-'+k]={items:v};download('finance-tracker-backup-'+today()+'.json','application/json',JSON.stringify({app:'finance-tracker',v:1,books}))};

/* ---------- sign-in and start ---------- */
const demo=new URLSearchParams(location.search).has('demo'),ready=!!firebaseConfig.apiKey;
const show=id=>{for(const s of['boot','login','setup','app'])$(s).hidden=s!==id};
const AUTH={'auth/popup-blocked':'Your browser blocked the Google window. Allow pop-ups for this site, then try again.','auth/unauthorized-domain':'This address is not allowed yet. Add '+location.hostname+' in Firebase under Authentication, Settings, Authorized domains.','auth/operation-not-allowed':'Google sign-in is turned off. Turn it on in Firebase under Authentication, Sign-in method.','auth/configuration-not-found':'Google sign-in is not set up. Turn it on in Firebase under Authentication, Sign-in method.','auth/network-request-failed':'No connection. Check your internet, then try again.','auth/invalid-api-key':'The Firebase config in config.js is not right. Copy it again from Project settings.','auth/api-key-not-valid.-please-pass-a-valid-api-key.':'The Firebase config in config.js is not right. Copy it again from Project settings.'};
let store,stop=null,slow;
function online(s){
  if(s.pending)sync(navigator.onLine?'Saving':'Offline, will sync later','wait');
  else if(!navigator.onLine)sync('Offline','wait');
  else if(!s.fromCache)sync(demo?'Sample data':'Synced','ok');
}
let lastSnap=null;for(const e of['online','offline'])addEventListener(e,()=>lastSnap&&online(lastSnap));
// ?add=Coffee opens the form with that shortcut chosen, for the widget's buttons
let want=new URLSearchParams(location.search).get('add');
function prefill(){
  if(!want)return;const w=want,i=quick('e').findIndex(q=>q[0]===w),d=QUICK.e.find(q=>q[0]===w);want=null;
  history.replaceState(null,'',location.pathname+'#add');route();setType('e');if(i>=0)$('pre').children[i].click();else if(d){$('name').value=d[0];setSel($('cat'),d[1],cats());catSet=true;drawTop()}
}
function enter(u){
  $('uname').textContent=u.name;$('umail').textContent=u.email;show('app');
  sync('Connecting');clearTimeout(slow);slow=setTimeout(()=>{if(!settled)sync('Cannot reach your data, still trying','bad')},10000);
  col=store;$('iname').value='Monthly';route();
  stop=store.open(s=>{
    lastSnap=s;const was=settled;if(!s.fromCache||s.docs.length)settled=true;
    if(settled)clearTimeout(slow);online(s);
    if(s.changed||settled!==was)ingest(s);
    publish(s);if(settled)prefill();
  },e=>{clearTimeout(slow);col=null;drawForm();drawIForm();sync(e?.code==='permission-denied'?'No access. Check the database rules':'Disconnected. Reload the page','bad')});
}
$('google').onclick=async()=>{
  const b=$('google'),m=$('lerr');b.disabled=true;m.textContent='';
  try{await store.login()}catch(e){if(!/popup-closed|cancelled-popup/.test(e?.code||''))m.textContent=AUTH[e?.code]||'Google sign-in did not work ('+(e?.code||'unknown')+'). Try again.'}
  b.disabled=false;
};
$('out').onclick=async()=>{
  if(demo){location.href='./';return}
  try{await store.logout();location.replace('./')}catch(e){toast(e?.code==='pending'?'Some entries have not synced yet. Go online first, then sign out':'Could not sign out, try again')}
};
if(!demo&&!ready)show('setup');
else{
  store=demo?memoryStore(new URLSearchParams(location.search).get('demo')==='empty'?{}:sampleBooks()):firebaseStore(firebaseConfig);
  store.onUser(u=>u?enter(u):show('login'));
}
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
