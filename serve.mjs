import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
const allowed=["/index.html","/app.mjs","/style.css","/mark.svg","/harbour.svg","/worker.mjs",
  ...["agent","cases","clock","lessons","policy","timetable","train"].map(key=>"/src/"+key+".mjs")];
const types={mjs:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",html:"text/html; charset=utf-8",svg:"image/svg+xml"};
export function serve(){
  const pages=new Map(allowed.map(k=>[k,readFileSync(new URL("."+k,import.meta.url))]));
  return createServer((req,res)=>{
    const address="127.0.0.1:"+req.socket.localPort;
    const origin="http://"+address;
    if(req.headers.host!==address || (req.headers.origin && req.headers.origin!==origin) ||
       (req.headers["sec-fetch-site"] && !["none","same-origin"].includes(req.headers["sec-fetch-site"]))) {
      res.writeHead(403);res.end();return;
    }
    const key=req.url==="/"?"/index.html":req.url;
    if(!pages.has(key)||!["GET","HEAD"].includes(req.method)) {res.writeHead(404);res.end();return;}
    res.writeHead(200,{
      "Content-Type":types[key.split(".").at(-1)],"X-Content-Type-Options":"nosniff",
      "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; worker-src 'self'; connect-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      "Referrer-Policy":"no-referrer","Cache-Control":"no-store","Cross-Origin-Resource-Policy":"same-origin"
    });
    res.end(req.method==="HEAD"?undefined:pages.get(key));
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=serve();
  server.listen(0,"127.0.0.1",()=>console.log("http://127.0.0.1:"+server.address().port+"/"));
  const stop=()=>{server.close();server.closeAllConnections();process.stdin.pause();};
  process.once("SIGINT",stop);
  if(process.argv[2]==="--preview"){
    const deadline=setTimeout(stop,15*60*1000);
    deadline.unref();
    process.stdin.setEncoding("utf8").on("data",s=>{if(s.trim()==="close")stop();});
  }
}
