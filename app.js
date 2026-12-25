import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const $=s=>document.querySelector(s), money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2}), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let db=null, user=null, profile=null, tab='Home', page='', selected=null, cache={homes:[],people:[],groups:[]};
// Configure these two values before publishing so every visitor uses the
// same Supabase project. Use the anon/publishable key only, never service_role.
const SUPABASE_URL='https://nzentkyxlkwacphsfjte.supabase.co';
const SUPABASE_ANON_KEY='sb_publishable_NkiikkNAiVkyPuyOzH2YaQ_D9c0jNx2';
const config=()=>({
  url: SUPABASE_URL.startsWith('https://') ? SUPABASE_URL : (localStorage.getItem('kk_url')||''),
  key: SUPABASE_ANON_KEY.startsWith('eyJ') || SUPABASE_ANON_KEY.startsWith('sb_publishable_')
    ? SUPABASE_ANON_KEY : (localStorage.getItem('kk_key')||'')
});
function setup(){
  const c=config();
  if(c.url && c.key) db=createClient(c.url,c.key);
}
function toast(s){let n=$('#toast');if(!n){n=document.createElement('div');n.id='toast';document.body.append(n)}n.textContent=s;n.classList.add('show');setTimeout(()=>n.classList.remove('show'),3000)}
function authView(){ $('#app').innerHTML=`<main class="auth"><form id="authForm" class="authcard"><div class="logo">K</div><h1>KANAKKK</h1><p>Shared money, made clear.</p><div class="authmodes"><button type="button" data-mode="signin" class="chosen">Sign in</button><button type="button" data-mode="signup">Create account</button></div><div id="nameField" hidden><label>Your name<input name="name" autocomplete="name"></label></div><div id="usernameField" hidden><label>Unique username<input name="username" autocomplete="username" placeholder="e.g. alex_27"></label></div><label>Email<input name="email" type="email" required autocomplete="email"></label><label id="passwordField">Password<input name="password" type="password" required minlength="8" autocomplete="current-password"></label><button class="textbtn" type="button" id="forgot">Forgot password?</button><button class="primary full" id="authSubmit">Sign in</button><p class="muted tiny" id="authHint">Use your account to sign in.</p></form></main>`;
let mode='signin';const setMode=m=>{mode=m;$('#nameField').hidden=m!=='signup';$('#usernameField').hidden=m!=='signup';$('#passwordField').hidden=m==='reset';$('#forgot').hidden=m!=='signin';$('#authSubmit').textContent=m==='signup'?'Create account':m==='reset'?'Send reset email':'Sign in';$('#authHint').textContent=m==='signup'?'A verification email may be sent before your first sign-in.':m==='reset'?'We will email you a password reset link.':'Use your account to sign in.';document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('chosen',b.dataset.mode===m));};document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));$('#forgot').onclick=()=>setMode('reset');$('#authForm').onsubmit=async e=>{e.preventDefault();if(!db)return toast('Connect Supabase first using Setup below.');const f=new FormData(e.target),email=f.get('email'),password=f.get('password');try{if(mode==='signup'){
  const name=f.get('name').trim(),username=f.get('username').trim().toLowerCase();
  if(!name)throw Error('Please enter your name.');
  if(!/^[a-z0-9_]{3,24}$/.test(username))throw Error('Username must be 3–24 characters: letters, numbers or underscores.');
  // The database trigger creates the profiles row from auth.users metadata.
  // Do not insert/upsert profiles here: with email confirmation enabled there
  // may be no authenticated browser session yet.
  const {data,error}=await db.auth.signUp({email,password,options:{data:{full_name:name,username}}});
  if(error)throw error;
  toast(data.session?'Account created. You are signed in.':'Account created. Check your email to verify it, then sign in.');
  if(data.session)await start();
}else if(mode==='reset'){const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin});if(error)throw error;toast('Password reset email sent.');}else{const {error}=await db.auth.signInWithPassword({email,password});if(error)throw error;await start();}}catch(err){toast(err.message)}};
}
function setupDialog(){const c=config();$('#app').insertAdjacentHTML('beforeend',`<div class="modalback" id="setupModal"><form class="modal" id="setupForm"><h2>Connect your online database</h2><p>Paste the project URL and anon/public key from your Supabase project settings.</p><label>Supabase project URL<input name="url" type="url" required value="${esc(c.url)}" placeholder="https://xxxx.supabase.co"></label><label>Supabase anon key<textarea name="key" required>${esc(c.key)}</textarea></label><button class="primary full">Save connection</button><button type="button" class="textbtn" id="closeSetup">Cancel</button><p class="tiny muted">Never paste a service-role key here.</p></form></div>`);$('#closeSetup').onclick=()=>$('#setupModal').remove();$('#setupForm').onsubmit=e=>{e.preventDefault();let f=new FormData(e.target);localStorage.setItem('kk_url',f.get('url').trim());localStorage.setItem('kk_key',f.get('key').trim());location.reload()}}
async function start(){
  const {data:{session},error:sessionError}=await db.auth.getSession();
  if(sessionError)throw sessionError;
 if(!session){
    authView();
    return;
}
  user=session.user;
  const {data:p,error}=await db.from('profiles').select('id,full_name,username,email').eq('id',user.id).maybeSingle();
  if(error)toast('Profile could not be loaded: '+error.message);
  profile=p||{id:user.id,full_name:user.user_metadata?.full_name||user.email,username:user.user_metadata?.username||'',email:user.email};
  await loadAll();
  render();
  db.auth.onAuthStateChange((_event,s)=>{
    if(!s){user=null;profile=null;authView();}
  });
}
async function loadAll(){
  const [h,p,g,d]=await Promise.all([
    db.from('homes').select('*,home_members(user_id,status,role,profiles(full_name,username)),home_transactions(*)').order('created_at',{ascending:false}),
    db.from('connections').select('*,transactions:person_transactions(*),requester_profile:profiles!connections_requester_fkey(id,full_name,username),recipient_profile:profiles!connections_recipient_fkey(id,full_name,username)'),
    db.from('groups').select('*,group_members(user_id,status,profiles(full_name,username)),group_bills(*,bill_shares(*))').order('created_at',{ascending:false}),
    db.from('connection_deletion_requests').select('*')
  ]);

  if(h.error)toast(h.error.message);
  if(p.error)toast(p.error.message);
  if(g.error)toast(g.error.message);
  if(d.error)toast(d.error.message);

  cache={
    homes:h.data||[],
    people:p.data||[],
    groups:g.data||[],
    deletionRequests:d.data||[]
  };
}
function render(){const nm=profile?.full_name||user.email,un=profile?.username||'';$('#app').innerHTML=`<header><a class="brand" href="#"> <i>K</i> KANAKKK</a><span>Welcome, ${esc(nm)}</span></header><nav><button class="${tab==='Home'?'active':''}" data-tab="Home">⌂ &nbsp;Home</button><button class="${tab==='Account'?'active':''}" data-tab="Account">◎ &nbsp;Account</button></nav><main id="main">${tab==='Account'?accountView(nm,un):page?subpage():homeView()}</main><footer>KANAKKK · Keep every calculation clear.</footer>`;document.querySelectorAll('[data-accept]').forEach(b=>b.onclick=()=>acceptConnection(b.dataset.accept).catch(err=>toast(err.message)));

document.querySelectorAll('[data-reject]').forEach(b=>b.onclick=()=>rejectConnection(b.dataset.reject).catch(err=>toast(err.message)));document.querySelectorAll('[data-accept-deletion]').forEach(b=>b.onclick=()=>acceptDeletion(b.dataset.acceptDeletion).catch(err=>toast(err.message)));

document.querySelectorAll('[data-reject-deletion]').forEach(b=>b.onclick=()=>rejectDeletion(b.dataset.rejectDeletion).catch(err=>toast(err.message)));document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;page='';selected=null;render()});document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>deleteConnection(b.dataset.delete).catch(err=>toast(err.message)));document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>action(b.dataset.action,b.dataset.id));document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{selected=b.dataset.open;render()});document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{selected=null;render()});$('#logout')?.addEventListener('click',async()=>{await db.auth.signOut();});$('#addHome')?.addEventListener('click',()=>modal('Create a home',[['name','Home name','text']],createHome));$('#addPerson')?.addEventListener('click',()=>modal('Add a person',[['username','Their unique username','text']],addPerson));$('#addGroup')?.addEventListener('click',()=>modal('Create a group',[['name','Group name','text']],createGroup));$('#addHomeEntry')?.addEventListener('click',()=>modal('Record income or expenditure',[['kind','Type','select:income,expense'],['amount','Amount (₹)','number'],['reason','Reason','text']],addHomeEntry));$('#addDebt')?.addEventListener('click',()=>modal('Add a transaction',[['direction','Who owes?','select:they_owe_me,i_owe_them'],['amount','Amount (₹)','number'],['reason','Reason','text']],addDebt));$('#addBill')?.addEventListener('click',()=>billModal());}
function homeView(){return `<section class="hero"><div><small>YOUR FINANCIAL WORKSPACE</small><h1>Money matters, organised.</h1><p>Track household spending, personal balances and shared bills.</p></div><div class="heroMark">₹</div></section><div class="tiles"><button data-action="page-house"><b>⌂</b><h2>House</h2><p>Multiple homes, members, income and expenditure.</p><span>Open →</span></button><button data-action="page-people"><b>♧</b><h2>People</h2><p>Connect with people and keep track of balances.</p><span>Open →</span></button><button data-action="page-group"><b>◉</b><h2>Group</h2><p>Split bills equally or enter custom shares.</p><span>Open →</span></button></div>`}
function accountView(nm,un){return `<button class="back" data-action="home">← Back</button><h1>Account</h1><section class="profile"><div class="avatar">${esc(nm[0]||'K').toUpperCase()}</div><div><h2>${esc(nm)}</h2><p>@${esc(un)} · ${esc(user.email)}</p></div></section><section><h3>Account status</h3><p>Signed in with verified account status managed by your email provider.</p><p><b>Name:</b> ${esc(nm)}</p><p><b>Username:</b> @${esc(un)}</p><p><b>Email:</b> ${esc(user.email)}</p></section><button id="logout" class="danger">Log out</button>`}

function subpage(){
  let title=page[0].toUpperCase()+page.slice(1);
  let arr=page==='house'?cache.homes:page==='people'?cache.people.filter(x=>x.status==='accepted'):cache.groups;
  let add=page==='house'?'addHome':page==='people'?'addPerson':'addGroup';

  if(page==='people'){
    let incoming=cache.people.filter(x=>x.recipient===user.id&&x.status==='pending');
    let outgoing=cache.people.filter(x=>x.requester===user.id&&x.status==='pending');
    let deletionIncoming=(cache.deletionRequests||[]).filter(x=>x.recipient===user.id&&x.status==='pending');

let deletionOutgoing=(cache.deletionRequests||[]).filter(x=>x.requested_by===user.id&&x.status==='pending');
    let requests=incoming.map(x=>{
      let other=x.requester_profile;
      return `<div class="personrow">
        <span class="avatar">${esc((other?.full_name||'?')[0])}</span>
        <span><b>${esc(other?.full_name||'Unknown')}</b><small>@${esc(other?.username||'')}</small></span>
        <span>
          <button class="primary" data-accept="${x.id}">Accept</button>
          <button class="danger" data-reject="${x.id}">Reject</button>
<button class="danger" data-delete="${x.id}">Delete</button>
        </span>
      </div>`;
    }).join('');
let deletionReceived=deletionIncoming.map(x=>{
  return `<div class="personrow">
    <span><b>Connection deletion request</b>
    <small>Someone wants to delete your connection.</small></span>
    <span>
      <button class="primary" data-accept-deletion="${x.id}">Accept</button>
      <button class="danger" data-reject-deletion="${x.id}">Reject</button>
    </span>
  </div>`;
}).join('');

let deletionSent=deletionOutgoing.map(x=>{
  return `<div class="personrow">
    <span><b>Deletion request sent</b>
    <small>Waiting for the other person to accept.</small></span>
  </div>`;
}).join('');
    let sent=outgoing.map(x=>{
      let other=x.recipient_profile;
      return `<div class="personrow">
        <span><b>${esc(other?.full_name||'Unknown')}</b><small>@${esc(other?.username||'')}</small></span>
       <span>
  <small>Request pending</small>
  <button class="danger" data-delete="${x.id}">Delete</button>
</span>
      </div>`;
    }).join('');

    let cards=arr.map(x=>{
      let other=x.requester===user.id?x.recipient_profile:x.requester_profile;
   let bal=(x.transactions||[]).reduce((s,t)=>{
  let sign=t.direction==='they_owe_me'?1:-1;
  if(t.created_by!==user.id) sign=-sign;
  return s+sign*Number(t.amount);
},0);
      return `<button class="personrow" data-open="${x.id}">
        <span class="avatar">${esc((other?.full_name||'?')[0])}</span>
        <span><b>${esc(other?.full_name||'Unknown')}</b><small>@${esc(other?.username||'')}</small></span>
        <strong class="${bal>0?'green':bal<0?'red':'blue'}">${money(Math.abs(bal))}
          <small>${bal>0?'They owe you':bal<0?'You owe them':'Settled'}</small>
        </strong>
      </button>`;
    }).join('');

    return `<button class="back" data-action="home">← Back to Home</button>
      <div class="sectionhead">
        <div><h1>People</h1><p>Connect with people by username.</p></div>
        <button class="primary" id="addPerson">+ Add people</button>
      </div>
      <h3>Received requests (${incoming.length})</h3>
      ${requests||'<p class="muted">No received requests.</p>'}
      <h3>Sent requests (${outgoing.length})</h3>
      ${sent||'<p class="muted">No sent requests.</p>'}
      <h3>Incoming deletion requests (${deletionIncoming.length})</h3>
${deletionReceived||'<p class="muted">No deletion requests received.</p>'}

<h3>Outgoing deletion requests (${deletionOutgoing.length})</h3>
${deletionSent||'<p class="muted">No deletion requests sent.</p>'}
      <h3>Connected people</h3>
     ${cards?`<div class="peoplelist">${cards}</div>`:'<p class="muted">No connections yet.</p>'}
${selected?detailView():''}`;
  }

  let cards=arr.map(x=>{
    if(page==='house'){
      let tx=x.home_transactions||[];
      let inc=tx.filter(t=>t.kind==='income').reduce((a,t)=>a+Number(t.amount),0);
      let out=tx.filter(t=>t.kind==='expense').reduce((a,t)=>a+Number(t.amount),0);
      let net=inc-out;
      return `<button class="item" data-open="${x.id}">
        <h3>${esc(x.name)}</h3>
        <p>${(x.home_members||[]).filter(m=>m.status==='accepted').length} members</p>
        <b class="outline ${net>0?'green':net<0?'red':'yellow'}">Total ${money(net)}</b>
      </button>`;
    }
    return `<button class="item" data-open="${x.id}">
      <h3>${esc(x.name)}</h3>
      <p>${(x.group_members||[]).length} members · ${(x.group_bills||[]).length} bills</p>
    </button>`;
  }).join('');

  return `<button class="back" data-action="home">← Back to Home</button>
    <div class="sectionhead">
      <div><h1>${title}</h1><p>${page==='house'?'Create separate household spaces.':'Split shared expenses with your group.'}</p></div>
      <button class="primary" id="${add}">+ ${page==='house'?'Add home':'Create group'}</button>
    </div>
    ${cards?`<div class="items">${cards}</div>`:'<div class="empty">Nothing here yet. Use the button above to get started.</div>'}
    ${selected?detailView():''}`;
}

function detailView(){let x=(page==='house'?cache.homes:page==='people'?cache.people:cache.groups).find(a=>a.id===selected);if(!x)return '';if(page==='house'){let tx=x.home_transactions||[],inc=tx.filter(t=>t.kind==='income').reduce((a,t)=>a+Number(t.amount),0),out=tx.filter(t=>t.kind==='expense').reduce((a,t)=>a+Number(t.amount),0),net=inc-out;return `<section class="detail"><div class="sectionhead"><h2>${esc(x.name)}</h2><button data-back>Close</button></div><p>Household members and admin access are controlled by invitations.</p><div class="stats"><div>Income <b class="green">${money(inc)}</b></div><div>Expenditure <b class="red">${money(out)}</b></div><div class="outline ${net>0?'green':net<0?'red':'yellow'}">Total <b>${money(net)}</b></div></div><button class="primary" id="addHomeEntry">+ Add income / expenditure</button><h3>History</h3>${history(tx.map(t=>({...t,label:t.kind})))}</section>`}if(page==='people'){let other=x.requester===user.id?x.recipient_profile:x.requester_profile;return `<section class="detail"><div class="sectionhead"><div><h2>${esc(other?.full_name||'Person')}</h2><p>@${esc(other?.username||'')}</p></div><button data-back>Close</button></div><button class="primary" id="addDebt">+ Add amount & reason</button>
<button class="danger" data-delete="${x.id}">Delete Person</button><h3>History</h3>${history(x.transactions||[])}</section>`}return `<section class="detail"><div class="sectionhead"><h2>${esc(x.name)}</h2><button data-back>Close</button></div><p>Members: ${(x.group_members||[]).map(m=>esc(m.profiles?.full_name||'')).join(', ')}</p><button class="primary" id="addBill">+ Add bill / split expense</button><h3>Who owes whom</h3>${(x.group_bills||[]).map(b=>`<p>${esc(b.title)} · ${money(b.total)}<br>${(b.bill_shares||[]).map(s=>`${esc(s.user_id===user.id?'You':s.user_id)}: ${money(s.amount)}`).join(' · ')}</p>`).join('')||'<p class="muted">No bills yet.</p>'}</section>`}
function history(rows){return rows.length?rows.map(t=>`<div class="historyrow"><span><b>${esc(t.reason||t.title||t.kind||'Transaction')}</b><small>${new Date(t.created_at||Date.now()).toLocaleDateString()}</small></span><b>${money(t.amount||t.total)}</b></div>`).join(''):'<p class="muted">No history yet.</p>'}
function action(a,id){if(a.startsWith('page-')){page=a.slice(5);selected=null;render()}else if(a==='home'){page='';selected=null;render()}}
function modal(title,fields,save){let form=`<div class="modalback" id="dialog"><form class="modal"><div class="sectionhead"><h2>${title}</h2><button type="button" id="cancel">✕</button></div>${fields.map(([n,l,t])=>t.startsWith('select:')?`<label>${l}<select name="${n}">${t.slice(7).split(',').map(v=>`<option value="${v}">${v.replaceAll('_',' ')}</option>`).join('')}</select></label>`:`<label>${l}<input name="${n}" type="${t}" ${t==='number'?'min="0.01" step="0.01"':''} required></label>`).join('')}<button class="primary full">Save</button></form></div>`;$('#app').insertAdjacentHTML('beforeend',form);$('#cancel').onclick=()=>$('#dialog').remove();$('#dialog form').onsubmit=async e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));try{await save(f);$('#dialog').remove();await loadAll();render();}catch(err){toast(err.message)}}}
async function createHome(f){let {data,error}=await db.from('homes').insert({name:f.name,admin_id:user.id}).select().single();if(error)throw error;let {error:e}=await db.from('home_members').insert({home_id:data.id,user_id:user.id,status:'accepted',role:'admin'});if(e)throw e}
async function createGroup(f){let {data,error}=await db.from('groups').insert({name:f.name,admin_id:user.id}).select().single();if(error)throw error;let {error:e}=await db.from('group_members').insert({group_id:data.id,user_id:user.id,status:'accepted',role:'admin'});if(e)throw e}
async function addPerson(f){
  const {data:p,error}=await db.rpc('kanakkk_find_profile_by_username',{p_username:f.username.trim().toLowerCase()});
  if(error)throw error;
  const match=p?.[0];
  if(!match)throw Error('No account found with that username.');
  if(match.id===user.id)throw Error('You cannot add yourself.');
  const {error:e}=await db.from('connections').insert({requester:user.id,recipient:match.id,status:'pending'});
  if(e)throw e;
  toast('Connection request sent.');
}

async function acceptConnection(id){
  const {error}=await db.from('connections')
    .update({status:'accepted'})
    .eq('id',id)
    .eq('recipient',user.id);
  if(error)throw error;
  toast('Connection accepted!');
  await loadAll();
  render();
}

async function rejectConnection(id){
  const {error}=await db.from('connections')
    .update({status:'rejected'})
    .eq('id',id)
    .eq('recipient',user.id);
  if(error)throw error;
  toast('Connection request rejected.');
  await loadAll();
  render();
}
async function deleteConnection(id){
  const connection=cache.people.find(x=>x.id===id);
  if(!connection)throw Error('Connection not found.');

  if(connection.status==='pending'||connection.status==='rejected'){
    if(!confirm('Delete this connection request?'))return;

    const {data,error}=await db.from('connections')
      .delete()
      .eq('id',id)
      .select('id');

    if(error)throw error;
    if(!data?.length)throw Error('Could not delete the request.');

    toast('Request deleted.');
  }else{
    const recipient=connection.requester===user.id
      ?connection.recipient
      :connection.requester;

    const {error}=await db.from('connection_deletion_requests')
      .insert({
        connection_id:id,
        requested_by:user.id,
        recipient:recipient
      });

    if(error)throw error;
    toast('Deletion request sent. The other person must accept it.');
  }

  selected=null;
  await loadAll();
  render();
}
async function acceptDeletion(id){
  if(!confirm('Accept deletion? This will permanently delete the connection and all its transaction history.'))return;

  const {data:request,error}=await db
    .from('connection_deletion_requests')
    .update({status:'accepted'})
    .eq('id',id)
    .eq('recipient',user.id)
    .eq('status','pending')
    .select('connection_id')
    .single();

  if(error)throw error;

  const {data,error:deleteError}=await db
    .from('connections')
    .delete()
    .eq('id',request.connection_id)
    .select('id');

  if(deleteError)throw deleteError;
  if(!data?.length)throw Error('Request accepted, but connection deletion failed. Contact support before retrying.');

  toast('Connection and transaction history deleted.');
  selected=null;
  await loadAll();
  render();
}

async function rejectDeletion(id){
  const {error}=await db
    .from('connection_deletion_requests')
    .update({status:'rejected'})
    .eq('id',id)
    .eq('recipient',user.id)
    .eq('status','pending');

  if(error)throw error;

  toast('Deletion request rejected.');
  await loadAll();
  render();
}
async function addHomeEntry(f){if(!selected)throw Error('Select a home first.');let {error}=await db.from('home_transactions').insert({home_id:selected,created_by:user.id,kind:f.kind,amount:Number(f.amount),reason:f.reason});if(error)throw error}
async function addDebt(f){let c=cache.people.find(x=>x.id===selected);if(!c)throw Error('Select a person first.');let {error}=await db.from('person_transactions').insert({connection_id:c.id,created_by:user.id,direction:f.direction,amount:Number(f.amount),reason:f.reason});if(error)throw error}
function billModal(){if(!selected)return;modal('Add a group bill',[['title','Bill description','text'],['total','Total amount (₹)','number'],['split_type','Split type','select:equal,separate']],async f=>{let group=cache.groups.find(g=>g.id===selected),members=(group.group_members||[]).filter(m=>m.status==='accepted');let {data:b,error}=await db.from('group_bills').insert({group_id:selected,created_by:user.id,title:f.title,total:Number(f.total),paid_by:user.id,split_type:f.split_type}).select().single();if(error)throw error;if(!members.length)throw Error('Add an accepted member before creating a bill.');let share=Number(f.total)/members.length;let rows=members.map(m=>({bill_id:b.id,user_id:m.user_id,amount:f.split_type==='equal'?share:share}));let {error:e}=await db.from('bill_shares').insert(rows);if(e)throw e;if(f.split_type==='separate')toast('This starter records equal shares for now; custom-share entry is the next enhancement.')})}
setup();
if(!db){
  authView();
  $('#authHint').innerHTML='Connect your Supabase project to enable online accounts. <button id="setupLink" type="button" class="inline">Database setup</button>';
  $('#setupLink').onclick=setupDialog;
}else{
  start().catch(err=>toast('KANAKKK could not start: '+err.message));
}
