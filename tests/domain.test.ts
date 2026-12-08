import test from "node:test";
import assert from "node:assert/strict";
import {balance,csv,gstTax,localDate,metrics,rowsOf,shiftDate,stock,type Row} from "../lib/domain";
import {sample} from "../lib/demo";
import {demoWrite} from "../lib/client";

test("IST date boundary",()=>{
 assert.equal(localDate(new Date("2026-12-08T19:00:00Z")),"2026-12-09");
});
test("GST, recorded cost and period balances use integer paise",()=>{
 const rows=sample();
 const i=rowsOf(rows,"invoice")[0];
 assert.equal(gstTax(i.data),105000);
 assert.equal(balance(rows,i),0);
 assert.equal(metrics(rows,shiftDate(-29),localDate()).revenue,24865000);
 const before=i.data.date;
 assert.equal(metrics(rows,before,before).outstanding,2205000);
 assert.equal(metrics([i],before,before).profit,i.data.amount-i.data.cost!);
});
test("payment retries are idempotent and overpayments are rejected",()=>{
 const rows=sample(),invoice=rowsOf(rows,"invoice").at(-1)!;
 const payment:Row<"payment">={id:crypto.randomUUID(),kind:"payment",data:{name:"Payment",amount:10000,method:"UPI",date:localDate(),invoice:invoice.id,reference:"CHECK-101"}};
 const next=demoWrite(rows,[payment]);
 assert.equal(balance(next,invoice),balance(rows,invoice)-10000);
 assert.equal(demoWrite(next,[payment]).length,next.length);
 assert.throws(()=>demoWrite(next,[{...payment,id:crypto.randomUUID(),data:{...payment.data,amount:balance(next,invoice)+1}}]),/outstanding/i);
});
test("a posted stock sale decrements stock but quotations do not",()=>{
 const rows=sample(),invoice=rowsOf(rows,"invoice")[0],item=rowsOf(rows,"item")[0];
 const sale:Row<"invoice">={...invoice,id:crypto.randomUUID(),data:{...invoice.data,item:item.id,count:2}};
 const next=demoWrite(rows,[sale]);
 assert.equal(stock(next,item),item.data.count-2);
 const quote:Row<"invoice">={...sale,id:crypto.randomUUID(),data:{...sale.data,status:"Quotation"}};
 assert.equal(stock(demoWrite(next,[quote]),item),item.data.count-2);
});
test("CSV escapes quotes and spreadsheet formulas",()=>{
 assert.equal(csv([["=3+2","x,\"y\"",-21]]),"\"'=3+2\",\"x,\"\"y\"\"\",\"-21\"");
});

test("lead conversion groups leads by inquiry date and leaves empty weeks blank",async()=>{
 const {leadTrend,isHot}=await import("../lib/crm-overview");
 const leads=rowsOf(sample(),"lead");
 const result=leadTrend(leads,localDate());
 assert.equal(result.inquiries,9);
 assert.equal(result.average,33);
 assert.equal(leads.filter(isHot).length,2);
 assert.equal(leadTrend([{...leads[0],createdAt:undefined}],localDate()).weeks[0].rate,null);
});
