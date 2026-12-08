"use client";
import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {Check,FileText,X} from "lucide-react";
import {inr,invoiceTotal,localDate,rowsOf,shiftDate,stages,validate,type Kind,type Row} from "@/lib/domain";
import type {Lang} from "./dashboard";
import type {Change} from "@/lib/client";

export type FormState={kind:Kind;row?:Row;initial?:Record<string,unknown>;draftOnly?:boolean;quick?:boolean;id?:string};
type Field={key:string;label:string;type?:string;options?:[string,string][];optional?:boolean;max?:number};
const choice=(...names:string[]):[string,string][]=>names.map(n=>[n,n]);
const txt=(key:string,label:string,optional=false):Field=>({key,label,optional});
const price=(key:string,label:string,optional=false):Field=>({key,label,type:"money",optional});
const date=(key:string,label:string):Field=>({key,label,type:"date"});
const select=(key:string,label:string,options:[string,string][],optional=false):Field=>({key,label,options,optional});
export const names:Record<Kind,string>={contact:"Contact",invoice:"Invoice or quotation",payment:"Payment",expense:"Expense",item:"Product",lead:"Opportunity",task:"Follow-up",rule:"Automation rule",purchase:"Purchase",credit:"Udhaar entry"};
function fields(kind:Kind,rows:Row[],draftOnly?:boolean) {
 const contacts=rowsOf(rows,"contact").map(v=>({id:v.id,...v.data}));
 const people=(type?:string):[string,string][]=>contacts.filter(c=>!type||c.type===type).map(c=>[c.id,c.name]);
 const customer=select("contact","Customer",people("Customer"));
 const inv=rowsOf(rows,"invoice").filter(v=>v.data.status==="Invoice").map(v=>[v.id,v.data.name] as [string,string]);
 const item=rowsOf(rows,"item").map(v=>[v.id,v.data.name] as [string,string]);
 const all:Record<Kind,Field[]>={
  contact:[txt("name","Name"),select("type","Contact type",choice("Customer","Vendor")),txt("phone","Phone with country code",true),{key:"email",label:"Email",type:"email",optional:true},txt("gstin","GSTIN",true),txt("segment","Segment",true)],
  invoice:[txt("name","Description"),customer,price("amount","Taxable amount (₹)"),select("status","Document type",choice(...(draftOnly?["Invoice"]:["Invoice","Quotation"]))),date("date","Issue date"),date("due","Due date"),{key:"gst",label:"GST rate (%)",type:"number",max:40},select("supply","Place of supply",choice("Intrastate","Interstate")),txt("hsn","HSN / SAC",true),select("item","Inventory product",item,true),{key:"count",label:"Quantity",type:"number"},txt("unit","Unit or UQC",true),txt("place","Place of supply (state and code)",true),txt("buyerAddress","Billing and delivery address",true),{key:"reverseCharge",label:"Reverse charge applies",type:"checkbox"},price("cost","Cost of goods (₹)",true)],
  payment:[select("invoice","Invoice",inv),price("amount","Payment (₹)"),date("date","Payment date"),select("method","Method",choice("UPI","Cash","Bank","Card")),txt("reference","Bank/payment reference",true)],
  expense:[txt("name","Expense description"),price("amount","Expense (₹)"),date("date","Date"),txt("category","Category")],
  purchase:[txt("name","Purchase description"),select("contact","Vendor",people("Vendor")),select("item","Product",item),{key:"count",label:"Quantity received",type:"number"},price("amount","Purchase total (₹)"),date("date","Date")],
  credit:[txt("name","Ledger description"),customer,price("amount","Amount (₹)"),date("date","Entry date"),date("due","Due date"),select("direction","Entry type",choice("Given","Received"))],
  item:[txt("name","Product name"),price("amount","Selling price (₹)"),price("cost","Cost per unit (₹)"),{key:"count",label:"Opening stock / adjustment",type:"number"},{key:"reorder",label:"Reorder at",type:"number"},txt("barcode","Barcode",true),{key:"image",label:"Product image URL (HTTPS)",type:"url",optional:true},{key:"published",label:"Show in Digital Dukaan",type:"checkbox"}],
  lead:[txt("name","Opportunity name"),select("contact","Customer",people("Customer"),true),price("amount","Opportunity value (₹)"),select("stage","Stage",choice(...stages)),{key:"score",label:"Lead score (0–100)",type:"number",max:100},txt("owner","Assigned to",true)],
  task:[txt("name","Follow-up"),select("contact","Contact",people(),true),date("date","Due date"),select("priority","Priority",choice("Normal","High")),{key:"done",label:"Complete",type:"checkbox"}],
  rule:[txt("name","Rule name"),select("trigger","When",choice("Invoice overdue")),price("minimum","Minimum overdue balance (₹)"),select("channel","Draft reminder via",choice("WhatsApp","Gmail")),{key:"enabled",label:"Enable rule",type:"checkbox"}],
 };
 return all[kind];
}
function defaults(form:FormState,rows:Row[]) {
 const data=form.row?.data??form.initial??{};
 const initial:Record<string,string|boolean>={};
 for(const f of fields(form.kind,rows,form.draftOnly)){
  const value=data[f.key as keyof typeof data];
  initial[f.key]=f.type==="checkbox"?Boolean(value??(f.key==="enabled")):value!=null?(f.type==="money"?String(Number(value)/100):String(value)):
   f.type==="date"?(f.key==="due"?shiftDate(7):localDate()):f.key==="name"&&form.kind==="payment"?"Payment received":f.type==="number"||f.key==="minimum"||f.key==="cost"&&form.kind==="item"?"0":f.optional?"":f.options?.[0]?.[0]??"";
 }
 return initial;
}

export function Modal({title,close,children,wide=false}:{title:string;close:()=>void;children:ReactNode;wide?:boolean}){
 const ref=useRef<HTMLDialogElement>(null),label=useId();
 useEffect(()=>{const el=ref.current;el?.showModal();return()=>el?.close();},[]);
 return <dialog className={"modal "+(wide?"wide":"")} ref={ref} aria-labelledby={label} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===ref.current) close();}}>
  <div className="modal-inner"><header><h2 id={label}>{title}</h2><button className="icon-button" onClick={close} aria-label="Close"><X size={20}/></button></header>{children}</div></dialog>;
}

export function Editor({form,rows,lang="en",draftKey,save,close}:{form:FormState;rows:Row[];lang?:Lang;draftKey:string;save:(changes:Change[])=>Promise<void>;close:()=>void}){
 const hindi:Record<string,string>={ "Opportunity name":"लीड का नाम",Customer:"ग्राहक","Opportunity value (₹)":"लीड का मूल्य (₹)",Stage:"चरण","Lead score (0–100)":"लीड स्कोर (0–100)","Assigned to":"ज़िम्मेदार व्यक्ति","Follow-up":"फ़ॉलो-अप",Contact:"संपर्क","Due date":"तारीख़",Priority:"प्राथमिकता",Complete:"पूरा",Normal:"सामान्य",High:"ज़रूरी",New:"नई",Qualified:"योग्य",Proposal:"प्रस्ताव",Won:"सफल",Lost:"बंद",Description:"विवरण","Taxable amount (₹)":"कर योग्य राशि (₹)","Document type":"दस्तावेज़ का प्रकार","Issue date":"जारी करने की तारीख़","GST rate (%)":"GST दर (%)","Place of supply":"आपूर्ति का स्थान",Quantity:"मात्रा",Invoice:"बिल",Quotation:"कोटेशन","Payment (₹)":"भुगतान (₹)","Payment date":"भुगतान की तारीख़",Method:"तरीका",Cash:"नकद",Bank:"बैंक",Card:"कार्ड","Bank/payment reference":"भुगतान संदर्भ","Review before saving":"सेव करने से पहले जाँचें","Review details":"विवरण जाँचें","Confirm and save":"पुष्टि करें और सेव करें",Cancel:"रद्द करें",Back:"वापस","Saving…":"सेव हो रहा है…",None:"कोई नहीं","Add a related record first":"पहले संबंधित रिकॉर्ड जोड़ें","New lead":"नई लीड","New reminder":"नया रिमाइंडर","Edit opportunity":"लीड बदलें","Edit follow-up":"फ़ॉलो-अप बदलें","New invoice or quotation":"नया बिल या कोटेशन","New payment":"नया भुगतान"};
 const label=(key:string)=>lang==="hi"?hindi[key]??key:key;
 const definitions=fields(form.kind,rows,form.draftOnly);
 const visible=form.quick?definitions.filter(f=>["name","contact","amount","date"].includes(f.key)):definitions;
 const storage="vyapai:draft:"+draftKey+":"+form.kind;
 const canRecover=!form.row&&!form.initial;
 const [draft,setDraft]=useState<{id:string;values:Record<string,string|boolean>}>(()=>({id:form.row?.id??form.id??crypto.randomUUID(),values:defaults(form,rows)}));
 const [ready,setReady]=useState(false);
 const [restored,setRestored]=useState(false);
 const [error,setError]=useState("");
 const [pending,setPending]=useState(false);
 const [review,setReview]=useState<Change|null>(null);
 useEffect(()=>{
  if(canRecover) try {
   const value=JSON.parse(localStorage.getItem(storage)??"null");
   if(value&&value.id&&value.values){setDraft(v=>({id:value.id,values:{...v.values,...value.values}}));setRestored(true);}
  }catch{/* storage unavailable */}
  setReady(true);
 },[storage,canRecover]);
 useEffect(()=>{if(ready&&canRecover)try{localStorage.setItem(storage,JSON.stringify(draft));}catch{/* storage unavailable */}},[ready,canRecover,storage,draft]);
 const submit=()=> {
  setError("");
  try {
   const data:Record<string,unknown>={...form.initial};
   for(const f of definitions) {
    const value=draft.values[f.key];
    data[f.key]=f.type==="money"?value===""&&f.optional?null:Math.round(Number(value)*100):f.type==="number"?Number(value):value;
   }
   if(form.kind==="invoice"&&data.item&&data.cost===null){
    const product=rowsOf(rows,"item").find(v=>v.id===data.item);
    if(product&&typeof data.count==="number"&&data.count>0)data.cost=product.data.cost*data.count;
   }
   if(form.kind==="payment") data.name="Payment received";
   const row=validate({kind:form.kind,id:draft.id,data,update:!!form.row});
   setReview(row);
  }catch(e){setError(e instanceof Error&&"issues" in e?(e.issues as {path:string[];message:string}[]).map(v=>v.path.join(" ")+" "+v.message).join(" · "):"Check the form values.");}
 };
 const contactId=review&&"contact" in review.data?review.data.contact:null;
 const confirm=async()=> {
  if(!review)return;
  setPending(true);setError("");
  try{await save([review]);if(canRecover)try{localStorage.removeItem(storage);}catch{/* storage unavailable */}close();}
  catch(e){setError((e as Error).message);}
  finally{setPending(false);}
 };
 return <Modal title={label(form.quick?(form.kind==="lead"?"New lead":"New reminder"):(form.row?"Edit ":"New ")+names[form.kind].toLowerCase())} close={()=>{if(!pending)close();}}>
  {restored&&!review&&<p className="notice">An unsaved draft was recovered. <button type="button" className="text-button" onClick={()=>{setDraft({id:crypto.randomUUID(),values:defaults(form,rows)});setRestored(false);}}>Start fresh</button></p>}
  {error&&<p className="error" role="alert">{error}</p>}
  {review?<div className="review"><span className="tile-icon mint"><FileText size={19}/></span><h3>{label("Review before saving")}</h3><p>{review.data.name}</p>
   {"amount" in review.data&&<strong>{inr(review.kind==="invoice"?invoiceTotal(review.data):review.data.amount)}</strong>}
   {"date" in review.data&&<p>{review.data.date}{review.kind==="invoice"?" · "+review.data.status+" · GST "+review.data.gst+"%":""}</p>}
   {contactId&&<p>{rowsOf(rows,"contact").find(v=>v.id===contactId)?.data.name}</p>}
   <div className="form-actions"><button className="secondary" onClick={()=>setReview(null)} disabled={pending}>{label("Back")}</button><button className="primary" disabled={pending} onClick={confirm}><Check size={16}/>{label(pending?"Saving…":"Confirm and save")}</button></div>
  </div>:<form onSubmit={e=>{e.preventDefault();submit();}}><div className="form-grid">
   {visible.map(f=><label className={f.type==="checkbox"?"check-field":""} key={f.key}>{label(f.label)}{f.options?<select required={!f.optional} value={String(draft.values[f.key]??"")} onChange={e=>setDraft(v=>({...v,values:{...v.values,[f.key]:e.target.value}}))}>{(f.optional||!f.options.length)&&<option value="">{label(f.optional?"None":"Add a related record first")}</option>}{f.options.map(([v,text])=><option key={v} value={v}>{v===text?label(text):text}</option>)}</select>:<input required={!f.optional&&f.type!=="checkbox"} type={f.type==="money"?"number":f.type??"text"} value={f.type==="checkbox"?undefined:String(draft.values[f.key]??"")} checked={f.type==="checkbox"?Boolean(draft.values[f.key]):undefined} min={f.type==="money"||f.type==="number"?0:undefined} max={f.max} step={f.type==="money"?".01":f.type==="number"?"1":undefined} maxLength={180} onChange={e=>setDraft(v=>({...v,values:{...v.values,[f.key]:f.type==="checkbox"?e.target.checked:e.target.value}}))}/>}</label>)}
  </div><div className="form-actions"><button type="button" className="secondary" onClick={close}>{label("Cancel")}</button><button className="primary" type="submit">{label("Review details")}</button></div></form>}
 </Modal>;
}
