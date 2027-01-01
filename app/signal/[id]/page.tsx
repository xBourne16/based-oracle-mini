import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { cardAt, parseLuck, parseTx, signalImagePath, signalPath, SOCIAL_ORIGIN, rarityPalette } from "../../lib/socialCard";
import SignalShare from "../../components/SignalShare";
import SignalProof from "../../components/SignalProof";
import "../../components/oracle-dashboard.css";
import "./signal.css";

type PageProps = {params:Promise<{id:string}>;searchParams:Promise<{luck?:string|string[];tx?:string|string[]}>};
function metadataOrigin() {
  // Production always uses canonical domain; preview images must point at an actual preview deployment.
  return process.env.VERCEL_ENV==="preview" && process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : SOCIAL_ORIGIN;
}
export async function generateMetadata({params,searchParams}:PageProps):Promise<Metadata>{
  const card=cardAt((await params).id); if(!card)return{title:"Signal not found | Based Oracle",robots:{index:false}};
  const query=await searchParams,luck=parseLuck(query.luck),tx=parseTx(query.tx);
  const base=metadataOrigin(),url=base+signalPath(card.id,luck,tx);
  const title=`${card.drop.title} · ${card.drop.rarity} | Based Oracle`;
  const description=card.drop.text;
  const image=base+signalImagePath(card.id,luck);
  const embed=JSON.stringify({version:"1",imageUrl:base+signalImagePath(card.id,luck,"fc"),button:{title:"Reveal your signal",action:{type:"launch_miniapp",name:"Based Oracle",url:base+"/?mini=1",splashImageUrl:SOCIAL_ORIGIN+"/splash.png?v=4",splashBackgroundColor:"#080D19"}}});
  const legacyEmbed=JSON.stringify({...JSON.parse(embed),button:{title:"Reveal your signal",action:{type:"launch_frame",name:"Based Oracle",url:base+"/?mini=1",splashImageUrl:SOCIAL_ORIGIN+"/splash.png?v=4",splashBackgroundColor:"#080D19"}}});
  return {title,description,robots:{index:false,follow:true},openGraph:{type:"website",siteName:"Based Oracle",title,description,url,images:[{url:image,width:1200,height:630,alt:`${card.drop.title} Oracle card`}]},twitter:{card:"summary_large_image",title,description,images:[image]},other:{"base:app_id":"6a1707dee764ab01da5b1a95","fc:miniapp":embed,"fc:frame":legacyEmbed}};
}
export default async function SignalPage({params,searchParams}:PageProps){
  const card=cardAt((await params).id);if(!card)notFound();
  const query=await searchParams,luck=parseLuck(query.luck),tx=parseTx(query.tx);
  const palette=rarityPalette(card.drop.rarity);
  return <main className="signal-page">
    <header className="signal-header"><Link href="/" className="signal-brand"><span aria-hidden="true">✦</span> BASED<span className="signal-blue">.</span>ORACLE</Link><span className="signal-network"><i/> Base Mainnet</span></header>
    <div className="signal-wrap">
      <div className="signal-hero"><div><p className="signal-kicker" style={{color:palette.accent}}>ORACLE SIGNAL #{String(card.id).padStart(3,"0")}</p><h1>{card.drop.title}<span className="signal-blue">.</span></h1><p>Discover a message. Leave your mark on Base.</p></div><span className="signal-rarity" style={{color:palette.accent,borderColor:palette.accent}}>{card.drop.rarity}</span></div>
      <div className="signal-image-frame" style={{borderColor:palette.accent+"66"}}><Image unoptimized src={signalImagePath(card.id,luck)} alt={`${card.drop.title}, ${card.drop.rarity}: ${card.drop.text}`} width={1200} height={630}/></div>
      <div className="signal-info"><div><span>Message</span><p>“{card.drop.text}”</p></div><div><span>Collection</span><p>{card.drop.category.replaceAll("_"," ")} · {card.drop.source.replaceAll("_"," ")}</p></div>{luck!==null && <div><span>Shared lucky number</span><p>{luck}</p></div>}</div>
      <SignalShare id={card.id} drop={card.drop} luck={luck} tx={tx} showDetails={false}/>
      {tx && <SignalProof id={card.id} tx={tx}/>}
      <div className="signal-cta"><div><h2>What will the Oracle reveal to you?</h2><p className="signal-muted">Open the app to discover your own daily signal. Viewing and sharing this card require no wallet or payment.</p></div><Link className="bo-button bo-button-primary" href="/">Open Based Oracle ↗</Link></div>
      <footer className="signal-muted">Oracle cards are entertainment readings, not tokens, NFTs or financial advice.</footer>
    </div>
  </main>;
}
