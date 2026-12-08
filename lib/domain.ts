import { z } from "zod";

export const kinds = ["contact", "invoice", "payment", "expense", "item", "lead", "task", "rule", "purchase", "credit"] as const;
const date = z.iso.date();
const label = z.string().trim().min(1).max(180);
const note = z.string().trim().max(300);
const money = z.number().int().positive().max(100000000000);
const quantity = z.number().int().min(0).max(1000000);
const id = z.string().uuid();
export const stages = ["New", "Qualified", "Proposal", "Won", "Lost"] as const;
export const schemas = {
  contact: z.object({ name: label, type: z.enum(["Customer", "Vendor"]), phone: z.string().regex(/^\+?[0-9]{7,15}$|^$/), email: z.union([z.email(), z.literal("")]), gstin: z.string().regex(/^[0-9]{2}[A-Z0-9]{13}$|^$/), segment: note }),
  invoice: z.object({ name: label, contact: id, date, due: date, amount: money, status: z.enum(["Invoice", "Quotation"]), gst: z.number().int().min(0).max(40), supply: z.enum(["Intrastate", "Interstate"]), hsn: z.string().regex(/^[0-9]{4,8}$|^$/), cost: z.number().int().min(0).max(100000000000).nullable(), item: z.union([id,z.literal("")]).optional(), count: quantity.optional(), place: note.optional(), buyerAddress: note.optional(), unit: note.optional(), reverseCharge: z.boolean().optional() }).refine(v => v.due >= v.date, {message:"Due date must follow the issue date."}),
  payment: z.object({ name: label, invoice: id, amount: money, date, method: z.enum(["UPI","Cash","Bank","Card"]), reference: note }),
  expense: z.object({ name: label, amount: money, date, category: label, fingerprint: z.string().length(64).optional() }),
  purchase: z.object({ name: label, contact: id, item: id, count: quantity.min(1), amount: money, date }),
  credit: z.object({ name: label, contact: id, amount: money, date, due: date, direction: z.enum(["Given","Received"]) }),
  item: z.object({ name: label, amount: money, cost: z.number().int().min(0).max(100000000000), count: quantity, reorder: quantity, barcode: note, image: z.union([z.url({protocol: /^https$/}), z.literal("")]), published: z.boolean() }),
  lead: z.object({ name: label, contact: z.union([id,z.literal("")]), amount: money, stage: z.enum(stages), score: z.number().int().min(0).max(100), owner: note }),
  task: z.object({ name: label, contact: z.union([id,z.literal("")]), date, done: z.boolean(), priority: z.enum(["High","Normal"]) }),
  rule: z.object({ name: label, trigger: z.literal("Invoice overdue"), minimum: z.number().int().min(0).max(100000000000), channel: z.enum(["WhatsApp","Gmail"]), enabled: z.boolean() }),
};
export type Kind = typeof kinds[number];
export type Data<K extends Kind> = z.infer<typeof schemas[K]>;
export type Row<K extends Kind = Kind> = K extends Kind ? { id:string; kind:K; serial?:string|null; createdAt?:string; data: Data<K> } : never;
export const rowsOf = <K extends Kind>(rows:Row[], kind:K) => rows.filter(row => row.kind===kind) as Row<K>[];
export const mutation = z.object({id,kind:z.enum(kinds),data:z.unknown(),update:z.boolean().default(false)});
export function validate(input:unknown): Row & {update:boolean} {
  const m=mutation.parse(input);
  return {...m,data:schemas[m.kind].parse(m.data)} as Row & {update:boolean};
}
const rupees=new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0});
const exactRupees=new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2});
export const inr=(paise:number) => (paise%100?exactRupees:rupees).format(paise/100);
export const localDate=(date=new Date()) => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
export const shiftDate=(days:number,date=localDate())=>localDate(new Date(Date.parse(date+"T06:00:00Z")+days*86400000));
export const gstTax=(v:Data<"invoice">) => v.supply==="Intrastate" ? 2*Math.round(v.amount*v.gst/200): Math.round(v.amount*v.gst/100);
export const invoiceTotal=(v:Data<"invoice">) => v.amount+(v.reverseCharge?0:gstTax(v));
export function balance(rows:Row[], invoice:Row<"invoice">) {
  return invoiceTotal(invoice.data)-rowsOf(rows,"payment").filter(p=>p.data.invoice===invoice.id).reduce((s,p)=>s+p.data.amount,0);
}
export function stock(rows:Row[],item:Row<"item">) {
  const received=rowsOf(rows,"purchase").filter(v=>v.data.item===item.id).reduce((s,v)=>s+v.data.count,0);
  const sold=rowsOf(rows,"invoice").filter(v=>v.data.item===item.id&&v.data.status==="Invoice").reduce((s,v)=>s+(v.data.count??0),0);
  return item.data.count+received-sold;
}
export function metrics(rows:Row[],start:string,end:string) {
  const within=(d:string)=>d>=start&&d<=end;
  const invoices=rowsOf(rows,"invoice").filter(v=>v.data.status==="Invoice");
  const sales=invoices.filter(v=>within(v.data.date));
  const payments=rowsOf(rows,"payment").filter(v=>within(v.data.date));
  const expenses=rowsOf(rows,"expense").filter(v=>within(v.data.date));
  const purchases=rowsOf(rows,"purchase").filter(v=>within(v.data.date));
  const sum=<T extends {data:{amount:number}}>(list:T[])=>list.reduce((s,v)=>s+v.data.amount,0);
  const issued=invoices.filter(v=>v.data.date<=end);
  const paymentsToDate=new Map<string,number>();
  for(const p of rowsOf(rows,"payment").filter(v=>v.data.date<=end)) paymentsToDate.set(p.data.invoice,(paymentsToDate.get(p.data.invoice)??0)+p.data.amount);
  const open=issued.filter(v=>invoiceTotal(v.data)>(paymentsToDate.get(v.id)??0));
  const outstanding=open.reduce((s,v)=>s+invoiceTotal(v.data)-(paymentsToDate.get(v.id)??0),0);
  const expense=sum(expenses);
  const collections=sum(payments);
  const revenue=sum(sales);
  const followups=rowsOf(rows,"task").filter(t=>!t.data.done&&t.data.date<=end);
  const overdue=open.filter(v=>v.data.due<end);
  const billed=issued.reduce((s,v)=>s+invoiceTotal(v.data),0);
  const paidScore=billed?Math.round(50*(billed-outstanding)/billed):0;
  const timingScore=billed?Math.round(30*(1-overdue.length/Math.max(1,issued.length))):0;
  const taskScore=rowsOf(rows,"task").length?Math.round(20*(1-followups.length/rowsOf(rows,"task").length)):0;
  const credits=rowsOf(rows,"credit").filter(v=>within(v.data.date));
  const paidBack=sum(credits.filter(v=>v.data.direction==="Received"));
  return {sales,payments,expenses,purchases,revenue,expense,collections,outstanding,open,overdue,followups,paidScore,timingScore,taskScore,
    health:paidScore+timingScore+taskScore,cash:collections+paidBack-expense-sum(purchases),
    profit:sales.length&&sales.every(v=>v.data.cost!==null)?revenue-expense-sales.reduce((s,v)=>s+(v.data.cost??0),0):null};
}
export function customerMatches(rows:Row[],name:string) {
  const clean=name.normalize("NFKC").toLocaleLowerCase().replace(/\bji\b|जी/g,"").trim();
  return clean ? rowsOf(rows,"contact").filter(v=>v.data.type==="Customer"&&v.data.name.toLocaleLowerCase().includes(clean)) : [];
}
export function csv(cells:(string|number)[][]) {
  return cells.map(row=>row.map(v=>{
    const value=typeof v==="string"&&/^\s*[=+@\-\t\r\n]/.test(v)?"'"+v:String(v);
    return '"'+value.replaceAll('"','""')+'"';
  }).join(",")).join("\r\n");
}
