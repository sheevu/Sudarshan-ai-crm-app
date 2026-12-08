"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import QRCode from "qrcode";
import {isHot} from "@/lib/crm-overview";
import {insights} from "@/lib/insights";
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {ArrowRight,ArrowUpRight,Barcode,Check,ChevronDown,Download,ExternalLink,FileText,GitBranch,IndianRupee,Mail,MessageCircle,Plus,Printer,Search,Store,TriangleAlert} from "lucide-react";
import {csv,balance,gstTax,inr,invoiceTotal,localDate,metrics,rowsOf,shiftDate,stages,stock,type Row} from "@/lib/domain";
import {api,download,type Change,type Workspace} from "@/lib/client";
import {Modal,type FormState} from "./editor";
import {type Page} from "./dashboard";
type Props={page:Page;filter:string;rows:Row[];workspace:Workspace;days:number;create:(v:FormState)=>void;save:(v:Change[])=>Promise<void>;notify:(v:string)=>void};
type Cell=ReactNode;
const empty="No records match this view.";
const signed=(v:number)=>v<0?"−"+inr(-v):inr(v);
function wa(phone:string,text:string){return "https://wa.me/"+phone.replace(/\D/g,"")+"?text="+encodeURIComponent(text);}
function gmail(email:string,subject:string,text:string){return "https://mail.google.com/mail/?view=cm&fs=1&to="+encodeURIComponent(email)+"&su="+encodeURIComponent(subject)+"&body="+encodeURIComponent(text);}
function Table({heads,records}:{heads:string[];records:Cell[][]}){
 return <div className="panel table-wrap"><table><thead><tr>{heads.map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{records.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table>{!records.length&&<div className="empty">{empty}</div>}</div>;
}
function Pill({children,color="mint"}:{children:ReactNode;color?:string}){return <span className={"pill "+color}>{children}</span>;}
function find(rows:Row[],id:string){return rowsOf(rows,"contact").find(v=>v.id===id);}
function reportCsv(grid:(string|number)[][],name:string){download(new Blob(["\ufeff",csv(grid)],{type:"text/csv;charset=utf-8"}),name+".csv");}
async function reportExcel(grid:(string|number)[][],name:string){
 const {spreadsheet}=await import("@/lib/xlsx");
 const output=spreadsheet(grid);
 download(new Blob([new Uint8Array(output)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),name+".xlsx");
}
export function ScreenHead({title,subtitle,children}:{title:string;subtitle:string;children?:ReactNode}){
 return <div className="page-head subpage"><div><h1>{title}</h1><p>{subtitle}</p></div>{children&&<div className="head-actions">{children}</div>}</div>;
}
function InvoiceDoc({row,rows,workspace,close,create}:{row:Row<"invoice">;rows:Row[];workspace:Workspace;close:()=>void;create:(v:FormState)=>void}){
 const [qr,setQr]=useState<string>("");
 const contact=find(rows,row.data.contact);
 const tax=gstTax(row.data),total=invoiceTotal(row.data),due=balance(rows,row);
 const id=row.serial??"REF-"+row.id.slice(-10).toUpperCase();
 useEffect(()=>{let active=true;if(workspace.upi&&due>0&&row.data.status==="Invoice"){
  const payload="upi://pay?"+new URLSearchParams({pa:workspace.upi,pn:workspace.name,am:(due/100).toFixed(2),cu:"INR",tn:id}).toString();
  void QRCode.toDataURL(payload,{width:165,margin:1}).then(v=>{if(active)setQr(v);}).catch(()=>{});
 }return()=>{active=false;};},[workspace.upi,workspace.name,due,id,row.data.status]);
 const payments=rowsOf(rows,"payment").filter(p=>p.data.invoice===row.id);
 return <Modal title={row.data.status} close={close} wide><div className="printable invoice-doc">
  <div className="invoice-top"><div><h2>{workspace.name}</h2>{workspace.address&&<p>{workspace.address}</p>}<p>{workspace.gstin?"GSTIN "+workspace.gstin:"Business workspace"}</p></div><div><b>{row.data.status}</b><small className="block">{id}</small><small className="block">{row.data.date}</small></div></div>
  <p><b>Bill to</b> {contact?.data.name} {contact?.data.gstin&&"· GSTIN "+contact.data.gstin}</p>{row.data.buyerAddress&&<p>{row.data.buyerAddress}</p>}<p><b>Due</b> {row.data.due} · {row.data.place||row.data.supply}</p>{row.data.reverseCharge&&<p>Reverse charge applies.</p>}
  <dl><dt>{row.data.name}{row.data.count?" · Qty "+row.data.count+" "+(row.data.unit||""):""}{row.data.hsn&&" · HSN/SAC "+row.data.hsn}</dt><dd>{inr(row.data.amount)}</dd>{row.data.supply==="Interstate"?<><dt>IGST ({row.data.gst}%)</dt><dd>{inr(tax)}</dd></>:<><dt>CGST ({row.data.gst/2}%)</dt><dd>{inr(tax/2)}</dd><dt>SGST ({row.data.gst/2}%)</dt><dd>{inr(tax/2)}</dd></>}<dt><b>Total</b></dt><dd><b>{inr(total)}</b></dd>{row.data.status==="Invoice"&&<><dt>Payments received</dt><dd>{inr(total-due)}</dd><dt><b>Outstanding</b></dt><dd><b>{inr(due)}</b></dd></>}</dl>
  {!!payments.length&&<div className="payment-list"><b>Payment reconciliation</b>{payments.map(p=><p key={p.id}>{p.data.date} · {p.data.method} · {inr(p.data.amount)} {p.data.reference&&"· "+p.data.reference}</p>)}</div>}
  {qr&&<div className="qr"><img src={qr} alt="Scan to pay the outstanding balance via UPI" width={115}/><span>Scan to pay {inr(due)} via UPI<br/>{workspace.upi}</span></div>}
 </div><div className="form-actions"><button className="secondary" onClick={()=>window.print()}><Printer size={16}/> Print / Save PDF</button>{row.data.status==="Invoice"&&due>0&&<button className="primary" onClick={()=>{close();create({kind:"payment",initial:{invoice:row.id,amount:due}});}}><Plus size={16}/> Record payment</button>}{row.data.status==="Quotation"&&<button className="primary" onClick={()=>{close();create({kind:"invoice",row:{...row,data:{...row.data,status:"Invoice"}}});}}>Convert to invoice</button>}</div></Modal>;
}
function Export({grid,name}:{grid:(string|number)[][];name:string}){
 const [error,setError]=useState("");
 return <div className="export-actions"><button className="secondary" onClick={()=>reportCsv(grid,name)}><Download size={15}/> CSV</button><button className="secondary" onClick={()=>{setError("");void reportExcel(grid,name).catch(()=>setError("Excel export failed."));}}>Excel</button><button className="secondary" onClick={()=>window.print()}>PDF</button>{error&&<span role="alert">{error}</span>}</div>;
}
const describe:Partial<Record<Page,string>>={Contacts:"Manage customers, vendors and follow-ups.",Pipeline:"Move leads through your sales pipeline.",Invoices:"Track invoices, quotations and payment reconciliation.",Khata:"Track customer credit and repayments in one ledger.",Expenses:"Track operating expenses and supplier purchases.",Inventory:"Manage products, stock and reorder levels.","Digital Dukaan":"Publish a catalogue customers can order from through WhatsApp.",Automations:"Review overdue invoice reminders before you send them.","Business Doctor":"Review verified business metrics and explore estimates."};
export default function Records({page,filter,rows,workspace,days,create,save,notify}:Props){
 const [q,setQ]=useState(""),[mode,setMode]=useState(filter),[profile,setProfile]=useState<Row<"contact">>(),[doc,setDoc]=useState<Row<"invoice">>();
 const [reminder,setReminder]=useState<{title:string;body:string;url:string;channel:string;rule:string;invoice:string;approved?:boolean}|null>(null);
 const [approving,setApproving]=useState(false);
 const [approvalError,setApprovalError]=useState("");
 const [camera,setCamera]=useState(false);
 const video=useRef<HTMLVideoElement>(null),drag=useRef<string>("");
 const today=localDate(),start=shiftDate(1-days,today);
 const m=metrics(rows,start,today);
 const matching=(...s:(string|undefined)[])=>s.join(" ").toLowerCase().includes(q.trim().toLowerCase());
 const inPeriod=(d:string)=>d>=start&&d<=today;
 const update=(v:Change)=>void save([v]).catch(e=>notify(e.message));
 const add=(kind:FormState["kind"],title:string,initial?:FormState["initial"])=><button className="primary" onClick={()=>create({kind,initial})}><Plus size={17}/>{title}</button>;
 const tab=(options:[string,string][]) => <div className="tabs" aria-label="Views">{options.map(([key,title])=><button className={mode===key?"active":""} key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}>{title}</button>)}</div>;
 const search=(placeholder:string)=><label className="search-local"><Search size={16}/><input aria-label={placeholder} placeholder={placeholder} value={q} onChange={e=>setQ(e.target.value)}/></label>;
 useEffect(()=>{
  if(!camera)return;
  let stopped=false,stream:MediaStream|undefined,frame=0;
  const Detector=(window as unknown as {BarcodeDetector?:new (o:{formats:string[]})=>{detect: (v:HTMLVideoElement)=>Promise<{rawValue:string}[]>}}).BarcodeDetector;
  if(!Detector){notify("Camera scanning requires a supported browser. You can enter or scan a barcode into the search field.");setCamera(false);return;}
  const scanner=new Detector({formats:["ean_13","ean_8","upc_a","code_128","qr_code"]});
  const start=async()=>{
   const incoming=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}}});
   if(stopped){incoming.getTracks().forEach(v=>v.stop());return;}
   stream=incoming;
   if(!video.current)return;
   video.current.srcObject=stream;await video.current.play();
   const cycle=async()=>{
    if(stopped||!video.current)return;
    try{const found=await scanner.detect(video.current);if(found[0]){setQ(found[0].rawValue);setCamera(false);return;}}catch{/* frame unavailable */}
    if(!stopped)frame=requestAnimationFrame(()=>void cycle());
   };
   void cycle();
  };
  void start().catch(()=>{if(!stopped){notify("Unable to access the camera.");setCamera(false);}});
  return()=>{stopped=true;cancelAnimationFrame(frame);stream?.getTracks().forEach(v=>v.stop());};
 },[camera,notify]);
 let actions:ReactNode;
 let body:ReactNode;
 if(page==="Contacts"){
  actions=mode==="tasks"||mode==="today"?add("task","New follow-up"):add("contact","New contact");
  const contacts=rowsOf(rows,"contact").filter(v=>matching(v.data.name,v.data.phone,v.data.segment)&&(!mode||v.data.type===mode));
  const tasks=rowsOf(rows,"task").filter(v=>matching(v.data.name)&&(mode!=="today"||!v.data.done&&v.data.date===today)).sort((a,b)=>Number(a.data.done)-Number(b.data.done)||a.data.date.localeCompare(b.data.date));
  const selected=profile&&rowsOf(rows,"contact").find(v=>v.id===profile.id);
  body=<><div className="list-controls">{tab([["","All contacts"],["Customer","Customers"],["Vendor","Vendors"],["tasks","Follow-ups"],["today","Due today"]])}{search(mode==="tasks"||mode==="today"?"Search follow-ups":"Search contacts")}</div>
   {mode==="tasks"||mode==="today"?<Table heads={["Follow-up","Due","Priority","Status","Action"]} records={tasks.map(v=>[v.data.name,v.data.date,v.data.priority,<Pill key="status" color={v.data.done?"mint":"peach"}>{v.data.done?"Complete":"Open"}</Pill>,<button className="text-button" key="update" onClick={()=>update({...v,data:{...v.data,done:!v.data.done},update:true})}>{v.data.done?"Reopen":"Mark complete"}</button>])}/>:<Table heads={["Contact","Type","Segment","Phone","Profile"]} records={contacts.map(v=>[<b key="name">{v.data.name}</b>,<Pill key="type" color="lavender">{v.data.type}</Pill>,v.data.segment||"—",v.data.phone||"—",<button key="profile" className="text-button" onClick={()=>setProfile(v)}>Open <ArrowRight size={15}/></button>])}/>}
   {selected&&<Modal title={selected.data.name} close={()=>setProfile(undefined)} wide><div className="profile-summary"><Pill>{selected.data.type}</Pill><p>{[selected.data.segment,selected.data.phone,selected.data.email,selected.data.gstin].filter(Boolean).join(" · ")}</p><div className="row-actions">{selected.data.phone&&<a className="secondary" href={wa(selected.data.phone,"Hi "+selected.data.name)} target="_blank" rel="noreferrer"><MessageCircle size={16}/> WhatsApp</a>}{selected.data.email&&<a className="secondary" href={gmail(selected.data.email,"Hello","Hi "+selected.data.name)} target="_blank" rel="noreferrer"><Mail size={16}/> Gmail</a>}<button className="secondary" onClick={()=>{setProfile(undefined);create({kind:"contact",row:selected});}}>Edit contact</button></div></div><h3>Transaction history</h3><Table heads={["Description","Date","Type","Amount"]} records={[...rowsOf(rows,"invoice"),...rowsOf(rows,"credit"),...rowsOf(rows,"purchase"),...rowsOf(rows,"payment").filter(p=>rowsOf(rows,"invoice").some(i=>i.id===p.data.invoice&&i.data.contact===selected.id))].filter(v=>v.kind==="payment"||v.data.contact===selected.id).sort((a,b)=>b.data.date.localeCompare(a.data.date)).map(v=>[v.data.name,v.data.date,v.kind,v.kind==="invoice"?inr(invoiceTotal(v.data)):inr(v.data.amount)])}/></Modal>}
  </>;
 }else if(page==="Pipeline"){
  actions=add("lead","New opportunity");
  const leads=rowsOf(rows,"lead").filter(v=>matching(v.data.name,v.data.owner)&&(mode!=="hot"||isHot(v)));
  const move=(id:string,stage:typeof stages[number])=>{const v=leads.find(l=>l.id===id);if(v&&v.data.stage!==stage)update({...v,data:{...v.data,stage},update:true});};
  const closed=leads.filter(v=>["Won","Lost"].includes(v.data.stage));
  body=<><div className="list-controls"><div>{mode==="hot"&&<button className="secondary" onClick={()=>setMode("")}>Show all leads</button>} <Pill color="blue">{inr(leads.filter(v=>!["Won","Lost"].includes(v.data.stage)).reduce((s,v)=>s+v.data.amount,0))} open pipeline</Pill> <Pill>{closed.length?Math.round(100*closed.filter(v=>v.data.stage==="Won").length/closed.length)+"% win rate":"No closed opportunities"}</Pill></div>{search("Search opportunities")}</div><div className="kanban">{stages.map(stage=><section key={stage} className="panel lane" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(drag.current,stage);drag.current="";}}><h2>{stage} <small>{leads.filter(v=>v.data.stage===stage).length}</small></h2>{leads.filter(v=>v.data.stage===stage).map(v=><article className="lead-card" key={v.id} draggable onDragStart={()=>{drag.current=v.id;}}><button className="text-button" onClick={()=>create({kind:"lead",row:v})}>{v.data.name}</button><p>{inr(v.data.amount)}</p><small>Score {v.data.score} / 100 {v.data.owner&&"· "+v.data.owner}</small><label className="sr-only" htmlFor={"stage-"+v.id}>Move {v.data.name}</label><select id={"stage-"+v.id} value={v.data.stage} onChange={e=>move(v.id,e.target.value as typeof stages[number])}>{stages.map(v=><option key={v}>{v}</option>)}</select></article>)}</section>)}</div></>;
 }else if(page==="Invoices"){
  const all=rowsOf(rows,"invoice"),payments=rowsOf(rows,"payment").filter(v=>matching(v.data.name,v.data.reference,all.find(i=>i.id===v.data.invoice)?.data.name)&&(!filter||inPeriod(v.data.date)));
  const invoices=all.filter(v=>matching(v.data.name,find(rows,v.data.contact)?.data.name)&&
   (mode==="outstanding"?v.data.status==="Invoice"&&balance(rows,v)>0:mode==="overdue"?v.data.status==="Invoice"&&balance(rows,v)>0&&v.data.due<today:mode==="sales"?v.data.status==="Invoice"&&inPeriod(v.data.date):mode==="quote"?v.data.status==="Quotation":mode&&mode!=="payments"?v.id===mode:true)).sort((a,b)=>b.data.date.localeCompare(a.data.date));
  actions=<>{add("payment","Record payment")}{add("invoice","New invoice")}</>;
  body=<><div className="list-controls">{tab([["","All documents"],["sales","Sales"],["payments","Payments"],["outstanding","Outstanding"],["overdue","Overdue"],["quote","Quotations"]])}{search("Search invoices")}</div>
   {mode==="payments"?<Table heads={["Invoice","Date","Method","Reference","Amount"]} records={payments.map(v=>[all.find(i=>i.id===v.data.invoice)?.data.name,v.data.date,v.data.method,v.data.reference||"—",inr(v.data.amount)])}/>:
   <Table heads={["Document","Customer","Due date","Total","Outstanding","Status",""]} records={invoices.map(v=>[<b key="name">{v.data.name}</b>,find(rows,v.data.contact)?.data.name,v.data.due,inr(invoiceTotal(v.data)),v.data.status==="Quotation"?"—":inr(balance(rows,v)),<Pill key="state" color={v.data.status==="Quotation"?"lavender":balance(rows,v)===0?"mint":v.data.due<today?"peach":"blue"}>{v.data.status==="Quotation"?"Quotation":balance(rows,v)===0?"Paid":v.data.due<today?"Overdue":"Open"}</Pill>,<button className="text-button" key="view" onClick={()=>setDoc(v)}>View <ArrowUpRight size={14}/></button>])}/>}
   {doc&&<InvoiceDoc row={doc} rows={rows} workspace={workspace} close={()=>setDoc(undefined)} create={create}/>}
  </>;
 }else if(page==="Expenses"){
  actions=<>{add("purchase","Record purchase")}{add("expense","New expense")}</>;
  body=<><div className="list-controls">{tab([["","Expenses"],["purchases","Purchases"]])}{search("Search expenses and purchases")}</div>
   {mode==="purchases"?<Table heads={["Purchase","Vendor","Date","Quantity","Amount"]} records={rowsOf(rows,"purchase").filter(v=>matching(v.data.name,find(rows,v.data.contact)?.data.name)).map(v=>[v.data.name,find(rows,v.data.contact)?.data.name,v.data.date,v.data.count,inr(v.data.amount)])}/>:
   <Table heads={["Expense","Date","Category","Amount"]} records={rowsOf(rows,"expense").filter(v=>matching(v.data.name,v.data.category)&&(filter!=="period"||inPeriod(v.data.date))).sort((a,b)=>b.data.date.localeCompare(a.data.date)).map(v=>[<b key="name">{v.data.name}</b>,v.data.date,v.data.category,inr(v.data.amount)])}/>}</>;
 }else if(page==="Khata"){
  const credits=rowsOf(rows,"credit").filter(v=>matching(find(rows,v.data.contact)?.data.name,v.data.name)).sort((a,b)=>b.data.date.localeCompare(a.data.date));
  const totals=new Map<string,number>();
  for(const v of credits)totals.set(v.data.contact,(totals.get(v.data.contact)??0)+v.data.amount*(v.data.direction==="Given"?1:-1));
  actions=add("credit","New Udhaar entry");
  body=<><div className="list-controls">{tab([["","Ledger entries"],["balance","Customer balances"]])}{search("Search khata")}</div>{mode==="balance"?<Table heads={["Customer","Net khata balance"]} records={[...totals].map(([contact,amount])=>[find(rows,contact)?.data.name,signed(amount)])}/>:<Table heads={["Entry","Customer","Date","Due","Direction","Amount"]} records={credits.map(v=>[v.data.name,find(rows,v.data.contact)?.data.name,v.data.date,v.data.due,<Pill color={v.data.direction==="Given"?"peach":"mint"} key="direction">{v.data.direction}</Pill>,inr(v.data.amount)])}/>}</>;
 }else if(page==="Inventory"){
  const products=rowsOf(rows,"item").filter(v=>matching(v.data.name,v.data.barcode)&&(mode!=="low"||stock(rows,v)<=v.data.reorder));
  actions=workspace.role==="Staff"?null:add("item","New product");
  body=<><div className="list-controls">{tab([["","All items"],["low","Low stock"]])}<div className="row-actions">{search("Find product or barcode")}<button className="secondary" onClick={()=>setCamera(true)}><Barcode size={18}/> Scan</button></div></div>
   <Table heads={["Product","Barcode","Price","Stock","Status",""]} records={products.map(v=>[v.data.name,v.data.barcode||"—",inr(v.data.amount),stock(rows,v),<Pill key="state" color={stock(rows,v)<=v.data.reorder?"peach":"mint"}>{stock(rows,v)<=v.data.reorder?"Reorder":"In stock"}</Pill>,workspace.role!=="Staff"&&<button key="edit" className="text-button" onClick={()=>create({kind:"item",row:v})}>Edit</button>])}/>
   {camera&&<Modal title="Scan barcode" close={()=>setCamera(false)}><video ref={video} playsInline muted className="scanner-video"/></Modal>}</>;
 }else if(page==="Digital Dukaan"){
  const products=rowsOf(rows,"item").filter(v=>v.data.published);
  actions=(workspace.id==="demo"||workspace.catalogue)&&<a className="primary" href={"/dukaan/"+workspace.slug} target="_blank" rel="noreferrer">Open catalogue <ExternalLink size={16}/></a>;
  body=<><div className="notice">{workspace.id==="demo"?"The sample catalogue includes example products.":workspace.catalogue?"Your published items are visible on your public catalogue.":"An owner can enable your live catalogue and set the WhatsApp number in Settings."}</div><div className="product-grid">{products.map(v=><article className="panel product" key={v.id}>{v.data.image?<img className="product-img" referrerPolicy="no-referrer" src={v.data.image} alt={v.data.name}/>:<span className="tile-icon mint"><Store size={21}/></span>}<h2>{v.data.name}</h2><p>{inr(v.data.amount)}</p><button className="text-button" onClick={()=>create({kind:"item",row:v})}>Edit product</button></article>)}</div></>;
 }else if(page==="Automations"){
  actions=add("rule","New automation");
  const rules=rowsOf(rows,"rule");
  body=<><div className="notice">Each rule prepares a reminder from an overdue invoice. Review it before opening the messaging provider.</div><div className="automation-grid">{rules.map(v=><article className="panel automation" key={v.id}><div className="section-head"><h2>{v.data.name}</h2><Pill color={v.data.enabled?"mint":"lavender"}>{v.data.enabled?"On":"Paused"}</Pill></div><div className="automation-flow"><Pill color="blue"><GitBranch size={14}/> {v.data.trigger}</Pill><ArrowRight size={15}/><Pill color="peach">Balance ≥ {inr(v.data.minimum)}</Pill><ArrowRight size={15}/><Pill><Check size={14}/> Review → {v.data.channel}</Pill></div><button className="text-button" onClick={()=>create({kind:"rule",row:v})}>Edit rule</button>{v.data.enabled&&m.overdue.filter(i=>balance(rows,i)>=v.data.minimum).map(i=>{
    const person=find(rows,i.data.contact);
    const to=v.data.channel==="WhatsApp"?person?.data.phone:person?.data.email;
    const text="Hi "+person?.data.name+", a friendly reminder that "+inr(balance(rows,i))+" is outstanding for "+i.data.name+". Thank you, "+workspace.name+".";
    return <div className="feed-row" key={i.id}><span><b>{person?.data.name}</b><small>{inr(balance(rows,i))} overdue</small></span><button className="secondary" disabled={!to} onClick={()=>{setApprovalError("");setReminder({rule:v.id,invoice:i.id,title:person?.data.name??"Customer",channel:v.data.channel,body:text,url:v.data.channel==="WhatsApp"?wa(to!,text):gmail(to!,"Payment reminder",text)});}}>{to?"Review draft":"Missing contact details"}</button></div>;})}</article>)}</div>{!rules.length&&<div className="panel empty">Create a rule to generate reminder drafts.</div>}
   {reminder&&<Modal title={"Review reminder for "+reminder.title} close={()=>setReminder(null)}><p className="notice">{reminder.body}</p>{approvalError&&<p className="error" role="alert">{approvalError}</p>}<div className="form-actions"><button className="secondary" onClick={()=>setReminder(null)}>Cancel</button>{reminder.approved?<a className="primary" href={reminder.url} target="_blank" rel="noreferrer" onClick={()=>setReminder(null)}>Open {reminder.channel} <ExternalLink size={14}/></a>:<button className="primary" disabled={approving||workspace.role!=="Owner"} onClick={async()=>{setApproving(true);setApprovalError("");try{if(workspace.id!=="demo")await api("/api/reminders",workspace,{method:"POST",body:JSON.stringify({rule:reminder.rule,invoice:reminder.invoice})});setReminder(current=>current===reminder?{...current,approved:true}:current);}catch(e){setApprovalError((e as Error).message);}finally{setApproving(false);}}}>{workspace.role!=="Owner"?"Owner approval required":approving?"Approving…":"Approve draft"}</button>}</div></Modal>}</>;
 }else {
  const forecast=insights(rows,today),month=forecast.now;
  const buckets=[["Current",0,0],["1–30 days",1,30],["31–60 days",31,60],["61–90 days",61,90],["90+ days",91,99999]] as const;
  const ageing=buckets.map(([name,min,max])=>[name,m.open.filter(v=>{const diff=Math.max(0,Math.round((Date.parse(today)-Date.parse(v.data.due))/86400000));return diff>=min&&diff<=max;}).reduce((s,v)=>s+balance(rows,v),0)] as [string,number]);
  const grid:(string|number)[][]=[["Metric","INR"],["Revenue",month.revenue/100],["Collections",month.collections/100],["Operating expenses",month.expense/100],["Net cash movement",month.cash/100],["Outstanding",month.outstanding/100],["Last 7 days revenue",forecast.weekly.revenue/100],["Estimated cash outlook",forecast.cashOutlook===null?"Insufficient history":forecast.cashOutlook/100],["Estimated operating profit",month.profit===null?"Insufficient costs":month.profit/100],...ageing.map(([v,a])=>[v,a/100])];
  actions=<Export grid={grid} name="vyapai-business-report"/>;
  body=<div className="report printable"><div className="report-kpis"><article className="panel product"><span className="tile-icon mint"><IndianRupee size={19}/></span><h2>Last 30 days’ revenue</h2><strong>{inr(month.revenue)}</strong><p>Verified from posted invoices, excluding GST</p></article><article className="panel product"><span className="tile-icon blue"><ArrowUpRight size={19}/></span><h2>30-day revenue outlook</h2><strong>{forecast.revenueOutlook!==null?inr(forecast.revenueOutlook):"Insufficient data"}</strong><p>Estimate based on available 30-day invoice periods</p></article><article className="panel product"><span className="tile-icon peach"><TriangleAlert size={19}/></span><h2>Estimated operating profit</h2><strong>{month.profit===null?"Missing cost data":signed(month.profit)}</strong><p>Net sales less recorded cost of goods and operating expenses</p></article></div>
   <div className="bento"><section className="panel report-section"><h2>Receivables ageing</h2><p>Open invoices bucketed by days past due</p><div className="cash-chart"><ResponsiveContainer width="100%" height="100%" minWidth={0}><AreaChart data={ageing.map(([name,value])=>({name,value}))}><CartesianGrid vertical={false} stroke="var(--line)"/><XAxis dataKey="name" tick={{fontSize:10}}/><YAxis tickFormatter={v=>"₹"+(v/100000)+"k"} tick={{fontSize:10}}/><Tooltip formatter={v=>inr(Number(v))}/><Area dataKey="value" name="Outstanding" stroke="#13a176" fill="#72daba77"/></AreaChart></ResponsiveContainer></div></section><section className="panel report-section"><h2>Health score</h2><p>{m.health} / 100 for the dashboard end date</p><dl><dt>Paid share of issued invoices · 50 max</dt><dd>{m.paidScore}</dd><dt>Share of invoices without late balances · 30 max</dt><dd>{m.timingScore}</dd><dt>Share of follow-ups without overdue tasks · 20 max</dt><dd>{m.taskScore}</dd></dl><h3>Recommended actions</h3><ul><li>{m.overdue.length?m.overdue.length+" overdue invoices need review.":"No overdue invoices are recorded."}</li><li>{m.followups.length?m.followups.length+" follow-ups are due.":"Follow-ups are up to date."}</li><li>{rowsOf(rows,"item").filter(v=>stock(rows,v)<=v.data.reorder).length+" products are at or below reorder levels."}</li></ul></section>
    <section className="panel report-section"><h2>Weekly and cash outlook</h2><dl><dt>Last 7 days’ revenue</dt><dd>{inr(forecast.weekly.revenue)}</dd><dt>Last 7 days’ cash movement</dt><dd>{inr(forecast.weekly.cash)}</dd><dt>Estimated next 30 days’ cash movement</dt><dd>{forecast.cashOutlook===null?"Insufficient history":inr(forecast.cashOutlook)}</dd></dl></section>
    <section className="panel report-section"><h2>Customer indicators</h2><p>Overdue balances, repeat late payments and purchasing gaps.</p><ul>{forecast.risks.slice(0,8).map(v=><li key={v.name}>{v.name} · {v.overdue?inr(v.overdue)+" overdue":v.lapse?"No purchase in 30 days":v.late+" invoices paid late"}</li>)}{!forecast.risks.length&&<li>No indicators in recorded activity.</li>}</ul></section>
    <section className="panel report-section"><h2>Product demand</h2><p>Units sold on product-linked invoices in the last 30 days.</p><ul>{forecast.demand.slice(0,8).map(v=><li key={v.name}>{v.name} · {v.units} sold · {v.available} available {v.reorder?"· Reorder":""}</li>)}{!forecast.demand.length&&<li>Add inventory products to track demand.</li>}</ul></section>
    <section className="panel report-section"><h2>Unusual expenses</h2><p>Entries at least twice the historical category median with three or more prior entries.</p><ul>{forecast.expenseAlerts.map((v,i)=><li key={i}>{v.name} · {inr(v.amount)} · median {inr(v.median)}</li>)}{!forecast.expenseAlerts.length&&<li>No expense entries met the threshold.</li>}</ul></section>
   </div></div>;
 }
 return <><ScreenHead title={page} subtitle={describe[page]??""}>{actions}</ScreenHead>{body}</>;
}
