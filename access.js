import {getApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,setDoc,deleteDoc,onSnapshot,arrayUnion,arrayRemove} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
const app=getApp(),db=getFirestore(app),grid=document.getElementById('pGrid');
// كل البرامج تظهر في قايمة الصلاحيات (المالك فقط مفتوح له الكل دايمًا)
const FREE=[];
let me=null,name='',admin=false,open=[],reqs=[],users=[],subs=[];
const css=document.createElement('style');
css.textContent='.locked{opacity:.6}.locked::after{content:"🔒 المالك هو اللي يفكها";display:block;font-size:.75rem;margin-top:6px}';
document.head.append(css);
const panel=document.createElement('details');panel.className='adm-panel';panel.hidden=true;grid.after(panel);
const el=(t,x)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;return e};
const nameOf=t=>t.querySelector('.p-nm')?.textContent||'';
const tiles=()=>[...grid.querySelectorAll('.p-tile')];
const locked=t=>!admin&&!FREE.includes(nameOf(t))&&!open.includes(nameOf(t));
const mark=()=>{tiles().forEach(t=>t.classList.toggle('locked',locked(t)));draw()};
new MutationObserver(mark).observe(grid,{childList:true});
grid.addEventListener('click',async e=>{
  const t=e.target.closest('.p-tile');if(!t||!locked(t))return;
  e.preventDefault();e.stopImmediatePropagation();
  const a=nameOf(t);
  if(!me||!confirm('البرنامج مقفول. تبعت طلب للمالك يفتحه؟'))return;
  try{await setDoc(doc(db,'app_requests',me.uid+'_'+a),{uid:me.uid,name,app:a});alert('الطلب اتبعت')}
  catch(x){alert('الطلب ما اتبعتش: '+x.code)}
},true);
const btn=(x,fn)=>{const b=el('button',x);b.type='button';b.onclick=()=>fn().catch(e=>alert(e.code));return b};
const grant=(uid,a,on)=>setDoc(doc(db,'app_access',uid),{open:on?arrayUnion(a):arrayRemove(a)},{merge:true});
function draw(){
  panel.hidden=!admin;if(!admin)return;
  const list=el('div');
  reqs.forEach(r=>{const d=el('p',r.name+' طالب: '+r.app+' ');
    d.append(btn('قبول',async()=>{await grant(r.uid,r.app,true);await deleteDoc(doc(db,'app_requests',r.id))}),' ',btn('رفض',()=>deleteDoc(doc(db,'app_requests',r.id))));list.append(d)});
  const sel=el('select');sel.append(new Option('اختار موظف',''));users.forEach(u=>sel.append(new Option(u.name,u.id)));
  const countEl=el('div','');countEl.style.cssText='font-weight:700;margin:8px 0 4px;font-size:.9rem;color:var(--accent,#3fb5a8)';
  const box=el('div');
  sel.onchange=async()=>{
    box.textContent='';countEl.textContent='';
    const uid=sel.value;if(!uid)return;
    const has=(await getDoc(doc(db,'app_access',uid))).data()?.open||[];
    const allNames=tiles().map(nameOf).filter(a=>a&&!FREE.includes(a));
    const updCount=()=>{
      const checked=[...box.querySelectorAll('input[type=checkbox]')].filter(c=>c.checked).length;
      countEl.textContent='مفعّل: '+checked+' من '+allNames.length+' برنامج';
    };
    allNames.forEach(a=>{
      const l=el('label'),c=el('input');c.type='checkbox';c.checked=has.includes(a);
      c.onchange=async()=>{
        try{await grant(uid,a,c.checked);updCount()}
        catch(e){c.checked=!c.checked;alert(e.code)}
      };
      l.style.cssText='display:flex;align-items:center;gap:8px;margin:4px 0;cursor:pointer';
      l.append(c,' '+a);box.append(l);
    });
    updCount();
  };
  panel.replaceChildren(el('summary','🔐 صلاحيات البرامج ('+reqs.length+' طلب)'),list,sel,countEl,box);
}
onAuthStateChanged(getAuth(app),async u=>{
  subs.forEach(f=>f());subs=[];me=u;admin=false;open=[];reqs=[];users=[];mark();
  if(!u)return;
  const p=(await getDoc(doc(db,'users',u.uid))).data()||{};name=p.name||u.email;admin=p.role==='admin';
  const rows=s=>s.docs.map(d=>({...d.data(),id:d.id}));
  if(admin){
    subs.push(onSnapshot(collection(db,'app_requests'),s=>{reqs=rows(s);draw()}));
    subs.push(onSnapshot(collection(db,'users'),s=>{users=rows(s).filter(x=>x.role!=='admin');draw()}));
  }else subs.push(onSnapshot(doc(db,'app_access',u.uid),s=>{open=s.data()?.open||[];mark()}));
  mark();
});
