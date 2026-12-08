"use client";
import {useEffect,useState} from "react";
import {addDoc,collection,onSnapshot,query,where,limit,serverTimestamp} from "firebase/firestore";
import {db} from "@/lib/firebase";
import {useWorkspace} from "@/components/social/Workspace";
import styles from "@/components/social/social.module.css";
type Message={id:string;senderId:string;recipientId:string;text:string;createdAt?:{seconds:number}};
export default function Messages(){
 const {social,requireAuth}=useWorkspace(),uid=social.user?.uid;
 const [recipient,setRecipient]=useState(""),[draft,setDraft]=useState(""),[incoming,setIncoming]=useState<Message[]>([]),[outgoing,setOutgoing]=useState<Message[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!db||!uid)return;const read=(field:string,set:(m:Message[])=>void)=>onSnapshot(query(collection(db!,"directMessages"),where(field,"==",uid),limit(500)),s=>set(s.docs.map(d=>({...d.data(),id:d.id} as Message))),()=>setError("Unable to read messages. Check database rules."));const a=read("recipientId",setIncoming),b=read("senderId",setOutgoing);return()=>{a();b();};},[uid]);
 const messages=[...incoming,...outgoing].filter(m=>m.senderId===uid&&m.recipientId===recipient||m.senderId===recipient&&m.recipientId===uid).sort((a,b)=>(a.createdAt?.seconds||0)-(b.createdAt?.seconds||0));
 async function send(){if(!db||!uid||!recipient||!draft.trim()||busy)return;setBusy(true);setError("");try{await addDoc(collection(db,"directMessages"),{senderId:uid,recipientId:recipient,text:draft.trim(),createdAt:serverTimestamp()});setDraft("");}catch{setError("Message could not be sent.");}finally{setBusy(false);}}
 return <main className={styles.content}><header className={styles.pageHeading}><div><h1>Messages</h1><p>Private conversations between CodeFolio members.</p></div></header>{!uid?<button className={styles.primary} onClick={requireAuth}>Sign in</button>:<section className={styles.sidePanel}><label>Developer<select className="w-full border rounded p-2 my-2" value={recipient} onChange={e=>setRecipient(e.target.value)}><option value="">Choose a member</option>{social.people.filter(p=>p.uid!==uid).map(p=><option key={p.uid} value={p.uid}>{p.name} (@{p.username})</option>)}</select></label>{error&&<p role="alert">{error}</p>}{recipient&&<><div className="space-y-3 my-4">{messages.map(m=><div key={m.id} className="border rounded p-3"><small>{m.senderId===uid?"You":"Developer"}</small><p className="break-words">{m.text}</p></div>)}{!messages.length&&<p>No messages in this conversation.</p>}</div><form onSubmit={e=>{e.preventDefault();void send();}}><textarea className="w-full border rounded p-2" aria-label="Message" maxLength={2000} value={draft} onChange={e=>setDraft(e.target.value)}/><button className={styles.primary} disabled={busy||!draft.trim()}>Send</button></form></>}</section>}</main>;
}
