import {localDate,shiftDate,rowsOf,type Row} from "./domain";

export const CONVERSION_GOAL=30;
export const isHot=(lead:Row<"lead">)=>lead.data.score>=70&&lead.data.stage!=="Won"&&lead.data.stage!=="Lost";

export function leadTrend(leads:Row<"lead">[],today:string){
 const groups=Array.from({length:4},(_,i)=>({from:shiftDate(-27+i*7,today),to:shiftDate(-21+i*7,today),inquiries:0,won:0}));
 for(const lead of leads){
  if(!lead.createdAt)continue;
  const stamp=new Date(lead.createdAt);
  if(!Number.isFinite(+stamp))continue;
  const date=localDate(stamp);
  const group=groups.find(v=>date>=v.from&&date<=v.to);
  if(group){group.inquiries++;if(lead.data.stage==="Won")group.won++;}
 }
 const inquiries=groups.reduce((sum,v)=>sum+v.inquiries,0);
 const won=groups.reduce((sum,v)=>sum+v.won,0);
 const average=inquiries?Math.round(100*won/inquiries):null;
 return {inquiries,average,weeks:groups.map(v=>({...v,rate:v.inquiries?Math.round(100*v.won/v.inquiries):null}))};
}

export function collectionSummary(rows:Row[],today:string){
 const payments=rowsOf(rows,"payment").filter(v=>v.data.date<=today);
 const invoices=rowsOf(rows,"invoice").filter(v=>v.data.status==="Invoice"&&v.data.date<=today);
 const byInvoice=new Map<string,number>();
 for(const payment of payments)byInvoice.set(payment.data.invoice,(byInvoice.get(payment.data.invoice)??0)+payment.data.amount);
 return {payments,invoices,byInvoice};
}
