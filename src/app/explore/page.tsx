"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/social/Workspace";
import { Avatar,Empty,Loading } from "@/components/social/SocialUI";
import { rankDevelopers } from "@/components/social/recommendations";
import styles from "@/components/social/social.module.css";
type Repo={id:number;full_name:string;html_url:string;description:string|null;language:string|null;stargazers_count:number;forks_count:number;open_issues_count:number;pushed_at:string;license:{spdx_id:string}|null};
type Data={items:Repo[];total:number;nextPage:number|null;incomplete:boolean};
const modes=[["popular","Most starred"],["recent","New repositories"],["active","Recently active"],["rising","New & highly starred"],["ai","AI / ML"],["beginner","Good first issues"],["open-source","Open source"]];
export default function Explore(){
 const {social}=useWorkspace();
 const [mode,setMode]=useState("popular"),[language,setLanguage]=useState(""),[topic,setTopic]=useState(""),[license,setLicense]=useState(""),[stars,setStars]=useState("0"),[days,setDays]=useState("0"),[page,setPage]=useState(1),[result,setResult]=useState<Data|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
 const key=new URLSearchParams({mode,language,topic,license,stars,days,page:String(page)}).toString();
 useEffect(()=>{const controller=new AbortController();const timer=setTimeout(()=>{setLoading(true);setError("");fetch("/api/github/explore?"+key,{signal:controller.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||"Discovery failed");if(!controller.signal.aborted)setResult(d);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});},350);return()=>{clearTimeout(timer);controller.abort();};},[key,retry]);
 function change(fn:()=>void){fn();setPage(1);setResult(null);setError("");setLoading(true);}
 const people=rankDevelopers(social.preview?[]:social.people,social.currentProfile,social.following).slice(0,6);
 return <main className={styles.content}><header className={styles.pageHeading}><div><h1>Explore</h1><p>Discover public GitHub repositories and CodeFolio members.</p></div></header>
 <section className={styles.sidePanel}><h2>Developer discovery</h2><div className="flex flex-wrap gap-2 my-3"><Link className={styles.secondary} href="/search">Search GitHub developers & topics</Link><Link className={styles.secondary} href="/network">Find connections</Link><Link className={styles.secondary} href="/projects">Community projects</Link><Link className={styles.secondary} href="/community">Technical communities</Link></div>
 <div className={styles.networkGrid}>{people.map(p=><Link className={styles.searchPerson} key={p.uid} href={"/u/"+encodeURIComponent(p.username)}><Avatar name={p.name} src={p.avatar} size={40}/><div><strong>{p.name}</strong><small>@{p.username} · CodeFolio member</small></div></Link>)}</div>{!people.length&&<p className="text-sm">No matching public CodeFolio members in the loaded directory.</p>}</section>
 <section className={styles.searchSection}><h2>GitHub repository discovery</h2><p className="text-sm my-2">Rankings use GitHub Search: stars descending, or last update for new and active views. New &amp; highly starred uses a 30-day creation window; it does not measure star growth or official GitHub Trending. Good first issues is a GitHub issue-label signal.</p>
 <div className="flex flex-wrap gap-2 my-3">{modes.map(([id,label])=><button key={id} className={styles.secondary} aria-pressed={mode===id} onClick={()=>{if(mode!==id)change(()=>setMode(id));}}>{label}</button>)}</div>
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 my-3">
 <label>Language<input className="w-full border rounded p-2" value={language} maxLength={30} onChange={e=>change(()=>setLanguage(e.target.value))} placeholder="e.g. TypeScript"/></label>
 <label>Topic<input className="w-full border rounded p-2" value={topic} maxLength={50} onChange={e=>change(()=>setTopic(e.target.value))} placeholder="e.g. web-development"/></label>
 <label>Minimum stars<select className="w-full border rounded p-2" value={stars} onChange={e=>change(()=>setStars(e.target.value))}>{["0","10","100","1000","10000"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>License<select className="w-full border rounded p-2" value={license} onChange={e=>change(()=>setLicense(e.target.value))}>{["","mit","apache-2.0","gpl-3.0","bsd-3-clause","mpl-2.0"].map(x=><option key={x} value={x}>{x||"Any"}</option>)}</select></label>
 <label>Last pushed<select className="w-full border rounded p-2" value={days} onChange={e=>change(()=>setDays(e.target.value))}>{["0","7","30","90","365"].map(x=><option key={x} value={x}>{x==="0"?"Any":x+" days"}</option>)}</select></label></div>
 {loading&&<Loading/>}{error&&<Empty title={error} action={<button className={styles.secondary} onClick={()=>setRetry(x=>x+1)}>Retry</button>}/>}
 {result&&!error&&<><p className="text-sm my-2">{result.total.toLocaleString()} matches · Page {page}{result.incomplete?" · Incomplete GitHub results":""}</p><div className={styles.networkGrid}>{result.items.map(r=><article className={styles.sidePanel} key={r.id}><strong className="break-all">{r.full_name}</strong><p className="text-sm my-2 break-words">{r.description||"No description provided"}</p><p className="text-sm">{r.language||"Language unspecified"} · {r.stargazers_count.toLocaleString()} stars · {r.forks_count.toLocaleString()} forks · {r.open_issues_count} open issues/PRs</p><p className="text-xs my-2">Pushed {r.pushed_at?.slice(0,10)} · {r.license?.spdx_id||"License unspecified"}</p><a className={styles.secondary} href={r.html_url} target="_blank" rel="noreferrer">View repository</a></article>)}</div>{!result.items.length&&<Empty title="No matching repositories"/>}<div className="flex gap-2 my-4"><button className={styles.secondary} disabled={page===1||loading} onClick={()=>{setPage(x=>x-1);setResult(null);setLoading(true);}}>Previous</button><button className={styles.secondary} disabled={!result.nextPage||loading} onClick={()=>{setPage(x=>x+1);setResult(null);setLoading(true);}}>Next</button></div></>}
 </section></main>;
}
