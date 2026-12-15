import { useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Check, CircleDollarSign, ClipboardList, LoaderCircle, LogIn, LogOut, RefreshCw, TicketCheck, Users } from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { supabase } from '../lib/supabaseClient';
import './innovex-admin.css';

const endpoint='/api/innovex-admin';
const tabs=[['applications','Exhibitors'],['visitors','Visitors'],['sponsors','Sponsors'],['stalls','Stalls']];

export default function InnovexAdmin(){
  const {admin,isLoading,login,logout,isAuthenticated}=useAdmin();
  const [credentials,setCredentials]=useState({email:'',password:''});
  const [active,setActive]=useState('applications');
  const [records,setRecords]=useState({applications:[],visitors:[],sponsors:[],payments:[],passes:[],stalls:[]});
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState('');
  const [quoteAmounts,setQuoteAmounts]=useState({});
  const [paymentDrafts,setPaymentDrafts]=useState({});
  const [notes,setNotes]=useState({});
  const [passRecords,setPassRecords]=useState({});
  const [sponsorDrafts,setSponsorDrafts]=useState({});
  const load=useCallback(async()=>{
    if(!supabase)return;
    setLoading(true);setError('');
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token)throw new Error('Sign in to load Innovex records.');
      const response=await fetch(endpoint,{headers:{Authorization:`Bearer ${session.access_token}`,Accept:'application/json'}});
      const data=await response.json();
      if(!response.ok)throw new Error(data.message||'Unable to load records.');
      setRecords(data);
      const passMap=Object.fromEntries(data.passes.map(item=>[item.visitor_registration_id,item]));
      setPassRecords(passMap);
    }catch(err){setError(err.message||'Unable to load Innovex records.');}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{if(isAuthenticated){const timer=window.setTimeout(()=>load(),0);return()=>window.clearTimeout(timer);}return undefined;},[isAuthenticated,load]);
  const call=async(id,payload)=>{
    if(busy)return;
    setBusy(id);setError('');setNotice('');
    try{
      const {data:{session}}=await supabase.auth.getSession();
      const response=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${session?.access_token||''}`,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload)});
      const data=await response.json();
      if(!response.ok||!data.success)throw new Error(data.message||'Action failed.');
      setNotice(data.record?.pass?`Visitor pass ${data.record.pass.pass_id} issued.`:payload.action==='quote'?'Quotation generated and emailed.':'Innovex record updated.');
      await load();
      return data.record;
    }catch(err){setError(err.message||'Action failed.');return null;}
    finally{setBusy('');}
  };
  const onLogin=async event=>{event.preventDefault();setError('');const result=await login(credentials.email,'','',credentials.password);if(!result.success)setError(result.error);};
  const passesByVisitor=useMemo(()=>({...Object.fromEntries(Object.entries(passRecords))}),[passRecords]);
  const stallNumbers=useMemo(()=>Object.fromEntries(records.stalls.map(item=>[item.id,item.stall_number])),[records.stalls]);
  const paymentUpdate=(id,key,value)=>setPaymentDrafts(current=>({...current,[id]:{...current[id],[key]:value}}));
  if(isLoading)return <div className="ix-admin-loading"><LoaderCircle className="ix-admin-spin" />Checking admin session…</div>;
  if(!isAuthenticated)return <div className="ix-admin-login"><a href="/aarambh-innovex2026" className="ix-admin-back"><ArrowLeft size={16}/> Back to Innovex</a><form onSubmit={onLogin}><p className="ix-admin-eyebrow">AARAMBH INNOVEX 2026</p><h1>Admin sign in</h1><p>Use your existing AARAMBH team account.</p><label>Email<input type="email" autoComplete="username" required value={credentials.email} onChange={event=>setCredentials({...credentials,email:event.target.value})}/></label><label>Password<input type="password" autoComplete="current-password" required value={credentials.password} onChange={event=>setCredentials({...credentials,password:event.target.value})}/></label>{error&&<p className="ix-admin-error" role="alert">{error}</p>}<button className="ix-admin-primary"><LogIn size={16}/> Sign in</button></form></div>;
  if(!['super_admin','admin'].includes(admin?.role||admin?.admin_type))return <div className="ix-admin-login"><h1>Admin access required</h1><p>Your existing AARAMBH role cannot manage Innovex applications.</p><button onClick={logout} className="ix-admin-primary"><LogOut size={16}/> Sign out</button></div>;
  return <div className="ix-admin-shell">
    <header className="ix-admin-header"><a href="/aarambh-innovex2026" className="ix-admin-back"><ArrowLeft size={16}/> Innovex event page</a><div><strong>AARAMBH <span>INNOVEX 2026</span></strong><small>APPLICATIONS ADMIN</small></div><div className="ix-admin-user">{admin.email}<button onClick={logout} aria-label="Sign out"><LogOut size={16}/></button></div></header>
    <main className="ix-admin-main"><div className="ix-admin-title"><div><p className="ix-admin-eyebrow">PRIVATE EVENT DASHBOARD</p><h1>Manage Innovex</h1><p>Review applications, confirm payments and control stall allocations.</p></div><button className="ix-admin-refresh" onClick={load} disabled={loading}><RefreshCw size={15} className={loading?'ix-admin-spin':''}/> Refresh</button></div>
      {(error||notice)&&<div className={error?'ix-admin-alert':'ix-admin-notice'} role={error?'alert':'status'}>{error||notice}</div>}
      <nav className="ix-admin-tabs" aria-label="Innovex administration">{tabs.map(([id,label])=><button key={id} onClick={()=>setActive(id)} className={active===id?'active':''}>{label}</button>)}</nav>
      {loading?<div className="ix-admin-empty"><LoaderCircle className="ix-admin-spin"/> Loading secure records…</div>:<>
        {active==='applications'&&<section className="ix-admin-list" aria-label="Exhibitor applications">{records.applications.length?records.applications.map(app=><article className="ix-admin-card" key={app.id}>
          <div className="ix-admin-card-head"><div><span className={`ix-admin-pill ${app.status}`}>{app.status.replace('_',' ')}</span><span className="ix-admin-ref">{app.reference_id}</span><h2>{app.business_name} <small>· {app.category}</small></h2><p>{app.applicant_name} · <a href={`mailto:${app.applicant_email}`}>{app.applicant_email}</a> · {app.applicant_phone}</p></div><div className="ix-admin-price">{app.category==='startup'?'₹6,000':'₹4,000'}<small> {app.payment_status.replace('_',' ')}</small></div></div>
          <dl className="ix-admin-details">{Object.entries(app.application_details||{}).filter(([key])=>!['kind','email','phone','founderName','contactName','businessName'].includes(key)).map(([key,value])=><div key={key}><dt>{key.replace(/[A-Z]/g,' $&').replace(/^./,letter=>letter.toUpperCase())}</dt><dd>{String(value)||'Not provided'}</dd></div>)}</dl>
          <div className="ix-admin-payment-history"><strong>Payment records</strong>{records.payments.filter(payment=>payment.application_id===app.id).length?records.payments.filter(payment=>payment.application_id===app.id).map(payment=><p key={payment.id}>₹{payment.amount_inr.toLocaleString('en-IN')} · {payment.payment_status.replace('_',' ')} · {payment.payment_method||'Method not recorded'} · Ref: {payment.transaction_reference||'—'} · {payment.verification_details||'No verification note'}</p>):<p>No payment records yet.</p>}</div>
          <div className="ix-admin-actions"><button disabled={!!busy} onClick={()=>call(app.id,{resource:'application',id:app.id,action:'review',notes:notes[app.id]||''})}>Mark in review</button><button disabled={!!busy} onClick={()=>call(app.id,{resource:'application',id:app.id,action:'approve',notes:notes[app.id]||''})}>Approve</button><button className="danger" disabled={!!busy} onClick={()=>call(app.id,{resource:'application',id:app.id,action:'reject',notes:notes[app.id]||''})}>Reject</button><button className="confirm" disabled={!!busy} onClick={()=>call(app.id,{resource:'application',id:app.id,action:'confirm',notes:notes[app.id]||''})}>Confirm stall</button></div>
          <div className="ix-admin-tools"><label>Admin notes<textarea value={notes[app.id]??app.admin_notes??''} onChange={event=>setNotes({...notes,[app.id]:event.target.value})}/></label><div className="ix-admin-quote"><label>Quotation amount (₹)<input type="number" min="0" step="1" value={quoteAmounts[app.id]??app.quotation_amount_inr??(app.category==='startup'?6000:4000)} onChange={event=>setQuoteAmounts({...quoteAmounts,[app.id]:event.target.value})}/></label><button disabled={!!busy} onClick={()=>call(app.id,{resource:'application',id:app.id,applicationReference:app.reference_id,action:'quote',quoteAmount:quoteAmounts[app.id]??app.quotation_amount_inr??(app.category==='startup'?6000:4000),notes:notes[app.id]||''})}>Generate &amp; email quote</button></div></div>
          <div className="ix-admin-tools ix-admin-payments"><strong><CircleDollarSign size={16}/> Manual payment verification</strong><div><label>Amount (₹)<input type="number" min="1" value={paymentDrafts[app.id]?.amount||''} onChange={event=>paymentUpdate(app.id,'amount',event.target.value)}/></label><label>Method<input placeholder="UPI / bank transfer / cash" value={paymentDrafts[app.id]?.method||''} onChange={event=>paymentUpdate(app.id,'method',event.target.value)}/></label><label>Transaction reference<input value={paymentDrafts[app.id]?.transactionReference||''} onChange={event=>paymentUpdate(app.id,'transactionReference',event.target.value)}/></label><label>Verification details<input value={paymentDrafts[app.id]?.details||''} onChange={event=>paymentUpdate(app.id,'details',event.target.value)}/></label><button disabled={!!busy||!paymentDrafts[app.id]?.amount} onClick={()=>call(app.id,{resource:'payment',applicationId:app.id,amount:paymentDrafts[app.id]?.amount,method:paymentDrafts[app.id]?.method,transactionReference:paymentDrafts[app.id]?.transactionReference,details:paymentDrafts[app.id]?.details,verify:true})}>Record &amp; verify</button></div></div>
          <div className="ix-admin-followup"><div><a target="_blank" rel="noreferrer" href={`https://wa.me/${app.applicant_phone.replace(/\D/g,'')}?text=${encodeURIComponent(`Hello ${app.applicant_name}, following up on your AARAMBH INNOVEX application ${app.reference_id}.`)}`}>Open WhatsApp follow-up</a><button disabled={!!busy} onClick={()=>call(app.id,{resource:'application',id:app.id,action:'follow_up',notes:notes[app.id]||app.follow_up_notes||''})}>Log follow-up</button></div><span>Requested stall: {stallNumbers[app.selected_stall_id]||'—'} · Follow-up: {app.follow_up_status.replace('_',' ')}</span></div>
        </article>):<Empty icon={ClipboardList} text="No exhibitor applications have arrived."/>}</section>}
        {active==='visitors'&&<section className="ix-admin-list" aria-label="Visitor registrations">{records.visitors.length?records.visitors.map(visitor=>{const pass=passesByVisitor[visitor.id];return <article className="ix-admin-card ix-admin-visitor" key={visitor.id}><div><span className="ix-admin-pill">{visitor.pass_status.replace('_',' ')}</span><span className="ix-admin-ref">{visitor.reference_id}</span><h2>{visitor.name}</h2><p>{visitor.email} · {visitor.phone} · {visitor.organisation||'No organisation'} · {visitor.visitor_category}</p></div>{pass?<div className="ix-admin-pass-actions"><div className="ix-admin-qr"><QRCodeSVG value={pass.qr_code_identifier} size={118} level="M"/><strong>{pass.pass_id}</strong><small>QR identifier: {pass.qr_code_identifier}</small></div><button disabled={!!busy} onClick={()=>call(visitor.id,{resource:'visitor-pass',registrationId:visitor.id})}><TicketCheck size={16}/> Re-send pass email</button></div>:<button disabled={!!busy} onClick={()=>call(visitor.id,{resource:'visitor-pass',registrationId:visitor.id})}><TicketCheck size={16}/> Issue pass &amp; email</button>}</article>; }):<Empty icon={Users} text="No visitor registrations have arrived."/>}</section>}
        {active==='sponsors'&&<section className="ix-admin-list" aria-label="Sponsorship enquiries">{records.sponsors.length?records.sponsors.map(item=><article className="ix-admin-card" key={item.id}><span className="ix-admin-pill">{item.enquiry_status.replace('_',' ')}</span><span className="ix-admin-ref">{item.reference_id}</span><h2>{item.organisation}</h2><p>{item.contact_name} · <a href={`mailto:${item.email}`}>{item.email}</a> · {item.phone}</p><p>{item.sponsorship_interest}</p><p>Proposed contribution: {item.proposed_contribution||'Not specified'}</p><div className="ix-admin-tools ix-admin-sponsor-form"><label>Status<select value={sponsorDrafts[item.id]?.status??item.enquiry_status} onChange={event=>setSponsorDrafts({...sponsorDrafts,[item.id]:{...sponsorDrafts[item.id],status:event.target.value}})}>{['new','under_review','in_discussion','closed'].map(value=><option key={value}>{value}</option>)}</select></label><label>Follow-up notes<textarea value={sponsorDrafts[item.id]?.notes??item.follow_up_notes??''} onChange={event=>setSponsorDrafts({...sponsorDrafts,[item.id]:{...sponsorDrafts[item.id],notes:event.target.value}})}/></label><button disabled={!!busy} onClick={()=>call(item.id,{resource:'sponsor',id:item.id,status:sponsorDrafts[item.id]?.status??item.enquiry_status,followUpStatus:'contacted',followUpNotes:sponsorDrafts[item.id]?.notes??item.follow_up_notes??''})}><Check size={15}/> Save &amp; log follow-up</button></div><a className="ix-admin-whatsapp" target="_blank" rel="noreferrer" href={`https://wa.me/${item.phone.replace(/\D/g,'')}?text=${encodeURIComponent(`Hello ${item.contact_name}, following up on your AARAMBH INNOVEX sponsorship enquiry ${item.reference_id}.` )}`}>Open WhatsApp follow-up</a></article>):<Empty icon={ClipboardList} text="No sponsorship enquiries have arrived."/>}</section>}
        {active==='stalls'&&<section className="ix-admin-stalls"><p>Pending applications are temporary holds. A stall is booked only after an admin verifies payment and explicitly confirms the application.</p><div className="ix-admin-stall-grid">{records.stalls.map(stall=><article key={stall.id} className={`ix-admin-stall ${stall.availability_status}`}><strong>{stall.stall_number}</strong><span>{stall.category}</span><small>{stall.availability_status}</small><b>{stall.category==='startup'?'₹6,000':'₹4,000'}</b></article>)}</div></section>}
      </>}
    </main>
  </div>;
}

function Empty({text}){return <div className="ix-admin-empty">{text}</div>;}
