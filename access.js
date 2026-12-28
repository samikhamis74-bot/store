import {getApp,initializeApp,deleteApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,onAuthStateChanged,signOut,createUserWithEmailAndPassword} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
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

const ROLE_LABELS={
  client:'عميل (شراء وطلب فقط)',
  employee:'موظف (مراجعة ومتابعة)',
  super_manager:'سوبر مانجر (كل البرامج)'
};
const roleLabel=r=>ROLE_LABELS[r]||ROLE_LABELS.client;

let me=null,name='',admin=false,isSuper=false,open=[],myPin='',deviceBlocked=false,reqs=[],devReqs=[],users=[],accessMap={},subs=[];
const unlockedKey=()=>'portal-user-pin-ok-'+(me?me.uid:'anon');
const isUnlockedForUser=(pin)=>!pin||sessionStorage.getItem(unlockedKey())===String(pin);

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

// لا يفتح إلا البرامج المسموح بيها فقط في open — ولو سوبر مانجر يفتحله الكل
const locked=t=>{
  if(admin||isSuper)return false;
  if(deviceBlocked)return true;
  const n=nameOf(t);
  if(FREE.includes(n))return false;
  if(!open.includes(n))return true;
  if(myPin&&!isUnlockedForUser(myPin))return true;
  return false;
};
const mark=()=>{tiles().forEach(t=>t.classList.toggle('locked',locked(t)));draw()};
new MutationObserver(mark).observe(grid,{childList:true});

grid.addEventListener('click',async e=>{
  const t=e.target.closest('.p-tile');if(!t||!locked(t))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(deviceBlocked){showDeviceBlocked(getMyDeviceId());return}
  const a=nameOf(t);
  if(open.includes(a)&&myPin&&!isUnlockedForUser(myPin)){
    const entered=prompt('🔒 اكتب الباسورد الخاص بك لفتح برنامج «'+a+'»:');
    if(entered!==null){
      if(String(entered).trim()===String(myPin)){
        try{sessionStorage.setItem(unlockedKey(),String(myPin))}catch(_){}
        mark();
        alert('✅ تم فتح برامجك المسموح بيها بنجاح!');
      }else{
        alert('❌ الباسورد غلط! ارجع للمالك سامي خميس.');
      }
    }
    return;
  }
  if(!me||!confirm('برنامج «'+a+'» مقفول عليك. تبعت طلب للمالك يفتحهولك؟'))return;
  try{await setDoc(doc(db,'app_requests',me.uid+'_'+a),{uid:me.uid,name,app:a,kind:'app'})}
  catch(x){alert('الطلب ما اتبعتش: '+x.code);return}
  alert('الطلب اتبعت للمالك ✓');
},true);

const btn=(x,fn,bg)=>{const b=el('button',x);b.type='button';if(bg)b.style.cssText='background:'+bg+';color:#fff;font-weight:700;padding:4px 10px;border:0;border-radius:6px';b.onclick=()=>fn().catch(e=>alert(e.code));return b};
const grant=(uid,a,on)=>setDoc(doc(db,'app_access',uid),{open:on?arrayUnion(a):arrayRemove(a)},{merge:true});

async function createPortalUser(uName,uEmail,uPass,uPhone,uType,selectedApps,submitBtn){
  uName=uName.trim();uEmail=uEmail.trim();uPass=uPass.trim();uPhone=uPhone.trim();
  if(!uName||!uEmail||uPass.length<6){
    alert('اكتب الاسم والإيميل والباسورد (6 حروف أو أرقام على الأقل)');
    return false;
  }
  submitBtn.disabled=true;submitBtn.textContent='جاري الإضافة...';
  let secApp=null;
  try{
    secApp=initializeApp(app.options,'creator_'+Date.now());
    const secAuth=getAuth(secApp);
    const cred=await createUserWithEmailAndPassword(secAuth,uEmail,uPass);
    const newUid=cred.user.uid;
    const isSM=uType==='super_manager';
    await setDoc(doc(db,'users',newUid),{
      name:uName,email:uEmail,phone:uPhone,role:'user',accountType:uType,active:true,createdAt:Date.now()
    },{merge:true});
    await setDoc(doc(db,'app_access',newUid),{
      open:isSM?tiles().map(nameOf).filter(Boolean):selectedApps,
      userPin:uPass,
      accountType:uType,
      boundDeviceId:''
    },{merge:true});
    try{await signOut(secAuth)}catch(_){}
    const appsTxt=isSM?'كل البرامج (سوبر مانجر)':(selectedApps.length?selectedApps.join('، '):'ولا برنامج (كله مقفول)');
    alert('✅ تم إضافة الحساب بنجاح!\nالاسم: '+uName+'\nالصفة: '+roleLabel(uType)+'\nالإيميل: '+uEmail+'\nالباسورد: '+uPass+'\nالبرامج: '+appsTxt);
    return true;
  }catch(e){
    const msg=e.code==='auth/email-already-in-use'
      ?'الإيميل ده مستخدم قبل كده! اختاره من القائمة اللي تحت عشان تعدّل برامجه أو صفته.'
      :(e.code==='auth/invalid-email'?'صيغة الإيميل غير صحيحة.':'حصل خطأ: '+(e.message||e.code));
    alert('❌ '+msg);
    return false;
  }finally{
    if(secApp){try{await deleteApp(secApp)}catch(_){}}
    submitBtn.disabled=false;submitBtn.textContent='➕ إضافة الحساب';
  }
}

function draw(){
  panel.hidden=!admin;if(!admin)return;
  const allNames=tiles().map(nameOf).filter(a=>a&&!FREE.includes(a));

  // 0) فورم إضافة عميل أو موظف أو سوبر مانجر جديد + تحديد البرامج
  const addBox=el('div');
  addBox.style.cssText='margin:10px 0;padding:12px;border:1px solid #3fb5a8;border-radius:12px;background:rgba(63,181,168,.07)';
  addBox.append(el('strong','➕ إضافة حساب جديد:'));
  const fGrid=el('div');
  fGrid.style.cssText='display:grid;gap:8px;margin-top:8px';
  const iName=el('input');iName.type='text';iName.placeholder='الاسم';
  const iEmail=el('input');iEmail.type='email';iEmail.placeholder='الإيميل (مثال: omar@gmail.com)';
  const iPass=el('input');iPass.type='text';iPass.placeholder='الباسورد (6 حروف أو أرقام على الأقل)';
  const iPhone=el('input');iPhone.type='tel';iPhone.placeholder='رقم التليفون / واتساب (اختياري)';
  const iRole=el('select');
  iRole.append(
    new Option('👤 عميل (شراء وطلب فقط)','client'),
    new Option('👷 موظف (مراجعة ومتابعة)','employee'),
    new Option('⭐ سوبر مانجر (كل البرامج)','super_manager')
  );
  [iName,iEmail,iPass,iPhone,iRole].forEach(inp=>{inp.style.cssText='width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:#0f171a;color:#fff'});

  const pickLbl=el('strong','✅ اختار البرامج اللي الباسورد ده هيفتحها بس:');
  pickLbl.style.cssText='margin-top:6px;display:block;color:#3fb5a8;font-size:.9rem';
  const pickBox=el('div');
  pickBox.style.cssText='display:grid;grid-template-columns:1fr;gap:4px;padding:8px;border-radius:8px;background:rgba(0,0,0,.22)';
  allNames.forEach(a=>{
    const l=el('label'),c=el('input');c.type='checkbox';c.value=a;
    l.style.cssText='display:flex;align-items:center;gap:8px;margin:2px 0;cursor:pointer;font-size:.92rem';
    l.append(c,' '+a);pickBox.append(l);
  });

  iRole.onchange=()=>{
    const isSM=iRole.value==='super_manager';
    pickBox.querySelectorAll('input[type=checkbox]').forEach(c=>{if(isSM)c.checked=true});
  };

  const addBtn=el('button','➕ إضافة الحساب');
  addBtn.type='button';
  addBtn.style.cssText='width:100%;padding:11px;border:0;border-radius:10px;background:#3fb5a8;color:#06211e;font-weight:800;font-size:.95rem;cursor:pointer';
  addBtn.onclick=async()=>{
    const selectedApps=[...pickBox.querySelectorAll('input[type=checkbox]:checked')].map(c=>c.value);
    const ok=await createPortalUser(iName.value,iEmail.value,iPass.value,iPhone.value,iRole.value,selectedApps,addBtn);
    if(ok){
      iName.value='';iEmail.value='';iPass.value='';iPhone.value='';iRole.value='client';
      pickBox.querySelectorAll('input[type=checkbox]').forEach(c=>{c.checked=false});
    }
  };
  fGrid.append(iName,iEmail,iPass,iPhone,iRole,pickLbl,pickBox,addBtn);
  addBox.append(fGrid);

  // 1) طلبات تبديل التليفون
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

  // 3) اختيار حساب موجود لتعديل صفته أو برامجه أو باسورده
  const sel=el('select');sel.append(new Option('اختار حساب لتعديل صلاحياته أو صفته',''));
  users.forEach(u=>{
    const a=accessMap[u.id]||{};
    const pin=a.userPin||'';
    const rType=a.accountType||u.accountType||'client';
    const label=u.name+' ['+roleLabel(rType).split(' ')[0]+']'+(u.email?' ('+u.email+')':'')+(pin?' — 🔑 '+pin:'');
    sel.append(new Option(label,u.id));
  });

  const userPinBox=el('div');
  userPinBox.hidden=true;
  userPinBox.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:10px 0;padding:10px;border:1px dashed var(--accent,#3fb5a8);border-radius:10px';
  const roleEditSel=el('select');
  roleEditSel.append(
    new Option('👤 عميل (شراء وطلب فقط)','client'),
    new Option('👷 موظف (مراجعة ومتابعة)','employee'),
    new Option('⭐ سوبر مانجر (كل البرامج)','super_manager')
  );
  roleEditSel.style.cssText='width:100%;padding:8px;border-radius:8px;background:#0f171a;color:#fff;border:1px solid rgba(255,255,255,.2)';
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
    const uObj=users.find(x=>x.id===uid)||{};
    const data=(await getDoc(doc(db,'app_access',uid))).data()||{};
    const has=data.open||[];
    pinIn.value=data.userPin||'';
    roleEditSel.value=data.accountType||uObj.accountType||'client';
    userPinBox.hidden=false;

    roleEditSel.onchange=async()=>{
      const r=roleEditSel.value;
      try{
        await setDoc(doc(db,'users',uid),{accountType:r},{merge:true});
        await setDoc(doc(db,'app_access',uid),{accountType:r},{merge:true});
        alert('✅ تم تحديث الصفة إلى: '+roleLabel(r));
      }catch(e){alert('تعذر التحديث: '+e.code)}
    };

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

  userPinBox.append(roleEditSel,pinLbl,pinIn,pinSave,pinClear,devReset);

  // 4) قائمة قابلة للطي + بحث بالاسم/التليفون/الإيميل + زر حذف جنب الباسورد
  const dirBox=el('details');
  dirBox.open=false;
  dirBox.style.cssText='margin-top:12px;border-top:1px solid rgba(255,255,255,.12);padding-top:10px';
  const dirSum=el('summary','📋 الحسابات المسجّلة والوظيفة والباسورد ('+users.length+')');
  dirSum.style.cssText='font-weight:800;cursor:pointer;padding:6px 0;color:#3fb5a8';
  const searchIn=el('input');
  searchIn.type='search';
  searchIn.placeholder='🔍 ابحث بالاسم أو رقم التليفون أو الإيميل...';
  searchIn.style.cssText='width:100%;box-sizing:border-box;padding:10px;margin:8px 0;border-radius:8px;border:1px solid rgba(255,255,255,.22);background:#0f171a;color:#fff';
  const rowsWrap=el('div');
  const renderRows=()=>{
    const q=(searchIn.value||'').trim().toLowerCase();
    rowsWrap.textContent='';
    const filtered=users.filter(u=>{
      if(!q)return true;
      return (u.name||'').toLowerCase().includes(q)
        ||(u.email||'').toLowerCase().includes(q)
        ||(u.phone||'').toLowerCase().includes(q);
    });
    if(!filtered.length){
      rowsWrap.append(el('p',q?'مفيش نتيجة للبحث ده.':'لا يوجد حسابات مضافة بعد.'));
      return;
    }
    filtered.forEach(u=>{
      const a=accessMap[u.id]||{};
      const rType=a.accountType||u.accountType||'client';
      const row=el('div');
      row.style.cssText='display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px;margin:6px 0;border-radius:8px;background:rgba(255,255,255,.04);font-size:.88rem';
      const openList=rType==='super_manager'?'كل البرامج':((a.open&&a.open.length)?a.open.join('، '):'كله مقفول');
      const info=el('div',(u.name||'بدون اسم')+' ['+roleLabel(rType)+'] — '+(u.email||'')+(u.phone?' — '+u.phone:'')+' | البرامج: '+openList);
      const actions=el('div');
      actions.style.cssText='display:flex;align-items:center;gap:6px;flex-wrap:wrap';
      const pinBadge=el('span',a.userPin?('🔑 '+a.userPin):'بدون باسورد');
      pinBadge.style.cssText='padding:3px 8px;border-radius:6px;font-weight:700;background:'+(a.userPin?'rgba(63,181,168,.2)':'rgba(255,255,255,.1)');
      const delBtn=el('button','🗑 حذف');
      delBtn.type='button';
      delBtn.style.cssText='padding:4px 10px;border:0;border-radius:6px;background:#c0453d;color:#fff;font-weight:700;cursor:pointer';
      delBtn.onclick=async()=>{
        if(!confirm('متأكد إنك عايز تحذف حساب «'+(u.name||u.email)+'»؟'))return;
        try{
          await deleteDoc(doc(db,'users',u.id));
          await deleteDoc(doc(db,'app_access',u.id));
          alert('تم حذف الحساب بنجاح ✓');
        }catch(e){alert('تعذر الحذف: '+(e.code||e.message))}
      };
      const copyBtn=el('button','📋 نسخ');
      copyBtn.type='button';
      copyBtn.style.cssText='padding:4px 10px;border:0;border-radius:6px;background:#3fb5a8;color:#06211e;font-weight:700;cursor:pointer';
      copyBtn.onclick=async()=>{
        const txt='الإيميل: '+(u.email||'')+'\nالباسورد: '+(a.userPin||'بدون باسورد')+'\nالرابط: https://samikhamis74-bot.github.io/store/';
        try{
          await navigator.clipboard.writeText(txt);
          copyBtn.textContent='✓ اتنسخ';
          setTimeout(()=>{copyBtn.textContent='📋 نسخ'},1500);
        }catch(_){
          const ta=el('textarea');ta.value=txt;document.body.append(ta);ta.select();
          try{document.execCommand('copy');copyBtn.textContent='✓ اتنسخ';setTimeout(()=>{copyBtn.textContent='📋 نسخ'},1500)}catch(__){alert(txt)}
          ta.remove();
        }
      };
      actions.append(pinBadge,copyBtn,delBtn);
      row.append(info,actions);
      rowsWrap.append(row);
    });
  };
  searchIn.oninput=renderRows;
  renderRows();
  dirBox.append(dirSum,searchIn,rowsWrap);

  const totalReqs=reqs.length+devReqs.length;
  panel.replaceChildren(el('summary','🔐 صلاحيات البرامج والأجهزة ('+totalReqs+' طلب)'),addBox,devBox,list,sel,userPinBox,countEl,box,dirBox);
}

onAuthStateChanged(auth,async u=>{
  subs.forEach(f=>f());subs=[];me=u;admin=false;isSuper=false;open=[];myPin='';deviceBlocked=false;reqs=[];devReqs=[];users=[];accessMap={};hideDeviceBlocked();mark();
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
    subs.push(onSnapshot(collection(db,'users'),s=>{
      users=rows(s).filter(x=>x.role!=='admin');
      users.forEach(x=>{if(x.active!==true){setDoc(doc(db,'users',x.id),{active:true},{merge:true}).catch(()=>{})}});
      draw();
    }));
    subs.push(onSnapshot(collection(db,'app_access'),s=>{
      const m={};s.docs.forEach(d=>{m[d.id]=d.data()||{}});
      accessMap=m;
      draw();
    }));
  }else{
    const myDev=getMyDeviceId();
    subs.push(onSnapshot(doc(db,'app_access',u.uid),async s=>{
      const d=s.data()||{};
      open=d.open||[];
      myPin=d.userPin||'';
      isSuper=(d.accountType||p.accountType)==='super_manager';
      const bound=d.boundDeviceId||'';
      if(!bound){
        try{await setDoc(doc(db,'app_access',u.uid),{boundDeviceId:myDev},{merge:true})}catch(_){}
        deviceBlocked=false;
        hideDeviceBlocked();
      }else if(bound!==myDev){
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
