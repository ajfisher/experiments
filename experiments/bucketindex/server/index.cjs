const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const Study=require('../src/study.js');
const root=path.resolve(__dirname,'../dist');
const files={'index.html':'text/html; charset=utf-8','demo.mp4':'video/mp4','preview.png':'image/png'};
function create(file){
  const db=new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS trials (key TEXT PRIMARY KEY, tick INTEGER NOT NULL CHECK(tick BETWEEN 0 AND 544)); CREATE INDEX IF NOT EXISTS tick ON trials(tick)');
  const insert=db.prepare('INSERT OR IGNORE INTO trials(key,tick) VALUES (?,?)');
  const group=db.prepare('SELECT tick,count(*) AS n FROM trials GROUP BY tick');
  const stats=()=>{
    const counts=Array(Study.length+1).fill(0);
    for(const r of group.all())counts[r.tick]=r.n;
    return counts;
  };
  const rates=new Map();
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    const send=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};
    try{
      const route=req.url.split('?')[0].replace(/^\/bucketindex(?=\/|$)/,'')||'/';
      if(route==='/api/results'){
        if(req.method==='GET')return send(200,{counts:stats()});
        if(req.method!=='POST')return send(405,{});
        if(req.headers['sec-fetch-site']==='cross-site'||req.headers['content-type']?.split(';')[0]!=='application/json')return send(403,{});
        if(Number(req.headers['content-length'])>200)return send(413,{});
        let body='';
        for await(const chunk of req){body+=chunk;if(body.length>200)return send(413,{})}
        let data;try{data=JSON.parse(body)}catch{return send(400,{})}
        if(!Study.valid(data?.tick)||typeof data?.id!=='string'||!/^[a-f0-9]{32}$/.test(data.id))return send(400,{});
        const address=req.socket.remoteAddress;
        let rate=rates.get(address);
        if(!rate||Date.now()>=rate.until){
          if(rates.size>10000)rates.clear();
          rate={n:0,until:Date.now()+60000};rates.set(address,rate)
        }
        if(++rate.n>90)return send(429,{});
        const added=insert.run(data.id,data.tick).changes>0;
        return send(200,{added,counts:stats()});
      }
      if(!['GET','HEAD'].includes(req.method))return send(405,{});
      const name=route==='/'?'index.html':route.slice(1);
      if(!Object.hasOwn(files,name))return send(404,{});
      const filename=path.join(root,name);
      const html=name==='index.html'?fs.readFileSync(filename,'utf8').replace('<html lang="en-AU">','<html lang="en-AU" data-collect="yes">'):null;
      const size=html?Buffer.byteLength(html):fs.statSync(filename).size;
      const headers={'Content-Type':files[name],'Cache-Control':html?'no-cache':'public, max-age=3600','Accept-Ranges':'bytes'};
      let start=0,end=size-1,status=200;
      if(req.headers.range&&!html){
        const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        if(match){
          start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
          if(match[1]&&match[2])end=Math.min(Number(match[2]),end);
        }
        if(!match||start>end||start>=size){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end()}
        status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+size
      }
      res.writeHead(status,{...headers,'Content-Length':end-start+1});
      if(req.method==='HEAD'||html)return res.end(req.method==='HEAD'?undefined:html);
      const stream=fs.createReadStream(filename,{start,end});
      res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res);
    }catch(e){if(!res.headersSent)send(500,{error:'Study unavailable'});else res.destroy()}
  });
  server.on('close',()=>db.close());return server
}
module.exports={create};
if(require.main===module){
  const port=Number(process.env.PORT||8080),host=process.env.HOST||'127.0.0.1';
  create(process.env.DB_PATH||'study.sqlite').listen(port,host,()=>console.log('Bucket Conversion Index on http://'+host+':'+port+'/bucketindex/'));
}
