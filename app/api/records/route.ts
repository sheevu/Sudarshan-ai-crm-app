import {z} from "zod";
import {access,fail,Problem,readRecords} from "@/lib/server";
import {validate} from "@/lib/domain";
export async function GET(request:Request) {
  try { const {db,tenant}=await access(request); return Response.json({rows:await readRecords(db,tenant)},{headers:{"cache-control":"no-store"}}); } catch(e){return fail(e);}
}
export async function POST(request:Request) {
  try {
    const {db,tenant}=await access(request);
    const payload=z.array(z.unknown()).min(1).max(25).parse(await request.json()).map(validate);
    const {error}=await db.rpc("write_records",{t:tenant,changes:payload});
    if(error) throw new Problem(error.code==="23505"?"Duplicate reference, barcode or receipt.":error.code==="P0001"?error.message:"The record could not be saved.",error.code==="23505"?409:400);
    return Response.json({saved:payload.map(({id})=>id)});
  } catch(e){return fail(e);}
}
