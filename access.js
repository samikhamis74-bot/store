import {getApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,setDoc,deleteDoc,onSnapshot,arrayUnion,arrayRemove} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const app=getApp(),db=getFirestore(app),grid=document.getElementById('pGrid');
// كل البرامج تظهر في قايمة الصلاحيات (المالك فقط مفتوح له الكل دايمًا)
const FREE=[];
const DEFAULT_PIN='699699';
let masterPin=DEFAULT_PIN;
const UNLOCK_KEY='portal-pin-unlocked-v1';
const isPinUnlocked=()=>{try{return sessionStorage.getItem(UNLOCK_KEY)==='1'}catch(e){return false}};
const setPinUnlocked=()=>{try{sessionStorage.setItem(UNLOCK_KEY,'1')}catch(e){}};

let me=null,name='',admin=false,open=[],reqs=[],users=[],subs=[];
const css=document.createElement('style');
css.textContent='.locked{opacity:.65}.locked::after{content:"🔒 مقفول بكلمة سر";display:block;font-size:.75rem;margin-top:6px}';
document.head.append(css);
const panel=document.createElement('details');panel.className='adm-panel';panel.hidden=true;grid.after(panel);
const el=(t,x)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;return e};
const nameOf=t=>t.querySelector('.p-nm')?.textContent||'';
const tiles=()=>[...grid.querySelectorAll('.p-tile')];
const locked=t=>!admin&&!isPinUnlocked()&&!FREE.includes(nameOf(t))&&!open.includes(nameOf(t));
const mark=()=>{tiles().forEach(t=>t.classList.toggle('locked',locked(t)));draw()};
new MutationObserver(mark).observe(grid,{childList:true});

grid.addEventListener('click',async e=>{
  const t=e.target.closest('.p-tile');if(!t||!locked(t))return;
  e.preventDefault();e.stopImmediatePropagation();
  const a=nameOf(t);
  const entered=prompt('🔒 برنامج «'+a+'» مقفول.\nاكتب الباسورد الموحّد لفتح كل البرامج (أو اضغط إلغاء لإرسال طلب للمالك):');
  if(entered!==null){
    if(String(entered).trim()===String(masterPin)){
      setPinUnlocked();
      mark();
      alert('✅ تم فتح البرامج بنجاح! اضغط على «'+a+'» الآن.');
    }else{
      alert('❌ الباسورد غير صحيح. تواصل مع المالك سامي خميس.');
    }
    return;
  }
  if(!me||!confirm('تبعت طلب للمالك يفتحلك برنامج «'+a+'»؟'))return;
  try{await setDoc(doc(db,'app_requests',me.uid+'_'+a),{uid:me.uid,name,app:a});alert('الطلب اتبعت للمالك ✓')}
  catch(x){alert('الطلب ما اتبعتش: '+x.code)}
},true);

const btn=(x,fn)=>{const b=el('button',x);b.type='button';b.onclick=()=>fn().catch(e=>alert(e.code));return b};
const grant=(uid,a,on)=>setDoc(doc(db,'app_access',uid),{open:on?arrayUnion(a):arrayRemove(a)},{merge:true});

function draw(){
  panel.hidden=!admin;if(!admin)return;

  // خانة تغيير الباسورد الموحد للبرامج الـ 8 (للمالك فقط)
  const pinBox=el('div');
  pinBox.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:8px 0 12px;padding:8px;border:1px dashed var(--accent,#3fb5a8);border-radius:10px';
  const pinLbl=el('strong','🔑 الباسورد الموحّد لكل البرامج:');
  const pinIn=el('input');
  pinIn.type='text';pinIn.value=masterPin;pinIn.placeholder='مثال: 699699';
  pinIn.style.cssText='width:120px;text-align:center;font-weight:700';
  const pinSave=el('button','حفظ الباسورد');pinSave.type='button';
  pinSave.onclick=async()=>{
    const v=pinIn.value.trim();
    if(!v){alert('اكتب باسورد صالح');return}
    try{
      await setDoc(doc(db,'config','portal'),{masterPin:v},{merge:true});
      masterPin=v;
      alert('✅ تم تغيير الباسورد الموحّد إلى: '+v);
    }catch(e){alert('تعذر الحفظ: '+e.code)}
  };
  pinBox.append(pinLbl,pinIn,pinSave);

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
  panel.replaceChildren(el('summary','🔐 صلاحيات البرامج والباسورد ('+reqs.length+' طلب)'),pinBox,list,sel,countEl,box);
}

onAuthStateChanged(getAuth(app),async u=>{
  subs.forEach(f=>f());subs=[];me=u;admin=false;open=[];reqs=[];users=[];mark();
  if(!u)return;
  const p=(await getDoc(doc(db,'users',u.uid))).data()||{};name=p.name||u.email;admin=p.role==='admin';
  subs.push(onSnapshot(doc(db,'config','portal'),s=>{
    const mp=s.data()?.masterPin;
    masterPin=mp?String(mp):DEFAULT_PIN;
    if(admin)draw();
  },()=>{}));
  const rows=s=>s.docs.map(d=>({...d.data(),id:d.id}));
  if(admin){
    subs.push(onSnapshot(collection(db,'app_requests'),s=>{reqs=rows(s);draw()}));
    subs.push(onSnapshot(collection(db,'users'),s=>{users=rows(s).filter(x=>x.role!=='admin');draw()}));
  }else subs.push(onSnapshot(doc(db,'app_access',u.uid),s=>{open=s.data()?.open||[];mark()}));
  mark();
});
