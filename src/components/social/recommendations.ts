import type { Developer } from "./preview";
export function matchDeveloper(me:Developer|null,person:Developer){
 const mine=new Set((me?.skills||[]).map(s=>s.trim().toLowerCase()));
 const shared=(person.skills||[]).filter(s=>mine.has(s.trim().toLowerCase()));
 const company=Boolean(me?.company&&person.company&&me.company.trim().toLowerCase()===person.company.trim().toLowerCase());
 const words=(s?:string|null)=>new Set((s||"").toLowerCase().match(/[a-z0-9+#.]{3,}/g)||[]);
 const interests=words(me?.careerInterests),theirs=words(person.careerInterests),overlap=[...interests].filter(x=>theirs.has(x)).slice(0,5);
 return {score:shared.length*4+Number(company)*3+overlap.length,shared,company,overlap};
}
export function rankDevelopers(people:Developer[],me:Developer|null,exclude:string[]=[]){
 return people.filter(p=>p.uid!==me?.uid&&!exclude.includes(p.uid)&&(!p.privacy||p.privacy==="public")).map(p=>({p,match:matchDeveloper(me,p)})).sort((a,b)=>b.match.score-a.match.score||a.p.username.localeCompare(b.p.username)).map(x=>x.p);
}
