import {z} from "zod";
import {access,fail,Problem} from "@/lib/server";
export async function POST(request:Request) {
 try {
  const {db,tenant}=await access(request,true);
  const {rule,invoice}=z.object({rule:z.uuid(),invoice:z.uuid()}).parse(await request.json());
  const {error}=await db.rpc("approve_reminder",{t:tenant,rule_id:rule,invoice_id:invoice});
  if(error)throw new Problem(error.code==="P0001"?error.message:"The approval could not be logged.",400);
  return Response.json({approved:true});
 }catch(e){return fail(e);}
}
