"use client";
import {useEffect,useState} from "react";
import {collection,doc,setDoc,onSnapshot,query,where,limit,updateDoc,serverTimestamp} from "firebase/firestore";
import {db} from "@/lib/firebase";
import {useWorkspace} from "./Workspace";
import type {DevFeedPost} from "@/types/devfeed";
import styles from "./social.module.css";
type Request={id:string;projectId:string;ownerId:string;requesterId:string;note:string;status:string};
export function CollaborationRequest({post}:{post:DevFeedPost}){const {social,requireAuth}=useWorkspace(),uid=social.user?.uid;const owner=uid===post.authorId;const [items,setItems]=useState<Request[]>([]),[note,setNote]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!db||!uid)return;return onSnapshot(query(collection(db,"collaborationRequests"),where(owner?"ownerId":"requesterId","==",uid),limit(200)),s=>setItems(s.docs.map(d=>({...d.data(),id:d.id} as Request)).filter(r=>r.projectId===post.id)),()=>setError("Could not load collaboration requests."));},[uid,owner,post.id]);
 async function submit(){if(!uid)return requireAuth();if(!db||!note.trim()||busy)return;setBusy(true);setError("");try{await setDoc(doc(db,"collaborationRequests",post.id+"_"+uid),{projectId:post.id,ownerId:post.authorId,requesterId:uid,note:note.trim(),status:"pending",createdAt:serverTimestamp()});setNote("");}catch{setError("Request could not be sent.");}finally{setBusy(false);}}
 async function decide(id:string,status:string){if(!db)return;try{await updateDoc(doc(db,"collaborationRequests",id),{status});}catch{setError("Could not update request.");}}
 return <section className={styles.sidePanel}><h2>Project collaboration</h2>{error&&<p role="alert">{error}</p>}{owner?<>{items.map(r=><div key={r.id} className="border-b py-3"><strong>{social.people.find(p=>p.uid===r.requesterId)?.name||"CodeFolio member"}</strong><p className="break-words">{r.note}</p><p>{r.status}</p>{r.status==="pending"&&<div className="flex gap-2"><button className={styles.primary} onClick={()=>void decide(r.id,"accepted")}>Accept</button><button className={styles.secondary} onClick={()=>void decide(r.id,"declined")}>Decline</button></div>}</div>)}{!items.length&&<p>No collaboration requests yet.</p>}</>:items.length?<p>Your request: {items[0].status}</p>:<><textarea className="w-full border rounded p-2 my-3" aria-label="Collaboration proposal" placeholder="Describe how you can contribute" maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/><button className={styles.primary} disabled={busy||!note.trim()} onClick={()=>void submit()}>Request collaboration</button></>}</section>;
}
