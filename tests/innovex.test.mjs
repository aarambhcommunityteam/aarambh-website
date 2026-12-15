import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createInnovexHandler } from '../server/innovex.mjs';
import { createInnovexAdminHandler } from '../server/innovexAdmin.mjs';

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
function databaseEmailFetcher(calls,{rpcResult=[{reference_id:'IXV-261215-ABC123'}],rpcError=null}={}){
  return async (input,options={})=>{
    const url=String(input);calls.push({url,options});
    if(url.includes('/rest/v1/rpc/'))return rpcError?response(409,rpcError):response(200,rpcResult);
    if(url.includes('/rest/v1/'))return response(204,null);
    if(url==='https://api.resend.com/emails')return response(200,{id:`email-${calls.length}`});
    throw new Error(`Unexpected request ${url}`);
  };
}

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

test('provider failure leaves retryable response and marks email status failed',async()=>{
  const calls=[];let emailCount=0;
  const fetcher=async(input,options={})=>{
    const url=String(input);calls.push({url,options});
    if(url.includes('/rpc/'))return response(200,[{reference_id:'IXV-RETRY-1'}]);
    if(url==='https://api.resend.com/emails'){emailCount++;return emailCount===1?response(200,{id:'accepted-admin'}):response(503,{message:'rejected'});}
    if(url.includes('/rest/v1/'))return response(204,null);
    throw new Error('unexpected');
  };
  const handler=createInnovexHandler({env,now:()=>now,fetcher});
  const result=await invoke(handler,{body:{...fixtures.visitor,startedAt:now-2500,submissionKey:goodKey}});
  assert.equal(result.statusCode,502);assert.match(result.body.message,/IXV-RETRY-1/);
  assert.ok(calls.some(call=>call.options.method==='PATCH'&&JSON.parse(call.options.body).email_status==='failed'));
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

test('proposed migration is additive, protects all six tables, and serializes stall assignment',async()=>{
  const path=fileURLToPath(new URL('../supabase/migrations/202612150001_innovex_event.sql',import.meta.url));
  const sql=await readFile(path,'utf8');
  const tables=['innovex_stalls','innovex_exhibitor_applications','innovex_visitor_registrations','innovex_sponsor_enquiries','innovex_payments','innovex_visitor_passes'];
  assert.deepEqual([...sql.matchAll(/create table public\.(innovex_[a-z_]+)/gi)].map(match=>match[1]),tables);
  for(const name of tables){assert.match(sql,new RegExp(`alter table public\\.${name} enable row level security`,'i'));assert.match(sql,new RegExp(`create policy innovex_[a-z_]+ on public\\.${name}`,'i'));}
  assert.doesNotMatch(sql,/\b(drop|truncate|delete from)\b/i);
  assert.match(sql,/where status = 'confirmed'/i);
  assert.match(sql,/for update/i);
  assert.match(sql,/to_regclass\('public\.innovex_stalls'\)/i);
});
