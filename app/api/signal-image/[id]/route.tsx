import { ImageResponse } from "next/og";
import { cardAt, parseLuck, rarityPalette } from "../../../lib/socialCard";

export const dynamic = "force-dynamic";
export async function GET(request: Request, {params}: {params:Promise<{id:string}>}) {
  const card = cardAt((await params).id);
  if (!card) return new Response("Unknown signal",{status:404,headers:{"Cache-Control":"no-store"}});
  const query = new URL(request.url).searchParams;
  const luck = parseLuck(query.get("luck"));
  const height = query.get("format") === "fc" ? 800 : 630;
  const {id,drop} = card, palette = rarityPalette(drop.rarity);
  const label = String(id).padStart(3,"0");
  return new ImageResponse(
    <div style={{width:1200,height,display:"flex",position:"relative",overflow:"hidden",background:"#080D19",color:"#F2F5FF",fontFamily:"sans-serif",padding:"44px 52px",flexDirection:"column",justifyContent:"space-between"}}>
      <div style={{position:"absolute",display:"flex",top:0,bottom:0,left:0,right:0,backgroundImage:`radial-gradient(ellipse at 83% 47%, ${palette.glow} 0%, #101C32 33%, #080D19 70%)`}}/>
      <div style={{position:"absolute",display:"flex",top:20,bottom:20,left:20,right:20,border:"1px solid #34415A",borderRadius:22}}/>
      <div style={{position:"absolute",display:"flex",right:25,top:(height-360)/2-35,width:360,height:360,alignItems:"center",justifyContent:"center"}}>
        {[350,294,240].map((d,i)=><div key={d} style={{position:"absolute",display:"flex",width:d,height:d,borderRadius:d/2,border:`1px ${i===1?"dashed":"solid"} ${palette.accent}`,opacity:0.25+i*0.16}}/>)}
        <div style={{display:"flex",width:213,height:213,borderRadius:107,alignItems:"center",justifyContent:"center",border:`2px solid ${palette.accent}`,backgroundImage:`radial-gradient(circle at 34% 25%, ${palette.pale}, ${palette.glow} 43%, #090D19 82%)`,boxShadow:`0 0 70px ${palette.glow}`}}>
          <div style={{display:"flex",width:94,height:94,transform:"rotate(45deg)",border:"2px solid #FFFFFF",borderRadius:13,alignItems:"center",justifyContent:"center",backgroundImage:`linear-gradient(135deg, #FFFFFF 0%, ${palette.pale} 30%, ${palette.glow} 100%)`,boxShadow:"0 0 30px #FFFFFF66"}}><div style={{display:"flex",width:54,height:54,border:"2px solid #FFFFFF",borderRadius:7}}/></div>
        </div>
        <div style={{position:"absolute",top:32,right:58,display:"flex",transform:"rotate(45deg)",width:17,height:17,border:`2px solid ${palette.pale}`,borderRadius:3}}/>
        <div style={{position:"absolute",bottom:45,left:48,display:"flex",color:palette.accent,fontSize:26}}>+</div>
      </div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",position:"relative"}}>
        <div style={{display:"flex",alignItems:"center",gap:14,fontSize:32,fontWeight:800,letterSpacing:-1}}>
          <div style={{display:"flex",width:48,height:48,borderRadius:13,alignItems:"center",justifyContent:"center",background:"#0052FF",color:"white"}}><div style={{display:"flex",background:"#FFFFFF",width:20,height:20,transform:"rotate(45deg)",borderRadius:3}}/></div>
          <span>BASED<span style={{color:"#6193FF"}}>.</span>ORACLE</span>
        </div>
        <div style={{display:"flex",border:`1px solid ${palette.accent}`,borderRadius:12,padding:"10px 18px",color:palette.pale,fontSize:22,fontWeight:700,letterSpacing:2}}>{drop.rarity}</div>
      </div>
      <div style={{position:"relative",display:"flex",flexDirection:"column",width:690,gap:17}}>
        <span style={{fontSize:20,letterSpacing:3,color:palette.accent,fontWeight:700}}>ORACLE SIGNAL · #{label}</span>
        <span style={{fontSize:60,lineHeight:1.02,fontWeight:800,letterSpacing:-2,color:"#FFFFFF"}}>{drop.title}</span>
        <span style={{fontSize:31,lineHeight:1.3,color:"#E0E7F6",fontWeight:400}}>“{drop.text}”</span>
        <span style={{fontSize:18,letterSpacing:2,color:palette.accent}}>{drop.category.replaceAll("_"," ")} · {drop.source.replaceAll("_"," ")}</span>
      </div>
      <div style={{display:"flex",position:"relative",paddingTop:22,borderTop:"1px solid #34415A",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{display:"flex",flexDirection:"column",gap:6}}>
          <span style={{fontSize:16,letterSpacing:2,color:"#8FA4C5"}}>{luck === null ? "COLLECTION" : "LUCKY NO. · SHARED"}</span>
          <span style={{fontSize:26,fontWeight:700,color:"#F1F5FF"}}>{luck === null ? "Oracle card #" + label : String(luck)}</span>
        </div>
        <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:6}}>
          <span style={{fontSize:17,letterSpacing:2,color:"#8FA4C5"}}>DISCOVER YOUR SIGNAL</span>
          <span style={{fontSize:24,fontWeight:700,color:"#ABC9FF"}}>mini.basedoracle.space</span>
          <span style={{fontSize:14,color:"#9EADC5"}}>Built on Base · Entertainment only</span>
        </div>
      </div>
    </div>, {width:1200,height,headers:{"Cache-Control":"public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"}}
  );
}
