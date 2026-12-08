import type {Metadata,Viewport} from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import "./crm-studio.css";
export const metadata:Metadata={title:"Vyapai AI | Business OS",description:"Bolkar Chalao Apna Business. An intelligent business workspace for Indian MSMEs by Sudarshan AI Labs.",icons:{icon:"/brand.png"},manifest:"/manifest.webmanifest"};
export const viewport:Viewport={themeColor:"#f5f7f5"};
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en"><body>{children}</body></html>;
}
