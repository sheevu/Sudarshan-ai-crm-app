import {notFound} from "next/navigation";
import {supabase,credentials} from "@/lib/server";
import {inr} from "@/lib/domain";
import {sample} from "@/lib/demo";
import {rowsOf} from "@/lib/domain";
type Product={id:string;name:string;amount:number;image:string};
type Catalogue={name:string;whatsapp:string;products:Product[]};
export const dynamic="force-dynamic";
export default async function Dukaan({params}:{params:Promise<{slug:string}>}) {
 const {slug}=await params;
 let data:Catalogue|null=null;
 if(slug==="demo"&&!credentials().every(Boolean)) data={name:"Vyapai Sample Dukaan",whatsapp:"",products:rowsOf(sample(),"item").map(v=>({...v.data,id:v.id}))};
 else if(/^[a-f0-9]{32}$/.test(slug)&&credentials().every(Boolean)) {
  const output=await supabase().rpc("read_catalogue",{handle:slug});
  if(output.error) throw Error("Unable to load this catalogue.");
  data=output.data;
 }
 if(!data) notFound();
 return <main className="catalogue"><div className="catalogue-hero"><img src="/brand.png" alt="Sudarshan AI Labs"/><p>DIGITAL DUKAAN</p><h1>{data.name}</h1><span>{data.whatsapp?"Order directly on WhatsApp":"Sample catalogue"}</span></div><div className="catalogue-grid">{data.products.map(item=><article className="panel" key={item.id}>{item.image&&<img className="product-img" referrerPolicy="no-referrer" src={item.image} alt={item.name}/>}<h2>{item.name}</h2><p>{inr(item.amount)}</p>{data.whatsapp&&<a className="primary button" href={"https://wa.me/"+data.whatsapp+"?text="+encodeURIComponent("Hello, I would like to order "+item.name)}>Order on WhatsApp</a>}</article>)}{!data.products.length&&<p>No products are listed yet.</p>}</div></main>;
}
