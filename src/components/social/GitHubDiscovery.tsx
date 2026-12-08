"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Avatar, Empty, Loading } from "./SocialUI";
import styles from "./social.module.css";

type Person = {id:number;login:string;avatar_url:string;html_url:string;name?:string|null;bio?:string|null;location?:string|null};
type Repo = {id:number;full_name:string;html_url:string;description:string|null;language:string|null;stargazers_count:number;forks_count:number};
type Result<T> = {items:T[];nextPage:number|null;total:number;profilesIncomplete?:boolean};
type Props = {kind:"people"|"repositories";term:string;language?:string;exclude?:string[]};
type Item = Person|Repo;
const cache = new Map<string, {data:Result<Item>;until:number}>();

export function GitHubDiscovery({kind,term,language="",exclude=[]}:Props) {
  const q = term.trim().replace(/^@/,"");
  const key = JSON.stringify([kind,q,language]);
  const [state,setState] = useState<{key:string;data:Result<Item>|null;error:string;loading:boolean}>({key:"",data:null,error:"",loading:true});
  const [page,setPage] = useState(1);
  const [retry,setRetry] = useState(0);
  const effectivePage = state.key===key?page:1;
  const current = state.key===key?state:null;
  useEffect(()=>{
    const controller = new AbortController();
    const pageKey=JSON.stringify([key,effectivePage]);
    const timer=setTimeout(async()=>{
      setState(previous=>({key,data:previous.key===key&&effectivePage>1?previous.data:null,error:"",loading:true}));
      try {
        const cached=cache.get(pageKey);
        let data:Result<Item>;
        if(cached&&cached.until>Date.now()) data=cached.data;
        else {
          const params=new URLSearchParams({kind,page:String(effectivePage),q,language});
          const endpoint=kind==="repositories"&&!q?"/api/github/explore?"+new URLSearchParams({mode:"popular",language,page:String(effectivePage)}):"/api/github/search?"+params;
          const response=await fetch(endpoint,{signal:controller.signal});
          const json=await response.json();
          if(!response.ok) throw new Error(json.error||"GitHub data is unavailable.");
          data=json as Result<Item>;
          if(cache.size>=100){const first=cache.keys().next().value;if(first!==undefined)cache.delete(first);}
          cache.set(pageKey,{data,until:Date.now()+60000});
        }
        if(controller.signal.aborted)return;
        setPage(effectivePage);
        setState(previous=>{
          const items=effectivePage>1&&previous.key===key&&previous.data?[...previous.data.items,...data.items]:data.items;
          return {key,data:{...data,items:[...new Map(items.map(item=>[item.id,item])).values()]},error:"",loading:false};
        });
      }catch(e){
        if(!controller.signal.aborted){setPage(effectivePage);setState(previous=>({key,data:previous.key===key?previous.data:null,error:e instanceof Error?e.message:"Could not load GitHub data.",loading:false}));}
      }
    },q?350:0);
    return()=>{clearTimeout(timer);controller.abort();};
  },[key,effectivePage,kind,q,language,retry]);
  const omitted=new Set(exclude.map(s=>s.toLowerCase()));
  const items=(current?.data?.items||[]).filter(item=>!("login" in item)||!omitted.has(item.login.toLowerCase()));
  return <section className={styles.searchSection} aria-label={kind==="people"?"Public GitHub developers":"Public GitHub repositories"}>
    <h2>{kind==="people"?"Discover GitHub developers":"Discover GitHub projects"}</h2>
    <p className="text-sm my-2">{kind==="people"?(q?"Public GitHub results matching your search.":"Public GitHub developers with more than 50 followers, sorted by followers. Not CodeFolio member counts."):(q?"Public repositories matching your search.":"Public, non-archived GitHub repositories ranked by stars.")}</p>
    <div className={styles.networkGrid}>{items.map(item=><article key={item.id} className={styles.sidePanel}>
      {"login" in item?<><div className="flex items-center gap-3"><Avatar name={item.name||item.login} src={item.avatar_url} size={48}/><div className="min-w-0"><strong className="break-words">{item.name||item.login}</strong><p className="text-sm break-all">@{item.login}</p><small>Public GitHub profile</small></div></div>{item.bio&&<p className="my-2 text-sm break-words">{item.bio}</p>}{item.location&&<p className="text-sm my-2">{item.location}</p>}<div className="flex flex-wrap gap-2 mt-3"><Link className={styles.secondary} href={"/u/"+encodeURIComponent(item.login)}>View Profile</Link><a href={item.html_url} className={styles.secondary} target="_blank" rel="noreferrer">GitHub</a></div></>:<><strong className="break-all">{item.full_name}</strong><p className="text-sm my-2 break-words">{item.description||"No description provided"}</p><p className="text-sm my-2">{item.language||"Language unspecified"} · {item.stargazers_count.toLocaleString()} stars · {item.forks_count.toLocaleString()} forks</p><a className={styles.secondary} href={item.html_url} target="_blank" rel="noreferrer">View repository</a></>}
    </article>)}</div>
    {(!current||current.loading)&&<Loading/>}
    {current?.error&&<Empty title={current.error} action={<button className={styles.secondary} onClick={()=>setRetry(x=>x+1)}>Retry GitHub</button>}/>}
    {current&&!current.loading&&!current.error&&!items.length&&<Empty title={q?"No additional matching GitHub results":"No additional GitHub results"}/>}
    {current?.data?.nextPage&&!current.loading&&!current.error&&<button className={styles.secondary} onClick={()=>setPage(current.data!.nextPage!)}>Load more GitHub results</button>}
  </section>;
}
