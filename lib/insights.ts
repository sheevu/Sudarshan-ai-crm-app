import {balance,metrics,rowsOf,shiftDate,stock,type Row} from "./domain";

export function insights(rows:Row[],today:string) {
 const now=metrics(rows,shiftDate(-29,today),today);
 const previous=metrics(rows,shiftDate(-59,today),shiftDate(-30,today));
 const before=metrics(rows,shiftDate(-89,today),shiftDate(-60,today));
 const months=[before,previous,now].filter(period=>period.sales.length);
 const cashOutlook=months.length>=2?Math.round(months.reduce((sum,v)=>sum+v.cash,0)/months.length):null;
 const revenueOutlook=months.length>=2?Math.round(months.reduce((sum,v)=>sum+v.revenue,0)/months.length):null;
 const weekly=metrics(rows,shiftDate(-6,today),today);
 const contacts=rowsOf(rows,"contact"),paid=rowsOf(rows,"payment");
 const risks=contacts.filter(c=>c.data.type==="Customer").flatMap(customer=>{
  const all=rowsOf(rows,"invoice").filter(v=>v.data.status==="Invoice"&&v.data.contact===customer.id&&v.data.date<=today);
  const overdue=now.overdue.filter(v=>v.data.contact===customer.id);
  const late=all.filter(i=>paid.some(p=>p.data.invoice===i.id&&p.data.date>i.data.due)).length;
  const repeated=all.filter(v=>v.data.date>=shiftDate(-89,today)).length>=3;
  const recent=all.some(v=>v.data.date>=shiftDate(-29,today));
  return overdue.length||late>=2||(repeated&&!recent)?[{name:customer.data.name,late,overdue:overdue.reduce((s,v)=>s+balance(rows,v),0),lapse:repeated&&!recent}]:[];
 }).sort((a,b)=>b.overdue-a.overdue);
 const demand=rowsOf(rows,"item").map(product=>{
  const units=now.sales.filter(v=>v.data.item===product.id).reduce((sum,v)=>sum+(v.data.count??0),0);
  const available=stock(rows,product);
  return {name:product.data.name,units,available,reorder:available<=product.data.reorder};
 }).sort((a,b)=>b.units-a.units);
 const baseline=new Map<string,number[]>();
 for(const item of [...before.expenses,...previous.expenses]){
  const category=item.data.category.trim().toLowerCase();
  baseline.set(category,[...(baseline.get(category)??[]),item.data.amount]);
 }
 const expenseAlerts=now.expenses.flatMap(v=>{
  const category=[...(baseline.get(v.data.category.trim().toLowerCase())??[])].sort((a,b)=>a-b);
  const median=category[Math.floor(category.length/2)];
  return category.length>=3&&v.data.amount>=median*2?[{name:v.data.name,amount:v.data.amount,median}]:[];
 });
 return {now,weekly,risks,demand,expenseAlerts,cashOutlook,revenueOutlook};
}
