import { NextRequest, NextResponse } from "next/server";

type Kind = "people" | "repositories" | "topics";
type Person = { id: number; login: string; avatar_url: string; html_url: string; name?: string | null; bio?: string | null; location?: string | null };
type Repository = { id: number; full_name: string; html_url: string; description: string | null; language: string | null; stargazers_count: number; forks_count: number; open_issues_count: number; updated_at: string };
type Topic = { name: string; display_name: string | null; short_description: string | null };
type SearchItem = Person | Repository | Topic;
type Result = { items: SearchItem[]; total: number; nextPage: number | null; incomplete: boolean; profilesIncomplete: boolean };
const cache = new Map<string, { expires: number; value: Result }>();
const profiles = new Map<string, { expires: number; value: Person }>();
const pending = new Map<string, Promise<Result>>();
const PAGE_SIZE = 8;

class GitHubError extends Error {
  constructor(public status: number, message: string, public retryAfter?: string) { super(message); }
}
async function github<T>(path: string): Promise<T> {
  const token = process.env.GITHUB_TOKEN;
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  if (token) headers.Authorization = "Bearer " + token;
  const send = () => fetch("https://api.github.com" + path, { headers, cache: "no-store", signal: AbortSignal.timeout(12000) });
  let response = await send();
  if (response.status === 401 && token) { delete headers.Authorization; response = await send(); }
  if (!response.ok) {
    const limited = response.status === 429 || (response.status === 403 && (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after")));
    const reset = Number(response.headers.get("x-ratelimit-reset"));
    const retry = response.headers.get("retry-after") || (reset > 0 ? String(Math.max(1, Math.ceil(reset - Date.now()/1000))) : "60");
    throw new GitHubError(limited ? 429 : 502, limited ? "GitHub search rate limit reached. Try again later." : "GitHub could not complete the request. Try again later.", limited ? retry : undefined);
  }
  return response.json() as Promise<T>;
}
function put<T>(store: Map<string, { expires: number; value: T }>, key: string, value: T, ttl: number) {
  if (store.size >= 300) { const first = store.keys().next().value; if (first !== undefined) store.delete(first); }
  store.set(key, { expires: Date.now() + ttl, value });
}
async function hydrate(person: Person): Promise<Person> {
  const key = person.login.toLowerCase();
  const cached = profiles.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;
  const p = await github<Person>("/users/" + encodeURIComponent(person.login));
  const value = { id: p.id, login: p.login, avatar_url: p.avatar_url, html_url: p.html_url, name: p.name, bio: p.bio, location: p.location };
  put(profiles, key, value, 300000);
  return value;
}
async function search(kind: Kind, term: string, page: number): Promise<Result> {
  const endpoint = kind === "people" ? "users" : kind;
  const query = kind === "people" && !term ? "followers:>50 type:user" : term + (kind === "people" ? " in:login,name type:user" : kind === "repositories" ? " in:name,description is:public" : "");
  const params = new URLSearchParams({ q: query, per_page: String(PAGE_SIZE), page: String(page) });
  if (kind === "people" && !term) { params.set("sort", "followers"); params.set("order", "desc"); }
  const result = await github<{ total_count: number; incomplete_results: boolean; items: SearchItem[] }>("/search/" + endpoint + "?" + params);
  let items = result.items;
  let profilesIncomplete = false;
  if (kind === "people") {
    const users = items as Person[];
    const enriched: Person[] = [];
    for (let index = 0; index < users.length; index += 4) {
      const group = await Promise.allSettled(users.slice(index, index + 4).map(hydrate));
      group.forEach((entry, i) => {
        if (entry.status === "fulfilled") enriched.push(entry.value);
        else { profilesIncomplete = true; enriched.push(users[index + i]); }
      });
      if (group.some(entry => entry.status === "rejected" && entry.reason instanceof GitHubError && entry.reason.status === 429)) {
        enriched.push(...users.slice(index + 4)); profilesIncomplete = true; break;
      }
    }
    items = enriched;
  } else if (kind === "repositories") {
    items = (items as Repository[]).map(({ id, full_name, html_url, description, language, stargazers_count, forks_count, open_issues_count, updated_at }) => ({ id, full_name, html_url, description, language, stargazers_count, forks_count, open_issues_count, updated_at }));
  } else {
    items = (items as Topic[]).map(({ name, display_name, short_description }) => ({ name, display_name, short_description }));
  }
  return { items, total: result.total_count, nextPage: items.length === PAGE_SIZE && page * PAGE_SIZE < Math.min(result.total_count, 1000) ? page + 1 : null, incomplete: result.incomplete_results, profilesIncomplete };
}
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const kind = params.get("kind") || "people";
  const term = (params.get("q") || "").trim().replace(/^@/, "");
  const page = Number(params.get("page") || "1");
  if (!["people", "repositories", "topics"].includes(kind) || (term.length === 0 ? kind !== "people" : term.length < 2 || !/^[\p{L}\p{N}\s._+'#-]+$/u.test(term)) || term.length > 120 || !Number.isInteger(page) || page < 1 || page > 125) {
    return NextResponse.json({ error: "Enter 2–120 characters using a name, username or search keywords." }, { status: 400 });
  }
  const key = JSON.stringify([kind, term.toLowerCase(), page]);
  const existing = cache.get(key);
  if (existing && existing.expires > Date.now()) return NextResponse.json(existing.value);
  try {
    let task = pending.get(key);
    if (!task) {
      task = search(kind as Kind, term, page);
      pending.set(key, task);
    }
    const result = await task;
    put(cache, key, result, result.profilesIncomplete ? 30000 : 120000);
    return NextResponse.json(result);
  } catch (error) {
    const status = error instanceof GitHubError ? error.status : 502;
    const headers: Record<string, string> = {};
    if (error instanceof GitHubError && error.retryAfter) headers["Retry-After"] = error.retryAfter;
    return NextResponse.json({ error: error instanceof GitHubError ? error.message : "GitHub search is temporarily unavailable." }, { status, headers });
  } finally { pending.delete(key); }
}
