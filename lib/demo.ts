import {type Kind,type Data,type Row, shiftDate} from "./domain";
const uid=(i:number)=>"10000000-0000-4000-8000-"+String(i).padStart(12,"0");
export function sample():Row[] {
  const row=<K extends Kind>(i:number,kind:K,data:Data<K>)=>({id:uid(i),kind,data}) as Row<K>;
  const contacts=[["Gupta General Store","919876500001","Retail"],["Sharma Traders","919876500002","Wholesale"],["Verma Enterprises","919876500003","Retail"],["Agarwal & Co.","919876500004","Wholesale"],["Lucknow Fresh Mart","919876500005","Retail"],["Awadh Distributors","919876500006","Supplier"]].map(([name,phone,segment],i)=>row(i+1,"contact",{name,phone,segment,type:i===5?"Vendor":"Customer",email:"",gstin:""}));
  const amounts=[21000,27500,18000,43000,25500,38750,34900,40000];
  const invoices=amounts.map((a,i)=>row(100+i,"invoice",{name:["Monthly grocery supply","Wholesale order","Store essentials","Festival assortment","Retail supplies","Kirana replenishment","Bulk staples","Retail distribution"][i],contact:uid(i%5+1),date:shiftDate(-27+i*3),due:shiftDate(-22+i*4),amount:a*100,status:"Invoice",gst:5,supply:"Intrastate",hsn:"",cost:Math.round(a*72)}));
  const payments=[22050,28875,18900,45150,20775,30000,22000,10700].map((a,i)=>row(200+i,"payment",{name:"Payment received",invoice:uid(100+i),amount:a*100,date:shiftDate(-26+i*3),method:i%2?"UPI":"Bank",reference:"DEMO-"+(i+1)}));
  const expenses=[["Shop rent",22000,25],["Delivery charges",8500,22],["Staff wages",26000,16],["Electricity",6500,12],["Packaging",5400,7],["Fuel and transport",7300,3]].map(([name,a,d],i)=>row(300+i,"expense",{name:String(name),amount:Number(a)*100,date:shiftDate(-Number(d)),category:i<2?"Operations":"Overheads"}));
  const historicLeads=([[501,"Festival bulk order",2,4500000,"Proposal",82,-5],[502,"New store supply",3,2500000,"Qualified",76,-8],[503,"Monthly essentials",5,1800000,"New",42,-2],[504,"Shop opening order",4,950000,"Won",85,-16],[505,"Festive product inquiry",1,1500000,"Lost",61,-17],[506,"Grocery sample request",2,2000000,"Won",88,-24],[507,"Local delivery enquiry",5,800000,"Qualified",55,-25],[508,"Repeat supply inquiry",1,1250000,"Won",90,-6],[509,"Packaging enquiry",4,685000,"New",38,-12]] as const).map(([id,name,contact,amount,stage,score,offset])=>({...row(id,"lead",{name,contact:uid(contact),amount,stage,score,owner:""}),createdAt:shiftDate(offset)+"T06:00:00Z"}));
  return [...contacts,...invoices,...payments,...expenses,
    row(401,"task",{name:"Collect from Gupta General Store",contact:uid(1),date:shiftDate(0),done:false,priority:"High"}),
    row(402,"task",{name:"Call Sharma Traders",contact:uid(2),date:shiftDate(0),done:false,priority:"Normal"}),
    row(403,"task",{name:"Follow up with Verma Enterprises",contact:uid(3),date:shiftDate(0),done:false,priority:"Normal"}),
    row(404,"task",{name:"Send stock availability",contact:uid(4),date:shiftDate(1),done:false,priority:"Normal"}),
    row(405,"task",{name:"Confirm order with Awadh Distributors",contact:uid(6),date:shiftDate(-1),done:true,priority:"Normal"}),
    ...historicLeads,
    row(406,"task",{name:"Share the December quotation",contact:uid(4),date:shiftDate(-2),done:true,priority:"Normal"}),
    row(407,"task",{name:"Confirm monthly delivery",contact:uid(5),date:shiftDate(3),done:false,priority:"Normal"}),
    row(601,"item",{name:"Premium Basmati Rice · 5 kg",amount:68000,cost:54000,count:35,reorder:10,barcode:"890000000001",image:"",published:true}),
    row(602,"item",{name:"Mustard Oil · 1 L",amount:15900,cost:13000,count:5,reorder:12,barcode:"890000000002",image:"",published:true}),
    row(603,"item",{name:"Toor Dal · 1 kg",amount:16800,cost:14000,count:20,reorder:6,barcode:"890000000003",image:"",published:true}),
  ];
}
