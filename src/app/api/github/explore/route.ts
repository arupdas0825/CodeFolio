import { NextRequest, NextResponse } from "next/server";
type Repo={id:number;full_name:string;html_url:string;description:string|null;language:string|null;stargazers_count:number;forks_count:number;open_issues_count:number;pushed_at:string;created_at:string;license:{spdx_id:string}|null};
type Data={items:Repo[];total:number;nextPage:number|null;incomplete:boolean};
const cache=new Map<string,{data:Data;until:number}>();
export async function GET(req:NextRequest){
 const p=req.nextUrl.searchParams, mode=p.get("mode")||"popular", language=p.get("language")||"", topic=p.get("topic")||"", license=p.get("license")||"", stars=p.get("stars")||"0", days=p.get("days")||"0", page=Number(p.get("page")||"1");
 if(!["popular","recent","active","rising","ai","beginner","open-source"].includes(mode)||!/^[a-zA-Z0-9 +#.-]{0,30}$/.test(language)||!/^[a-z0-9-]{0,50}$/i.test(topic)||!["","mit","apache-2.0","gpl-3.0","bsd-3-clause","mpl-2.0"].includes(license)||!/^[0-9]{1,8}$/.test(stars)||!["0","7","30","90","365"].includes(days)||!Number.isInteger(page)||page<1||page>50)return NextResponse.json({error:"Invalid filters"},{status:400});
 const date=(n:number)=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
 const terms=["is:public","archived:false","fork:false","stars:>="+stars];let sort="stars";
 if(language)terms.push('language:"'+language+'"');if(topic)terms.push("topic:"+topic);if(license)terms.push("license:"+license);if(days!=="0")terms.push("pushed:>="+date(Number(days)));
 if(mode==="recent"){terms.push("created:>="+date(30));sort="updated";}
 if(mode==="active"){terms.push("pushed:>="+date(7));sort="updated";}
 if(mode==="rising")terms.push("created:>="+date(30));
 if(mode==="ai")terms.push("topic:machine-learning");
 if(mode==="beginner")terms.push("good-first-issues:>0");
 if(mode==="open-source"&&!license)terms.push("license:osi-approved");
 const key=JSON.stringify([terms,sort,page]),hit=cache.get(key);if(hit&&hit.until>Date.now())return NextResponse.json(hit.data);
 try{
 const headers:Record<string,string>={Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"};if(process.env.GITHUB_TOKEN)headers.Authorization="Bearer "+process.env.GITHUB_TOKEN;
 const query=new URLSearchParams({q:terms.join(" "),sort,order:"desc",per_page:"20",page:String(page)});
 const response=await fetch("https://api.github.com/search/repositories?"+query,{headers,cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!response.ok)return NextResponse.json({error:response.status===403||response.status===429?"GitHub quota or access limit reached. Try again later.":"GitHub discovery unavailable."},{status:response.status===403||response.status===429?429:502});
 const raw=await response.json() as {items:Repo[];total_count:number;incomplete_results:boolean};
 const data:Data={items:raw.items.map(({id,full_name,html_url,description,language,stargazers_count,forks_count,open_issues_count,pushed_at,created_at,license})=>({id,full_name,html_url,description,language,stargazers_count,forks_count,open_issues_count,pushed_at,created_at,license:license?{spdx_id:license.spdx_id}:null})),total:raw.total_count,nextPage:raw.items.length===20&&page*20<Math.min(raw.total_count,1000)?page+1:null,incomplete:raw.incomplete_results};
 if(cache.size>=200){const first=cache.keys().next().value;if(first!==undefined)cache.delete(first);}cache.set(key,{data,until:Date.now()+120000});return NextResponse.json(data);
 }catch{return NextResponse.json({error:"GitHub discovery temporarily unavailable."},{status:502});}
}
