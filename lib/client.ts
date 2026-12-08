import {createClient} from "@supabase/supabase-js";
import {balance,invoiceTotal,rowsOf,stock,validate,type Row} from "./domain";
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const authClient=url&&key?createClient(url,key):null;
export type Workspace={id:string;name:string;address:string;slug:string;upi:string;whatsapp:string;gstin:string;catalogue:boolean;role:string};
export type Change=Row&{update?:boolean};
export function demoWrite(source:Row[], changes:Change[]) {
 const rows=[...source];
 for(const value of changes) {
  const {update,...row}=validate(value);
  const existing=rows.findIndex(v=>v.id===row.id);
  if(existing>=0&&rows[existing].kind===row.kind&&JSON.stringify(rows[existing].data)===JSON.stringify(row.data)) continue;
  if(existing>=0&&(!update||["credit","expense","purchase","payment"].includes(row.kind)||(rows[existing].kind==="invoice"&&rows[existing].data.status==="Invoice"))) throw Error("This record has already been posted.");
  if(update&&existing===-1) throw Error("Record unavailable.");
  if(row.kind==="invoice"&&row.data.item){
   const item=rowsOf(rows,"item").find(v=>v.id===row.data.item);
   if(!item||!row.data.count||(row.data.status==="Invoice"&&row.data.count>stock(rows,item)))throw Error("Check the selected product and available quantity.");
  }
  if(row.kind==="payment") {
   const inv=rowsOf(rows,"invoice").find(v=>v.id===row.data.invoice);
   if(!inv||inv.data.status!=="Invoice"||row.data.date<inv.data.date||row.data.amount>balance(rows,inv)||row.data.amount>invoiceTotal(inv.data)) throw Error("Check the payment date and outstanding balance.");
   if(row.data.reference&&rowsOf(rows,"payment").some(v=>v.data.reference.toLowerCase()===row.data.reference.toLowerCase())) throw Error("Duplicate payment reference.");
  }
  if(row.kind==="expense"&&row.data.fingerprint&&rowsOf(rows,"expense").some(v=>v.data.fingerprint===row.data.fingerprint)) throw Error("This receipt entry already exists.");
  if(row.kind==="item"&&row.data.barcode&&rowsOf(rows,"item").some(v=>v.id!==row.id&&v.data.barcode===row.data.barcode)) throw Error("Duplicate barcode.");
  const saved={...row,createdAt:existing>=0?rows[existing].createdAt:new Date().toISOString()};
  if(existing>=0) rows[existing]=saved; else rows.push(saved);
 }
 return rows;
}
export async function api(path:string,workspace:Workspace,options:RequestInit={}) {
 const token=(await authClient?.auth.getSession())?.data.session?.access_token;
 if(!token) throw Error("Your session expired. Sign in again.");
 const headers=new Headers(options.headers);
 headers.set("authorization","Bearer "+token);
 headers.set("x-workspace",workspace.id);
 if(typeof options.body==="string") headers.set("content-type","application/json");
 const response=await fetch(path,{...options,headers,cache:"no-store"});
 const body=await response.json();
 if(!response.ok) throw Error(body.error??"The request could not be completed.");
 return body;
}
export function download(blob:Blob,name:string) {
 const href=URL.createObjectURL(blob);
 const link=document.createElement("a");
 link.href=href; link.download=name; link.click(); setTimeout(()=>URL.revokeObjectURL(href),1000);
}
