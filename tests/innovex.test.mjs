import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createInnovexHandler } from '../server/innovex.mjs';
import { createInnovexAdminHandler } from '../server/innovexAdmin.mjs';
import { getEmailDeliveryView, submitInnovexApplication } from '../src/components/innovex/submission.mjs';

const now=1_800_000_000_000;
const env={SUPABASE_URL:'https://existing-project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'server-secret',VITE_SUPABASE_PUBLISHABLE_KEY:'public-key',RESEND_API_KEY:'re_test',INNOVEX_FROM:'AARAMBH <innovex@aarambh-community.in>'};
const goodKey='24a5210a-518b-4d2f-9464-a94051845002';
const fixtures={
  startup:{kind:'startup',businessName:'Bright Labs',founderName:'Anya Founder',email:'anya@example.com',phone:'+91 98765 43210',website:'https://bright.example',industry:'Education',productStage:'MVP',businessAddress:'Hyderabad',teamSize:'3–5',productDescription:'A learning tool',equipment:'Laptop',electricity:'Yes',stallNumber:'S01'},
  food:{kind:'food',businessName:'Tasty Foods',contactName:'Ravi Owner',email:'ravi@example.com',phone:'+91 98765 43211',businessAddress:'Hyderabad',menu:'Snacks and drinks',equipment:'Induction cooker',electricity:'Yes',foodSafety:'FSSAI pending',stallNumber:'F01'},
  visitor:{kind:'visitor',name:'Nina Visitor',email:'nina@example.com',phone:'+91 98765 43212',organisation:'VBIT',visitorCategory:'Student'},
  sponsor:{kind:'sponsor',organisation:'North Star',contactName:'Sam Contact',email:'sam@example.com',phone:'+91 98765 43213',interest:'Support student founders',contribution:'Mentors and prizes'},
};
function response(status,data){return new Response(data===null?null:JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});}
function fakeRes(){return{headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.statusCode=code;return this;},json(data){this.body=data;return data;}};}
async function invoke(handler,{method='POST',body,query={},headers={}}={}){
  const req={method,body:body===undefined?undefined:JSON.stringify(body),query,headers:{host:'aarambh-community.in',origin:'https://aarambh-community.in','content-type':'application/json','content-length':body?Buffer.byteLength(JSON.stringify(body)):0,...headers},socket:{remoteAddress:'127.0.0.1'}};
  const res=fakeRes();await handler(req,res);return res;
}
function submissionHarness(calls,{rpcResult=[{reference_id:'IXV-261215-ABC123'}],rpcError=null,providerOutcomes=[]}={}){
  const state={created:0,rpcCalls:0,time:now,providerAccepted:[],deliveries:{},reference:rpcResult[0]?.reference_id||'IXE-TEST-123'};
  const fetcher=async(input,options={})=>{
    const url=String(input);calls.push({url,options});
    if(url.includes('/rpc/submit_innovex_')){
      if(rpcError)return response(409,rpcError);
      state.rpcCalls++;
      const alreadySubmitted=state.created>0;
      if(!alreadySubmitted){
        state.created++;
        state.deliveries={organizer:{message_type:'organizer',status:'pending',attempt_count:0,request_payload:null},applicant:{message_type:'applicant',status:'pending',attempt_count:0,request_payload:null}};
      }
      return response(200,[{reference_id:state.reference,already_submitted:alreadySubmitted}]);
    }
    if(url.includes('/rpc/claim_innovex_email_delivery')){
      const body=JSON.parse(options.body);const row=state.deliveries[body.p_message_type];
      if(!row)return response(404,{message:'delivery missing'});
      if(row.status==='sent'||row.status==='unknown')return response(200,{status:row.status,should_send:false});
      if(row.status==='sending'){
        if(row.attempt_started_at>state.time-30_000)return response(200,{status:'sending',should_send:false,retry_after_seconds:30});
        if(row.idempotency_key_created_at<=state.time-23*60*60*1000){row.status='unknown';return response(200,{status:'unknown',should_send:false});}
        row.attempt_started_at=state.time;
        return response(200,{status:'sending',should_send:true,idempotency_key:row.idempotency_key});
      }
      row.attempt_count++;
      row.status='sending';row.attempt_started_at=state.time;row.idempotency_key_created_at=state.time;
      row.idempotency_key=`innovex/test/${body.p_submission_key}/${body.p_message_type}/${row.attempt_count}`;
      return response(200,{status:'sending',should_send:true,idempotency_key:row.idempotency_key});
    }
    if(url.includes('/rpc/finish_innovex_email_delivery')){
      const body=JSON.parse(options.body);const row=state.deliveries[body.p_message_type];
      if(!row||row.idempotency_key!==body.p_idempotency_key)return response(200,false);
      if(body.p_result==='uncertain'){row.status='sending';row.attempt_started_at=state.time;}
      else {row.status=body.p_result;if(body.p_result==='sent'){row.provider_email_id=body.p_provider_email_id;row.request_payload=null;}}
      row.last_error=body.p_error;
      return response(200,true);
    }
    if(url==='https://api.resend.com/emails'){
      const idempotencyKey=options.headers['Idempotency-Key'];
      const previous=state.providerAccepted.find(item=>item.key===idempotencyKey);
      if(previous)return response(200,{id:previous.id});
      const outcome=providerOutcomes.shift()||{ok:true,id:`email-${calls.length}`};
      if(outcome.throwWithoutAccept)throw new Error('network timeout');
      if(outcome.throwAfterAccept){state.providerAccepted.push({key:idempotencyKey,id:outcome.id||`email-${calls.length}`});throw new Error('response lost');}
      if(outcome.ok){const id=outcome.id||`email-${calls.length}`;state.providerAccepted.push({key:idempotencyKey,id});return response(200,{id});}
      return response(outcome.status||400,{name:outcome.name||'provider_error',message:outcome.message||'rejected'});
    }
    if(url.includes('/innovex_email_deliveries?')){
      const messageType=/message_type=eq\.([^&]+)/.exec(url)?.[1];const row=state.deliveries[messageType];
      if(options.method==='PATCH'){
        if(row&&!row.request_payload&&url.includes('request_payload=is.null'))row.request_payload=JSON.parse(options.body).request_payload;
        return response(204,null);
      }
      if(url.includes('select=request_payload'))return response(200,row?[{request_payload:row.request_payload}]:[]);
      return response(200,Object.values(state.deliveries));
    }
    if(url.includes('/rest/v1/'))return response(204,null);
    throw new Error(`Unexpected request ${url}`);
  };
  return {fetcher,state};
}
function databaseEmailFetcher(calls,options={}){return submissionHarness(calls,options).fetcher;}

for(const [kind,payload] of Object.entries(fixtures)){
  test(`${kind} form validates, saves once, and sends organiser plus applicant emails`,async()=>{
    const calls=[];
    const handler=createInnovexHandler({env,now:()=>now,fetcher:databaseEmailFetcher(calls,{rpcResult:[{reference_id:`IX${kind}-20261215`}]})});
    const result=await invoke(handler,{body:{...payload,startedAt:now-2500,submissionKey:goodKey}});
    assert.equal(result.statusCode,200);assert.equal(result.body.success,true);assert.equal(result.body.reference,`IX${kind}-20261215`);
    const rpc=calls.find(call=>call.url.includes('/rpc/'));
    assert.ok(rpc);
    const emailCalls=calls.filter(call=>call.url==='https://api.resend.com/emails');
    assert.equal(emailCalls.length,2);
    const adminMessage=JSON.parse(emailCalls[0].options.body);
    const applicantMessage=JSON.parse(emailCalls[1].options.body);
    assert.deepEqual(adminMessage.to,['aarambh.community.team@gmail.com']);
    assert.equal(adminMessage.reply_to,payload.email);
    assert.ok(adminMessage.text.includes(payload.email));
    assert.deepEqual(applicantMessage.to,[payload.email]);
    assert.match(emailCalls[0].options.headers['Idempotency-Key'],new RegExp(goodKey));
    assert.ok(calls.some(call=>call.options.method==='PATCH'&&JSON.parse(call.options.body).email_status==='sent'));
  });
}

test('startup and food require a category-correct selected stall',async()=>{
  const calls=[];const handler=createInnovexHandler({env,now:()=>now,fetcher:databaseEmailFetcher(calls)});
  for(const [kind,payload,stallNumber] of [['startup',fixtures.startup,'F01'],['food',fixtures.food,'S01']]){
    const result=await invoke(handler,{body:{...payload,stallNumber,startedAt:now-2500,submissionKey:goodKey}});
    assert.equal(result.statusCode,422);assert.equal(calls.length,0);
  }
});

test('one-line fields are normalized before reaching email subjects and phone numbers are checked',async()=>{
  const calls=[];const handler=createInnovexHandler({env,now:()=>now,fetcher:databaseEmailFetcher(calls,{rpcResult:[{reference_id:'IXE-SANITIZED-1'}]})});
  const result=await invoke(handler,{body:{...fixtures.startup,businessName:'Bright\nLabs',startedAt:now-2500,submissionKey:goodKey}});
  assert.equal(result.statusCode,200);
  const message=JSON.parse(calls.find(call=>call.url==='https://api.resend.com/emails').options.body);
  assert.match(message.subject,/Bright Labs/);assert.doesNotMatch(message.subject,/\r|\n/);
  const badPhone=await invoke(createInnovexHandler({env,now:()=>now,fetcher:databaseEmailFetcher([])}),{body:{...fixtures.visitor,phone:'123',startedAt:now-2500,submissionKey:goodKey}});
  assert.equal(badPhone.statusCode,422);
});

test('validation, origin, bot and missing-email configuration fail closed',async()=>{
  const calls=[];const handler=createInnovexHandler({env,now:()=>now,fetcher:databaseEmailFetcher(calls)});
  const invalid=await invoke(handler,{body:{...fixtures.visitor,email:'bad',startedAt:now-2500,submissionKey:goodKey}});
  assert.equal(invalid.statusCode,422);assert.equal(calls.length,0);
  const bot=await invoke(handler,{body:{...fixtures.visitor,companySite:'filled',startedAt:now-2500,submissionKey:goodKey}});
  assert.equal(bot.statusCode,400);
  const origin=await invoke(handler,{body:fixtures.visitor,headers:{origin:'https://other.example'}});
  assert.equal(origin.statusCode,403);
  const noMail=createInnovexHandler({env:{...env,RESEND_API_KEY:''},now:()=>now,fetcher:databaseEmailFetcher(calls)});
  const unavailable=await invoke(noMail,{body:{...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey}});
  assert.equal(unavailable.statusCode,503);assert.equal(calls.length,0);
});

test('both submission emails succeeding reports saved submission and complete delivery',async()=>{
  const calls=[];const harness=submissionHarness(calls);const handler=createInnovexHandler({env,now:()=>now,fetcher:harness.fetcher});
  const result=await invoke(handler,{body:{...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey}});
  assert.equal(result.statusCode,200);assert.equal(result.body.submission.status,'saved');assert.equal(result.body.emailDelivery.complete,true);
  assert.equal(result.body.emailDelivery.messages.organizer.status,'sent');assert.equal(result.body.emailDelivery.messages.applicant.status,'sent');
  assert.equal(harness.state.created,1);assert.equal(calls.filter(call=>call.url==='https://api.resend.com/emails').length,2);
});

test('organizer success and applicant failure retry only the applicant without duplicating the submission',async()=>{
  const calls=[];const harness=submissionHarness(calls,{providerOutcomes:[{ok:true,id:'organizer-accepted'},{ok:false,status:400,message:'rejected'}]});
  const handler=createInnovexHandler({env,now:()=>now,fetcher:harness.fetcher});
  const body={...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey};
  const first=await invoke(handler,{body});
  assert.equal(first.statusCode,200);assert.equal(first.body.success,true);assert.equal(first.body.submission.alreadySubmitted,false);
  assert.equal(first.body.emailDelivery.messages.organizer.status,'sent');assert.equal(first.body.emailDelivery.messages.applicant.status,'failed');
  const firstKeys=calls.filter(call=>call.url==='https://api.resend.com/emails').map(call=>call.options.headers['Idempotency-Key']);
  const retry=await invoke(handler,{body});
  assert.equal(retry.body.submission.alreadySubmitted,true);assert.equal(retry.body.emailDelivery.complete,true);
  const emailCalls=calls.filter(call=>call.url==='https://api.resend.com/emails');
  assert.equal(emailCalls.filter(call=>call.options.headers['Idempotency-Key'].includes('/organizer/')).length,1);
  assert.equal(emailCalls.filter(call=>call.options.headers['Idempotency-Key'].includes('/applicant/')).length,2);
  assert.equal(firstKeys[0],emailCalls[0].options.headers['Idempotency-Key']);
  assert.notEqual(firstKeys[1],emailCalls[2].options.headers['Idempotency-Key']);
  assert.equal(harness.state.created,1);
});

test('organizer failure and applicant success retries only the organizer',async()=>{
  const calls=[];const harness=submissionHarness(calls,{providerOutcomes:[{ok:false,status:400,message:'rejected'},{ok:true,id:'applicant-accepted'}]});
  const handler=createInnovexHandler({env,now:()=>now,fetcher:harness.fetcher});
  const body={...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey};
  const first=await invoke(handler,{body});
  assert.equal(first.body.emailDelivery.messages.organizer.status,'failed');assert.equal(first.body.emailDelivery.messages.applicant.status,'sent');
  const retry=await invoke(handler,{body});
  assert.equal(retry.body.emailDelivery.complete,true);
  const keys=calls.filter(call=>call.url==='https://api.resend.com/emails').map(call=>call.options.headers['Idempotency-Key']);
  assert.equal(keys.filter(key=>key.includes('/organizer/')).length,2);assert.equal(keys.filter(key=>key.includes('/applicant/')).length,1);
  assert.equal(harness.state.created,1);
});

test('both email failures remain retryable while the submission stays saved once',async()=>{
  const calls=[];const harness=submissionHarness(calls,{providerOutcomes:[{ok:false,status:400},{ok:false,status:400}]});
  const handler=createInnovexHandler({env,now:()=>now,fetcher:harness.fetcher});
  const result=await invoke(handler,{body:{...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey}});
  assert.equal(result.statusCode,200);assert.equal(result.body.submission.status,'saved');assert.equal(result.body.emailDelivery.complete,false);
  assert.equal(result.body.emailDelivery.messages.organizer.status,'failed');assert.equal(result.body.emailDelivery.messages.applicant.status,'failed');
  assert.equal(harness.state.created,1);assert.equal(calls.filter(call=>call.url==='https://api.resend.com/emails').length,2);
});

test('retrying a fully sent submission skips both messages and creates no duplicate record',async()=>{
  const calls=[];const harness=submissionHarness(calls);const handler=createInnovexHandler({env,now:()=>now,fetcher:harness.fetcher});
  const body={...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey};
  await invoke(handler,{body});const second=await invoke(handler,{body});
  assert.equal(second.statusCode,200);assert.equal(second.body.submission.alreadySubmitted,true);assert.equal(second.body.emailDelivery.complete,true);
  assert.equal(harness.state.created,1);assert.equal(harness.state.rpcCalls,2);assert.equal(calls.filter(call=>call.url==='https://api.resend.com/emails').length,2);
});

test('an ambiguous provider result reuses the same idempotency key within Resend retention',async()=>{
  const calls=[];const harness=submissionHarness(calls,{providerOutcomes:[{throwAfterAccept:true,id:'accepted-before-timeout'},{ok:true,id:'applicant-accepted'}]});
  const handler=createInnovexHandler({env,now:()=>now,fetcher:harness.fetcher});
  const body={...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey};
  const first=await invoke(handler,{body});
  assert.equal(first.body.emailDelivery.messages.organizer.status,'sending');assert.equal(first.body.emailDelivery.messages.applicant.status,'sent');
  const firstOrganizerKey=calls.find(call=>call.url==='https://api.resend.com/emails').options.headers['Idempotency-Key'];
  harness.state.time+=31_000;
  const retry=await invoke(handler,{body});
  const organizerCalls=calls.filter(call=>call.url==='https://api.resend.com/emails'&&call.options.headers['Idempotency-Key'].includes('/organizer/'));
  assert.equal(organizerCalls.length,2);assert.equal(organizerCalls[1].options.headers['Idempotency-Key'],firstOrganizerKey);
  assert.equal(harness.state.providerAccepted.filter(item=>item.key===firstOrganizerKey).length,1);
  assert.equal(retry.body.emailDelivery.complete,true);assert.equal(harness.state.created,1);
});

test('an ambiguous send older than the safe idempotency window is not sent automatically',async()=>{
  const calls=[];const harness=submissionHarness(calls,{providerOutcomes:[{throwAfterAccept:true,id:'accepted-before-timeout'},{ok:true,id:'applicant-accepted'}]});
  const handler=createInnovexHandler({env,now:()=>now,fetcher:harness.fetcher});
  const body={...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey};
  await invoke(handler,{body});
  harness.state.time+=24*60*60*1000;
  const result=await invoke(handler,{body});
  assert.equal(result.body.emailDelivery.manualReviewRequired,true);
  assert.equal(result.body.emailDelivery.messages.organizer.status,'unknown');
  assert.equal(calls.filter(call=>call.url==='https://api.resend.com/emails'&&call.options.headers['Idempotency-Key'].includes('/organizer/')).length,1);
  assert.equal(harness.state.created,1);
});

test('Resend idempotency cutoff is measured from key creation, not the latest retry',async()=>{
  const calls=[];const harness=submissionHarness(calls,{providerOutcomes:[{throwWithoutAccept:true},{ok:true,id:'applicant-accepted'},{throwWithoutAccept:true}]});
  const handler=createInnovexHandler({env,now:()=>now,fetcher:harness.fetcher});
  const body={...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey};
  await invoke(handler,{body});
  harness.state.time+=22*60*60*1000;
  const retry=await invoke(handler,{body});
  assert.equal(retry.body.emailDelivery.messages.organizer.status,'sending');
  harness.state.time+=2*60*60*1000;
  const expired=await invoke(handler,{body});
  assert.equal(expired.body.emailDelivery.messages.organizer.status,'unknown');
  assert.equal(expired.body.emailDelivery.manualReviewRequired,true);
  assert.equal(calls.filter(call=>call.url==='https://api.resend.com/emails'&&call.options.headers['Idempotency-Key'].includes('/organizer/')).length,2);
});

test('live stall endpoint reports actual rows and returns an unavailable error without secrets',async()=>{
  const handler=createInnovexHandler({env,fetcher:async()=>response(200,[{stall_number:'S01',category:'startup',availability_status:'pending',temporary_hold_expires_at:'2026-01-01T00:00:00.000Z'},{stall_number:'F01',category:'food',availability_status:'booked',temporary_hold_expires_at:null}]),now:()=>now});
  const result=await invoke(handler,{method:'GET',query:{resource:'stalls'}});
  assert.equal(result.statusCode,200);assert.equal(result.body.stalls[0].availability_status,'available');assert.equal(result.body.stalls[1].availability_status,'booked');
  const noKey=createInnovexHandler({env:{},fetcher:async()=>{throw new Error('must not call');}});
  const unavailable=await invoke(noKey,{method:'GET',query:{resource:'stalls'}});assert.equal(unavailable.statusCode,503);
});

test('duplicate selected stall conflicts and does not send email',async()=>{
  const calls=[];const handler=createInnovexHandler({env,now:()=>now,fetcher:databaseEmailFetcher(calls,{rpcError:{code:'23505',message:'That stall is currently pending review. Choose another available stall.'}})});
  const result=await invoke(handler,{body:{...fixtures.startup,startedAt:now-2500,submissionKey:goodKey}});
  assert.equal(result.statusCode,409);assert.match(result.body.message,/pending review/);assert.equal(calls.filter(call=>call.url==='https://api.resend.com/emails').length,0);
});

function authorizedAdminFetcher(calls,{role='admin',pass=false}={}){
  return async(input,options={})=>{
    const url=String(input);calls.push({url,options});
    if(url.endsWith('/auth/v1/user'))return response(200,{id:'11111111-1111-4111-8111-111111111111',email:'admin@aarambh-community.in'});
    if(url.includes('/rest/v1/admin_users?'))return response(200,[{user_id:'11111111-1111-4111-8111-111111111111',role}]);
    if(url.includes('/rpc/admin_issue_innovex_visitor_pass'))return response(200,{pass:{pass_id:'IXP-1234567890',qr_code_identifier:'opaque-qr-value'},visitor:{name:'Visitor <One>',email:'visitor@example.com'}});
    if(url==='https://api.resend.com/emails')return response(200,{id:'sent-pass'});
    if(url.includes('/rest/v1/'))return response(200,[]);
    throw new Error(`Unexpected request ${url}`);
  };
}

test('admin API rejects unauthenticated and non-admin users before exposing records',async()=>{
  const calls=[];const handler=createInnovexAdminHandler({env,fetcher:authorizedAdminFetcher(calls,{role:'editor'})});
  const missing=await invoke(handler,{method:'GET'});assert.equal(missing.statusCode,401);
  const editor=await invoke(handler,{method:'GET',headers:{authorization:'Bearer existing-session'}});assert.equal(editor.statusCode,403);
  assert.equal(calls.filter(call=>call.url.includes('/rest/v1/')).length,1);
});

test('admin-issued visitor pass includes an actual QR PNG in its email',async()=>{
  const calls=[];const handler=createInnovexAdminHandler({env,fetcher:authorizedAdminFetcher(calls)});
  const result=await invoke(handler,{method:'POST',headers:{authorization:'Bearer existing-session'},body:{resource:'visitor-pass',registrationId:'22222222-2222-4222-8222-222222222222'}});
  assert.equal(result.statusCode,200);assert.equal(result.body.success,true);
  const message=JSON.parse(calls.find(call=>call.url==='https://api.resend.com/emails').options.body);
  assert.equal(message.attachments[0].filename,'IXP-1234567890.png');
  assert.equal(message.attachments[0].content_type,'image/png');
  assert.ok(Buffer.from(message.attachments[0].content,'base64').subarray(0,4).equals(Buffer.from([137,80,78,71])));
  assert.match(message.html,/cid:innovex-pass-qr/);
  assert.match(message.html,/&lt;One&gt;/);
});

test('a visitor pass email failure can be retried without creating a second pass',async()=>{
  const calls=[];let emailAttempts=0;const base=authorizedAdminFetcher(calls);
  const fetcher=async(input,options={})=>{
    if(String(input)==='https://api.resend.com/emails'&&++emailAttempts===1){calls.push({url:String(input),options});return response(503,{message:'temporary provider error'});}
    return base(input,options);
  };
  const handler=createInnovexAdminHandler({env,fetcher});
  const request={method:'POST',headers:{authorization:'Bearer existing-session'},body:{resource:'visitor-pass',registrationId:'22222222-2222-4222-8222-222222222222'}};
  const first=await invoke(handler,request);assert.equal(first.statusCode,502);
  const second=await invoke(handler,request);assert.equal(second.statusCode,200);
  assert.equal(calls.filter(call=>call.url.includes('/rpc/admin_issue_innovex_visitor_pass')).length,2);
  assert.equal(emailAttempts,2);
});

test('proposed migration is additive, protects all seven tables, and serializes stall assignment',async()=>{
  const path=fileURLToPath(new URL('../supabase/migrations/202612150001_innovex_event.sql',import.meta.url));
  const sql=await readFile(path,'utf8');
  const tables=['innovex_stalls','innovex_exhibitor_applications','innovex_visitor_registrations','innovex_sponsor_enquiries','innovex_payments','innovex_visitor_passes','innovex_email_deliveries'];
  assert.deepEqual([...sql.matchAll(/create table public\.(innovex_[a-z_]+)/gi)].map(match=>match[1]),tables);
  for(const name of tables){assert.match(sql,new RegExp(`alter table public\\.${name} enable row level security`,'i'));}
  for(const name of tables.slice(0,6))assert.match(sql,new RegExp(`create policy innovex_[a-z_]+ on public\\.${name}`,'i'));
  assert.match(sql,/revoke all on[\s\S]*innovex_email_deliveries from public, anon, authenticated/i);
  assert.doesNotMatch(sql,/grant[\s\S]*innovex_email_deliveries to authenticated/i);
  assert.match(sql,/create function public\.claim_innovex_email_delivery\(p_submission_kind text,p_submission_key uuid,p_message_type text\)/i);
  assert.match(sql,/create function public\.finish_innovex_email_delivery\([\s\S]*\) returns boolean/i);
  assert.match(sql,/already_submitted boolean/i);
  assert.match(sql,/idempotency_key_created_at timestamptz/i);
  assert.match(sql,/insert into public\.innovex_email_deliveries[\s\S]*'organizer'[\s\S]*'applicant'/i);
  assert.doesNotMatch(sql,/\b(drop|truncate|delete from)\b/i);
  assert.match(sql,/where status = 'confirmed'/i);
  assert.match(sql,/for update/i);
  assert.match(sql,/to_regclass\('public\.innovex_stalls'\)/i);
});

test('client keeps the same submission key and payload when retrying partial email delivery',async()=>{
  const payload={...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey};const bodies=[];
  const partial={success:true,reference:'IXV-TEST',submission:{status:'saved',reference:'IXV-TEST',alreadySubmitted:false},emailDelivery:{complete:false,manualReviewRequired:false,messages:{organizer:{status:'sent'},applicant:{status:'failed'}}}};
  const complete={...partial,emailDelivery:{complete:true,manualReviewRequired:false,messages:{organizer:{status:'sent'},applicant:{status:'sent'}}}};
  const first=await submitInnovexApplication(payload,async(url,init)=>{assert.equal(url,'/api/innovex');bodies.push(JSON.parse(init.body));return response(200,partial);});
  assert.deepEqual(getEmailDeliveryView(first),{complete:false,canRetry:true,manualReviewRequired:false});
  const retry=await submitInnovexApplication(payload,async(url,init)=>{bodies.push(JSON.parse(init.body));return response(200,complete);});
  assert.deepEqual(getEmailDeliveryView(retry),{complete:true,canRetry:false,manualReviewRequired:false});
  assert.deepEqual(bodies[0],bodies[1]);assert.equal(bodies[0].submissionKey,goodKey);
});
