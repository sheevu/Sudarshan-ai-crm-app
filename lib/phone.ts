import {createHmac} from "node:crypto";
import {Problem} from "./server";
export function phoneConfig(){
 const secret=process.env.PHONE_CODE_SECRET,url=process.env.TWILIO_VOICE_URL, token=process.env.TWILIO_WEBHOOK_SECRET, service=process.env.SUPABASE_SERVICE_ROLE_KEY, number=process.env.TWILIO_PHONE_NUMBER;
 if(!secret||secret.length<32||!url?.startsWith("https://")||!token||!service||!number||!/^\+[1-9]\d{7,14}$/.test(number))throw new Problem("Phone access is awaiting configuration.",503);
 return {secret,url,token,service,number};
}
export const hashCode=(secret:string,value:string)=>createHmac("sha256",secret).update(value).digest("hex");
