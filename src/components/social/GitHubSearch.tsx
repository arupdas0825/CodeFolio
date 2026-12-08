"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { Search, ArrowUpRight } from "lucide-react";
import { Avatar, Empty, Loading } from "./SocialUI";
import styles from "./social.module.css";

type Kind = "people" | "repositories" | "topics";
type Person = { id: number; login: string; avatar_url: string; html_url: string; name?: string | null; bio?: string | null; location?: string | null };
type Repository = { id: number; full_name: string; html_url: string; description: string | null; language: string | null; stargazers_count: number; forks_count: number; open_issues_count: number; updated_at: string };
type Topic = { name: string; display_name: string | null; short_description: string | null };
type Item = Person | Repository | Topic;
type Result = { items: Item[]; total: number; nextPage: number | null; incomplete: boolean; profilesIncomplete: boolean };
const tabs: { key: Kind; title: string }[] = [{ key: "people", title: "People" }, { key: "repositories", title: "Repositories" }, { key: "topics", title: "Topics" }];
function itemKey(item: Item) { return "id" in item ? String(item.id) : item.name; }

export function GitHubSearch({ initialQuery }: { initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [kind, setKind] = useState<Kind>("people");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const request = useRef<AbortController | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const term = query.trim().replace(/^@/, "");

  const load = useCallback(async (page: number) => {
    if (busy.current || term.length < 2) return;
    busy.current = true;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ q: term, kind, page: String(page) });
      const response = await fetch("/api/github/search?" + params, { signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Search failed. Please retry.");
      if (controller.signal.aborted) return;
      const next = data as Result;
      setResult(previous => {
        if (page === 1 || !previous) return next;
        const unique = new Map(previous.items.map(item => [itemKey(item), item]));
        next.items.forEach(item => unique.set(itemKey(item), item));
        return { ...next, items: [...unique.values()], profilesIncomplete: previous.profilesIncomplete || next.profilesIncomplete };
      });
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Search failed.");
    } finally {
      if (request.current === controller) { busy.current = false; setLoading(false); }
    }
  }, [kind, term]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(1); }, 350);
    return () => { clearTimeout(timer); request.current?.abort(); busy.current = false; request.current = null; };
  }, [load, retry]);

  const nextPage = result?.nextPage;
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !nextPage || loading || error || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); void load(nextPage); }
    }, { rootMargin: "100px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [nextPage, load, loading, error]);

  function reset() {
    request.current?.abort(); request.current = null; busy.current = false;
    setResult(null); setError(""); setLoading(false);
  }

  return <section className={styles.searchSection} aria-label="Public GitHub search">
    <h2>Search public GitHub data</h2>
    <label className={styles.sectionSearch}><Search size={17} /><input type="search" aria-label="GitHub search keywords" value={query} maxLength={120} placeholder="Username, real name, repository or topic" onChange={event => { reset(); setQuery(event.target.value); }} /></label>
    <div className={styles.tabs} aria-label="GitHub result types">{tabs.map(tab => <button key={tab.key} type="button" aria-pressed={kind === tab.key} onClick={() => { if (kind !== tab.key) { reset(); setKind(tab.key); } }}>{tab.title}</button>)}</div>
    <div aria-live="polite" aria-busy={loading}>
      {result && <p className="text-sm text-slate-500 my-3">{result.total.toLocaleString()} GitHub matches{result.total > 1000 ? " (GitHub exposes the first 1,000)" : ""}{result.incomplete ? " · GitHub returned incomplete results" : ""}</p>}
      {result?.profilesIncomplete && <p className="text-sm my-2">Some optional public profile details are unavailable.</p>}
      <div className={styles.networkGrid}>{result?.items.map(item => <article key={itemKey(item)} className={styles.sidePanel}>
        {"login" in item ? <>
          <div className="flex items-center gap-3"><Avatar name={item.name || item.login} src={item.avatar_url} size={44} /><div className="min-w-0"><strong className="break-words">{item.name || item.login}</strong><p className="text-sm break-words">@{item.login}</p><small>Public GitHub profile</small></div></div>
          {item.bio && <p className="my-2 break-words text-sm">{item.bio}</p>}{item.location && <p className="text-sm my-2">{item.location}</p>}
          <div className="flex flex-wrap gap-2 mt-3"><Link className={styles.secondary} href={"/u/" + encodeURIComponent(item.login)}>View Profile</Link><a className={styles.secondary} href={item.html_url} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={14} /></a></div>
        </> : "full_name" in item ? <>
          <strong className="break-all">{item.full_name}</strong><p className="text-sm my-2 break-words">{item.description || "No public description"}</p>
          <p className="text-sm">{item.language || "Language not specified"} · {item.stargazers_count.toLocaleString()} stars · {item.forks_count.toLocaleString()} forks · {item.open_issues_count.toLocaleString()} open issues/PRs</p><p className="text-xs my-2">Updated {item.updated_at.slice(0, 10)}</p>
          <a className={styles.secondary} href={item.html_url} target="_blank" rel="noreferrer">View on GitHub <ArrowUpRight size={14} /></a>
        </> : <><strong className="break-words">{item.display_name || item.name}</strong>{item.short_description && <p className="text-sm my-2 break-words">{item.short_description}</p>}<a className={styles.secondary} href={"https://github.com/topics/" + encodeURIComponent(item.name)} target="_blank" rel="noreferrer">Explore topic <ArrowUpRight size={14} /></a></>}
      </article>)}</div>
      {loading && <Loading />}
      {error && <Empty title={error} action={<button className={styles.secondary} onClick={() => { if (result?.nextPage) void load(result.nextPage); else setRetry(value => value + 1); }}>Retry</button>} />}
      {!loading && !error && result?.items.length === 0 && <Empty title="No public GitHub matches" description="Try a shorter username or different keywords." />}
      {term.length < 2 && <p className="text-sm my-3">Enter at least two characters to search.</p>}
      {nextPage && !error && <><button type="button" className={styles.secondary} disabled={loading} onClick={() => void load(nextPage)}>Load more</button><div ref={sentinel} aria-hidden="true" /></>}
    </div>
  </section>;
}
