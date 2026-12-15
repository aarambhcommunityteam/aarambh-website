import QRCode from 'qrcode';

const inbox='aarambh.community.team@gmail.com';

export function createInnovexAdminHandler({ env=process.env, fetcher=fetch }={}) {
  return async function handler(req,res) {
    res.setHeader('Cache-Control','no-store');
    const respond=(code,data)=>res.status(code).json(data);
    if (!['GET','POST'].includes(req.method)) { res.setHeader('Allow','GET, POST'); return respond(405,{message:'Use GET to load the dashboard or POST to manage an application.'}); }
    if (req.headers.origin) { try { if (new URL(req.headers.origin).host!==req.headers.host) throw new Error(); } catch { return respond(403,{message:'Please use the Innovex admin page.'}); } }
    const base=(env.SUPABASE_URL||env.VITE_SUPABASE_URL||'').replace(/\/$/,'');
    const secret=env.SUPABASE_SERVICE_ROLE_KEY;
    const publicKey=env.VITE_SUPABASE_PUBLISHABLE_KEY;
    const token=/^Bearer\s+(.+)$/i.exec(req.headers.authorization||'')?.[1];
    if (!/^https:\/\/[^/]+\.supabase\.co$/i.test(base)||!secret||!publicKey||!token) return respond(401,{message:'Sign in with an authorized AARAMBH admin account.'});
    const db=async(path,options={})=>{
      const result=await fetcher(`${base}/rest/v1/${path}`,{...options,headers:{apikey:secret,Authorization:`Bearer ${secret}`,...(options.headers||{})}});
      const content=await result.text(); let data=null; try {data=content?JSON.parse(content):null;}catch{}
      if(!result.ok){const err=new Error(data?.message||'Database request failed');err.status=result.status;err.code=data?.code;throw err;} return data;
    };
    const auth=await fetcher(`${base}/auth/v1/user`,{headers:{apikey:publicKey,Authorization:`Bearer ${token}`} });
    if(!auth.ok) return respond(401,{message:'Your admin session has expired. Sign in again.'});
    const user=await auth.json();
    let admins;
    try { admins=await db(`admin_users?select=user_id,role&user_id=eq.${encodeURIComponent(user.id)}&limit=1`); }
    catch { return respond(503,{message:'Admin access could not be verified.'}); }
    if(!admins?.length||!['super_admin','admin'].includes(admins[0].role)) return respond(403,{message:'This dashboard is available to AARAMBH admins only.'});
    if(req.method==='GET'){
      try {
        const [applications,visitors,sponsors,payments,passes,stalls]=await Promise.all([
          db('innovex_exhibitor_applications?select=*&order=created_at.desc'),
          db('innovex_visitor_registrations?select=*&order=created_at.desc'),
          db('innovex_sponsor_enquiries?select=*&order=created_at.desc'),
          db('innovex_payments?select=*&order=created_at.desc'),
          db('innovex_visitor_passes?select=*&order=issued_at.desc'),
          db('innovex_stalls?select=*&order=stall_number.asc'),
        ]);
        return respond(200,{applications,visitors,sponsors,payments,passes,stalls});
      }catch{return respond(503,{message:'We could not load the Innovex records.'});}
    }
    let body;
    try { body=typeof req.body==='string'?JSON.parse(req.body):req.body; if(!body||Array.isArray(body)||typeof body!=='object')throw new Error(); }
    catch{return respond(400,{message:'We could not read this admin action.'});}
    try {
      const adminId=user.id;
      if(body.resource==='application'){
        if(!/^[0-9a-f-]{36}$/i.test(body.id||'')) return respond(400,{message:'Choose a valid application.'});
        const action=body.action;
        if(!['review','approve','reject','confirm','quote','follow_up'].includes(action))return respond(422,{message:'Choose a valid application action.'});
        const quoteRef=action==='quote'?(String(body.quoteReference||'').trim()||`Q-${String(body.applicationReference||body.id).slice(0,48)}`):null;
        const quoteAmount=action==='quote'?Number(body.quoteAmount):null;
        if(action==='quote'&&(!Number.isSafeInteger(quoteAmount)||quoteAmount<0))return respond(422,{message:'Enter a valid quotation amount in rupees.'});
        const data=await db('rpc/admin_transition_innovex_application',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_application_id:body.id,p_action:action,p_admin_id:adminId,p_notes:typeof body.notes==='string'?body.notes.slice(0,4000):null,p_quote_reference:quoteRef,p_quote_amount_inr:quoteAmount})});
        if(action==='quote'){
          if(!env.RESEND_API_KEY||!validSender(env.INNOVEX_FROM||env.PRODUCT_TESTING_FROM))return respond(503,{message:'The quotation was saved, but the verified email sender is not configured. Configure it and retry the quotation.'});
          const stalls=await db(`innovex_stalls?select=stall_number&id=eq.${encodeURIComponent(data.selected_stall_id)}&limit=1`);
          const stallNumber=stalls?.[0]?.stall_number||'pending allocation';
          const response=await sendEmail(fetcher,env,`innovex-quote/${quoteRef}`,{to:[data.applicant_email],subject:`[AARAMBH] Innovex stall quotation — ${quoteRef}`,text:`Hello ${data.applicant_name},\n\nAARAMBH INNOVEX 2026 quotation\nQuotation reference: ${quoteRef}\nApplication: ${data.reference_id}\nRequested stall: ${stallNumber}\nAmount: ₹${quoteAmount.toLocaleString('en-IN')}\n\nThis quotation is not confirmation of a stall. Stall allocation requires manual payment verification and explicit organiser confirmation.\n\nAARAMBH Community`});
          if(!response)return respond(502,{message:'Quotation saved, but email sending failed. Retry to issue it.'});
        }
        return respond(200,{success:true,record:data});
      }
      if(body.resource==='payment'){
        if(!/^[0-9a-f-]{36}$/i.test(body.applicationId||''))return respond(400,{message:'Choose a valid exhibitor application.'});
        const amount=Number(body.amount);
        if(!Number.isSafeInteger(amount)||amount<=0)return respond(422,{message:'Enter the verified payment amount in rupees.'});
        const data=await db('rpc/admin_record_innovex_payment',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_application_id:body.applicationId,p_amount_inr:amount,p_payment_method:String(body.method||'Manual').slice(0,80),p_transaction_reference:String(body.transactionReference||'').slice(0,240),p_verification_details:String(body.details||'').slice(0,2000),p_verify:body.verify===true,p_admin_id:adminId})});
        return respond(200,{success:true,record:data});
      }
      if(body.resource==='visitor-pass'){
        if(!/^[0-9a-f-]{36}$/i.test(body.registrationId||''))return respond(400,{message:'Choose a valid visitor registration.'});
        const data=await db('rpc/admin_issue_innovex_visitor_pass',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_registration_id:body.registrationId,p_admin_id:adminId})});
        if(!env.RESEND_API_KEY||!validSender(env.INNOVEX_FROM||env.PRODUCT_TESTING_FROM))return respond(503,{message:'The pass was created, but the verified email sender is not configured.'});
        const qrPng=await QRCode.toBuffer(data.pass.qr_code_identifier,{type:'png',width:420,margin:2,errorCorrectionLevel:'M'});
        const emailResult=await sendEmail(fetcher,env,`innovex-pass/${data.pass.pass_id}`,{to:[data.visitor.email],subject:`[AARAMBH] Your INNOVEX 2026 visitor pass — ${data.pass.pass_id}`,text:`Hello ${data.visitor.name},\n\nYour free visitor pass for AARAMBH INNOVEX 2026 is issued.\nPass ID: ${data.pass.pass_id}\nThe QR code is shown below and attached as a PNG.\n\nEvent dates: 28–29 December 2026, VBIT Campus, Hyderabad.\n\nAARAMBH Community`,html:`<div style="font-family:Arial,sans-serif;color:#11152e;max-width:560px;margin:auto"><h1 style="font-size:22px">AARAMBH INNOVEX 2026</h1><p>Hello ${escapeHtml(data.visitor.name)},</p><p>Your free visitor pass is issued.</p><p><strong>Pass ID: ${escapeHtml(data.pass.pass_id)}</strong></p><p><img src="cid:innovex-pass-qr" width="280" height="280" alt="Visitor pass QR code" /></p><p>Event: 28–29 December 2026 · VBIT Campus, Hyderabad</p><p>Show this pass QR at the event entrance.</p><p>AARAMBH Community</p></div>`,attachments:[{filename:`${data.pass.pass_id}.png`,content:qrPng.toString('base64'),content_type:'image/png',content_id:'innovex-pass-qr'}]});
        if(!emailResult)return respond(502,{message:'The pass was created, but email sending failed. Retry to send it.'});
        return respond(200,{success:true,record:data});
      }
      if(body.resource==='sponsor'){
        if(!/^[0-9a-f-]{36}$/i.test(body.id||''))return respond(400,{message:'Choose a valid sponsorship enquiry.'});
        if(body.status&&!['new','under_review','in_discussion','closed'].includes(body.status))return respond(422,{message:'Choose a valid enquiry status.'});
        if(body.followUpStatus&&!['not_started','pending','contacted','completed'].includes(body.followUpStatus))return respond(422,{message:'Choose a valid follow-up status.'});
        const data=await db('rpc/admin_update_innovex_sponsor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_enquiry_id:body.id,p_status:body.status||null,p_notes:typeof body.notes==='string'?body.notes.slice(0,4000):null,p_follow_up_status:body.followUpStatus||null,p_follow_up_notes:typeof body.followUpNotes==='string'?body.followUpNotes.slice(0,4000):null,p_admin_id:adminId})});
        return respond(200,{success:true,record:data});
      }
      return respond(400,{message:'Choose a supported Innovex admin action.'});
    }catch(error){
      if(error.code==='23505')return respond(409,{message:error.message||'That stall cannot be confirmed because it is no longer available.'});
      if(error.status===404||error.code==='P0002')return respond(404,{message:'The selected Innovex record was not found.'});
      if(error.status===400||error.code==='22023')return respond(422,{message:error.message||'That action cannot be completed for this record.'});
      return respond(503,{message:'The Innovex admin action could not be completed.'});
    }
  };
}

function validSender(value='') { return typeof value==='string'&&!/[\r\n]/.test(value)&&/^[^<>]*<?[^\s<>@]+@(?:[a-z0-9-]+\.)*aarambh-community\.in>?$/i.test(value); }
function escapeHtml(value='') { return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
async function sendEmail(fetcher,env,key,email){
  try{
    const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({from:env.INNOVEX_FROM||env.PRODUCT_TESTING_FROM,...email}),signal:AbortSignal.timeout(10000)});
    const result=await response.json();return response.ok&&typeof result?.id==='string'&&Boolean(result.id.trim());
  }catch{return false;}
}
