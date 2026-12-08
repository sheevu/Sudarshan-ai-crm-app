"use client";
import {useEffect,useState} from "react";
import {ArrowRight,AudioLines,Camera,FileImage,Mic,Send,Sparkles,Volume2,X} from "lucide-react";
import {api,type Workspace} from "@/lib/client";
import {balance,customerMatches,inr,localDate,metrics,rowsOf,shiftDate,type Row} from "@/lib/domain";
import {Modal,type FormState} from "./editor";
import {ScreenHead} from "./records";
import type {Lang} from "./dashboard";

type Recognition={lang:string;onresult:(event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void;onend:()=>void;onerror:()=>void;start:()=>void;stop:()=>void};
const voice=()=>{const w=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};return w.SpeechRecognition??w.webkitSpeechRecognition;};
function say(text:string,lang="hi-IN"){
 if("speechSynthesis" in window){window.speechSynthesis.cancel();const message=new SpeechSynthesisUtterance(text);message.lang=lang;window.speechSynthesis.speak(message);}
}
function demoReply(prompt:string,rows:Row[]):{reply:string;draft?:FormState["initial"]} {
 const p=prompt.toLowerCase(),today=localDate();
 const m=metrics(rows,shiftDate(-29,today),today);
 if(/brief|ब्रिफ़|report|रिपोर्ट/i.test(p))return {reply:"Sample workspace · 30 days\nSales "+inr(m.revenue)+" · Collections "+inr(m.collections)+"\n"+m.overdue.length+" invoices are overdue. "+m.followups.length+" follow-ups are due."};
 if(/(aaj|आज|today).*(bikri|sales|बिक्री)|(sales|बिक्री).*(today|आज)/i.test(p))return {reply:"Sample sales today, excluding GST: "+inr(metrics(rows,today,today).revenue)+"."};
 if(/tomorrow|\bkal\b|कल/.test(p)){
  const due=m.open.filter(v=>v.data.due===shiftDate(1,today));
  return {reply:due.length?due.map(v=>v.data.name+" · "+inr(balance(rows,v))).join("\n"):"The sample workspace has no invoice payments due tomorrow."};
 }
 const people=rowsOf(rows,"contact").filter(v=>v.data.type==="Customer"&&p.includes(v.data.name.split(" ")[0].toLowerCase()));
 if(people.length===1){
  const person=people[0];
  if(/invoice|बिल/.test(p)){
   const raw=p.match(/(?:₹|rs\.?\s*|inr\s*)\s*([\d,]+(?:\.\d{1,2})?)|\b([\d,]+(?:\.\d{1,2})?)\b/i);
   const value=raw?Number((raw[1]??raw[2]).replaceAll(",","")):0;
   if(value>0)return {reply:"Review the sample invoice details and confirm before saving.",draft:{name:"Invoice for "+person.data.name,contact:person.id,amount:Math.round(value*100)}};
   return {reply:"Please include an invoice amount."};
  }
  if(/baaki|bakaya|बाकी|बकाया|balance|due|outstanding/.test(p))return {reply:person.data.name+"’s sample outstanding balance is "+inr(m.open.filter(v=>v.data.contact===person.id).reduce((s,v)=>s+balance(rows,v),0))+"."};
 }
 if(customerMatches(rows,p).length===1) return {reply:"Ask for an invoice balance or give an amount for a new draft."};
 return {reply:"Try one of the sample commands below. Connect Gemini for open-ended Hindi, Hinglish and English requests."};
}

const suggestions=["Gupta ji ka kitna paisa baaki hai?","Aaj ki bikri batao","Sharma Traders ka ₹5,000 ka invoice banao","Kal kis se payment leni hai?","Morning briefing"];
export function Munim({rows,workspace,close,create,lang}:{rows:Row[];workspace:Workspace;close:()=>void;create:(v:FormState)=>void;lang:Lang}){
 const [prompt,setPrompt]=useState(""),[query,setQuery]=useState(""),[response,setResponse]=useState<{reply:string;draft?:FormState["initial"]}|null>(null),[waiting,setWaiting]=useState(false),[listening,setListening]=useState(false),[err,setErr]=useState("");
 const [phone,setPhone]=useState<{code:string;number:string}|null>(null);
 const [recognition,setRecognition]=useState<Recognition|null>(null);
 useEffect(()=>()=>recognition?.stop(),[recognition]);
 const send=async (p:string)=>{
  if(!p.trim()||waiting)return;setWaiting(true);setErr("");setQuery(p);setResponse(null);setPrompt("");
  try{setResponse(workspace.id==="demo"?demoReply(p,rows):await api("/api/munim",workspace,{method:"POST",body:JSON.stringify({prompt:p})}));}
  catch(e){setErr((e as Error).message);}finally{setWaiting(false);}
 };
 const mic=()=>{
  if(listening){recognition?.stop();return;}
  const Engine=voice();
  if(!Engine){setErr("Speech input is unavailable in this browser. Enter your message below.");return;}
  const speech=new Engine();speech.lang=lang==="en"?"en-IN":"hi-IN";
  speech.onresult=e=>setPrompt(e.results[0][0].transcript);
  speech.onerror=()=>{setListening(false);setErr("Microphone unavailable. Check browser permissions or type your message.");};
  speech.onend=()=>setListening(false);
  try{speech.start();setRecognition(speech);setListening(true);setErr("");}catch{setErr("Unable to start the microphone.");}
 };
 return <Modal title="AI Munim" close={close}><div className="munim-intro"><div className="tile-icon mint"><AudioLines size={23}/></div><div><h3>Bolkar chalao apna business.</h3><p>{workspace.id==="demo"?"Sample commands use the records in this browser.":"Ask in Hindi, Hinglish or English."}</p></div></div>
  {query&&<p className="query-bubble">{query}</p>}{waiting&&<p role="status" className="notice">Checking your records…</p>}{err&&<p role="alert" className="error">{err}</p>}
  {response&&<div className="response-bubble"><p>{response.reply}</p><div className="row-actions"><button className="icon-button" aria-label="Read response aloud" title="Read response aloud" onClick={()=>say(response.reply,lang==="en"?"en-IN":"hi-IN")}><Volume2 size={17}/></button>
   {response.draft&&<button className="primary" onClick={()=>{close();create({kind:"invoice",initial:response.draft,draftOnly:true});}}>Review invoice <ArrowRight size={16}/></button>}</div></div>}
  {workspace.id!=="demo"&&<div className="row-actions"><button className="text-button" onClick={()=>{setErr("");void api("/api/phone/code",workspace,{method:"POST"}).then(setPhone).catch(e=>setErr(e.message));}}>Get a one-time call code</button>{phone&&<span>Call <a className="text-button" href={"tel:"+phone.number}>{phone.number}</a> · Code <b>{phone.code}</b> · 4 min</span>}</div>}
  <div className="suggestions">{suggestions.map(v=><button className="pill" disabled={waiting} key={v} onClick={()=>void send(v)}>{v}</button>)}</div>
  <form className="ask-form" onSubmit={e=>{e.preventDefault();void send(prompt);}}><button type="button" className={"icon-button "+(listening?"listening":"")} onClick={mic} aria-label={listening?"Stop recording":"Use microphone"}><Mic size={19}/></button><input aria-label="Message AI Munim" maxLength={500} value={prompt} placeholder={listening?"Listening…":"Ask AI Munim…"} onChange={e=>setPrompt(e.target.value)}/><button className="primary" aria-label="Send message" type="submit" disabled={!prompt.trim()||waiting}><Send size={17}/></button></form>
 </Modal>;
}
type Line={title:string;kind:string;date:string;rupees:number;confidence:number;note:string;fingerprint:string};
const demoLine=():Line=>({title:"Store packaging",kind:"Expense",date:localDate(),rupees:320,confidence:.83,note:"Example entry for reviewing the scanner workflow.",fingerprint:"f".repeat(64)});
const hashId=(x:string)=>[x.slice(0,8),x.slice(8,12),"4"+x.slice(13,16),"8"+x.slice(17,20),x.slice(20,32)].join("-");
export function Scanner({workspace,rows,create}:{workspace:Workspace;rows:Row[];create:(form:FormState)=>void}){
 const [image,setImage]=useState<File|null>(null),[preview,setPreview]=useState(""),[lines,setLines]=useState<Line[]>([]),[recommend,setRecommend]=useState<string[]>([]),[waiting,setWaiting]=useState(false),[err,setErr]=useState(""),[sampleMode,setSampleMode]=useState(false);
 useEffect(()=>{if(!image){setPreview("");return;}const url=URL.createObjectURL(image);setPreview(url);return()=>URL.revokeObjectURL(url);},[image]);
 const pick=(file?:File)=>{
  setErr("");setLines([]);setRecommend([]);setSampleMode(false);
  if(!file)return;
  if(file.size>3500000){setErr("Choose a JPEG, PNG or WebP under 3.5 MB.");return;}
  setImage(file);
 };
 const scan=async()=>{
  if(!image||workspace.id==="demo")return;
  setWaiting(true);setErr("");setLines([]);setRecommend([]);
  try{const form=new FormData();form.append("image",image);const r=await api("/api/scan",workspace,{method:"POST",body:form});setLines(r.lines);setRecommend(r.recommendations);if(!r.lines.length)setErr("No legible entries found. Retake the image in good light.");}
  catch(e){setErr((e as Error).message);}finally{setWaiting(false);}
 };
 const update=(index:number,key:string,value:unknown)=>setLines(v=>v.map((line,i)=>index===i?{...line,[key]:value}:line));
 const total=lines.reduce((s,v)=>s+Math.round(v.rupees*100),0);
 const surplus=lines.reduce((s,v)=>s+Math.round(v.rupees*100)*(v.kind==="Sale"?1:["Expense","Purchase"].includes(v.kind)?-1:0),0);
 return <><ScreenHead title="Diary Scanner" subtitle="Turn a photograph of a bill, handwritten diary or khata page into editable business entries."/>
  <div className="bento scan-bento"><section className="panel report-section">
   <div className="section-head"><h2>Original image</h2>{image&&<button className="icon-button" aria-label="Remove image" onClick={()=>{setImage(null);setLines([]);setRecommend([]);setErr("");}}><X size={17}/></button>}</div>
   {preview?<img className="scan-image" src={preview} alt="Original receipt"/>:<div className="dropzone" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!waiting)pick(e.dataTransfer.files[0]);}}><span className="tile-icon mint"><FileImage size={22}/></span><b>Drop a diary photo here</b><small>JPEG, PNG or WebP · up to 3.5 MB</small><label className="secondary">Choose photo<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={waiting} onChange={e=>pick(e.target.files?.[0])}/></label></div>}
   <div className="row-actions"><label className="secondary"><Camera size={17}/> Take photo<input className="sr-only" type="file" accept="image/*" capture="environment" disabled={waiting} onChange={e=>pick(e.target.files?.[0])}/></label>{workspace.id==="demo"?<button className="primary" onClick={()=>{setImage(null);setSampleMode(true);setLines([demoLine()]);setRecommend([]);setErr("");}}>Load sample entry</button>:<button className="primary" disabled={!image||waiting} onClick={()=>void scan()}><Sparkles size={16}/>{waiting?"Extracting…":"Extract entries"}</button>}</div>
   {workspace.id==="demo"&&<p className="muted">Image extraction needs a signed-in workspace and Gemini configuration.</p>}
  </section><section className="panel report-section"><h2>Review extracted entries</h2><p>{sampleMode?"Sample entry for testing the review flow.":"Check each value against the photo before posting."}</p>{err&&<p className="error" role="alert">{err}</p>}
   {lines.map((v,i)=>{const posted=rows.some(r=>r.id===hashId(v.fingerprint));return <div className="scan-entry" key={v.fingerprint}><p>{Math.round(v.confidence*100)}% AI confidence · {v.note}</p><div className="form-grid"><label>Description<input value={v.title} onChange={e=>update(i,"title",e.target.value)}/></label><label>Type<select value={v.kind} onChange={e=>update(i,"kind",e.target.value)}>{["Sale","Expense","Purchase","Credit","Unknown"].map(v=><option key={v}>{v}</option>)}</select></label><label>Amount (₹)<input type="number" min="0" step=".01" value={v.rupees||""} onChange={e=>update(i,"rupees",+e.target.value)}/></label><label>Entry date<input type="date" value={v.date} onChange={e=>update(i,"date",e.target.value)}/></label></div>
    <button className="primary" disabled={posted||!v.title.trim()||!v.date||!v.rupees||v.kind==="Unknown"} onClick={()=>create({id:hashId(v.fingerprint),kind:v.kind==="Sale"?"invoice":v.kind==="Purchase"?"purchase":v.kind==="Credit"?"credit":"expense",initial:{name:v.title,amount:Math.round(v.rupees*100),date:v.date,due:v.date,category:"Diary scanner",fingerprint:v.fingerprint}})}>{posted?"Already posted":"Review ledger entry"}</button></div>;})}
   {lines.length>0?<div className="notice">Extracted total {inr(total)} · Estimated cash surplus {inr(surplus)} <button className="text-button" onClick={()=>say("कुल "+Math.round(total/100)+" रुपये। अनुमानित नकदी बचत "+Math.round(surplus/100)+" रुपये। "+recommend.join(" "))}><Volume2 size={16}/> Read summary</button></div>:<p className="empty">Extract entries to review them here.</p>}
   {!!recommend.length&&<><h3>Suggested actions</h3><ol>{recommend.map((v,i)=><li key={i}>{v}</li>)}</ol></>}
  </section></div></>;
}
