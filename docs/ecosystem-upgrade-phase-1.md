# Developer ecosystem upgrade — phase 1

This draft changes the search flow without replacing the existing workspace, profile, feed, project, or authentication modules.

## Implemented
- Public GitHub REST search for people (login/name), repositories and topics, independent of Firestore membership.
- Server-side optional GITHUB_TOKEN, bounded in-memory TTL caches, request coalescing, input checks, timeout and rate-limit error responses. Public results only; no GitHub write permissions needed.
- Bounded public profile enrichment, source labels, debounced search, request cancellation, pagination with Load more and intersection-based infinite scroll.
- Preserve existing CodeFolio member/project results, suppress preview fixtures in search, remove fabricated mobile trending search suggestions and arbitrary developer tiers in legacy navbar search.
- Existing public profile route is reused; GitHub link remains available if the internal profile cannot load.

## Remaining / release blockers
- GitHub search supports GitHub's indexed matching semantics, not guaranteed arbitrary substring matching. GitHub limits search results to 1,000.
- Cache and existing middleware rate limit are per instance, not distributed. Unauthenticated API quotas are small; configure a server-only public-read token. Profile enrichment can be incomplete under rate limits.
- Legacy navbar quick search still requires runtime regression testing.
- Registered directory recommendations, repository rankings/explore, social audit, project collaboration and career tools are not implemented in this change.
- The existing preview fixtures outside search and permissive Firestore user reads require a separate migration/security review. Do not deploy private profile data in publicly readable documents.
- No real HTTP API, lint, TypeScript or production build verification was possible in the editing environment. Run npm ci, npm run lint, npx tsc --noEmit and npm run build; test search with actual accounts and Firebase config before merging.
