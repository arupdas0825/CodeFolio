"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";

export function MobileSearchModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  if (!isOpen) return null;
  return <div role="dialog" aria-label="Search CodeFolio" className="fixed inset-0 z-50 bg-slate-950 p-4 md:hidden">
    <form className="flex items-center gap-2" onSubmit={event => { event.preventDefault(); if (!query.trim()) return; router.push("/search?q=" + encodeURIComponent(query.trim())); setQuery(""); onClose(); }}>
      <button type="button" aria-label="Back" onClick={onClose} className="p-2 text-white"><ArrowLeft size={20} /></button>
      <input autoFocus type="search" aria-label="Search developers, repositories or topics" maxLength={120} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search GitHub or CodeFolio" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 p-3 text-white" />
      <button type="submit" aria-label="Search" disabled={!query.trim()} className="p-3 text-cyan-300"><Search size={20} /></button>
    </form>
    <p className="mt-4 text-sm text-slate-400">Search real public GitHub profiles, repositories and topics.</p>
  </div>;
}
