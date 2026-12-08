"use client";
import {useEffect,useState} from "react";
import {collection,onSnapshot,query,where,limit} from "firebase/firestore";
import {db} from "@/lib/firebase";
import {useWorkspace} from "@/components/social/Workspace";
import Link from "next/link";
import styles from "@/components/social/social.module.css";
type Event={id:string;senderId:string;text:string;createdAt?:{seconds:number}};
export default function Notifications(){const {social,requireAuth}=useWorkspace(),uid=social.user?.uid;const [events,setEvents]=useState<Event[]>([]),[error,setError]=useState("");useEffect(()=>{if(!db||!uid)return;return onSnapshot(query(collection(db,"directMessages"),where("recipientId","==",uid),limit(500)),s=>setEvents(s.docs.map(d=>({...d.data(),id:d.id} as Event)).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))),()=>setError("Could not load notifications."));},[uid]);return <main className={styles.content}><header className={styles.pageHeading}><div><h1>Notifications</h1><p>Incoming message activity</p></div></header>{!uid?<button className={styles.primary} onClick={requireAuth}>Sign in</button>:<section className={styles.sidePanel}>{error&&<p role="alert">{error}</p>}{events.map(e=><div key={e.id} className="border-b py-3"><strong>Message from {social.people.find(p=>p.uid===e.senderId)?.name||"a CodeFolio member"}</strong><p className="break-words">{e.text.slice(0,120)}</p><Link href="/messages">Open messages</Link></div>)}{!events.length&&!error&&<p>No incoming message activity.</p>}</section>}</main>;}
