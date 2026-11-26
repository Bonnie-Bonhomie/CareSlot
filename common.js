// Shared by every page. Paste your Firebase web config below.
const firebaseConfig = {
  apiKey: window.appKeys.apiKey,
  authDomain: "careslot-d2ae0.firebaseapp.com",
  projectId: "careslot-d2ae0",
  storageBucket: "careslot-d2ae0.firebasestorage.app",
  messagingSenderId: "36695355920",
  appId: "1:36695355920:web:e593fb58bd60dbfb509095",
  measurementId: "G-B7SH6GE4SD"
};
firebase.initializeApp(firebaseConfig);
const auth=firebase.auth(),db=firebase.firestore(),TS=()=>firebase.firestore.FieldValue.serverTimestamp();
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const toMin=t=>{const[h,m]=t.split(":").map(Number);return h*60+m};
const fmt=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
const page=location.pathname.split("/").pop()||"index.html";
let unsubs=[];
function toast(m){let t=$("#toast");if(!t){t=document.createElement("div");t.id="toast";t.setAttribute("role","status");document.body.append(t)}
  t.textContent=m;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2500)}
function buttonLoading(button,label){
  const original=button.textContent;
  button.disabled=true;button.classList.add("loading");button.setAttribute("aria-busy","true");button.textContent=label;
  return()=>{button.disabled=false;button.classList.remove("loading");button.removeAttribute("aria-busy");button.textContent=original};
}

// Resolve who is signed in, draw header/footer, enforce page access, then run cb(ctx)
function start(allowed,cb){
  auth.onAuthStateChanged(async user=>{
    let role="guest",myDoc=null,statusMessage="";
    if(user){
      const p=await db.collection("users").doc(user.uid).get();
      if(p.exists&&p.data().role==="admin")role="admin";
      else{
        const d=await db.collection("doctors").where("email","==",user.email.toLowerCase()).get();
        if(!d.empty){role="doctor";myDoc={id:d.docs[0].id,...d.docs[0].data()}}
        else{
          role=p.exists&&p.data().role==="doctor_pending"?"doctor_pending":"patient";
          if(p.exists&&p.data().doctorApplicationStatus==="rejected")
            statusMessage="Your doctor application was not approved. You can still use CareSlot as a patient.";
        }
      }
    }
    if(allowed&&!allowed.includes(role)){location.href=user?"index.html":"login.html";return}
    drawChrome(user,role);
    document.getElementById("account-status")?.remove();
    if(role==="doctor_pending"||statusMessage){
      const notice=document.createElement("p");notice.id="account-status";notice.className="status-banner";
      notice.setAttribute("role","status");notice.textContent=statusMessage||"Your doctor application is awaiting administrator approval. Your profile will appear to patients after it is approved.";
      $("#top").after(notice);
    }
    cb({user,role,myDoc});
  });
}
function drawChrome(user,role){
  const l=[["index.html","Home"],["doctors.html","Doctors"]];
  if(role==="patient")l.push(["appointments.html","My appointments"]);
  if(role==="doctor")l.push(["doctor.html","My schedule"]);
  if(role==="admin")l.push(["admin.html","Dashboard"]);
  $("#top").innerHTML=`<a class="brand" href="index.html"><span class="dot"></span>CareSlot</a>
  <button class="burger" id="burger" aria-expanded="false">Menu</button>
  <nav id="nav" class="nav">${l.map(([h,t])=>`<a href="${h}" class="${page===h?"on":""}">${t}</a>`).join("")}
  ${user?`<button id="out">Log out</button>`:`<a href="login.html" class="${page==="login.html"?"on":""}">Log in</a><a href="register.html" class="btn pri sm">Register</a>`}</nav>`;
  $("#burger").onclick=e=>{e.target.setAttribute("aria-expanded",$("#nav").classList.toggle("open"))};
  $("#out")?.addEventListener("click",async()=>{await auth.signOut();location.href="index.html"});
  if($("#foot"))$("#foot").innerHTML=`© ${new Date().getFullYear()} CareSlot. Appointment scheduling only; not a medical advice service.`;
}
const home=r=>r==="admin"?"admin.html":r==="doctor"?"doctor.html":"doctors.html";

// ---- appointments (used by patient, doctor and admin pages) ----
async function setStatus(a,status){
  await db.collection("appointments").doc(a.id).update({status});
  if(status==="cancelled")await db.collection("booked").doc(a.id).delete();
  toast(status==="approved"?"Approved":"Cancelled");
}
function apptRow(a,staff){
  return`<div class="card item"><div><h3>${esc(staff?a.patientName:"Dr. "+a.doctorName)} ${staff?`<span class="tag">${esc(a.specialty)}</span>`:`<span class="tag">${esc(a.specialty)}</span>`}</h3>
  <p style="margin:0">${esc(a.date)} at ${esc(a.time)} · <strong class="st-${a.status}">${a.status}</strong>${staff?"":""}</p>${a.reason?`<p style="margin:0">${esc(a.reason)}</p>`:""}</div>
  <div class="row">${staff&&a.status==="pending"?`<button class="btn sm pri" data-a="approved" data-id="${a.id}">Approve</button>`:""}
  ${a.status!=="cancelled"?`<button class="btn sm bad" data-a="cancelled" data-id="${a.id}">Cancel</button>`:""}</div></div>`;
}
function watchAppts(el,field,value,staff){
  const base=db.collection("appointments"),q=field?base.where(field,"==",value):base;
  unsubs.push(q.onSnapshot(s=>{
    const rows=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    el.innerHTML=rows.length?rows.map(a=>apptRow(a,staff)).join(""):`<div class="empty">No appointments yet.</div>`;
    el.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>setStatus(rows.find(r=>r.id===b.dataset.id),b.dataset.a));
  },e=>el.innerHTML=`<div class="empty err">${esc(e.message)}</div>`));
}
const doctorCard=d=>`<article class="card"><span class="tag">${esc(d.specialty)}</span><h3 style="margin-top:.6rem">Dr. ${esc(d.name)}</h3>
  <p>${esc(d.bio||"")}</p><p>${d.days.map(i=>DAYS[i]).join(", ")} · ${esc(d.start)}–${esc(d.end)}</p>`;
