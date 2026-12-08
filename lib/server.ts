import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {schemas,type Kind,type Row} from "./domain";

export const credentials=()=>[process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY] as const;
export function supabase(token?:string) {
  const [url,key]=credentials();
  if(!url||!key) throw new Problem("Configure Supabase to use a live workspace.",503);
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:token?{headers:{Authorization:"Bearer "+token}}:undefined});
}
export class Problem extends Error { constructor(message:string,public status=400){super(message);} }
export async function access(request:Request,finance=false) {
  const token=request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if(!token) throw new Problem("Sign in to continue.",401);
  const db=supabase(token);
  const user=await db.auth.getUser(token);
  if(user.error||!user.data.user) throw new Problem("Sign in to continue.",401);
  const tenant=z.uuid().safeParse(request.headers.get("x-workspace"));
  if(!tenant.success) throw new Problem("Choose a workspace.");
  const {data,error}=await db.from("memberships").select("role").eq("tenant",tenant.data).maybeSingle();
  if(error||!data) throw new Problem("Workspace unavailable.",403);
  if(finance&&data.role==="Staff") throw new Problem("Manager access required.",403);
  return {db,tenant:tenant.data,role:data.role};
}
export async function meter(db:ReturnType<typeof supabase>,tenant:string,feature:"scan"|"munim"){
  const response=await db.rpc("meter_ai",{t:tenant,feature_name:feature});
  if(response.error)throw new Problem("AI usage could not be checked.",503);
  if(!response.data)throw new Problem("Too many AI requests. Try again in a minute.",429);
}
export async function readRecords(db:ReturnType<typeof supabase>,tenant:string) {
  const rows:Row[]=[];
  let cursor:string|undefined;
  while(true) {
    const query=db.from("records").select("id,kind,data,serial,created_at").eq("tenant",tenant).order("id").limit(500);
    const {data,error}=await (cursor?query.gt("id",cursor):query);
    if(error) throw new Problem("Unable to load records.",502);
    if(!data?.length) return rows;
    for(const v of data) {
      const parse=schemas[v.kind as Kind]?.safeParse(v.data);
      if(!parse?.success) throw new Problem("A stored record needs review before it can be used.",422);
      const {created_at,...record}=v;
      rows.push({...record,createdAt:created_at,data:parse.data} as Row);
    }
    if(data.length<500) return rows;
    cursor=data.at(-1)?.id;
  }
}
export function fail(reason:unknown) {
  if(reason instanceof Problem) return Response.json({error:reason.message},{status:reason.status});
  if(reason instanceof z.ZodError) return Response.json({error:reason.issues[0]?.message??"Invalid values."},{status:400});
  if(reason instanceof SyntaxError) return Response.json({error:"Invalid JSON."},{status:400});
  console.error(reason instanceof Error?reason.name:"Unknown error");
  return Response.json({error:"The request could not be completed."},{status:500});
}
export async function gemini(parts:unknown[],schema:unknown,system:string) {
  const key=process.env.GEMINI_API_KEY;
  const model=process.env.GEMINI_MODEL;
  if(!key||!model) throw new Problem("Gemini is awaiting configuration.",503);
  if(!/^[A-Za-z0-9._-]+$/.test(model)) throw new Problem("Invalid Gemini model configuration.",503);
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{
    method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},signal:AbortSignal.timeout(45000),
    body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{parts}],generationConfig:{responseMimeType:"application/json",responseJsonSchema:schema,temperature:0}})
  });
  if(!response.ok) throw new Problem("Gemini is temporarily unavailable.",502);
  const body=await response.json();
  const text=body.candidates?.[0]?.content?.parts?.filter((p:{thought?:boolean})=>!p.thought).map((p:{text?:string})=>p.text??"").join("");
  if(!text) throw new Problem("Gemini returned no usable result.",422);
  try{return JSON.parse(text);}catch{throw new Problem("Gemini returned an unreadable result.",422);}
}
