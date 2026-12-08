"use client";
import {useState,type FormEvent} from "react";
import type {Session} from "@supabase/supabase-js";
import {Save} from "lucide-react";
import {api,authClient,type Change,type Workspace} from "@/lib/client";
import {type Data,type Row} from "@/lib/domain";
import type {Lang} from "./dashboard";
import {ScreenHead} from "./records";

type Props={workspace:Workspace;rows:Row[];session:Session|null;reload:()=>void;notify:(message:string)=>void;save:(changes:Change[])=>Promise<void>;lang:Lang;setLang:(lang:Lang)=>void;theme:string;toggleTheme:()=>void};
export default function Settings({workspace,session,reload,notify,save,lang,setLang,theme,toggleTheme}:Props){
 const live=workspace.id!=="demo",owner=workspace.role==="Owner";
 const [values,setValues]=useState(workspace),[member,setMember]=useState(""),[role,setRole]=useState("Staff"),[busy,setBusy]=useState(false);
 const [imports,setImports]=useState<Change[]>([]),[sheetResult,setSheetResult]=useState(""),[audit,setAudit]=useState<{id:number;event:string;at:string}[]>([]),[auditRead,setAuditRead]=useState(false);
 const field=(key:"name"|"gstin"|"upi"|"whatsapp"|"address",label:string,placeholder="")=><label>{label}<input disabled={!live||!owner||busy} value={String(values[key])} placeholder={placeholder} onChange={e=>setValues(v=>({...v,[key]:key==="gstin"?e.target.value.toUpperCase():e.target.value}))}/></label>;
 const perform=async(action:()=>Promise<void>)=>{setBusy(true);try{await action();}catch(e){notify((e as Error).message);}finally{setBusy(false);}};
 const submit=(e:FormEvent)=>{e.preventDefault();void perform(async()=>{
  const out=await authClient?.rpc("update_workspace",{t:workspace.id,name_value:values.name,upi_value:values.upi,phone_value:values.whatsapp,gst_value:values.gstin,address_value:values.address,publish:values.catalogue});
  if(out?.error)throw Error(out.error.message);notify("Workspace saved.");reload();
 });};
 const sheet=(action:string)=>void perform(async()=>{
  setSheetResult("");setImports([]);
  const response=await api("/api/sheets",workspace,{method:"POST",body:JSON.stringify({action})});
  if(action==="sync-report"){setSheetResult("Updated the Vyapai Report tab.");return;}
  setImports((response.contacts as Data<"contact">[]).map(data=>({id:crypto.randomUUID(),kind:"contact",data})));
  setSheetResult(response.contacts.length+" ready to import · "+response.skipped+" duplicate or invalid rows");
 });
 return <><ScreenHead title="Settings" subtitle="Manage your business details, account and integrations."/><div className="settings-grid">
 <section className="panel report-section"><h2>Workspace profile</h2><p>{live?"Business details used on invoices and the catalogue.":"Sample workspace details."}</p><form onSubmit={submit}><div className="form-grid">{field("name","Business name")}{field("gstin","GSTIN")}{field("address","Registered business address")}{field("upi","UPI ID","yourbusiness@upi")}{field("whatsapp","WhatsApp (country code + number)","919876543210")}<label className="check-field">Publish Digital Dukaan<input disabled={!live||!owner||busy} type="checkbox" checked={values.catalogue} onChange={e=>setValues(v=>({...v,catalogue:e.target.checked}))}/></label></div>{live&&owner&&<button className="primary"><Save size={16}/> Save workspace</button>}</form></section>
 <section className="panel report-section"><h2>Language and appearance</h2><label>Language <select value={lang} onChange={e=>setLang(e.target.value as Lang)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="mix">Hinglish</option></select></label><button className="secondary settings-button" onClick={toggleTheme}>{theme==="light"?"Switch to dark theme":"Switch to light theme"}</button></section>
 {owner&&<section className="panel report-section"><h2>Staff and audit activity</h2><p>{live?"Add a staff member once they confirm their Vyapai email.":"Owner, Manager and Staff permissions are configured in signed-in workspaces."}</p>{session&&<><form onSubmit={e=>{e.preventDefault();void perform(async()=>{const out=await authClient?.rpc("add_staff",{t:workspace.id,member_email:member,member_role:role});if(out?.error)throw Error(out.error.message);setMember("");notify("Membership saved.");});}}><div className="form-grid"><label>Member email<input required type="email" value={member} onChange={e=>setMember(e.target.value)}/></label><label>Role<select value={role} onChange={e=>setRole(e.target.value)}><option>Staff</option><option>Manager</option></select></label></div><button className="primary" disabled={busy}>Add member</button></form><button className="secondary settings-button" disabled={busy} onClick={()=>void perform(async()=>{const data=await authClient?.from("audit").select("id,event,at").eq("tenant",workspace.id).order("id",{ascending:false}).limit(20);if(data?.error)throw Error(data.error.message);setAudit(data?.data??[]);setAuditRead(true);})}>Load recent audit events</button>{auditRead&&<ul>{audit.map(v=><li key={v.id}>{v.event} · {new Date(v.at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</li>)}{!audit.length&&<li>No events found.</li>}</ul>}</>}</section>}
 {owner&&<section className="panel report-section"><h2>Google Sheets</h2><p>{live?"Preview contacts from the linked workbook or refresh its 30-day report.":"A live workspace can link a dedicated workbook for contact import and report sync."}</p>{live&&<><div className="row-actions"><button className="secondary" disabled={busy} onClick={()=>sheet("preview-contacts")}>Preview contacts</button><button className="secondary" disabled={busy} onClick={()=>{if(window.confirm("Replace cells A1:B7 in the linked Vyapai Report tab?"))sheet("sync-report");}}>Sync report</button></div>{sheetResult&&<p role="status">{sheetResult}</p>}{!!imports.length&&<><ul>{imports.map(v=><li key={v.id}>{v.data.name}</li>)}</ul><button className="primary" disabled={busy} onClick={()=>void perform(async()=>{await save(imports);setImports([]);setSheetResult("Contact import complete.");})}>Confirm import</button></>}</>}</section>}
 </div></>;
}
