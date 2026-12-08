import {createSign} from "node:crypto";
import {access,fail,Problem,readRecords} from "@/lib/server";
import {localDate,metrics,rowsOf,schemas,shiftDate} from "@/lib/domain";
export async function POST(req:Request){
 try{
  const {db,tenant,role}=await access(req,true);
  if(role!=="Owner")throw new Problem("Owner access required.",403);
  const id=process.env.SHEETS_SPREADSHEET_ID, account=process.env.SHEETS_CLIENT_EMAIL, key=process.env.SHEETS_PRIVATE_KEY;
  if(tenant!==process.env.SHEETS_WORKSPACE_ID||!id||!account||!key)throw new Problem("Google Sheets is awaiting setup for this workspace.",503);
  const action=(await req.json()).action;
  if(!["preview-contacts","sync-report"].includes(action))throw new Problem("Unknown Sheets operation.");
  const now=Math.floor(Date.now()/1000);
  const encoded=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString("base64url");
  const claims=encoded({alg:"RS256",typ:"JWT"})+"."+encoded({iss:account,scope:"https://www.googleapis.com/auth/spreadsheets",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3300});
  const signature=createSign("RSA-SHA256").update(claims).sign(key.replaceAll("\\n","\n")).toString("base64url");
  const tokenOut=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:claims+"."+signature}),signal:AbortSignal.timeout(12000)});
  if(!tokenOut.ok)throw new Problem("Google service account authentication failed.",502);
  const token=(await tokenOut.json()).access_token;
  const headers={authorization:"Bearer "+token,"content-type":"application/json"};
  const base="https://sheets.googleapis.com/v4/spreadsheets/"+encodeURIComponent(id)+"/values/";
  if(action==="preview-contacts"){
   const data=await fetch(base+encodeURIComponent("Contacts!A2:F26")+"?valueRenderOption=FORMATTED_VALUE",{headers,signal:AbortSignal.timeout(12000)});
   if(!data.ok)throw new Problem("Unable to read the Contacts tab.",502);
   const source=((await data.json()).values??[]) as unknown[][];
   const contacts=source.filter(v=>v.some(Boolean)).map(v=>schemas.contact.safeParse({name:String(v[0]??""),type:String(v[1]??""),phone:String(v[2]??"").replace(/[^+0-9]/g,""),email:String(v[3]??""),gstin:String(v[4]??"").toUpperCase(),segment:String(v[5]??"")}));
   const existing=new Set(rowsOf(await readRecords(db,tenant),"contact").map(v=>(v.data.name+"|"+v.data.type).toLowerCase()));
   const valid=contacts.flatMap(v=>{if(!v.success)return [];const key=(v.data.name+"|"+v.data.type).toLowerCase();if(existing.has(key))return [];existing.add(key);return [v.data];});
   return Response.json({contacts:valid,skipped:contacts.length-valid.length});
  }
  const today=localDate(),m=metrics(await readRecords(db,tenant),shiftDate(-29,today),today);
  const values=[["Metric","Value"],["Report date (IST)",today],["Revenue INR",m.revenue/100],["Collections INR",m.collections/100],["Expenses INR",m.expense/100],["Outstanding INR",m.outstanding/100],["Net cash movement INR",m.cash/100]];
  const out=await fetch(base+encodeURIComponent("Vyapai Report!A1:B7")+"?valueInputOption=RAW",{method:"PUT",headers,body:JSON.stringify({values}),signal:AbortSignal.timeout(12000)});
  if(!out.ok)throw new Problem("Unable to update the Vyapai Report tab.",502);
  return Response.json({synced:true});
 }catch(e){return fail(e);}
}
