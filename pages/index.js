import { useState, useEffect, useRef } from "react";

const loadPDFJS = () => new Promise((resolve, reject) => {
  if (window.pdfjsLib) { resolve(window.pdfjsLib); return; }
  const s = document.createElement("script");
  s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  s.onload = () => {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    resolve(window.pdfjsLib);
  };
  s.onerror = () => reject(new Error("Could not load PDF reader"));
  document.head.appendChild(s);
});

const extractText = async (file) => {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file); });
  }
  const lib = await loadPDFJS();
  const buf = await file.arrayBuffer();
  const pdf = await lib.getDocument({ data: buf }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(pdf.numPages, 25); i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map(x => x.str).join(" "));
  }
  return pages.join("\n\n");
};

const SC = { conflict:"#f87171", conflictBg:"#160303", missing:"#fbbf24", missingBg:"#110e00", match:"#34d399", matchBg:"#06101a", amber:"#f59e0b", muted:"#94a3b8" };

const renderLines = (text) => text.split("\n").map((line, i) => {
  if (!line.trim()) return <div key={i} style={{height:5}} />;
  if (line.startsWith("Got them both")) return <div key={i} style={{fontSize:12,color:"#64748b",fontStyle:"italic",marginBottom:12}}>{line}</div>;
  if (/^[^|#\-*\d].*—.*—/.test(line) && line.length < 120) return <div key={i} style={{fontSize:19,fontWeight:700,color:"#f8fafc",fontFamily:"Georgia,serif",margin:"4px 0 2px"}}>{line}</div>;
  if (/offer vs/i.test(line) && !line.includes("|")) return <div key={i} style={{fontSize:10,letterSpacing:"0.18em",color:"#334155",marginBottom:14,textTransform:"uppercase"}}>{line}</div>;
  if (line.startsWith("## ")) return <div key={i} style={{fontSize:11,fontWeight:700,letterSpacing:"0.12em",color:SC.amber,marginTop:26,marginBottom:8,paddingBottom:6,borderBottom:"1px solid #1e293b",textTransform:"uppercase"}}>{line.slice(3)}</div>;
  if (line.startsWith("### ")) { const t=line.slice(4); const col=t.includes("🔴")?SC.conflict:t.includes("⚠️")?SC.missing:t.includes("✅")?SC.match:"#cbd5e1"; return <div key={i} style={{fontSize:11,fontWeight:700,color:col,marginTop:14,marginBottom:5}}>{t}</div>; }
  if (line.includes("|") && /field/i.test(line) && /offer/i.test(line)) {
    const cells=line.split("|").map(c=>c.trim()).filter(Boolean);
    return <div key={i} style={{display:"grid",gridTemplateColumns:"140px 1fr 1fr 145px",background:"#0a1628",borderRadius:"6px 6px 0 0",marginTop:10}}>{cells.map((c,j)=><div key={j} style={{padding:"7px 10px",fontSize:9,fontWeight:700,letterSpacing:"0.1em",color:"#475569",borderRight:j<cells.length-1?"1px solid #0f1929":"none"}}>{c.toUpperCase()}</div>)}</div>;
  }
  if (/^\|[\s\-|]+\|$/.test(line)) return null;
  if (line.startsWith("|") && line.endsWith("|")) {
    const cells=line.split("|").map(c=>c.trim()).filter(Boolean);
    if (cells.length<2) return null;
    const status=cells[cells.length-1]||"";
    const isC=status.includes("🔴"),isM=status.includes("⚠️"),isOk=status.includes("✅");
    return <div key={i} style={{display:"grid",gridTemplateColumns:"140px 1fr 1fr 145px",borderBottom:"1px solid #0c1520",background:isC?SC.conflictBg:isM?SC.missingBg:SC.matchBg}}>{cells.map((c,j)=>{const isL=j===cells.length-1,isCC=j===2;return <div key={j} style={{padding:"7px 10px",fontSize:11,lineHeight:1.45,color:isL?(isC?SC.conflict:isM?SC.missing:isOk?SC.match:SC.muted):(isCC&&isC)?"#ff6b6b":"#cbd5e1",fontWeight:isL&&(isC||isM)?700:400,textDecoration:isCC&&isC?"line-through":"none",borderRight:j<cells.length-1?"1px solid #0c1520":"none"}}>{c}</div>;})}</div>;
  }
  if (/^\d+\./.test(line)) return <div key={i} style={{fontSize:12,color:"#cbd5e1",marginBottom:6,lineHeight:1.7,paddingLeft:4}}>{line}</div>;
  if (line.startsWith("- ")||line.startsWith("* ")) return <div key={i} style={{fontSize:11,color:SC.muted,paddingLeft:14,marginBottom:3,lineHeight:1.6}}>• {line.slice(2)}</div>;
  if (line.startsWith("**")&&line.endsWith("**")) return <div key={i} style={{fontSize:12,fontWeight:700,color:"#e2e8f0",marginTop:10,marginBottom:3}}>{line.replace(/\*\*/g,"")}</div>;
  if (line.includes("**")) { const parts=line.split(/(\*\*[^*]+\*\*)/); return <div key={i} style={{fontSize:12,color:SC.muted,lineHeight:1.7}}>{parts.map((p,j)=>p.startsWith("**")?<strong key={j} style={{color:"#f8fafc"}}>{p.replace(/\*\*/g,"")}</strong>:<span key={j}>{p}</span>)}</div>; }
  if (/\b(APPROVED|NEEDS REVIEW|REJECTED)\b/.test(line)) { const col=line.includes("APPROVED")?SC.match:line.includes("REJECTED")?SC.conflict:SC.missing; return <div key={i} style={{fontSize:14,fontWeight:800,color:col,marginTop:6,letterSpacing:"0.05em"}}>{line}</div>; }
  return <div key={i} style={{fontSize:12,color:SC.muted,lineHeight:1.7}}>{line}</div>;
});

function UploadModal({ onClose, onSubmit }) {
  const [artist, setArtist] = useState("");
  const [offerFile, setOfferFile] = useState(null);
  const [contractFile, setContractFile] = useState(null);
  const [offerStatus, setOfferStatus] = useState("idle");
  const [contractStatus, setContractStatus] = useState("idle");
  const [offerText, setOfferText] = useState("");
  const [contractText, setContractText] = useState("");
  const [err, setErr] = useState("");
  const offerRef = useRef(); const contractRef = useRef();

  const handleFile = async (file, setFile, setStatus, setText) => {
    setFile(file); setStatus("reading"); setErr("");
    try { const t = await extractText(file); if (!t.trim()) throw new Error("No readable text found"); setText(t); setStatus("ready"); }
    catch(e) { setStatus("error"); setErr(e.message); }
  };

  const ready = artist.trim() && offerStatus==="ready" && contractStatus==="ready";
  const inp = {width:"100%",background:"#060d1a",border:"1px solid #1e293b",borderRadius:6,padding:"9px 11px",color:"#e2e8f0",fontSize:12,fontFamily:"inherit",outline:"none"};

  const DZ = ({label,color,file,status,ref2,onFile}) => (
    <div>
      <div style={{fontSize:10,letterSpacing:"0.12em",color:"#475569",marginBottom:6,fontWeight:600}}>{label}</div>
      <div onClick={()=>!file&&ref2.current.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f)onFile(f);}}
        style={{border:`2px dashed ${file?color:"#1e293b"}`,borderRadius:8,padding:"20px 12px",textAlign:"center",cursor:file?"default":"pointer",background:file?color+"08":"#060d1a",minHeight:86,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:5}}>
        {!file?<><span style={{fontSize:22}}>📎</span><span style={{fontSize:11,color:"#334155"}}>Click or drag PDF here</span></>
        :<><span style={{fontSize:20}}>📄</span><span style={{fontSize:11,color:"#e2e8f0",fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:"100%"}}>{file.name}</span>
        <span style={{fontSize:10,color:status==="ready"?"#34d399":status==="reading"?"#f59e0b":"#f87171"}}>{status==="ready"?"✓ Text extracted":status==="reading"?"⏳ Reading...":"✗ Error"}</span></>}
      </div>
      <input ref={ref2} type="file" accept=".pdf,application/pdf,.txt" onChange={e=>{const f=e.target.files[0];if(f)onFile(f);e.target.value="";}} style={{display:"none"}} />
    </div>
  );

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(6,13,26,0.93)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:999}}>
      <div style={{background:"#0a0f1a",border:"1px solid #1e3a5f",borderRadius:12,padding:28,width:480,maxHeight:"90vh",overflowY:"auto"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:22}}>
          <div><div style={{fontSize:14,fontWeight:700,color:"#e2e8f0"}}>Upload New Contract</div>
          <div style={{fontSize:11,color:"#334155",marginTop:2}}>Venue and date pulled automatically from offer</div></div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#475569",cursor:"pointer",fontSize:20,fontFamily:"inherit"}}>×</button>
        </div>
        <div style={{marginBottom:16}}>
          <div style={{fontSize:10,letterSpacing:"0.12em",color:"#475569",marginBottom:6,fontWeight:600}}>ARTIST NAME *</div>
          <input value={artist} onChange={e=>setArtist(e.target.value)} placeholder="e.g. The Lumineers" style={inp} />
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:16}}>
          <DZ label="OFFER PDF" color="#22c55e" file={offerFile} status={offerStatus} ref2={offerRef} onFile={f=>handleFile(f,setOfferFile,setOfferStatus,setOfferText)} />
          <DZ label="CONTRACT PDF" color="#f59e0b" file={contractFile} status={contractStatus} ref2={contractRef} onFile={f=>handleFile(f,setContractFile,setContractStatus,setContractText)} />
        </div>
        {err&&<div style={{fontSize:11,color:"#f87171",marginBottom:12,padding:"8px 10px",background:"#1a0505",borderRadius:6}}>⚠ {err}</div>}
        {offerStatus==="ready"&&contractStatus==="ready"&&<div style={{fontSize:11,color:"#34d399",marginBottom:14,padding:"8px 10px",background:"#022c22",borderRadius:6}}>✓ Both documents ready</div>}
        <div style={{display:"flex",gap:10}}>
          <button onClick={onClose} style={{flex:1,background:"none",border:"1px solid #1e293b",borderRadius:7,padding:"10px",color:"#475569",fontSize:12,fontFamily:"inherit",cursor:"pointer"}}>Cancel</button>
          <button onClick={()=>ready&&onSubmit({artist:artist.trim(),offerText,contractText})} disabled={!ready}
            style={{flex:2,background:ready?"linear-gradient(135deg,#d97706,#92400e)":"#1e293b",border:"none",borderRadius:7,padding:"10px",color:ready?"white":"#334155",fontSize:12,fontWeight:700,fontFamily:"inherit",cursor:ready?"pointer":"not-allowed",letterSpacing:"0.08em"}}>
            {offerStatus==="reading"||contractStatus==="reading"?"⏳ Reading...":"⚖ Add & Analyze"}
          </button>
        </div>
      </div>
    </div>
  );
}

const STATUS_COLORS = {APPROVED:"#34d399",NEEDS_REVIEW:"#fbbf24",REJECTED:"#f87171"};
const STATUS_LABELS = {APPROVED:"APPROVED",NEEDS_REVIEW:"NEEDS REVIEW",REJECTED:"REJECTED"};

const PRELOADED = [{id:"infinity-song",artist:"Infinity Song",venue:"Radio/East",date:"May 16, 2026",preloaded:true,
  offer:`Infinity Song - May 16, 2026, Radio/East, Austin TX. Guarantee: $15,000 flat. 4 double hotel rooms 2 nights South Congress Hotel. Backline per rider (IEMs needed). Local ground transport airport/hotel/venue. 100% merch artist sells. Equal co-headline w/ Night Cap. 100% deposit pre-announce. Set length 75-90 min minimum. Age: All Ages. Recording: internal only, public release needs all-party approval. Merch: deal sheet 100% artist (standard terms say 75% - contradiction). Radius: 150 miles, 120 days before/60 after. Deposits: 50% 60 days out, 50% day of show. Social: 3 posts + 1 giveaway required. Buyer: Andrew Hall/Ford Reese, Colt Classic Presents.`,
  contract:`CONTRACT #130391 ROAM Artists. Artist: Infinity Song. Billing: 100% Co-Headline. Venue: RADIO/EAST Austin TX 78744. Date: 05/16/26. Guarantee: $15,000. Hotels: 4 double rooms 2 nights South Congress. Backline per rider. Ground transport roundtrip. Other Acts: Night Cap + Cigarettes @ Sunset [NOT IN OFFER]. Merch: 100% artist. Deposit: $15,000 due 4/1/2026. Insurance: $3,000,000 per occurrence [EXCEEDS $2M CAP]. Indemnification: Purchaser protects Artist only [ONE-SIDED]. Governing law: Illinois STRUCK → TEXAS. Jurisdiction: Cook County STRUCK → TRAVIS COUNTY TEXAS. Recording Sec 10: RED ADDITION gives Promoter perpetual public distribution rights. No set length. No radius clause. No social media requirement.`}];

export default function App() {
  const [contracts, setContracts] = useState(PRELOADED);
  const [archive, setArchive] = useState([]);
  const [activeId, setActiveId] = useState("infinity-song");
  const [selected, setSelected] = useState(null);
  const [streamText, setStreamText] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const bottomRef = useRef();

  useEffect(() => {
    (async () => {
      try {
        const a = await fetch("/api/storage?key=ccp-archive").then(r=>r.json()).catch(()=>null);
        if (a?.value) setArchive(JSON.parse(a.value));
      } catch {}
    })();
  }, []);

  useEffect(() => {
    if (loading && bottomRef.current) bottomRef.current.scrollIntoView({behavior:"smooth"});
  }, [streamText, loading]);

  const analyze = async (contract, allContracts) => {
    if (!contract) return;
    setError(""); setStreamText(""); setDone(false); setLoading(true); setSelected(null);
    try {
      const resp = await fetch("/api/analyze", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({artist:contract.artist, offerText:contract.offer, contractText:contract.contract})
      });
      if (!resp.ok) { const d=await resp.json(); throw new Error(d.error||"Server error"); }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "", fullText = "";

      while (true) {
        const {done:sd, value} = await reader.read();
        if (sd) break;
        buffer += decoder.decode(value, {stream:true});
        const lines = buffer.split("\n"); buffer = lines.pop();
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          if (data==="[DONE]") { setDone(true); continue; }
          try {
            const parsed = JSON.parse(data);
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.text) { fullText += parsed.text; setStreamText(prev=>prev+parsed.text); }
          } catch {}
        }
      }

      // Extract venue + date from heading
      let venue = contract.venue||"", date = contract.date||"";
      const m = fullText.match(/^.+?—\s*(.+?)\s*—\s*(.+?)$/m);
      if (m) { venue=m[1].trim(); date=m[2].trim(); }

      const entry = {
        id: Date.now(), contractId:contract.id, name:contract.artist, venue, date,
        analyzedAt: new Date().toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}),
        status: fullText.includes("REJECTED")?"REJECTED":fullText.includes("NEEDS REVIEW")?"NEEDS_REVIEW":"APPROVED",
        conflicts: (fullText.match(/🔴/g)||[]).length, text:fullText
      };
      const updatedArchive = [entry,...archive.filter(a=>a.contractId!==contract.id)];
      setArchive(updatedArchive);
      setSelected(entry);
      setStreamText("");
      await fetch("/api/storage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key:"ccp-archive",value:JSON.stringify(updatedArchive)})}).catch(()=>{});
    } catch(e) { setError(e.message); }
    finally { setLoading(false); }
  };

  const handleUpload = ({artist,offerText,contractText}) => {
    setShowUpload(false);
    const id=`c-${Date.now()}`;
    const nc = {id,artist,venue:"",date:"",offer:offerText,contract:contractText};
    const updated = [...contracts,nc];
    setContracts(updated); setActiveId(id);
    analyze(nc, updated);
  };

  return (
    <div style={{fontFamily:"'DM Mono','Courier New',monospace",background:"#060d1a",height:"100vh",color:"#e2e8f0",display:"flex",flexDirection:"column",overflow:"hidden"}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:#060d1a}::-webkit-scrollbar-thumb{background:#1e293b;border-radius:2px}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}.pulse{animation:pulse 1.2s ease infinite}
        @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}.cursor{display:inline-block;width:8px;height:14px;background:#f59e0b;vertical-align:middle;margin-left:2px;animation:blink .9s ease infinite;border-radius:1px}
        @keyframes fadeIn{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}.fadein{animation:fadeIn .3s ease}
        .row-hover:hover{background:#0f1929!important;cursor:pointer}
        .ci{transition:all .1s;border-left:2px solid transparent}.ci:hover{background:#0d1928!important;cursor:pointer}
        .upbtn:hover{border-color:#f59e0b!important;color:#f59e0b!important}
      `}</style>

      {showUpload&&<UploadModal onClose={()=>setShowUpload(false)} onSubmit={handleUpload}/>}

      <div style={{borderBottom:"1px solid #0f1929",padding:"12px 20px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
        <div>
          <div style={{fontSize:9,letterSpacing:"0.25em",color:"#1e3a5f"}}>COLT CLASSIC PRESENTS · NASHVILLE, TN</div>
          <div style={{fontSize:22,fontWeight:900,color:"#f8fafc",fontFamily:"Georgia,serif",marginTop:1}}>Ironclad <span style={{color:"#f59e0b"}}>by CCP</span></div>
        </div>
        {error&&<span style={{fontSize:10,color:"#f87171",maxWidth:300}}>⚠ {error.slice(0,80)}</span>}
      </div>

      <div style={{display:"flex",flex:1,overflow:"hidden"}}>
        <div style={{width:230,borderRight:"1px solid #0f1929",display:"flex",flexDirection:"column",flexShrink:0}}>
          <div style={{padding:"12px 14px",borderBottom:"1px solid #0f1929"}}>
            <div style={{fontSize:9,letterSpacing:"0.18em",color:"#1e3a5f",marginBottom:10}}>CONTRACTS</div>
            {contracts.map(c=>(
              <div key={c.id} className="ci" onClick={()=>setActiveId(c.id)}
                style={{padding:"7px 8px",borderRadius:6,marginBottom:3,background:activeId===c.id?"#0f1929":"transparent",borderLeft:activeId===c.id?"2px solid #f59e0b":"2px solid transparent"}}>
                <div style={{fontSize:11,fontWeight:600,color:"#e2e8f0",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{c.artist}</div>
                <div style={{fontSize:9,color:"#334155",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{c.venue?`${c.venue} · ${c.date}`:"Venue from offer"}</div>
              </div>
            ))}
            <button className="upbtn" onClick={()=>setShowUpload(true)}
              style={{width:"100%",marginTop:10,background:"none",border:"1px dashed #1e3a5f",borderRadius:6,padding:"7px 10px",color:"#334155",fontSize:11,fontFamily:"inherit",cursor:"pointer",display:"flex",alignItems:"center",gap:6,transition:"all .15s"}}>
              <span>＋</span> Upload New Contract
            </button>
            <button onClick={()=>{const c=contracts.find(x=>x.id===activeId);if(c)analyze(c,contracts);}} disabled={loading}
              style={{width:"100%",marginTop:8,background:loading?"#0f1929":"linear-gradient(135deg,#d97706,#92400e)",border:"none",borderRadius:7,padding:"9px 8px",color:loading?"#475569":"white",fontSize:11,fontWeight:700,letterSpacing:"0.08em",fontFamily:"inherit",cursor:loading?"not-allowed":"pointer",transition:"all .2s"}}>
              {loading?<span className="pulse">⚖ Analyzing...</span>:"⚖ Analyze Contract"}
            </button>
          </div>

          <div style={{padding:"10px 14px 5px",borderBottom:"1px solid #0a1020"}}>
            <div style={{fontSize:9,letterSpacing:"0.18em",color:"#1e3a5f"}}>ARCHIVE</div>
          </div>
          <div style={{flex:1,overflowY:"auto"}}>
            {archive.length===0
              ?<div style={{padding:"16px 14px",fontSize:11,color:"#1e3a5f",lineHeight:1.6}}>No analyses yet.<br/>Hit Analyze to start.</div>
              :archive.map(item=>(
                <div key={item.id} className="row-hover" onClick={()=>{setSelected(item);setStreamText("");}}
                  style={{padding:"9px 14px",borderBottom:"1px solid #0a1020",background:selected?.id===item.id?"#0f1929":"transparent",borderLeft:selected?.id===item.id?"2px solid #f59e0b":"2px solid transparent",transition:"all .1s"}}>
                  <div style={{fontSize:11,fontWeight:600,color:"#e2e8f0",marginBottom:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{item.name}</div>
                  <div style={{fontSize:9,color:"#334155",marginBottom:4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{item.venue} · {item.date}</div>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <span style={{fontSize:9,fontWeight:700,color:STATUS_COLORS[item.status]||"#fbbf24"}}>{STATUS_LABELS[item.status]||item.status}</span>
                    {item.conflicts>0&&<span style={{fontSize:9,color:"#f87171"}}>🔴 {item.conflicts}</span>}
                  </div>
                  <div style={{fontSize:9,color:"#1e3a5f",marginTop:2}}>{item.analyzedAt}</div>
                </div>
              ))
            }
          </div>
          <div style={{padding:"10px 14px",borderTop:"1px solid #0f1929",flexShrink:0}}>
            <div style={{fontSize:9,color:"#1e3a5f",lineHeight:1.6}}>📁 Archive saved per session</div>
          </div>
        </div>

        <div style={{flex:1,overflowY:"auto",padding:"22px 26px"}}>
          {loading&&(
            <div style={{background:"#0a0f1a",border:"1px solid #1e293b",borderRadius:12,padding:"24px 28px"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16,paddingBottom:10,borderBottom:"1px solid #0f1929"}}>
                <div style={{fontSize:9,letterSpacing:"0.18em",color:"#1e3a5f"}}>CONTRACT ANALYSIS — COLT CLASSIC PRESENTS</div>
                <div className="pulse" style={{fontSize:10,color:"#f59e0b",fontWeight:700}}>ANALYZING...</div>
              </div>
              {renderLines(streamText)}
              {streamText&&<span className="cursor"/>}
              <div ref={bottomRef}/>
            </div>
          )}

          {!loading&&!selected&&!streamText&&(
            <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:"65%",gap:10,textAlign:"center"}}>
              <div style={{fontSize:40,opacity:.07}}>⚖</div>
              <div style={{fontSize:13,color:"#1e3a5f"}}>Select a contract and hit Analyze</div>
              <div style={{fontSize:11,color:"#0f1929"}}>or upload a new contract to get started</div>
            </div>
          )}

          {!loading&&selected&&(
            <div className="fadein">
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:18,paddingBottom:12,borderBottom:"1px solid #0f1929"}}>
                <div>
                  <div style={{fontSize:9,letterSpacing:"0.18em",color:"#1e3a5f"}}>CONTRACT ANALYSIS — COLT CLASSIC PRESENTS</div>
                  <div style={{fontSize:10,color:"#334155",marginTop:4}}>Analyzed {selected.analyzedAt} · {selected.conflicts>0?`${selected.conflicts} conflicts`:"No conflicts"}</div>
                </div>
                <div style={{fontSize:11,fontWeight:800,color:STATUS_COLORS[selected.status]||"#fbbf24",letterSpacing:"0.08em"}}>{STATUS_LABELS[selected.status]||selected.status}</div>
              </div>
              {renderLines(selected.text)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
