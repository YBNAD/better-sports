const API='https://site.api.espn.com/apis/site/v2/sports/';
// key: [path, name, extra, kind]
const LG={nfl:['football/nfl','NFL'],cfb:['football/college-football','College football','&groups=80&limit=200'],nba:['basketball/nba','NBA'],cbb:['basketball/mens-college-basketball','College basketball','&groups=50&limit=400'],ufc:['mma/ufc','UFC','','card'],
mlb:['baseball/mlb','MLB'],nhl:['hockey/nhl','NHL'],wnba:['basketball/wnba','WNBA'],wcbb:['basketball/womens-college-basketball',"Women's college basketball",'&groups=50&limit=400'],
epl:['soccer/eng.1','Premier League'],mls:['soccer/usa.1','MLS'],ucl:['soccer/uefa.champions','Champions League'],liga:['soccer/esp.1','La Liga'],mex:['soccer/mex.1','Liga MX'],wc:['soccer/fifa.world','World Cup'],
pga:['golf/pga','Golf','','board'],f1:['racing/f1','Formula 1','','race'],nascar:['racing/nascar-premier','NASCAR','','race'],atp:['tennis/atp',"Men's tennis",'','tennis'],wta:['tennis/wta',"Women's tennis",'','tennis'],cws:['baseball/college-baseball','College baseball','&limit=200']};
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=(k,d)=>{try{return JSON.parse(localStorage[k])??d}catch{return d}},put=(k,v)=>{try{localStorage[k]=JSON.stringify(v)}catch{}};
let fav=get('teams',null)||[{lg:'nba',id:'13',n:'Los Angeles Lakers',c:'552583'},{lg:'cfb',id:'57',n:'Florida Gators',c:'0021a5'},{lg:'cbb',id:'57',n:'Florida Gators',c:'0021a5'},{lg:'nfl',id:'10',n:'Tennessee Titans',c:'4b92db'},{lg:'ufc',id:'',n:'UFC',c:'d20a0a'}];
const isFav=(lg,id)=>fav.some(f=>f.lg==lg&&f.id==id);
const now=()=>new Date(Date.now()+(window.SHIFT||0));
// Late West Coast games still count as tonight until 4 in the morning.
const today=()=>{const d=now();if(d.getHours()<4)d.setDate(d.getDate()-1);d.setHours(12,0,0,0);return d};
const ymd=d=>`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`,iso=d=>ymd(d).replace(/(....)(..)(..)/,'$1-$2-$3');
let day=today(),follow=true,only='',open=new Set(),data={},nextG={},busy={},due={},okAt=0,fails=0;
const grab=async u=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(/^http/.test(u)?u:API+u,{signal:c.signal,cache:'no-store'});if(!r.ok)throw Error(r.status);return await r.json()}finally{clearTimeout(t)}};
const time=(d,ok=true)=>ok===false?'Time TBD':new Date(d).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
const hex=c=>/^[0-9a-f]{6}$/i.test(c||'')?'#'+c:'#666';

/* ---- turn the feed into one simple shape ---- */
const tv=c=>[...new Set((c.broadcasts||[]).flatMap(b=>b.names||(b.media?[b.media.shortName]:[])).concat(c.broadcast||[]))].filter(Boolean).sort((a,b)=>/league pass/i.test(a)-/league pass/i.test(b))[0]||'';
function status(c,ev){const s=c.status||ev?.status||{},t=s.type||{},st=t.state||'pre',when=c.date||ev?.date;let d=t.shortDetail||t.description||'';
 if(st=='pre')d=/postpon|cancel|delay|tbd/i.test(t.description||'')&&!/scheduled/i.test(t.description)?t.description:time(when,c.timeValid??ev?.timeValid);
 return{state:/postpon|cancel/i.test(t.description||'')?'post':st,text:d,when,period:s.period||0,clock:s.clock??0,off:/postpon|cancel/i.test(t.description||'')}}
function side(x){const t=x.team||x.athlete||{},rk=x.curatedRank?.current;return{id:String(x.team?.id||x.id||''),n:x.team?(t.shortDisplayName||t.displayName||t.name||t.location||'TBD'):(t.displayName||t.fullName||'TBD'),full:t.displayName||'',ab:t.abbreviation||'',c:hex(t.color),rk:rk>0&&rk<26?rk:'',rec:(x.records||x.record||[]).find?.(r=>r.type=='total'||r.name=='overall')?.summary||x.records?.[0]?.summary||'',s:typeof x.score=='object'?x.score?.displayValue??'':x.score??'',win:x.winner===true,ls:(x.linescores||[]).map(l=>l.displayValue??l.value)}}
function vs(lg,ev,c){const st=status(c,ev),cs=[...(c.competitors||[])];if(cs.length!=2)return null;
 if(cs[0].homeAway)cs.sort((a,b)=>(a.homeAway=='home')-(b.homeAway=='home'));else cs.sort((a,b)=>(a.order||0)-(b.order||0));
 const[a,b]=cs.map(side),g={k:'vs',lg,id:String(ev.id),...st,a,b,tv:tv(c),note:c.notes?.[0]?.headline||'',where:c.venue?.fullName||'',sit:c.situation||null};
 const d=Math.abs(a.s-b.s),fb=LG[lg][0].startsWith('football'),bb=LG[lg][0].startsWith('basketball'),lastP=lg=='cbb'?2:4;
 g.close=st.state=='in'&&g.period>=lastP&&(fb?d<=8:bb?d<=6&&(g.period>lastP||g.clock<=300):false);return g}
function norm(lg,j){const kind=LG[lg][3],out=[];for(const ev of j.events||[]){try{
 if(kind=='card'){const f=(ev.competitions||[]).map(c=>{const g=vs(lg,ev,c);if(g)g.note=c.type?.abbreviation||c.type?.text||'';return g}).filter(Boolean).reverse();if(!f.length)continue;
  const live=f.find(x=>x.state=='in'),done=f.every(x=>x.state=='post');out.push({k:'card',lg,id:String(ev.id),name:ev.name,f,state:live||(!done&&f.some(x=>x.state=='post'))?'in':done?'post':'pre',when:f.map(x=>x.when).sort()[0],main:f[0],up:live||null,tv:f[0].tv,text:''})}
 else if(kind=='tennis'){const m=(ev.groupings||[]).flatMap(q=>(q.competitions||[]).map(c=>{const g=vs(lg,ev,c);if(g){g.note=[q.grouping?.displayName,c.round?.displayName].filter(Boolean).join(', ');g.a.s=g.a.ls.join(' ');g.b.s=g.b.ls.join(' ')}return g})).filter(g=>g&&ymd(new Date(g.when))==ymd(day));if(!m.length)continue;
  m.sort((a,b)=>'in pre post'.indexOf(a.state)-'in pre post'.indexOf(b.state));out.push({k:'card',lg,id:String(ev.id),name:ev.name,f:m,state:m.some(x=>x.state=='in')?'in':m.every(x=>x.state=='post')?'post':'pre',when:m.map(x=>x.when).sort()[0],main:m[0],up:null,tv:'',text:'',tennis:true})}
 else if(kind){const cs=ev.competitions||[],c=cs.find(c=>c.status?.type?.state=='in')||cs.find(c=>ymd(new Date(c.date))==ymd(day))||[...cs].reverse().find(c=>c.status?.type?.state=='post')||cs[0];if(!c)continue;const st=status(c,ev);
  const rows=[...(c.competitors||[])].sort((a,b)=>(a.order||999)-(b.order||999)).map((x,i)=>{const s=side(x);return{pos:x.status?.position?.displayName||i+1,n:s.n,s:kind=='board'?s.s:x.vehicle?.manufacturer||'',thru:x.status?.thru?`Thru ${x.status.thru}`:''}});
  out.push({k:'board',lg,id:String(ev.id),name:ev.shortName||ev.name,full:ev.name,sub:c.type?.text||c.type?.abbreviation||'',rows,...st,tv:tv(c)})}
 else{const c=ev.competitions?.[0],g=c&&vs(lg,ev,c);if(g)out.push(g)}}catch(e){console.log('skipped',lg,ev?.id,e.message)}}return out}

/* ---- loading ---- */
async function load(lg){if(busy[lg])return;busy[lg]=1;const at=ymd(day);try{const j=await grab(`${LG[lg][0]}/scoreboard?dates=${at}${LG[lg][2]||''}`);if(at!=ymd(day))return;
 data[lg]=norm(lg,j);
 okAt=Date.now();fails=0;const L=data[lg];for(const f of fav)if(f.lg==lg&&f.id&&!f.c){const s=L.flatMap(g=>[g.a,g.b]).find(x=>x?.id==f.id);if(s){f.c=s.c.slice(1);put('teams',fav)}}const soon=L.some(g=>g.state=='pre'&&new Date(g.when)-now()<6e5);
 due[lg]=Date.now()+(L.some(g=>g.state=='in')?12e3:soon?3e4:L.length?12e4:9e5)}
 catch{if(at==ymd(day)){fails++;due[lg]=Date.now()+15e3;data[lg]??=null}}finally{delete busy[lg];if(at!=ymd(day))due[lg]=0;paint()}}
function tick(){if(document.hidden)return;if(follow&&ymd(today())!=ymd(day))setDay(today());const n=Date.now();for(const k in LG)if(!busy[k]&&n>=(due[k]||0))load(k);const g=route();if(g[0]=='g'&&n>=(due.sum||0))detail(g[1],g[2])}
function card(lg,j){const n=(j.leagues?.[0]?.calendar||[]).filter(c=>c.label&&new Date(c.endDate)>now()).sort((a,b)=>a.startDate<b.startDate?-1:1)[0];nextG[lg+':']=n?{name:n.label,when:n.startDate}:{}}
async function nexts(){for(const f of fav){const k=f.lg+':'+f.id;if(nextG[k])continue;nextG[k]={};if(!f.id){grab(LG[f.lg][0]+'/scoreboard').then(j=>{card(f.lg,j);paint()}).catch(()=>{delete nextG[k]});continue}grab(`${LG[f.lg][0]}/teams/${f.id}/schedule`).then(j=>{const ev=(j.events||[]).find(e=>e.competitions?.[0]?.status?.type?.state=='pre'&&new Date(e.date)>now()),c=ev?.competitions?.[0],g=c&&vs(f.lg,ev,c);nextG[k]={g,rec:j.team?.recordSummary||''};paint()}).catch(()=>{delete nextG[k]})}}
const setDay=d=>{day=d;follow=ymd(d)==ymd(today());data={};due={};open.clear();only='';paint();tick()};

/* ---- scores screen ---- */
const dot=s=>`<i style="background:${s.c}"></i>`,team=(s,g)=>`<div class="t ${g.state=='post'&&!g.off?s.win?'w':'l':''}">${dot(s)}<span>${s.rk?`<small>${s.rk}</small> `:''}${esc(s.n)}</span>${g.state=='pre'&&s.rec?`<small>${esc(s.rec)}</small>`:''}</div>`;
const href=g=>`#g/${g.lg}/${g.id}`;
const poss=g=>g.sit?.possession?String(g.sit.possession):'';
function row(g,lab){const L=lab?`<br>${esc(LG[g.lg][1])}`:'',on=g.state=='in'?'on':'';
 if(g.k=='card'){const m=g.up||g.main;return`<button class="g ${on}" data-go="${href(g)}"><div><div class="m">${esc(g.name)}</div>${team(m.a,m)}${team(m.b,m)}</div><div class="s">${g.tennis?`<div>${esc(m.a.s)}</div><div>${esc(m.b.s)}</div>`:''}</div><div class="x"><b>${m.state=='in'?esc(m.text):g.state=='in'?'Live':g.state=='post'?'Final':time(g.when)}</b>${g.f.length} ${g.tennis?'match':'fight'}${g.f.length==1?'':g.tennis?'es':'s'}${g.tv?`<br>${esc(g.tv)}`:''}</div></button>`}
 if(g.k=='board')return`<button class="g ${on}" data-go="${href(g)}"><div><div class="m">${esc(g.name)}${g.sub?`, ${esc(g.sub)}`:''}</div>${g.rows.slice(0,3).map(r=>`<div class="t"><small>${esc(r.pos)}</small><span>${esc(r.n)}</span></div>`).join('')||''}</div><div class="s"><div style="height:20px"></div>${LG[g.lg][3]=='board'?g.rows.slice(0,3).map(r=>`<div>${esc(r.s)}</div>`).join(''):''}</div><div class="x"><b>${esc(g.text)}</b>${esc(g.tv)}${L}</div></button>`;
 const sc=g.state!='pre'&&!g.off;return`<button class="g ${on}" data-go="${href(g)}"><div>${team(g.a,g)}${team(g.b,g)}</div><div class="s">${sc?`<div class="${g.state=='post'&&!g.a.win?'l':''}">${esc(g.a.s)}</div><div class="${g.state=='post'&&!g.b.win?'l':''}">${esc(g.b.s)}</div>`:''}</div><div class="x"><b>${esc(g.text)}</b>${g.close?'<span class="tag">Close</span>':g.state=='post'?'':esc(g.tv)}${L}</div></button>`}
const mine=g=>g.k=='vs'?isFav(g.lg,g.a.id)||isFav(g.lg,g.b.id):isFav(g.lg,'');
function block(title,list,cls){if(!list.length)return'';let h=`<h2 class="${cls||''}">${title}</h2>`;const by={};list.forEach(g=>(by[g.lg]??=[]).push(g));const ks=Object.keys(LG).filter(k=>by[k]);
 for(const k of ks){const L=by[k].sort((a,b)=>(b.close||0)-(a.close||0)||((b.a?.rk||b.b?.rk)?1:0)-((a.a?.rk||a.b?.rk)?1:0)||(a.when<b.when?-1:a.when>b.when?1:0)),id=title+k,cap=only||open.has(id)||L.length<8?1e9:6;
  h+=(only?'':`<h3>${LG[k][1]}</h3>`)+L.slice(0,cap).map(g=>row(g)).join('')+(L.length>cap?`<button class="more" data-more="${esc(id)}">Show ${L.length-cap} more</button>`:'')}return h}
function nextRow(f){const x=nextG[f.lg+':'+f.id]||{};if(!f.id)return x.name?`<div class="g"><div><div class="t">${dot({c:hex(f.c)})}<span>${esc(x.name)}</span></div></div><div></div><div class="x"><b>${dayName(x.when)}</b>${time(x.when)}</div></div>`:'';
 const g=x.g;if(!g||g.state!='pre'||new Date(g.when)<now())return'';const me=g.a.id==f.id,o=me?g.b:g.a;return`<div class="g"><div><div class="t">${dot({c:hex(f.c)})}<span>${esc(me?g.a.n:g.b.n)}</span><small>${esc(x.rec)}</small></div><div class="m" style="padding-left:14px">${me?'at':'vs'} ${esc(o.n)}, ${esc(LG[f.lg][1])}</div></div><div></div><div class="x"><b>${dayName(g.when)}</b>${esc(g.text)}${g.tv?`<br>${esc(g.tv)}`:''}</div></div>`}
function dayName(w){const d=new Date(w),a=new Date(d);a.setHours(12,0,0,0);const n=Math.round((a-today())/864e5);return n==0?'Today':n==1?'Tomorrow':n==-1?'Yesterday':d.toLocaleDateString('en-US',n>1&&n<7?{weekday:'long'}:{month:'short',day:'numeric'})}
function scores(){const all=Object.values(data).filter(Boolean).flat(),has=Object.keys(LG).filter(k=>data[k]?.length);if(only&&!has.includes(only))only='';
 set('head',`<div class="day"><button class="ar" data-day="-1" aria-label="Previous day">‹</button><label>${dayName(day)}${Math.abs(day-today())<15e7?`<span class="m"> ${day.toLocaleDateString('en-US',{month:'short',day:'numeric'})}</span>`:''}<input type="date" id="pick" aria-label="Pick a day" value="${iso(day)}"></label><button class="ar" data-day="1" aria-label="Next day">›</button></div>${has.length>1?`<div class="chips" role="group" aria-label="Sport"><button data-only="" aria-pressed="${!only}">All</button>${has.map(k=>`<button data-only="${k}" aria-pressed="${only==k}">${LG[k][1]}</button>`).join('')}</div>`:''}`);
 const L=only?all.filter(g=>g.lg==only):all,my=only?[]:L.filter(mine),rest=only?L:L.filter(g=>!mine(g)),st=s=>rest.filter(g=>g.state==s);
 const shown=new Set(my.flatMap(g=>g.k=='vs'?[g.lg+':'+g.a.id,g.lg+':'+g.b.id]:[g.lg+':']));const nx=only||!follow?'':fav.filter(f=>!shown.has(f.lg+':'+f.id)).sort((a,b)=>String(nw(a)).localeCompare(nw(b))).map(nextRow).join('');
 my.sort((a,b)=>'in pre post'.indexOf(a.state)-'in pre post'.indexOf(b.state));
 const waiting=Object.keys(LG).some(k=>!(k in data));
 let h=(my.length?`<h2>Your teams</h2>${my.map(g=>row(g,1)).join('')}`:'')+block('Live now',st('in'),'lv')+(nx?`<h2>Next for your teams</h2>${nx}`:'')+block('Coming up',st('pre'))+block('Finished',st('post'));
 if(!L.length)h+=`<p class="empty" role="status">${fails>3&&!okAt?'Can\'t reach the scores. Trying again.':waiting?'Loading scores...':'No games this day.'}</p>`;else if(fails>5&&Date.now()-okAt>6e4)h=`<p class="empty" style="padding:14px 0 0" role="status">Lost connection. Trying again.</p>`+h;set('main',h)}
const nw=f=>nextG[f.lg+':'+f.id]?.g?.when||nextG[f.lg+':'+f.id]?.when||'9';

/* ---- one game ---- */
let sum={};
async function detail(lg,id){due.sum=Date.now()+12e3;const g=find(lg,id);if(!LG[lg]||LG[lg][3]||(g&&g.state=='pre'&&sum.id==id))return;try{const j=await grab(`${LG[lg][0]}/summary?event=${encodeURIComponent(id)}`);const r=route();if(r[2]==id){sum={id,j};paint()}}catch{}}
const find=(lg,id)=>data[lg]?.find(g=>g.id==id);
function field(g){const s=g.sit;if(!s||g.state!='in')return'';const sp=/(?:at |^)(?:(\S+) )?(\d{1,2})$/.exec(s.possessionText||s.downDistanceText||'');if(!sp||sp[1]&&sp[1]!=g.a.ab&&sp[1]!=g.b.ab)return'';const y=sp[1]==g.b.ab?+sp[2]:100-sp[2],x=30+y*3.4,rev=poss(g)==g.a.id;
 return`<svg viewBox="0 0 400 96" style="width:100%;display:block;margin-top:16px;border-radius:10px" role="img" aria-label="${esc(s.downDistanceText||'Ball position')}"><rect width="400" height="96" fill="#123d20"/><rect width="30" height="96" fill="${g.b.c}"/><rect x="370" width="30" height="96" fill="${g.a.c}"/>${[...Array(9)].map((_,i)=>`<path d="M${64+i*34} 0v96" stroke="#fff5"/><text x="${64+i*34}" y="88" fill="#fffc" font-size="12" font-weight="600" text-anchor="middle">${i<5?(i+1)*10:(9-i)*10}</text>`).join('')}<path d="M${x} 0v96" stroke="#fff" stroke-width="3"/><path d="M${rev?x-8:x+8} 34l${rev?'-16 12 16 12':'16 12 -16 12'}z" fill="#ffd23f"/></svg>`}
function follows(g){return`<div class="fol">${[g.a,g.b].filter(s=>s.id&&s.full).map(s=>btnFol(g.lg,s.id,s.full,s.c.slice(1),`${isFav(g.lg,s.id)?'Following':'Follow'} ${esc(s.n)}`)).join('')}</div>`}
const btnFol=(lg,id,n,c,t)=>`<button class="btn" data-fol="${lg}" data-id="${esc(id)}" data-n="${esc(n)}" data-c="${esc(c)}" aria-pressed="${isFav(lg,id)}">${t}</button>`;
function game(lg,id){const g=find(lg,id);set('head',`<div class="top"><a href="#" aria-label="Back to scores">‹</a><h1>${LG[lg]?.[1]||''}</h1></div>`);
 if(!g)return set('main',`<p class="empty" role="status">${data[lg]===undefined?'Loading...':'That game isn\'t on this day\'s list.'}</p>`);
 if(g.k=='card')return set('main',`<h2 style="font-size:24px">${esc(g.name)}</h2><p class="m">${dayName(g.when)} ${time(g.when)}${g.tv?`, ${esc(g.tv)}`:''}</p>${g.f.map((x,i)=>`<h3>${!g.tennis&&!i?'Main event, ':''}${esc(x.note)}</h3><div class="g ${x.state=='in'?'on':''}"><div>${team(x.a,x)}${team(x.b,x)}</div><div class="s">${g.tennis?`<div>${esc(x.a.s)}</div><div>${esc(x.b.s)}</div>`:x.state=='post'?`<div class="m">${x.a.win?'Won':''}</div><div class="m">${x.b.win?'Won':''}</div>`:''}</div><div class="x"><b>${esc(x.text)}</b></div></div>`).join('')}`);
 if(g.k=='board')return set('main',`<h2 style="font-size:24px">${esc(g.full)}</h2><p class="st ${g.state=='in'?'on':'m'}">${esc([g.sub,g.text,g.tv].filter(Boolean).join(', '))}</p>${g.rows.length?`<table style="margin-top:12px"><tr><th>Place</th><th style="text-align:left">Name</th><th></th></tr>${g.rows.map(r=>`<tr><td style="width:64px">${esc(r.pos)}</td><td style="text-align:left">${esc(r.n)}</td><td>${esc(r.s)} <span class="m">${esc(r.thru)}</span></td></tr>`).join('')}</table>`:'<p class="empty">The field isn\'t set yet.</p>'}`);
 const j=sum.id==id?sum.j:null,pre=g.state=='pre',c=s=>`<div><hr style="background:${s.c}"><div class="n">${s.rk?`<span class="m">${s.rk}</span> `:''}${esc(s.n)}</div><div class="m">${esc(s.rec)||'&nbsp;'}</div>${pre||g.off?'':`<div class="p">${esc(s.s)}</div>`}</div>`;
 let h=`<div class="big">${c(g.a)}${c(g.b)}</div><p class="st ${g.state=='in'?'on':''}">${pre?`${dayName(g.when)}, ${esc(g.text)}`:esc(g.text)}${g.close?' <span class="tag">Close</span>':''}</p><p class="m">${esc([g.tv,g.where,g.note].filter(Boolean).join(', '))}</p>`;
 const last=g.sit?.lastPlay?.text;h+=field(g);if(g.state=='in'&&(last||g.sit?.downDistanceText))h+=`<div class="play">${g.sit.downDistanceText?`<b>${esc(poss(g)==g.a.id?g.a.n:g.b.n)} ball, ${esc(g.sit.downDistanceText)}</b><br>`:''}${esc(last)}</div>`;
 if(!pre&&g.a.ls.length){const n=Math.max(g.a.ls.length,g.b.ls.length),base=/^bas.*mens/.test(LG[lg][0])&&lg=='cbb'?2:LG[lg][0].startsWith('hockey')?3:LG[lg][0].startsWith('baseball')?99:LG[lg][0].startsWith('soccer')?2:4;h+=`<div class="sc" tabindex="0" style="margin-top:18px"><table><tr><th></th>${[...Array(n)].map((_,i)=>`<th>${i<base?i+1:'OT'+(i-base?i-base+1:'')}</th>`).join('')}<th>Total</th></tr>${[g.a,g.b].map(s=>`<tr><td>${esc(s.ab||s.n)}</td>${[...Array(n)].map((_,i)=>`<td>${esc(s.ls[i]??'')}</td>`).join('')}<td><b>${esc(s.s)}</b></td></tr>`).join('')}</table></div>`}
 if(j){const id2=x=>String(x.team?.id||''),lead=(j.leaders||[]).slice().sort((a)=>id2(a)==g.a.id?-1:1),top=lead.map(t=>(t.leaders||[]).slice(0,3).map(l=>({w:l.displayName,p:l.leaders?.[0]})).filter(l=>l.p?.athlete));
  if(top.some(t=>t.length))h+=`<h2>Top players</h2>${top.map((t,i)=>t.length?`<h3>${esc(i?g.b.n:g.a.n)}</h3>${t.map(l=>`<div class="r"><span>${esc(l.p.athlete.displayName)}<span class="m">${esc(l.w)}</span></span><b style="text-align:right">${esc(l.p.displayValue)}</b></div>`).join('')}`:'').join('')}`;
  const sp=(j.scoringPlays||[]).slice().reverse();if(sp.length)h+=`<h2>Scoring</h2>${sp.map(p=>`<div class="r"><span>${esc(p.text)}<span class="m">${esc(p.team?.abbreviation||'')} ${p.period?.number?`${LG[lg][0].startsWith('football')?'Q':''}${p.period.number}`:''} ${esc(p.clock?.displayValue||'')}</span></span><b>${esc(p.awayScore)}-${esc(p.homeScore)}</b></div>`).join('')}`;
  else{const pl=(j.plays||[]).slice(-6).reverse().filter(p=>p.text);if(pl.length&&g.state=='in')h+=`<h2>Last plays</h2>${pl.map(p=>`<div class="r"><span>${esc(p.text)}</span><span class="m">${esc(p.clock?.displayValue||'')}</span></div>`).join('')}`}
  const bt=j.boxscore?.teams||[],A=bt.find(t=>id2(t)==g.a.id),B=bt.find(t=>id2(t)==g.b.id);if(!pre&&A?.statistics?.length&&B){const rows=A.statistics.map(s=>[s,B.statistics.find(z=>z.name==s.name)]).filter(([s,z])=>z&&(s.displayValue??'')!=='').slice(0,12);if(rows.length)h+=`<h2>Team stats</h2><table class="cmp"><tr><th>${esc(g.a.ab)}</th><th></th><th>${esc(g.b.ab)}</th></tr>${rows.map(([s,z])=>`<tr><td>${esc(s.displayValue)}</td><td>${esc(s.label||s.name)}</td><td>${esc(z.displayValue)}</td></tr>`).join('')}</table>`}}
 set('main',h+follows(g))}

/* ---- my teams ---- */
let list=null,q='';const POOL=['nfl','cfb','nba','cbb','mlb','nhl','wnba','wcbb','epl','mls','liga','mex'];
let left=0;
const walk=(n,a=[])=>{(n?.standings?.entries||[]).forEach(e=>e.team&&a.push(e.team));(n?.children||[]).forEach(c=>walk(c,a));return a};
function teams(){if(!list){const c=get('list',null);if(c&&Date.now()-c.at<6048e5)list=c.t;else{list=[];left=POOL.length;let bad=0;POOL.forEach(k=>grab(`https://site.api.espn.com/apis/v2/sports/${LG[k][0]}/standings`).then(j=>{const seen=new Set();walk(j).forEach(t=>{if(!seen.has(t.id)){seen.add(t.id);list.push({lg:k,id:String(t.id),n:t.displayName,c:'',ab:t.abbreviation||''})}})}).catch(()=>{bad++}).finally(()=>{left--;if(!left&&!bad)put('list',{at:Date.now(),t:list});if(!left&&bad==POOL.length)list=null;if(route()[0]=='teams')found()}))}}
 set('head',`<div class="day"><h1>My teams</h1></div>`);if(!$('q'))$('main').innerHTML=`<input id="q" type="search" placeholder="Find a team" aria-label="Find a team" autocomplete="off" value="${esc(q)}"><div id="found"></div>`,last.main='';found()}
function found(){const el=$('found');if(!el)return;const line=t=>`<div class="r"><span class="t" style="height:auto">${dot({c:hex(t.c)})}<span style="white-space:normal">${esc(t.n)}<span class="m">${t.id?esc(LG[t.lg][1]):'Every fight card'}</span></span></span>${btnFol(t.lg,t.id,t.n,t.c,isFav(t.lg,t.id)?'Following':'Follow')}</div>`;
 const w=q.toLowerCase().split(/\s+/).filter(Boolean);if(!w.length){el.innerHTML=fav.length?fav.map(line).join(''):'<p class="empty">Search for a team to follow it.</p>';return}
 const r=[...(list||[]),{lg:'ufc',id:'',n:'UFC',c:'d20a0a',ab:'MMA'}].filter(t=>w.every(x=>`${t.n} ${t.ab} ${LG[t.lg][1]}`.toLowerCase().includes(x))).sort((a,b)=>Object.keys(LG).indexOf(a.lg)-Object.keys(LG).indexOf(b.lg)).slice(0,40);el.innerHTML=r.map(line).join('')||`<p class="empty">${left?'Looking...':list?'No team by that name.':'Can\'t reach the team list. Check your connection.'}</p>`}

/* ---- wiring ---- */
const last={};function set(id,h){if(last[id]==h)return;last[id]=h;const el=$(id),a=document.activeElement,i=el.contains(a)?[...el.querySelectorAll('button,a,input')].indexOf(a):-1,ch=el.querySelector('.chips')?.scrollLeft;if(a?.id=='pick'&&id=='head'){last[id]='';return}el.innerHTML=h;if(i>=0)el.querySelectorAll('button,a,input')[i]?.focus({preventScroll:true});if(ch&&el.querySelector('.chips'))el.querySelector('.chips').scrollLeft=ch}
const route=()=>location.hash.slice(1).split('/');let ySave=0,was='';
function paint(){const r=route();document.querySelectorAll('nav a').forEach((a,i)=>(r[0]=='teams')==!!i?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));r[0]=='g'&&LG[r[1]]?game(r[1],r[2]):r[0]=='teams'?teams():scores()}
addEventListener('hashchange',()=>{const r=route();if(was=='')ySave=lastY;was=r[0];if(r[0]=='g'){sum={};due.sum=0}paint();scrollTo(0,r[0]==''?ySave:0);tick()});let lastY=0;addEventListener('scroll',()=>{if(route()[0]=='')lastY=scrollY},{passive:true});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.go)location.hash=d.go;else if(d.day){const x=new Date(day);x.setDate(x.getDate()+ +d.day);setDay(x)}else if('only'in d){only=d.only;paint();scrollTo(0,0)}else if(d.more){open.add(d.more);paint()}
 else if(d.fol){fav=isFav(d.fol,d.id)?fav.filter(f=>!(f.lg==d.fol&&f.id==d.id)):[...fav,{lg:d.fol,id:d.id,n:d.n,c:d.c}];put('teams',fav);nexts();paint()}});
document.addEventListener('input',e=>{if(e.target.id=='q'){q=e.target.value;found()}});
document.addEventListener('change',e=>{if(e.target.id=='pick'&&e.target.value){const[y,m,d]=e.target.value.split('-').map(Number);e.target.blur();setDay(new Date(y,m-1,d,12))}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){for(const k in data)if(data[k]?.some(g=>g.state!='post'))due[k]=0;tick()}});
was=route()[0];paint();tick();nexts();setInterval(tick,1000);setInterval(()=>{nextG={};nexts()},18e5);
if('serviceWorker'in navigator&&/\.github\.io$/.test(location.hostname))navigator.serviceWorker.register('sw.js').catch(()=>{});
