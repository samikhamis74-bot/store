import {getApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,setDoc,deleteDoc,onSnapshot,arrayUnion,arrayRemove} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const app=getApp(),auth=getAuth(app),db=getFirestore(app),grid=document.getElementById('pGrid');
const FREE=[];
const DEV_KEY='store-bound-device-id-v1';
const getMyDeviceId=()=>{
  try{
    let id=localStorage.getItem(DEV_KEY);
    if(!id){id='d_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10);localStorage.setItem(DEV_KEY,id)}
    return id;
  }catch(e){return 'd_temp'}
};

let me=null,name='',admin=false,open=[],myPin='',deviceBlocked=false,reqs=[],devReqs=[],users=[],subs=[];
const unlockedKey=()=>'portal-user-pin-ok-'+(me?me.uid:'anon');
const isUnlockedForUser=(pin)=>!!(pin&&sessionStorage.getItem(unlockedKey())===String(pin));

const css=document.createElement('style');
css.textContent='.locked{opacity:.65}.locked::after{content:"🔒 مقفول — تواصل مع المالك";display:block;font-size:.75rem;margin-top:6px}#devBlockOv{position:fixed;inset:0;z-index:99999;background:#0f171a;color:#e8f0ef;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center;direction:rtl}';
document.head.append(css);

const panel=document.createElement('details');panel.className='adm-panel';panel.hidden=true;grid.after(panel);
const el=(t,x)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;return e};
const nameOf=t=>t.querySelector('.p-nm')?.textContent||'';
const tiles=()=>[...grid.querySelectorAll('.p-tile')];

function showDeviceBlocked(devId){
  let ov=document.getElementById('devBlockOv');
  if(!ov){ov=el('div');ov.id='devBlockOv';document.body.append(ov)}
  const box=el('div');box.style.cssText='background:#19252a;border:2px solid #c0453d;border-radius:16px;padding:22px;max-width:380px;width:100%';
  const h=el('h2','🚫 هذا الحساب مربوط بتليفون آخر');h.style.marginTop='0';
  const p=el('p','لا يمكن فتح نفس الإيميل والباسورد على جهازين. تم إرسال طلب للمالك للموافقة على تبديل التليفون.');
  p.style.lineHeight='1.7';
  const reqBtn=el('button','📨 إعادة إرسال طلب تبديل التليفون');
  reqBtn.type='button';reqBtn.style.cssText='width:100%;margin:8px 0;background:#3fb5a8;color:#06211e;font-weight:700;padding:10px;border:0;border-radius:10px';
  reqBtn.onclick=async()=>{
    try{
      await setDoc(doc(db,'app_requests',me.uid+'_device'),{uid:me.uid,name,kind:'device',newDeviceId:devId,ts:Date.now()});
      alert('تم إرسال طلب تبديل التليفون للمالك ✓');
    }catch(e){alert('تعذر الإرسال: '+e.code)}
  };
  const outBtn=el('button','تسجيل خروج');
  outBtn.type='button';outBtn.style.cssText='width:100%;background:#c0453d;color:#fff;font-weight:700;padding:10px;border:0;border-radius:10px';
  outBtn.onclick=()=>signOut(auth);
  box.append(h,p,reqBtn,outBtn);
  ov.replaceChildren(box);
}
function hideDeviceBlocked(){const ov=document.getElementById('devBlockOv');if(ov)ov.remove()}

const locked=t=>{
  if(admin)return false;
  if(deviceBlocked)return true;
  const n=nameOf(t);
  if(FREE.includes(n)||open.includes(n))return false;
  if(isUnlockedForUser(myPin))return false;
  return true;
};
const mark=()=>{tiles().forEach(t=>t.classList.toggle('locked',locked(t)));draw()};
new MutationObserver(mark).observe(grid,{childList:true});

grid.addEventListener('click',async e=>{
  const t=e.target.closest('.p-tile');if(!t||!locked(t))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(deviceBlocked){showDeviceBlocked(getMyDeviceId());return}
  const a=nameOf(t);
  if(myPin){
    const entered=prompt('🔒 برنامج «'+a+'» مقفول.\nاكتب الباسورد الخاص بك لفتح برامجك (أو إلغاء لإرسال طلب للمالك):');
    if(entered!==null){
      if(String(entered).trim()===String(myPin)){
        try{sessionStorage.setItem(unlockedKey(),String(myPin))}catch(_){}
        mark();
        alert('✅ تم التحقق من باسوردك الخاص بنجاح! تقدر تفتح برامجك الآن.');
      }else{
        alert('❌ الباسورد غلط! الباسورد ده خاص بيك أنت فقط — ارجع للمالك سامي خميس.');
      }
      return;
    }
  }
  if(!me||!confirm('برنامج «'+a+'» مقفول. تبعت طلب للمالك يفتحهولك أو يحددلك باسورد خاص؟'))return;
  try{await setDoc(doc(db,'app_requests',me.uid+'_'+a),{uid:me.uid,name,app:a,kind:'app'})}
  catch(x){alert('الطلب ما اتبعتش: '+x.code);return}
  alert('الطلب اتبعت للمالك ✓');
},true);

const btn=(x,fn,bg)=>{const b=el('button',x);b.type='button';if(bg)b.style.cssText='background:'+bg+';color:#fff;font-weight:700;padding:4px 10px;border:0;border-radius:6px';b.onclick=()=>fn().catch(e=>alert(e.code));return b};
const grant=(uid,a,on)=>setDoc(doc(db,'app_access',uid),{open:on?arrayUnion(a):arrayRemove(a)},{merge:true});

function draw(){
  panel.hidden=!admin;if(!admin)return;

  // 1) طلبات تبديل التليفون (✓ قبول / ✕ رفض)
  const devBox=el('div');
  if(devReqs.length){
    devBox.append(el('strong','📱 طلبات تبديل التليفون ('+devReqs.length+'):'));
    devReqs.forEach(r=>{
      const d=el('p',(r.name||'موظف')+' بيحاول يفتح من تليفون جديد! ');
      d.style.cssText='margin:6px 0;padding:8px;border:1px solid #f59e0b;border-radius:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
      d.append(
        btn('✓ موافقة (تبديل)',async()=>{
          await setDoc(doc(db,'app_access',r.uid),{boundDeviceId:r.newDeviceId},{merge:true});
          await deleteDoc(doc(db,'app_requests',r.id));
          alert('✅ تم نقل الحساب للتليفون الجديد بنجاح.');
        },'#16a34a'),
        btn('✕ رفض',async()=>{
          await deleteDoc(doc(db,'app_requests',r.id));
          alert('تم رفض التليفون الجديد ✓');
        },'#c0453d')
      );
      devBox.append(d);
    });
  }

  // 2) طلبات فتح البرامج
  const list=el('div');
  reqs.forEach(r=>{
    const d=el('p',r.name+' طالب: '+r.app+' ');
    d.append(
      btn('✓ قبول',async()=>{await grant(r.uid,r.app,true);await deleteDoc(doc(db,'app_requests',r.id))},'#16a34a'),
      ' ',
      btn('✕ رفض',()=>deleteDoc(doc(db,'app_requests',r.id)),'#c0453d')
    );
    list.append(d);
  });

  // 3) اختيار موظف/عميل لضبط الباسورد الخاص به وبرامجه
  const sel=el('select');sel.append(new Option('اختار موظف أو عميل',''));
  users.forEach(u=>sel.append(new Option(u.name+(u.email?' ('+u.email+')':''),u.id)));

  const userPinBox=el('div');
  userPinBox.hidden=true;
  userPinBox.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:10px 0;padding:10px;border:1px dashed var(--accent,#3fb5a8);border-radius:10px';
  const pinLbl=el('strong','🔑 الباسورد الخاص بهذا الحساب فقط:');
  const pinIn=el('input');pinIn.type='text';pinIn.placeholder='اكتب باسورد خاص';
  pinIn.style.cssText='width:140px;text-align:center;font-weight:700';
  const pinSave=el('button','حفظ الباسورد');pinSave.type='button';
  const pinClear=el('button','حذف الباسورد');pinClear.type='button';pinClear.style.cssText='background:#c0453d;color:#fff';
  const devReset=el('button','📱 فك ربط التليفون');devReset.type='button';devReset.style.cssText='background:#f59e0b;color:#111;font-weight:700';

  const countEl=el('div','');countEl.style.cssText='font-weight:700;margin:8px 0 4px;font-size:.9rem;color:var(--accent,#3fb5a8)';
  const box=el('div');

  sel.onchange=async()=>{
    box.textContent='';countEl.textContent='';userPinBox.hidden=true;
    const uid=sel.value;if(!uid)return;
    const data=(await getDoc(doc(db,'app_access',uid))).data()||{};
    const has=data.open||[];
    pinIn.value=data.userPin||'';
    userPinBox.hidden=false;

    pinSave.onclick=async()=>{
      const v=pinIn.value.trim();
      if(!v){alert('اكتب باسورد خاص الأول');return}
      try{await setDoc(doc(db,'app_access',uid),{userPin:v},{merge:true});alert('✅ تم حفظ الباسورد الخاص: '+v)}
      catch(e){alert('تعذر الحفظ: '+e.code)}
    };
    pinClear.onclick=async()=>{
      try{await setDoc(doc(db,'app_access',uid),{userPin:''},{merge:true});pinIn.value='';alert('تم حذف الباسورد ✓')}
      catch(e){alert('تعذر الحذف: '+e.code)}
    };
    devReset.onclick=async()=>{
      try{await setDoc(doc(db,'app_access',uid),{boundDeviceId:''},{merge:true});alert('✅ تم فك ربط التليفون — يقدر يفتح من تليفون جديد الآن.')}
      catch(e){alert('تعذر الفك: '+e.code)}
    };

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

  userPinBox.append(pinLbl,pinIn,pinSave,pinClear,devReset);
  const totalReqs=reqs.length+devReqs.length;
  panel.replaceChildren(el('summary','🔐 صلاحيات البرامج والأجهزة ('+totalReqs+' طلب)'),devBox,list,sel,userPinBox,countEl,box);
}

onAuthStateChanged(auth,async u=>{
  subs.forEach(f=>f());subs=[];me=u;admin=false;open=[];myPin='';deviceBlocked=false;reqs=[];devReqs=[];users=[];hideDeviceBlocked();mark();
  if(!u)return;
  const p=(await getDoc(doc(db,'users',u.uid))).data()||{};
  name=p.name||u.email;
  admin=p.role==='admin';
  const rows=s=>s.docs.map(d=>({...d.data(),id:d.id}));

  if(admin){
    subs.push(onSnapshot(collection(db,'app_requests'),s=>{
      const all=rows(s);
      devReqs=all.filter(x=>x.kind==='device');
      reqs=all.filter(x=>x.kind!=='device');
      draw();
    }));
    subs.push(onSnapshot(collection(db,'users'),s=>{users=rows(s).filter(x=>x.role!=='admin');draw()}));
  }else{
    const myDev=getMyDeviceId();
    subs.push(onSnapshot(doc(db,'app_access',u.uid),async s=>{
      const d=s.data()||{};
      open=d.open||[];
      myPin=d.userPin||'';
      const bound=d.boundDeviceId||'';
      if(!bound){
        // أول تليفون يفتح منه الحساب يتربط بيه أوتوماتيك
        try{await setDoc(doc(db,'app_access',u.uid),{boundDeviceId:myDev},{merge:true})}catch(_){}
        deviceBlocked=false;
        hideDeviceBlocked();
      }else if(bound!==myDev){
        // تليفون مختلف — يتمنع ويتبعت طلب للأونر للموافقة أو الرفض
        deviceBlocked=true;
        showDeviceBlocked(myDev);
        try{await setDoc(doc(db,'app_requests',u.uid+'_device'),{uid:u.uid,name,kind:'device',newDeviceId:myDev,ts:Date.now()})}catch(_){}
      }else{
        deviceBlocked=false;
        hideDeviceBlocked();
      }
      mark();
    }));
  }
  mark();
});
