import { createInnovexAdminHandler } from '../server/innovexAdmin.mjs';

export function innovexAdminDev(env, handlerOptions = {}) {
  return {
    name: 'innovex-admin-api',
    configureServer(server) {
      const handler=createInnovexAdminHandler({...handlerOptions,env});
      server.middlewares.use('/api/innovex-admin',async(req,res)=>{
        const chunks=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>32768){res.writeHead(413,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'This admin request is too large.'}));return;}chunks.push(chunk);}
        req.body=Buffer.concat(chunks).toString();
        res.status=code=>{res.statusCode=code;return res;};
        res.json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
        await handler(req,res);
      });
    },
  };
}
