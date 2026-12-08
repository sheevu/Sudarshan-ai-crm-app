"use client";
import {useCallback,useEffect,useState,type FormEvent} from "react";
import type {Session} from "@supabase/supabase-js";
import {ArrowDownToLine,ArrowRight,AudioLines,Bell,BookOpen,Building2,ChevronDown,ChevronLeft,ChevronsUpDown,CircleHelp,Command,FileText,GitBranch,Globe,LayoutDashboard,LineChart,LogOut,Menu,Mic,Moon,Package,Plus,ReceiptText,ScanLine,Search,Settings as Gear,Sparkles,Store,Sun,Users,X,type LucideIcon} from "lucide-react";
import {authClient,api,demoWrite,type Change,type Workspace} from "@/lib/client";
import {sample} from "@/lib/demo";
import {type Row,rowsOf,metrics,localDate,shiftDate,stock} from "@/lib/domain";
import Dashboard,{tr,type Lang,type Page} from "./dashboard";
import {Editor,Modal,type FormState} from "./editor";
import Records,{ScreenHead} from "./records";
import {Munim,Scanner} from "./ai";
import Settings from "./settings";

const demo:Workspace={id:"demo",name:"Sharma Enterprises",address:"Lucknow, Uttar Pradesh",slug:"demo",upi:"vyapai-demo@example",whatsapp:"",gstin:"",catalogue:false,role:"Owner"};
type Nav={id:Page;icon:LucideIcon;hi:string;mix?:string;staff?:boolean};
const groups:{label:string;hi:string;items:Nav[]}[]=[
 {label:"WORKSPACE",hi:"कार्यक्षेत्र",items:[{id:"Overview",icon:LayoutDashboard,hi:"अवलोकन",mix:"Overview",staff:true},{id:"Contacts",icon:Users,hi:"संपर्क",staff:true},{id:"Pipeline",icon:GitBranch,hi:"बिक्री पाइपलाइन",staff:true}]},
 {label:"FINANCE",hi:"वित्त",items:[{id:"Invoices",icon:FileText,hi:"बिल"},{id:"Khata",icon:BookOpen,hi:"खाता बही",mix:"Khata Book"},{id:"Expenses",icon:ReceiptText,hi:"खर्च"},{id:"Inventory",icon:Package,hi:"स्टॉक",staff:true}]},
 {label:"INTELLIGENCE",hi:"कारोबार की समझ",items:[{id:"Scanner",icon:ScanLine,hi:"डायरी स्कैनर",mix:"Diary Scanner"},{id:"Business Doctor",icon:LineChart,hi:"बिज़नेस डॉक्टर"},{id:"Digital Dukaan",icon:Store,hi:"डिजिटल दुकान"},{id:"Automations",icon:Sparkles,hi:"ऑटोमेशन"}]},
];
const titles=groups.flatMap(g=>g.items);
const storage="vyapai.demo.v1";
function deserializeDemo(){try{const data=JSON.parse(localStorage.getItem(storage)??"null");if(Array.isArray(data)){const starter=new Map(sample().map(v=>[v.id,v.createdAt]));return (data as Row[]).map(v=>v.kind==="lead"&&!v.createdAt&&starter.has(v.id)?{...v,createdAt:starter.get(v.id)}:v);}}catch{/* use the starter data */}return sample();}
function Brand(){return <div className="brand"><div className="brand-icon"><img src="/brand.png" alt="Sudarshan AI Labs"/></div><span><strong>Vyapai <em>AI</em></strong><small>BUSINESS OS</small></span></div>;}
function AuthGate({session,load,error}:{session:Session|null;load:()=>void;error:string}){
 const [email,setEmail]=useState(""),[name,setName]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[problem,setProblem]=useState("");
 async function submit(e:FormEvent){
  e.preventDefault();if(!authClient)return;setBusy(true);setProblem("");setMessage("");
  try{
   if(session){
    const {error}=await authClient.rpc("create_workspace",{label:name});
    if(error)throw Error(error.message);
    load();
   }else{
    const {error}=await authClient.auth.signInWithOtp({email,options:{emailRedirectTo:window.location.origin}});
    if(error)throw Error(error.message);
    setMessage("Check your inbox for your secure sign-in link.");
   }
  }catch(e){setProblem((e as Error).message);}finally{setBusy(false);}
 }
 return <div className="auth-wrap"><div className="panel auth-card"><Brand/><h1>{session?"Create your workspace":"Welcome to Vyapai AI"}</h1><p>{session?"Give your business workspace a name.":"Sign in with a secure email link."}</p>{(error||problem)&&<p role="alert" className="error">{problem||error}</p>}{message&&<p role="status" className="notice">{message}</p>}
 <form onSubmit={submit} className="auth-form"><label>{session?"Business name":"Email address"}{session?<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/>:<input required type="email" value={email} onChange={e=>setEmail(e.target.value)}/>}</label><button className="primary" disabled={busy}>{busy?"Working…":session?"Create workspace":"Email me a sign-in link"}<ArrowRight size={17}/></button></form>{session&&<button className="text-button" onClick={()=>void authClient?.auth.signOut()}>Sign out</button>}<footer>Bolkar Chalao Apna Business · Sudarshan AI Labs</footer></div></div>;
}
export default function App(){
 const [rows,setRows]=useState<Row[]>(()=>authClient?[]:sample()),[workspaces,setWorkspaces]=useState<Workspace[]>(authClient?[]:[demo]),[workspaceId,setWorkspaceId]=useState(authClient?"":"demo"),[session,setSession]=useState<Session|null>(null);
 const [initializing,setInitializing]=useState(!!authClient),[loading,setLoading]=useState(false),[fail,setFail]=useState("");
 const [page,setPage]=useState<Page>("Overview"),[filter,setFilter]=useState(""),[lang,setLang]=useState<Lang>("en"),[theme,setTheme]=useState("light");
 const [form,setForm]=useState<FormState|null>(null),[dialog,setDialog]=useState<"search"|"munim"|"alerts"|"workspace"|"help"|null>(null),[query,setQuery]=useState(""),[notice,setNotice]=useState("");
 const [more,setMore]=useState(false);
 const [mobile,setMobile]=useState(false),[collapsed,setCollapsed]=useState(false),[online,setOnline]=useState(true);
 const workspace=workspaces.find(w=>w.id===workspaceId);
 const notify=useCallback((v:string)=>setNotice(v),[]);
 useEffect(()=>{
  setLang((["en","hi","mix"].includes(localStorage.getItem("vyapai.lang")??"")?localStorage.getItem("vyapai.lang"):"en") as Lang);
  document.documentElement.lang=localStorage.getItem("vyapai.lang")==="hi"?"hi":"en";
  setTheme(localStorage.getItem("vyapai.theme")==="dark"?"dark":"light");
  if(!authClient)setRows(deserializeDemo());
  const network=()=>setOnline(navigator.onLine);
  network();window.addEventListener("online",network);window.addEventListener("offline",network);
  if("serviceWorker" in navigator&&process.env.NODE_ENV==="production")void navigator.serviceWorker.register("/sw.js").catch(()=>{});
  const listener=authClient?.auth.onAuthStateChange((event,current)=>{
   if(event==="SIGNED_OUT"){setWorkspaces([]);setWorkspaceId("");setRows([]);setForm(null);setDialog(null);setPage("Overview");}
   setSession(current);setInitializing(false);
  });
  return()=>{listener?.data.subscription.unsubscribe();window.removeEventListener("online",network);window.removeEventListener("offline",network);};
 },[]);
 const loadWorkspaces=useCallback(async()=>{
  if(!authClient)return;
  setLoading(true);setFail("");
  const {data,error}=await authClient.from("memberships").select("role, workspaces(*)");
  if(error){setFail("Unable to load your workspaces. "+error.message);setLoading(false);return;}
  const list=(data??[]).flatMap((v)=>{
   const w=Array.isArray(v.workspaces)?v.workspaces[0]:v.workspaces;
   return w?[{...w,role:v.role} as Workspace]:[];
  });
  setWorkspaces(list);setWorkspaceId(old=>list.some(v=>v.id===old)?old:list[0]?.id??"");setLoading(false);
 },[]);
 const userId=session?.user.id;
 useEffect(()=>{if(userId)void loadWorkspaces();},[userId,loadWorkspaces]);
 const refresh=useCallback(async(w:Workspace)=>{
  const response=await api("/api/records",w);
  return response.rows as Row[];
 },[]);
 useEffect(()=>{
  if(!workspace||workspace.id==="demo")return;
  let active=true;setRows([]);setLoading(true);setFail("");
  void refresh(workspace).then(v=>{if(active)setRows(v);}).catch(e=>{if(active)setFail(e.message);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[workspace,refresh]);
 const go=(selected:Page,nextFilter="")=>{if(!["Overview","Contacts","Pipeline","Invoices","Settings"].includes(selected))setMore(true);setPage(selected);setFilter(nextFilter);setMobile(false);setDialog(null);window.scrollTo({top:0});};
 useEffect(()=>{
  const shortcut=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setQuery("");setDialog(v=>v==="search"?null:"search");}};
  window.addEventListener("keydown",shortcut);return()=>window.removeEventListener("keydown",shortcut);
 },[]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(""),5500);return()=>clearTimeout(timer);},[notice]);
 const save=async(changes:Change[])=>{
  if(!workspace)throw Error("Choose a workspace.");
  if(workspace.id==="demo"){
   const list=demoWrite(deserializeDemo(),changes);
   localStorage.setItem(storage,JSON.stringify(list));setRows(list);
  }else{
   await api("/api/records",workspace,{method:"POST",body:JSON.stringify(changes)});
   try{setRows(await refresh(workspace));}catch{notify("Saved. Refresh the workspace to reload records.");return;}
  }
  notify(changes.length===1?"Record saved.":changes.length+" records saved.");
 };
 const changeLang=(value:Lang)=>{setLang(value);document.documentElement.lang=value==="hi"?"hi":"en";localStorage.setItem("vyapai.lang",value);};
 const changeTheme=()=>{const value=theme==="dark"?"light":"dark";setTheme(value);localStorage.setItem("vyapai.theme",value);};
 if(initializing||(!workspace&&loading))return <div className="auth-wrap"><div className="panel auth-card"><Brand/><p role="status">Loading your workspace…</p></div></div>;
 if(!workspace)return <AuthGate session={session} error={fail} load={()=>void loadWorkspaces()}/>;
 const primaryNav:Page[]=["Overview","Contacts","Pipeline","Invoices"];
 const staff=workspace.role==="Staff",name=workspace.name,initials=name.split(" ").slice(0,2).map(v=>v[0]).join("").toUpperCase();
 const alertData=metrics(rows,shiftDate(-29),localDate()),inventoryAlerts=rowsOf(rows,"item").filter(v=>stock(rows,v)<=v.data.reorder);
 const alertCount=alertData.overdue.length+inventoryAlerts.length+alertData.followups.length;
 const cmd=()=>{setQuery("");setDialog("search");};
 const create=(f:FormState)=>{setDialog(null);setForm(f);};
 const quick=[{title:tr(lang,"Create invoice","नया बिल"),kind:"invoice"},{title:tr(lang,"Add customer","ग्राहक जोड़ें"),kind:"contact"},{title:tr(lang,"Record expense","खर्च दर्ज करें"),kind:"expense"},{title:tr(lang,"New follow-up","नया फ़ॉलो-अप"),kind:"task"}] as const;
 const results=titles.filter(v=>(!staff||v.staff)&&(v.id+" "+v.hi+" "+(v.mix??"")).toLowerCase().includes(query.toLowerCase())).slice(0,7);
 const keyword=query.trim().toLocaleLowerCase();
 const matches=(value:string)=>value.toLocaleLowerCase().includes(keyword);
 const people=keyword?rowsOf(rows,"contact").filter(v=>matches(v.data.name)).slice(0,4):[];
 const foundLeads=keyword?rowsOf(rows,"lead").filter(v=>matches(v.data.name)).slice(0,4):[];
 const foundInvoices=keyword&&!staff?rowsOf(rows,"invoice").filter(v=>matches(v.data.name)||matches(v.serial??"")).slice(0,4):[];
 return <div className={"app-shell "+(collapsed?"collapsed":"")} data-theme={theme}>
  {mobile&&<button className="mobile-overlay" onClick={()=>setMobile(false)} aria-label="Close navigation"/>}
  <aside className={"sidebar "+(mobile?"mobile-open":"")}>
   <div className="side-brand"><Brand/><button className="icon-button collapse-toggle" aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} onClick={()=>setCollapsed(v=>!v)}><ChevronLeft size={16}/></button><button className="icon-button mobile-close" aria-label="Close menu" onClick={()=>setMobile(false)}><X size={18}/></button></div>
   <button className="workspace-switch" title={name} onClick={()=>setDialog("workspace")}><span className="workspace-avatar"><Building2 size={17}/></span><span><b>{name}</b><small>{workspace.id==="demo"?tr(lang,"Sample workspace","नमूना कार्यक्षेत्र"):workspace.role+" workspace"}</small></span><ChevronsUpDown size={14}/></button>
   <nav aria-label={tr(lang,"Main navigation","मुख्य नेविगेशन")} className="nav-groups crm-nav">
    {titles.filter(v=>(!staff||v.staff)&&primaryNav.includes(v.id)).map(v=><button key={v.id} title={tr(lang,v.id,v.hi)} className={"nav-item "+(page===v.id?"active":"")} aria-current={page===v.id?"page":undefined} onClick={()=>go(v.id)}><v.icon size={18}/><span>{tr(lang,v.id,v.hi,v.mix)}</span></button>)}
    <button className="nav-item crm-more" aria-expanded={more} onClick={()=>setMore(!more)}><ChevronDown size={17}/><span>{tr(lang,"More tools","और टूल")}</span></button>
    {(more)&&titles.filter(v=>(!staff||v.staff)&&!primaryNav.includes(v.id)).map(v=><button key={v.id} title={tr(lang,v.id,v.hi)} className={"nav-item crm-extra "+(page===v.id?"active":"")} aria-current={page===v.id?"page":undefined} onClick={()=>go(v.id)}><v.icon size={18}/><span>{v.id==="Scanner"&&lang==="en"?"Diary Scanner":tr(lang,v.id,v.hi,v.mix)}</span></button>)}
   </nav>
   <div className="side-bottom"><button className={"nav-item "+(page==="Settings"?"active":"")} title="Settings" onClick={()=>go("Settings")}><Gear size={18}/><span>{tr(lang,"Settings","सेटिंग्स")}</span></button><button className="nav-item" title="Help & shortcuts" onClick={()=>setDialog("help")}><CircleHelp size={18}/><span>Help & shortcuts</span></button><div className="side-badge"><div className="side-badge-icon"><AudioLines size={17}/></div><div><b>AI Munim</b><small>{staff?"Finance access required":"Your business assistant"}</small></div><button aria-label="Open AI Munim" className="small-arrow" onClick={()=>staff?notify("AI Munim is available to managers and owners."):setDialog("munim")}><ArrowRight size={15}/></button></div></div>
  </aside>
  <div className="app-main">
   <header className="topbar"><div className="top-left"><button className="icon-button mobile-menu" onClick={()=>setMobile(true)} aria-label="Open menu"><Menu size={22}/></button><span className="breadcrumb">{tr(lang,"Workspace","कार्यक्षेत्र")} <span>/</span> <b>{tr(lang,page==="Scanner"?"Diary Scanner":page,titles.find(v=>v.id===page)?.hi??"सेटिंग्स")}</b></span></div><div className="top-right"><button className="command-search" onClick={cmd}><Search size={16}/><span>{tr(lang,"Search anything…","खोजें…")}</span><kbd><Command size={11}/> K</kbd></button><label className="language" title={tr(lang,"Language","भाषा")}><Globe size={17}/><select aria-label="Language" value={lang} onChange={e=>changeLang(e.target.value as Lang)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="mix">Hinglish</option></select><ChevronDown size={12}/></label><button className="icon-button theme-button" aria-label={theme==="dark"?"Light theme":"Dark theme"} onClick={changeTheme}>{theme==="dark"?<Sun size={19}/>:<Moon size={18}/>}</button><button className="icon-button bell" aria-label="Notifications" onClick={()=>setDialog("alerts")}><Bell size={19}/>{alertCount>0&&<i/>}</button><button className="user-avatar" title={session?.user.email??"Sample account"} aria-label="Account menu" onClick={()=>setDialog("workspace")}>{initials}</button></div></header>
   <main className="content">
    {!online&&<div className="notice offline-status" role="status">Offline. You can edit drafts on this device. Live records require a connection.</div>}
    {fail&&<p className="error" role="alert">{fail} <button className="text-button" onClick={()=>void refresh(workspace).then(v=>{setRows(v);setFail("");}).catch(e=>setFail(e.message))}>Retry</button></p>}
    {loading?<div className="panel empty" role="status">Loading workspace records…</div>:page==="Overview"?<Dashboard rows={rows} lang={lang} name={name} go={go} ask={()=>staff?notify("AI Munim is available to managers and owners."):setDialog("munim")} create={create} staff={staff} demo={workspace.id==="demo"} complete={v=>save([{...v,data:{...v.data,done:true},update:true}])}/>:page==="Scanner"?<Scanner workspace={workspace} rows={rows} create={create}/>:page==="Settings"?<Settings workspace={workspace} rows={rows} session={session} reload={()=>void loadWorkspaces()} notify={notify} save={save} lang={lang} setLang={changeLang} theme={theme} toggleTheme={changeTheme}/>:<Records key={page+"-"+filter+"-"+workspaceId} page={page} rows={rows} filter={filter} workspace={workspace} days={30} create={create} save={save} notify={notify}/>}
   </main>
  </div>
  {!staff&&<button className="floating-ai" aria-label="Ask AI Munim" onClick={()=>setDialog("munim")}><Sparkles size={20}/><span>AI Munim</span><Mic size={17}/></button>}
  {notice&&<button className="toast" role="status" onClick={()=>setNotice("")}>{notice}<X size={15}/></button>}
  {form&&<Editor key={form.kind+String(form.row?.id)+String(form.id)} form={form} rows={rows} lang={lang} draftKey={(userId??"sample")+":"+workspaceId} save={save} close={()=>setForm(null)}/>}
  {dialog==="munim"&&<Munim rows={rows} workspace={workspace} close={()=>setDialog(null)} create={create} lang={lang}/>}
  {dialog==="search"&&<Modal title={tr(lang,"Command search","खोज")} close={()=>setDialog(null)}><label className="search-local search-modal"><Search size={18}/><input autoFocus aria-label="Search pages and records" value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr(lang,"Find a page, contact or action","पेज, संपर्क या काम खोजें")}/></label><div className="command-results">{quick.filter(v=>(!staff||["contact","task"].includes(v.kind))&&v.title.toLowerCase().includes(query.toLowerCase())).map(v=><button key={v.title} onClick={()=>create({kind:v.kind})}><Plus size={17}/>{v.title}<ArrowRight size={15}/></button>)}{people.map(v=><button key={v.id} onClick={()=>create({kind:"contact",row:v})}><Users size={17}/>{v.data.name}<ArrowRight size={15}/></button>)}{foundLeads.map(v=><button key={v.id} onClick={()=>create({kind:"lead",row:v})}><GitBranch size={17}/>{v.data.name}<ArrowRight size={15}/></button>)}{foundInvoices.map(v=><button key={v.id} onClick={()=>go("Invoices",v.id)}><FileText size={17}/>{v.data.name}<ArrowRight size={15}/></button>)}{results.map(v=><button key={v.id} onClick={()=>go(v.id)}><v.icon size={17}/>{tr(lang,v.id,v.hi)}<ArrowRight size={15}/></button>)}{query&&!results.length&&!people.length&&!foundLeads.length&&!foundInvoices.length&&!quick.some(v=>v.title.toLowerCase().includes(query.toLowerCase()))&&<p className="empty">No matching commands.</p>}</div></Modal>}
  {dialog==="alerts"&&<Modal title="Business alerts" close={()=>setDialog(null)}><div className="command-results"><button onClick={()=>go("Contacts","tasks")}><Bell size={17}/>{alertData.followups.length} follow-ups due<ArrowRight size={15}/></button>{!staff&&<button onClick={()=>go("Invoices","overdue")}><FileText size={17}/>{alertData.overdue.length} overdue invoices<ArrowRight size={15}/></button>}<button onClick={()=>go("Inventory","low")}><Package size={17}/>{inventoryAlerts.length} low-stock products<ArrowRight size={15}/></button></div></Modal>}
  {dialog==="workspace"&&<Modal title="Workspace and account" close={()=>setDialog(null)}><div className="command-results">{workspaces.map(w=><button key={w.id} onClick={()=>{if(w.id!==workspaceId){setRows([]);setWorkspaceId(w.id);}go("Overview");}}><Building2 size={18}/>{w.name} · {w.role}<ArrowRight size={15}/></button>)}<button onClick={()=>go("Settings")}><Gear size={18}/>Workspace settings<ArrowRight size={15}/></button>{session&&<button onClick={()=>void authClient?.auth.signOut()}><LogOut size={18}/>Sign out</button>}</div></Modal>}
  {dialog==="help"&&<Modal title="Help and shortcuts" close={()=>setDialog(null)}><p>Use <kbd>Ctrl / ⌘ + K</kbd> to open command search.</p><p>Open AI Munim to check sales or draft a bill using voice or text. Keep unsaved drafts on this device by closing a new record before posting.</p><button className="secondary" onClick={async()=>{try{const p=await navigator.serviceWorker?.getRegistration();if(!p){notify("App installation is available in the production build.");return;}notify("Use Install app or Add to Home Screen in your browser menu.");}catch{notify("Installation is unavailable in this browser.");}}}><ArrowDownToLine size={16}/> Install help</button></Modal>}
 </div>;
}
