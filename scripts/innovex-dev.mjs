import { createInnovexHandler } from '../server/innovex.mjs';

export function innovexDev(env, handlerOptions = {}) {
  return {
    name: 'innovex-api',
    configureServer(server) {
      const handler = createInnovexHandler({ ...handlerOptions, env });
      server.middlewares.use('/api/innovex', async (req, res) => {
        const chunks=[]; let size=0;
        for await (const chunk of req) {
          size+=chunk.length;
          if (size>32768) { res.writeHead(413,{'Content-Type':'application/json'}); res.end(JSON.stringify({message:'This submission is too large.'})); return; }
          chunks.push(chunk);
        }
        req.body=Buffer.concat(chunks).toString();
        req.query=Object.fromEntries(new URL(req.url,'http://localhost').searchParams.entries());
        res.status=code=>{res.statusCode=code;return res;};
        res.json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
        await handler(req,res);
      });
    },
  };
}
