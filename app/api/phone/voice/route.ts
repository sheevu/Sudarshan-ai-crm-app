import {createClient} from "@supabase/supabase-js";
import twilio from "twilio";
import {credentials} from "@/lib/server";
import {hashCode,phoneConfig} from "@/lib/phone";
export async function POST(req:Request){
  try{
   const config=phoneConfig();
   if(Number(req.headers.get("content-length"))>16384||!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return new Response(null,{status:400});
   const raw=await req.text();
   if(raw.length>16384)return new Response(null,{status:400});
   const body=Object.fromEntries(new URLSearchParams(raw));
   const query=new URL(req.url).search;
   const signedURL=config.url+query;
   const signature=req.headers.get("x-twilio-signature")??"";
   if(!signature||!twilio.validateRequest(config.token,signature,signedURL,body)||!/^CA[a-f0-9]{32}$/i.test(body.CallSid??""))return new Response(null,{status:403});
   const response=new twilio.twiml.VoiceResponse();
   const speak=(text:string)=>response.say({language:"hi-IN"},text);
   const stage=new URL(req.url).searchParams.get("stage");
   const [url]=credentials();
   if(!url)return new Response(null,{status:503});
   const db=createClient(url,config.service,{auth:{persistSession:false,autoRefreshToken:false}});
   if(stage==="claim"){
    const code=body.Digits??"";
    const result=/^\d{12}$/.test(code)?await db.rpc("claim_phone_code",{hashed:hashCode(config.secret,code),call_sid:body.CallSid}):null;
    if(result?.data){
     response.gather({input:["dtmf","speech"],language:"hi-IN",action:config.url+"?stage=answer",method:"POST",numDigits:1,timeout:6,speechTimeout:"auto"})
      .say({language:"hi-IN"},"आज की बिक्री के लिए एक दबाएँ या बिक्री बोलें। कल के भुगतान के लिए दो दबाएँ या भुगतान बोलें।");
    }else speak("कोड सही नहीं है या उसकी अवधि समाप्त हो गई है।");
   }else if(stage==="answer"){
    const {data,error}=await db.rpc("use_phone_code",{call_sid:body.CallSid});
    if(error||!data) speak("सत्र समाप्त हो गया है। नया कोड लें।");
    else if(body.Digits==="1"||/बिक्री|बेचा|sales/i.test(body.SpeechResult??""))speak("आज की बिक्री, जी एस टी के बिना, "+Number(data.sales)/100+" रुपये है।");
    else if(body.Digits==="2"||/भुगतान|payment|कल/i.test(body.SpeechResult??""))speak("कल भुगतान के लिए "+Number(data.due)+" बिल बकाया हैं।");
    else speak("अनुरोध समझ में नहीं आया। नया कोड लेकर फिर कॉल करें।");
   }else{
    response.gather({input:["dtmf"],action:config.url+"?stage=claim",method:"POST",numDigits:12,timeout:12})
      .say({language:"hi-IN"},"व्यापाई ए आई में आपका स्वागत है। ऐप में दिख रहा बारह अंकों का एक बार इस्तेमाल होने वाला कोड दर्ज करें।");
   }
   response.hangup();
   return new Response(response.toString(),{headers:{"content-type":"application/xml; charset=utf-8","cache-control":"no-store"}});
  }catch{return new Response(null,{status:503});}
}
