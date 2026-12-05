# Crawler-only repository rules

- Refactor is frozen. Work only on raw crawling and capture/HF upload.
- All runtime business code is inside crawlers/. No pipeline/ or external bet_local dependency.
- Use crawlers/paths.py; default artifacts are in ignored crawlers/.runtime/.
- Preserve remote HF object prefixes. No processing, Silver, features or models.
- crawlers/private_crawlers/ is local-only and versioned via detached
  .local/private_git/private_crawlers.git; never add it to public Git.
- Every source/test/docs/config change must end in a scoped, verified Git commit.
  Preserve unrelated changes and staged paths; no blanket add to absorb them.
- Keep core.hooksPath=.githooks. Do not bypass hooks, weaken publication policy,
  force-add ignored private/data/credentials, or force-push/rewrite remote history.
- Run .githooks/check_public_boundary.py on index and full ancestry before public delivery.
- Push only when authorized. No source-site crawl or HF upload without task authorization.
- Public documentation must describe actual sources and private/public limitations truthfully.
