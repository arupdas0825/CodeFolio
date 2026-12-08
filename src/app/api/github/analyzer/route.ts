import { NextRequest, NextResponse } from "next/server";
export const maxDuration = 60;
type Repo={id:number;name:string;full_name:string;html_url:string;description:string|null;language:string|null;topics?:string[];stargazers_count:number;forks_count:number;pushed_at:string;fork:boolean;private:boolean;default_branch:string;archived?:boolean;license?:{spdx_id:string}|null};
type Commit={sha:string;author:{login:string}|null;commit:{author:{date:string};message:string}};
type Project={name:string;fullName:string;url:string;description:string|null;language:string|null;topics:string[];stars:number;forks:number;pushedAt:string;fork:boolean;archived:boolean;license:string|null;branch:string;status:"complete"|"partial"|"unavailable";commits:number|null;activity:Record<string,number>;recent:{date:string;message:string}[]};
type Report={username:string;since:string;until:string;days:number;listed:number;omitted:number;complete:boolean;projects:Project[];totalCommits:number};
const cache=new Map<string,{expires:number;data:Report}>();
const pending=new Map<string,Promise<Report>>();
class GitHubError extends Error{constructor(public status:number){super("GitHub request returned "+status);}}
async function github<T>(path:string,signal:AbortSignal){
 const headers:Record<string,string>={Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"};
 if(process.env.GITHUB_TOKEN)headers.Authorization="Bearer "+process.env.GITHUB_TOKEN;
 const send=()=>fetch("https://api.github.com"+path,{headers,cache:"no-store",signal});
 let res=await send();if(res.status===401&&headers.Authorization){delete headers.Authorization;res=await send();}
 if(!res.ok)throw new GitHubError(res.status);
 return {data:await res.json() as T,next:res.headers.get("link")?.includes('rel="next"')||false};
}
async function analyze(username:string,days:number):Promise<Report>{
 const until=new Date(),since=new Date(until.getTime()-days*86400000),signal=AbortSignal.timeout(44000);
 const repos:Repo[]=[];let more=false;
 for(let page=1;page<=2;page++){const r=await github<Repo[]>("/users/"+encodeURIComponent(username)+"/repos?type=owner&sort=pushed&direction=desc&per_page=100&page="+page,signal);repos.push(...r.data.filter(x=>!x.private));more=r.next;if(!more)break;}
 const unique=[...new Map(repos.map(r=>[r.id,r])).values()],selected=unique.slice(0,30);
 let limited=false;
 async function inspect(r:Repo):Promise<Project>{
  const p:Project={name:r.name,fullName:r.full_name,url:r.html_url,description:r.description,language:r.language,topics:r.topics||[],stars:r.stargazers_count,forks:r.forks_count,pushedAt:r.pushed_at,fork:r.fork,archived:!!r.archived,license:r.license?.spdx_id||null,branch:r.default_branch,status:"unavailable",commits:null,activity:{},recent:[]};
  if(limited||signal.aborted)return p;
  const seen=new Set<string>();let fetched=0;
  try{
   for(let page=1;page<=3;page++){
    const params=new URLSearchParams({author:username,sha:r.default_branch,since:since.toISOString(),until:until.toISOString(),per_page:"100",page:String(page)});
    const result=await github<Commit[]>("/repos/"+r.full_name.split("/").map(encodeURIComponent).join("/")+"/commits?"+params,signal);fetched++;
    for(const item of result.data){const time=Date.parse(item.commit.author.date);if(seen.has(item.sha)||item.author?.login.toLowerCase()!==username.toLowerCase()||!Number.isFinite(time)||time<since.getTime()||time>until.getTime())continue;
     seen.add(item.sha);const date=new Date(time).toISOString().slice(0,10);p.activity[date]=(p.activity[date]||0)+1;if(p.recent.length<5)p.recent.push({date,message:item.commit.message.split("\n")[0].slice(0,180)});
    }
    p.commits=seen.size;p.status=result.next?"partial":"complete";if(!result.next)break;
   }
  }catch(e){if(e instanceof GitHubError&&(e.status===403||e.status===429))limited=true;if(e instanceof GitHubError&&e.status===409&&!fetched){p.status="complete";p.commits=0;}else if(fetched){p.status="partial";p.commits=seen.size;}}
  return p;
 }
 const projects:Project[]=[];for(let i=0;i<selected.length;i+=4)projects.push(...await Promise.all(selected.slice(i,i+4).map(inspect)));
 return {username,since:since.toISOString(),until:until.toISOString(),days,listed:unique.length,omitted:unique.length-selected.length,complete:!more&&unique.length<=30&&projects.every(p=>p.status==="complete"),projects,totalCommits:projects.reduce((n,p)=>n+(p.commits??0),0)};
}
export async function GET(req:NextRequest){
 const username=(req.nextUrl.searchParams.get("username")||"").trim(),days=Number(req.nextUrl.searchParams.get("days")||"90");
 if(!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(username)||![30,90,365].includes(days))return NextResponse.json({error:"Invalid username or period."},{status:400});
 const key=username.toLowerCase()+":"+days,hit=cache.get(key);if(hit&&hit.expires>Date.now())return NextResponse.json(hit.data);
 try{let task=pending.get(key);if(!task){task=analyze(username,days);pending.set(key,task);}const data=await task;if(cache.size>=100){const first=cache.keys().next().value;if(first!==undefined)cache.delete(first);}cache.set(key,{data,expires:Date.now()+(data.complete?300000:60000)});return NextResponse.json(data);}
 catch(e){const status=e instanceof GitHubError?e.status===404?404:e.status===403||e.status===429?429:502:502;return NextResponse.json({error:status===429?"GitHub rate limit reached. Retry later.":status===404?"GitHub profile not found.":"GitHub analysis unavailable. Please retry."},{status});}finally{pending.delete(key);}
}
