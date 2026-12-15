import { createHash } from 'node:crypto';

const inbox = 'aarambh.community.team@gmail.com';
const maxBytes = 32768;
const retryMessage = 'We could not complete the submission yet. Your answers are still in the form; please retry shortly.';
const specs = {
  startup: [
    ['businessName','Startup / company name',true,180], ['founderName','Founder / contact name',true,120], ['email','Email address',true,254],
    ['phone','Phone number',true,40], ['website','Website / product link',false,1000], ['industry','Industry',true,160],
    ['productStage','Product stage',true,40], ['businessAddress','Business address',true,600], ['teamSize','Team size',true,20],
    ['productDescription','Product and what you are building',true,2400], ['equipment','Equipment you will bring',false,1600], ['electricity','Electricity required?',true,8],
  ],
  food: [
    ['businessName','Business / brand name',true,180], ['contactName','Owner / contact name',true,120], ['email','Email address',true,254],
    ['phone','Phone number',true,40], ['businessAddress','Business address',true,600], ['menu','Food and menu details',true,2400], ['equipment','Cooking / serving equipment',true,1600],
    ['electricity','Electricity required?',true,8], ['foodSafety','Food safety / licence details',false,600],
  ],
  visitor: [
    ['name','Full name',true,120], ['email','Email address',true,254], ['phone','Phone number',true,40],
    ['organisation','College / organisation',false,180], ['visitorCategory','Visitor category',true,40],
  ],
  sponsor: [
    ['organisation','Organisation name',true,180], ['contactName','Contact person',true,120], ['email','Work email',true,254],
    ['phone','Phone number',true,40], ['interest','Sponsorship interest',true,2400], ['contribution','Proposed contribution / support',false,400],
  ],
};
const visitorCategories = new Set(['Student','Founder','Professional','Investor','Other']);
const productStages = new Set(['Idea','Prototype','MVP','Launched / early traction','Other']);
const teamSizes = new Set(['1–2','3–5','6–10','11 or more']);
const labels = Object.fromEntries(Object.values(specs).flatMap(items => items.map(([key,label]) => [key,label])));

function clean(value, max) {
  if (typeof value !== 'string') return null;
  return Array.from(value).filter(char => char.charCodeAt(0) >= 32 || char === '\n' || char === '\r' || char === '\t').join('').replace(/\r\n?/g,'\n').trim().slice(0,max);
}

function validate(body) {
  const kind = body.kind;
  if (!Object.hasOwn(specs, kind)) return { error: 'Choose a valid form.' };
  const data = {};
  for (const [key,label,required,max] of specs[kind]) {
    let value = clean(body[key], max);
    if (value === null) return { error: `Enter a valid ${label.toLowerCase()}.`, field: key };
    if (!['businessAddress','productDescription','equipment','menu','interest'].includes(key)) value=value.replace(/\s+/g,' ');
    if (required && !value) return { error: `${label} is required.`, field: key };
    if (typeof body[key] === 'string' && body[key].length > max) return { error: `${label} is too long.`, field: key };
    data[key] = value;
  }
  if (data.email && (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(data.email) || /[\r\n]/.test(body.email))) return { error: 'Enter a valid email address.', field: 'email' };
  if (data.phone) { const digits=data.phone.replace(/\D/g,''); if(!/^\+?[0-9\s().-]{7,25}$/.test(data.phone)||digits.length<7||digits.length>15)return {error:'Enter a valid phone number.',field:'phone'}; }
  if (data.electricity && !['Yes','No'].includes(data.electricity)) return { error: 'Choose whether electricity is required.', field: 'electricity' };
  if (kind==='startup'&&!productStages.has(data.productStage)) return { error: 'Choose a valid product stage.', field: 'productStage' };
  if (kind==='startup'&&!teamSizes.has(data.teamSize)) return { error: 'Choose a valid team size.', field: 'teamSize' };
  if (kind === 'visitor' && !visitorCategories.has(data.visitorCategory)) return { error: 'Choose a valid visitor category.', field: 'visitorCategory' };
  if (data.website) {
    try {
      const url = new URL(data.website);
      if (!['http:','https:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password) throw new Error('bad URL');
    } catch { return { error: 'Enter a valid public http:// or https:// website link.', field: 'website' }; }
  }
  let stallNumber;
  if (kind === 'startup' || kind === 'food') {
    stallNumber = clean(body.stallNumber, 3);
    if (!stallNumber || (kind === 'startup' ? !/^S(?:0[1-9]|[12][0-9]|30)$/.test(stallNumber) : !/^F(?:0[1-9]|10)$/.test(stallNumber))) return { error: 'Choose an available stall from the map.', field: 'stallNumber' };
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.submissionKey || '')) return { error: 'Please refresh the form and try again.' };
  return { data, stallNumber };
}

function sameOrigin(req) {
  if (!req.headers.origin) return true;
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}

export function createInnovexHandler({ env = process.env, fetcher = fetch, now = Date.now } = {}) {
  const attempts = new Map();
  return async function handler(req,res) {
    res.setHeader('Cache-Control','no-store');
    const respond = (code,data) => res.status(code).json(data);
    const method = req.method;
    if (method === 'OPTIONS') { res.setHeader('Allow','GET, POST, OPTIONS'); return respond(204,{}); }
    if (!['GET','POST'].includes(method)) { res.setHeader('Allow','GET, POST'); return respond(405,{message:'Use GET for stall availability or POST to submit a form.'}); }
    if (!sameOrigin(req)) return respond(403,{message:'Please submit this form from the AARAMBH event page.'});
    const dbUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/,'');
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!/^https:\/\/[^/]+\.supabase\.co$/i.test(dbUrl) || !serviceKey) return respond(503,{message:'The Innovex application service is not configured yet.'});
    const db = async (path,options={}) => {
      const response = await fetcher(`${dbUrl}/rest/v1/${path}`,{...options,headers:{apikey:serviceKey,Authorization:`Bearer ${serviceKey}`,...(options.headers||{})}});
      const text = await response.text();
      let data = null; try { data = text ? JSON.parse(text) : null; } catch {}
      if (!response.ok) { const error = new Error(data?.message || 'Database request failed'); error.code=data?.code; error.status=response.status; throw error; }
      return data;
    };
    if (method === 'GET') {
      if (req.query?.resource !== 'stalls') return respond(400,{message:'Unknown Innovex resource.'});
      try {
        const rows = await db('innovex_stalls?select=stall_number,category,availability_status,temporary_hold_expires_at&order=stall_number.asc');
        const time = now();
        const stalls = (rows || []).map(row => ({...row,availability_status:row.availability_status === 'pending' && row.temporary_hold_expires_at && Date.parse(row.temporary_hold_expires_at) <= time ? 'available' : row.availability_status}));
        return respond(200,{stalls});
      } catch { return respond(503,{message:'Stall availability is temporarily unavailable.'}); }
    }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return respond(415,{message:'Send the form as JSON.'});
    if (Number(req.headers['content-length']) > maxBytes) return respond(413,{message:'This submission is too large.'});
    let body;
    try {
      const raw = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? req.body.toString() : JSON.stringify(req.body);
      if (!raw || Buffer.byteLength(raw)>maxBytes) return respond(413,{message:'This submission is too large or empty.'});
      body=JSON.parse(raw);
      if (!body || Array.isArray(body) || typeof body!=='object') throw new Error('bad body');
    } catch { return respond(400,{message:'We could not read this submission.'}); }
    const timestamp=now();
    if (body.companySite || !Number.isFinite(Number(body.startedAt)) || timestamp-Number(body.startedAt)<1500) return respond(400,{message:'Please take a moment to review the form, then try again.'});
    const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
    const key=createHash('sha256').update(ip).digest('hex');
    for (const [candidate,entry] of attempts) if (entry.expires<=timestamp) attempts.delete(candidate);
    const entry=attempts.get(key)||{count:0,expires:timestamp+10*60*1000};
    if (entry.count>=8) { res.setHeader('Retry-After',String(Math.ceil((entry.expires-timestamp)/1000))); return respond(429,{message:'Too many attempts. Please wait before trying again.'}); }
    attempts.set(key,{...entry,count:entry.count+1});
    const validated=validate(body);
    if (validated.error) return respond(422,{message:validated.error,errors:validated.field?{[validated.field]:validated.error}:undefined});
    const from=(env.INNOVEX_FROM||env.PRODUCT_TESTING_FROM||'').trim();
    if (!env.RESEND_API_KEY || /[\r\n]/.test(from) || !/^[^<>]*<?[^\s<>@]+@(?:[a-z0-9-]+\.)*aarambh-community\.in>?$/i.test(from)) return respond(503,{message:retryMessage});
    const {data,stallNumber}=validated;
    const details={...data,kind:body.kind};
    const submissionHash=createHash('sha256').update(JSON.stringify({kind:body.kind,data,stallNumber:stallNumber||null})).digest('hex');
    const rpc=body.kind==='startup'||body.kind==='food'
      ? ['rpc/submit_innovex_exhibitor',{p_details:details,p_stall_number:stallNumber,p_submission_key:body.submissionKey,p_submission_hash:submissionHash}]
      : body.kind==='visitor'
        ? ['rpc/submit_innovex_visitor',{p_details:details,p_submission_key:body.submissionKey,p_submission_hash:submissionHash}]
        : ['rpc/submit_innovex_sponsor',{p_details:details,p_submission_key:body.submissionKey,p_submission_hash:submissionHash}];
    let saved;
    try { const result=await db(rpc[0],{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(rpc[1])}); saved=Array.isArray(result)?result[0]:result; }
    catch (error) {
      const conflict=error.code==='23505';
      if(error.code==='22023'&&error.message.includes('Submission key was already used')) return respond(409,{code:'idempotency_mismatch',message:'Your saved submission key belongs to earlier form details. Retry once to save these updated answers.'});
      return respond(conflict?409:422,{message:conflict?(error.message.includes('pending')||error.message.includes('booked')?error.message:'This submission is already recorded or the selected stall is no longer available.'):error.status===400?error.message:'We could not save this submission. Please try again.'});
    }
    if (!saved?.reference_id) return respond(502,{message:retryMessage});
    const reference=saved.reference_id;
    const name=data.name||data.founderName||data.contactName||data.organisation;
    const subjects={
      startup:`[AARAMBH] Startup Exhibitor Application — ${data.businessName}`,
      food:`[AARAMBH] Food Exhibitor Application — ${data.businessName}`,
      visitor:`[AARAMBH] Visitor Registration — ${data.name}`,
      sponsor:`[AARAMBH] Sponsorship Enquiry — ${data.organisation}`,
    };
    const detailsText=Object.entries(data).map(([key,value])=>`${labels[key]}:\n${value||'Not provided'}`).join('\n\n');
    const fee=body.kind==='startup'?'₹6,000':body.kind==='food'?'₹4,000':body.kind==='visitor'?'Free':'Enquiry only';
    const emails=[
      {to:[inbox],reply_to:data.email,subject:subjects[body.kind],text:`AARAMBH INNOVEX 2026 — ${body.kind} submission\nReference: ${reference}\n${stallNumber?`Selected stall: ${stallNumber} (pending review)\n`:''}Fee: ${fee}\n\n${detailsText}`},
      {to:[data.email],subject:`AARAMBH INNOVEX 2026 — submission received (${reference})`,text:`Hello ${name},\n\nWe received your ${body.kind==='visitor'?'visitor registration':body.kind==='sponsor'?'sponsorship enquiry':`${body.kind} exhibitor application`} for AARAMBH INNOVEX 2026.\n\nReference: ${reference}\n${stallNumber?`Requested stall: ${stallNumber} (not confirmed)\n`:''}Fee: ${fee}\n\nThe AARAMBH team will review your submission and contact you. A stall is not booked or confirmed by this application. Please keep this reference for follow-up.\n\nAARAMBH Community`},
    ];
    const table=body.kind==='startup'||body.kind==='food'?'innovex_exhibitor_applications':body.kind==='visitor'?'innovex_visitor_registrations':'innovex_sponsor_enquiries';
    const processDelivery=async(messageType,email)=>{
      const deliveryFilter=`submission_kind=eq.${encodeURIComponent(body.kind)}&submission_key=eq.${encodeURIComponent(body.submissionKey)}&message_type=eq.${messageType}`;
      let claim;
      try {
        claim=await db('rpc/claim_innovex_email_delivery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_submission_kind:body.kind,p_submission_key:body.submissionKey,p_message_type:messageType})});
      } catch { return {status:'unavailable',retryable:true}; }
      if(!claim?.should_send)return {status:claim?.status||'unavailable',retryAfterSeconds:claim?.retry_after_seconds,retryable:claim?.status==='failed'||claim?.status==='sending'};
      let requestPayload;
      try {
        // Freeze the provider body on first attempt so a later retry uses the
        // exact same sender, recipient, subject, and content with its key.
        await db(`innovex_email_deliveries?${deliveryFilter}&request_payload=is.null`,{method:'PATCH',headers:{'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify({request_payload:JSON.stringify({from,...email}),updated_at:new Date(timestamp).toISOString()})});
        const rows=await db(`innovex_email_deliveries?select=request_payload&${deliveryFilter}&limit=1`);
        requestPayload=rows?.[0]?.request_payload;
        if(!requestPayload)return {status:'sending',retryAfterSeconds:30,retryable:true};
      } catch { return {status:'sending',retryAfterSeconds:30,retryable:true}; }
      const requestBody=requestPayload;
      let response,result;
      try {
        response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':claim.idempotency_key},body:requestBody,signal:AbortSignal.timeout(10000)});
        result=await response.json();
      } catch {
        await db('rpc/finish_innovex_email_delivery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_submission_kind:body.kind,p_submission_key:body.submissionKey,p_message_type:messageType,p_idempotency_key:claim.idempotency_key,p_result:'uncertain',p_provider_email_id:null,p_error:'Provider response could not be confirmed.'})}).catch(()=>{});
        return {status:'sending',retryAfterSeconds:30,retryable:true};
      }
      const accepted=response.ok&&typeof result?.id==='string'&&Boolean(result.id.trim());
      const concurrent= response.status===409 && result?.name==='concurrent_idempotent_requests';
      const uncertain= !accepted && (response.status>=500 || response.status===408 || response.status===409 || concurrent || (response.ok&&!result?.id));
      const outcome=accepted?'sent':uncertain?'uncertain':'failed';
      const safeError=accepted?null:typeof result?.message==='string'?result.message.slice(0,500):'Email provider rejected this message.';
      try {
        await db('rpc/finish_innovex_email_delivery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_submission_kind:body.kind,p_submission_key:body.submissionKey,p_message_type:messageType,p_idempotency_key:claim.idempotency_key,p_result:outcome,p_provider_email_id:accepted?result.id:null,p_error:safeError})});
      } catch {
        return {status:accepted||uncertain?'sending':'failed',retryAfterSeconds:accepted||uncertain?30:undefined,retryable:true};
      }
      return {status:outcome==='uncertain'?'sending':outcome,retryAfterSeconds:outcome==='uncertain'?30:undefined,retryable:outcome!=='sent'};
    };

    // Each recipient has its own outbox row and idempotency key. Always attempt
    // both independently; a failure for one address never rolls back or resends
    // the message already recorded as sent for the other address.
    const messageTypes=['organizer','applicant'];
    const attemptResults={};
    for(let index=0;index<emails.length;index++){
      attemptResults[messageTypes[index]]=await processDelivery(messageTypes[index],emails[index]);
    }

    let deliveries=[];
    try {
      deliveries=await db(`innovex_email_deliveries?select=message_type,status,attempt_count,last_error&submission_kind=eq.${encodeURIComponent(body.kind)}&submission_key=eq.${encodeURIComponent(body.submissionKey)}`)||[];
    } catch {}
    const delivery=Object.fromEntries(messageTypes.map(type=>{
      const row=deliveries.find(item=>item.message_type===type);
      return [type,{status:row?.status||'unavailable',attemptCount:row?.attempt_count||0,retryAfterSeconds:attemptResults[type]?.retryAfterSeconds}];
    }));
    const complete=messageTypes.every(type=>delivery[type].status==='sent');
    const needsReview=messageTypes.some(type=>delivery[type].status==='unknown');
    const summary=complete?'sent':messageTypes.some(type=>delivery[type].status==='failed'||delivery[type].status==='unknown')?'failed':'pending';
    await db(`${table}?submission_key=eq.${encodeURIComponent(body.submissionKey)}`,{method:'PATCH',headers:{'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify({email_status:summary,email_sent_at:complete?new Date(timestamp).toISOString():null,updated_at:new Date(timestamp).toISOString()})}).catch(()=>{});
    return respond(200,{
      success:true,
      reference,
      submission:{status:'saved',reference,alreadySubmitted:saved.already_submitted===true},
      emailDelivery:{complete,messages:delivery,retryable:messageTypes.some(type=>delivery[type].status==='failed'||delivery[type].status==='sending'||delivery[type].status==='pending'||delivery[type].status==='unavailable'),manualReviewRequired:needsReview},
    });
  };
}
