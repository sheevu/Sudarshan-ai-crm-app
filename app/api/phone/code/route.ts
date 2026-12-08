import {randomInt} from "node:crypto";
import {access,fail,Problem} from "@/lib/server";
import {hashCode,phoneConfig} from "@/lib/phone";
export async function POST(req:Request){
 try{
  const {tenant,db}=await access(req,true);
  const {secret,number}=phoneConfig();
  const code=String(randomInt(0,1_000_000_000_000)).padStart(12,"0");
  const {error}=await db.rpc("issue_phone_code",{t:tenant,hashed:hashCode(secret,code)});
  if(error)throw new Problem("Unable to issue a phone code.",502);
  return Response.json({code,number},{headers:{"cache-control":"no-store"}});
 }catch(e){return fail(e);}
}
