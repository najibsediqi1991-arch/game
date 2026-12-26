const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const {spawn} = require('node:child_process');
const dir = path.join(__dirname,'dist');
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.json':'application/json','.jpg':'image/jpeg','.wav':'audio/wav','.hdr':'application/octet-stream'};
const server=http.createServer((req,res)=>{
  let rel;
  try {rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch {res.writeHead(400);res.end();return}
  const file=path.resolve(dir,'.'+(rel==='/'?'/index.html':rel));
  if(!file.startsWith(dir+path.sep)||file.includes('\0')||file.includes(':',dir.length)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Length':fs.statSync(file).size});
  fs.createReadStream(file).pipe(res);
});
let port=4188;
server.on('error',e=>{if(e.code==='EADDRINUSE'&&port<4198)server.listen(++port,'127.0.0.1');else throw e});
server.on('listening',()=>{
 const url='http://127.0.0.1:'+server.address().port+'/';
 console.log('STREET RACING X  |  '+url+'   Keep this window open while playing.');
 if(process.platform==='win32')spawn('explorer.exe',[url],{stdio:'ignore'}).on('error',()=>console.log('Open the URL above.'));
});
server.listen(port,'127.0.0.1');
