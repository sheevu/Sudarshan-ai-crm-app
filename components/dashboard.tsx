"use client";
import {useId,useState,type ReactNode} from "react";
import * as Progress from "@radix-ui/react-progress";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import {motion,useReducedMotion} from "framer-motion";
import {Bar,CartesianGrid,ComposedChart,Line,Pie,PieChart,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {ArrowUpRight,CalendarDays,Check,ChevronLeft,ChevronRight,Flame,MessageCircle,Plus,ScanLine,Sparkles,Target,UserRoundPlus,Wallet} from "lucide-react";
import {collectionSummary,CONVERSION_GOAL,isHot,leadTrend} from "@/lib/crm-overview";
import {inr,invoiceTotal,localDate,rowsOf,shiftDate,type Row} from "@/lib/domain";
import {Modal,type FormState} from "./editor";

export type Lang="en"|"hi"|"mix";
export const tr=(lang:Lang,en:string,hi:string,mix=en)=>lang==="hi"?hi:lang==="mix"?mix:en;
export type Page="Overview"|"Contacts"|"Pipeline"|"Invoices"|"Khata"|"Expenses"|"Inventory"|"Scanner"|"Business Doctor"|"Digital Dukaan"|"Automations"|"Settings";
type Props={rows:Row[];lang:Lang;name:string;go:(p:Page,filter?:string)=>void;ask:()=>void;create:(draft:FormState)=>void;complete:(v:Row<"task">)=>Promise<void>;staff:boolean;demo:boolean};
type Filter="all"|"hot"|"today"|"payments";
type Reply={name:string;phone:string;amount?:number;subject:string};

function Card({title,caption,icon,side,children,className=""}:{title:string;caption:string;icon:ReactNode;side?:ReactNode;children:ReactNode;className?:string}){
 return <section className={"crm-card "+className}><div className="crm-card-head"><span className="crm-icon">{icon}</span><div><h2>{title}</h2><p>{caption}</p></div>{side}</div>{children}</section>;
}

export default function Dashboard({rows,lang,name,go,ask,create,complete,staff,demo}:Props){
 const t=(en:string,hi:string,mix?:string)=>tr(lang,en,hi,mix);
 const today=localDate(), locale=lang==="hi"?"hi-IN":"en-IN";
 const [filter,setFilter]=useState<Filter>("all");
 const [day,setDay]=useState("");
 const [aging,setAging]=useState("all");
 const [metric,setMetric]=useState("inquiries");
 const [cohort,setCohort]=useState("");
 const gradientId=useId().replaceAll(":","");
 const [weekOffset,setWeekOffset]=useState(0);
 const [reply,setReply]=useState<Reply|null>(null);
 const [replyLang,setReplyLang]=useState<Lang>(lang);
 const [copyResult,setCopyResult]=useState("");
 const [saving,setSaving]=useState("");
 const [error,setError]=useState("");
 const reduced=useReducedMotion();
 const date=(iso:string,opts:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale,{...opts,timeZone:"Asia/Kolkata"}).format(new Date(iso+"T06:00:00Z"));
 const short=(iso:string)=>date(iso,{day:"numeric",month:"short"});
 const contacts=new Map(rowsOf(rows,"contact").map(v=>[v.id,v.data]));
 const tasks=rowsOf(rows,"task");
 const open=tasks.filter(v=>!v.data.done).sort((a,b)=>a.data.date.localeCompare(b.data.date)||Number(b.data.priority==="High")-Number(a.data.priority==="High"));
 const todayTasks=open.filter(v=>v.data.date===today);
 const hot=rowsOf(rows,"lead").filter(isHot).sort((a,b)=>b.data.score-a.data.score);
 const trend=leadTrend(rowsOf(rows,"lead"),today);
 const chart=trend.weeks.map(v=>({...v,label:short(v.from)}));
 const {invoices,payments,byInvoice}=collectionSummary(rows,today);
 const start=shiftDate(-29,today);
 const billed=invoices.reduce((sum,v)=>sum+invoiceTotal(v.data),0);
 const received=invoices.reduce((sum,v)=>sum+(byInvoice.get(v.id)??0),0);
 const pending=invoices.map(v=>({invoice:v,balance:invoiceTotal(v.data)-(byInvoice.get(v.id)??0)})).filter(v=>v.balance>0).sort((a,b)=>a.invoice.data.due.localeCompare(b.invoice.data.due));
 const outstanding=pending.reduce((sum,v)=>sum+v.balance,0);
 const selectedPending=pending.filter(({invoice})=>aging==="all"||(aging==="overdue"?invoice.data.due<today:invoice.data.due>=today));
 const overdue=pending.filter(v=>v.invoice.data.due<today).reduce((sum,v)=>sum+v.balance,0);
 const pct=billed?Math.min(100,Math.round(received/billed*100)):0;
 const ringData=[{name:t("Collected","वसूली"),value:Math.min(billed,received),fill:"url(#"+gradientId+"-ring)"},{name:t("Outstanding","बकाया"),value:outstanding||Number(!billed),fill:"#ffffff29"}];
 const selectedWeek=chart.find(v=>v.from===cohort);
 const calendarDate=day||today;
 const dayTasks=tasks.filter(v=>v.data.date===calendarDate);
 const remaining=dayTasks.filter(v=>!v.data.done).length;
 const upi=payments.filter(v=>v.data.date>=start&&v.data.method==="UPI").reduce((sum,v)=>sum+v.data.amount,0);
 const showReply=(person:ReturnType<typeof contacts.get>,subject:string,amount?:number)=>{
  if(!person?.phone)return;
  setCopyResult("");setReplyLang(lang);setReply({name:person.name,phone:person.phone,subject,amount});
 };
 const jumpDay=(iso:string)=>setDay(day===iso?"":iso);
 const monday=shiftDate(-((new Date(today+"T06:00:00Z").getUTCDay()+6)%7)+7*weekOffset,today);
 const week=Array.from({length:7},(_,i)=>shiftDate(i,monday));
 const activeDays=new Set(tasks.filter(v=>v.data.done).map(v=>v.data.date));
 const streakBase=activeDays.has(today)?today:shiftDate(-1,today);
 let streak=0;
 while(activeDays.has(shiftDate(-streak,streakBase)))streak++;
 const filters:[Filter,string][]=[["all",t("All","सभी")],["hot",t("Hot Leads","ज़रूरी लीड")],["today",t("Due Today","आज बाकी")],...(!staff?[["payments",t("Payments","भुगतान")] as [Filter,string]]:[])];
 const queue=day?tasks.filter(v=>v.data.date===day):filter==="today"?todayTasks:open;
 const finish=async(task:Row<"task">)=>{setSaving(task.id);setError("");try{await complete(task);}catch{setError(t("Could not update this follow-up. Try again.","फ़ॉलो-अप अपडेट नहीं हुआ। फिर कोशिश करें।"));}finally{setSaving("");}};
 const replyText=reply?reply.amount!==undefined
  ?tr(replyLang,`Hi ${reply.name}, a quick reminder that ${inr(reply.amount)} is pending for ${reply.subject}. Please let us know when payment can be made. Thank you!`,`नमस्ते ${reply.name}, ${reply.subject} के लिए ${inr(reply.amount)} बाकी है। कृपया बताएं कि भुगतान कब हो पाएगा। धन्यवाद!`,`Namaste ${reply.name}, ${reply.subject} ke liye ${inr(reply.amount)} pending hai. Payment kab tak ho payega? Dhanyavaad!`)
  :tr(replyLang,`Hi ${reply.name}, just following up on ${reply.subject}. Is now a good time to connect?`,`नमस्ते ${reply.name}, ${reply.subject} के बारे में बात करनी थी। क्या अभी बात करना ठीक रहेगा?`,`Namaste ${reply.name}, ${reply.subject} par ek follow-up tha. Kya abhi baat kar sakte hain?`):"";

 return <div className="crm-overview crm-studio">
  <header className="crm-title"><div><p className="crm-date"><CalendarDays size={14}/>{date(today,{weekday:"long",day:"numeric",month:"long"})}</p><h1>{t("Business Overview","कारोबार का डैशबोर्ड","Business ka dashboard")}</h1><p>{name} {demo&&<span className="crm-sample">{t("Sample workspace","नमूना कार्यक्षेत्र")}</span>}</p></div>
  {!staff&&<div className="head-actions"><button className="secondary" onClick={ask}><Sparkles size={16}/>{t("Talk to AI Munim","AI मुनीम से बात करें")}</button><button className="primary" onClick={()=>create({kind:"invoice"})}><Plus size={16}/>{t("New invoice","नया बिल")}</button></div>}</header>
  <div className="crm-filters"><ToggleGroup.Root type="single" value={filter} aria-label={t("Dashboard filters","डैशबोर्ड फ़िल्टर")} onValueChange={v=>{if(v){setFilter(v as Filter);setDay("");}}}>{filters.map(([id,label])=><ToggleGroup.Item key={id} value={id}>{label}</ToggleGroup.Item>)}</ToggleGroup.Root>
   {!staff&&<button className="text-button scan-shortcut" aria-label={t("Scan a receipt","रसीद स्कैन करें")} onClick={()=>go("Scanner")}><ScanLine size={15}/>{t("Scan a receipt","रसीद स्कैन करें")}</button>}</div>
  <motion.div className="crm-grid" data-filter={filter} data-staff={staff} key={filter} initial={reduced?false:{opacity:.85,y:3}} animate={{opacity:1,y:0}} transition={{duration:.16}}>
   {!staff&&["all","payments"].includes(filter)&&<section className="crm-wallet">
    <div className="wallet-heading"><div><h2 className="wallet-label"><Wallet size={16}/>{t("Payments & UPI","भुगतान और UPI")}</h2><strong className="wallet-total">{inr(outstanding)}</strong><p>{t("Outstanding across all invoices","सभी बिलों का कुल बकाया")}</p></div><button className="wallet-action" onClick={()=>go("Invoices","payments")} aria-label={t("View payments","भुगतान देखें")}><ArrowUpRight size={19}/></button></div>
    <div className="wallet-viz">
     <div><span>{t("UPI received · last 30 days","UPI वसूली · पिछले 30 दिन")}</span><b>{inr(upi)}</b>
      {billed>0?<Progress.Root className="wallet-progress" value={pct} aria-label={t("Collected against all issued invoices","कुल जारी बिलों में वसूली")}><Progress.Indicator style={{width:pct+"%"}}/></Progress.Root>:<p>{t("Create an invoice to start tracking collections.","वसूली देखने के लिए बिल बनाएँ।")}</p>}
     </div>
     <div className="wallet-ring">
      <div aria-hidden="true" className="wallet-ring-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><defs><linearGradient id={gradientId+"-ring"} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#d8ff73"/><stop offset="100%" stopColor="#ffbe9b"/></linearGradient></defs><Pie data={ringData} dataKey="value" innerRadius="75%" outerRadius="94%" startAngle={90} endAngle={-270} stroke="none" cornerRadius={5} paddingAngle={pct>0&&pct<100?3:0} isAnimationActive={!reduced}/></PieChart></ResponsiveContainer></div>
      <span><b>{billed?pct+"%":"—"}</b><small>{t("collected","वसूली")}</small></span>
     </div>
    </div>
    <ToggleGroup.Root className="wallet-aging" value={aging} type="single" aria-label={t("Invoice status","बिल की स्थिति")} onValueChange={v=>{if(v)setAging(v);}}>
     <ToggleGroup.Item value="all">{t("All balances","सभी बकाया")}</ToggleGroup.Item><ToggleGroup.Item value="overdue">{t("Overdue","समय बीत गया")} <b>{inr(overdue)}</b></ToggleGroup.Item><ToggleGroup.Item value="upcoming">{t("Due or upcoming","आज या आगे")}</ToggleGroup.Item>
    </ToggleGroup.Root>
    <div className="wallet-ledger">
    {selectedPending.slice(0,filter==="payments"?8:2).map(({invoice,balance})=>{const c=contacts.get(invoice.data.contact);return <div className="crm-row" key={invoice.id}><div><button className="crm-name" onClick={()=>go("Invoices",invoice.id)}>{c?.name??invoice.data.name}</button><small>{invoice.data.due<today?t("Overdue","समय बीत गया"):t("Due","देय")} · {short(invoice.data.due)}</small></div><b>{inr(balance)}</b><button className="icon-button" disabled={!c?.phone} aria-label={t("Remind "+(c?.name??invoice.data.name),(c?.name??invoice.data.name)+" को याद दिलाएँ")} onClick={()=>showReply(c,invoice.data.name,balance)}><MessageCircle size={17}/></button></div>;})}
    {!selectedPending.length&&<p className="crm-empty">{t("No balances in this view.","इस सूची में कोई बकाया नहीं।")}</p>}</div>
   </section>}
   {["all","today"].includes(filter)&&<section className="crm-calendar crm-planner" aria-labelledby="crm-planner-title">
    <div className="planner-heading"><div><h2 id="crm-planner-title">{t("Follow-up calendar","फ़ॉलो-अप कैलेंडर")}</h2><b>{short(week[0])} – {short(week[6])}</b></div><div><button className="icon-button" aria-label={t("Previous week","पिछला हफ़्ता")} onClick={()=>{setWeekOffset(v=>v-1);setDay(shiftDate(-7,monday));}}><ChevronLeft size={16}/></button><button className="icon-button" aria-label={t("Next week","अगला हफ़्ता")} onClick={()=>{setWeekOffset(v=>v+1);setDay(shiftDate(7,monday));}}><ChevronRight size={16}/></button></div></div>
    <div className="crm-week">{week.map(d=>{const scheduled=tasks.filter(v=>v.data.date===d);return <button key={d} aria-current={d===today?"date":undefined} aria-pressed={calendarDate===d} aria-label={short(d)+", "+scheduled.length+" "+t("tasks","काम")} onClick={()=>jumpDay(d)}><small>{date(d,{weekday:"short"})}</small><b>{date(d,{day:"numeric"})}</b><i className={scheduled.some(v=>!v.data.done)?"pending":scheduled.length?"done":""}/></button>;})}</div>
    <div className="planner-summary"><div><b>{calendarDate===today?t("Today","आज"):short(calendarDate)}</b><span>{remaining?remaining+" "+t("follow-ups left","फ़ॉलो-अप बाकी"):dayTasks.length?t("All follow-ups complete","सभी फ़ॉलो-अप पूरे"):t("No follow-ups scheduled","कोई फ़ॉलो-अप तय नहीं")}</span></div><button className="planner-add" aria-label={t("Add reminder for "+short(calendarDate),short(calendarDate)+" के लिए रिमाइंडर जोड़ें")} onClick={()=>create({kind:"task",quick:true,initial:{date:calendarDate}})}><Plus size={19}/></button></div>
    <p className="crm-streak"><Flame size={15}/>{streak} {t("consecutive scheduled days with a completed task","लगातार तय दिनों में काम पूरा")}</p>
   </section>}
   {["all","hot"].includes(filter)&&<section className="crm-trend crm-observatory" aria-labelledby="crm-trend-title">
    <div className="trend-heading"><div><h2 id="crm-trend-title">{t("Leads & conversion","लीड और बिक्री में बदलाव")}</h2><p>{t("Last four weeks","पिछले चार हफ़्ते")}</p></div>
    <ToggleGroup.Root className="trend-metric" value={metric} type="single" aria-label={t("Chart metric","चार्ट का माप")} onValueChange={v=>{if(v)setMetric(v);}}><ToggleGroup.Item value="inquiries">{t("Inquiries","पूछताछ")}</ToggleGroup.Item><ToggleGroup.Item value="conversion">{t("Conversion","बिक्री दर")}</ToggleGroup.Item></ToggleGroup.Root></div>
    <div className="trend-readout">
      <strong>{metric==="inquiries"?(selectedWeek?.inquiries??trend.inquiries):(selectedWeek?selectedWeek.rate:trend.average)===null?"—":(selectedWeek?selectedWeek.rate:trend.average)+"%"}</strong>
      <span>{selectedWeek?short(selectedWeek.from)+" – "+short(selectedWeek.to):t("Across four weeks","चार हफ़्तों में")}</span>
      <span className="trend-goal"><Target size={15}/>{CONVERSION_GOAL}% {t("conversion goal","बिक्री दर का लक्ष्य")}</span>
    </div>
    {trend.inquiries>0?<><div className="crm-chart" role="img" aria-label={chart.map(v=>v.label+": "+v.inquiries+" "+t("inquiries","पूछताछ")+(v.rate===null?"":", "+v.rate+"%")).join(" · ")}><ResponsiveContainer width="100%" height="100%" minWidth={0}><ComposedChart data={chart} margin={{left:0,right:5,top:6,bottom:1}}><defs><linearGradient id={gradientId+"-bar"} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--crm-line)"/><stop offset="100%" stopColor="var(--crm-bar)"/></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--trend-line)" strokeDasharray="4 4"/><XAxis dataKey="label" tick={{fill:"var(--trend-text)",fontSize:11}} axisLine={false} tickLine={false}/><YAxis allowDecimals={false} width={36} domain={metric==="conversion"?[0,100]:[0,"auto"]} tickFormatter={v=>metric==="conversion"?v+"%":String(v)} tick={{fill:"var(--trend-text)",fontSize:11}} axisLine={false} tickLine={false}/><Tooltip contentStyle={{background:"var(--panel)",borderColor:"var(--line)",color:"var(--ink)"}} formatter={(v)=>metric==="conversion"?v+"%":v}/>
    {metric==="inquiries"?<Bar name={t("Inquiries","पूछताछ")} dataKey="inquiries" fill={"url(#"+gradientId+"-bar)"} radius={[7,7,0,0]} maxBarSize={55} isAnimationActive={!reduced}/>:<><ReferenceLine y={CONVERSION_GOAL} stroke="var(--crm-goal)" strokeDasharray="5 3"/>{trend.average!==null&&<ReferenceLine y={trend.average} stroke="var(--crm-avg)" strokeDasharray="2 3"/>}<Line name={t("Conversion","बिक्री दर")} type="linear" dataKey="rate" stroke="var(--crm-line)" strokeWidth={3} dot={{r:4}} isAnimationActive={!reduced}/></>}</ComposedChart></ResponsiveContainer></div>
    <ToggleGroup.Root className="trend-weeks" type="single" value={cohort} aria-label={t("Inspect a week","हफ़्ता चुनें")} onValueChange={setCohort}>{chart.map(w=><ToggleGroup.Item key={w.from} value={w.from}>{w.label}</ToggleGroup.Item>)}</ToggleGroup.Root>
    {metric==="conversion"&&<div className="crm-chart-key"><span className="crm-key-goal">{t("Goal","लक्ष्य")} {CONVERSION_GOAL}%</span><span className="crm-key-avg">{t("Average","औसत")} {trend.average}%</span></div>}</>:<p className="crm-empty">{t("Add a lead to start tracking the trend.","रुझान देखने के लिए लीड जोड़ें।")}</p>}
   </section>}
   {filter!=="payments"&&<Card className="crm-queue" title={filter==="hot"?t("Hot leads","ज़रूरी लीड"):t("Follow-ups","फ़ॉलो-अप")} caption={filter==="hot"?t("Open leads scored 70 or higher","70 या उससे अधिक स्कोर वाली खुली लीड"):day?short(day):t("WhatsApp drafts and pending tasks","WhatsApp ड्राफ़्ट और बाकी काम")} icon={<MessageCircle size={19}/>} side={<button className="text-button crm-view" onClick={()=>filter==="hot"?go("Pipeline","hot"):go("Contacts",filter==="today"?"today":"tasks")}>{t("View all","सभी देखें")}<ArrowUpRight size={14}/></button>}>
    {day&&<button className="text-button" onClick={()=>setDay("")}>{t("Clear date","तारीख़ हटाएँ")}</button>}
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="crm-list crm-timeline">{filter==="hot"?hot.slice(0,5).map(v=>{const c=contacts.get(v.data.contact);return <div className="crm-row" key={v.id}><span aria-hidden="true" className="crm-timeline-dot"/><div><button className="crm-name" onClick={()=>create({kind:"lead",row:v})}>{v.data.name}</button><small>{c?.name||t("No contact linked","संपर्क नहीं जुड़ा")} · {inr(v.data.amount)}</small></div><span className="crm-score">{v.data.score}/100</span><button className="icon-button" disabled={!c?.phone} aria-label={t("Reply to "+v.data.name,v.data.name+" को जवाब दें")} onClick={()=>showReply(c,v.data.name)}><MessageCircle size={17}/></button></div>}):
    queue.slice(0,4).map(v=>{const c=contacts.get(v.data.contact);return <div className="crm-row" key={v.id}><span aria-hidden="true" className="crm-timeline-dot"/><div><button className="crm-name" onClick={()=>create({kind:"task",row:v})}>{v.data.name}</button><small>{v.data.done?t("Completed","पूरा हुआ"):v.data.date===today?t("Due today","आज बाकी"):short(v.data.date)}{c&&" · "+c.name}</small></div><button className="icon-button" disabled={!c?.phone} aria-label={t("Reply to "+v.data.name,v.data.name+" को जवाब दें")} onClick={()=>showReply(c,v.data.name)}><MessageCircle size={17}/></button><button className="icon-button" disabled={!!saving||v.data.done} aria-label={t("Complete "+v.data.name,v.data.name+" पूरा करें")} onClick={()=>void finish(v)}><Check size={17}/></button></div>;})}
    {(filter==="hot"?hot.length===0:queue.length===0)&&<p className="crm-empty">{t("Nothing waiting here.","यहाँ कोई काम बाकी नहीं है।")}</p>}</div>
   </Card>}
   <section className="crm-quick crm-action-strip"><div><h2>{t("Quick add","झटपट जोड़ें")}</h2><p>{t("Create an item while it’s fresh","याद रहते ही जोड़ें")}</p></div><div><button onClick={()=>create({kind:"lead",quick:true})}><UserRoundPlus size={19}/>{t("New lead","नई लीड")}</button><button onClick={()=>create({kind:"task",quick:true,initial:day?{date:day}:undefined})}><CalendarDays size={19}/>{t("New reminder","नया रिमाइंडर")}</button></div></section>
  </motion.div>
  {reply&&<Modal title={t("WhatsApp draft","WhatsApp ड्राफ़्ट")} close={()=>setReply(null)}><ToggleGroup.Root className="crm-reply-langs" type="single" value={replyLang} aria-label={t("Reply language","जवाब की भाषा")} onValueChange={v=>{if(v){setCopyResult("");setReplyLang(v as Lang);}}}><ToggleGroup.Item value="hi">हिन्दी</ToggleGroup.Item><ToggleGroup.Item value="mix">Hinglish</ToggleGroup.Item><ToggleGroup.Item value="en">English</ToggleGroup.Item></ToggleGroup.Root><p className="crm-message" lang={replyLang==="hi"?"hi":"en"}>{replyText}</p>{copyResult&&<p role="status">{copyResult}</p>}<div className="form-actions">{demo?<button className="primary" onClick={async()=>{try{await navigator.clipboard.writeText(replyText);setCopyResult(t("Reply copied.","जवाब कॉपी हो गया।"));}catch{setCopyResult(t("Select the draft text to copy it manually.","ड्राफ़्ट का टेक्स्ट चुनकर कॉपी करें।"));}}}>{t("Copy sample reply","नमूना जवाब कॉपी करें")}</button>:<a className="primary" href={"https://wa.me/"+reply.phone.replace(/\D/g,"")+"?text="+encodeURIComponent(replyText)} target="_blank" rel="noreferrer">{t("Open WhatsApp","WhatsApp खोलें")}<ArrowUpRight size={15}/></a>}</div></Modal>}
 </div>;
}
