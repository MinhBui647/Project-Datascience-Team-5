"""Fail-closed publication audit. No payloads, matched secrets or URLs are printed.

The audit checks the index and EVERY ancestor tree of the selected commits, not
just a diff or the objects Git happens to transfer. It applies to all push targets.
This is a configured-clone guard, not a server-side or universal secrecy guarantee.
"""

from __future__ import annotations

import argparse
import fnmatch
import json
from pathlib import Path
import re
import subprocess
import sys


def git(repo, *args):
    result = subprocess.run(["git", "--no-replace-objects", "-C", str(repo), *args], capture_output=True)
    if result.returncode:
        # Git diagnostics can contain credential-bearing remote URLs.
        raise RuntimeError(f"Git inspection failed: {args[0]}")
    return result.stdout


class Objects:
    def __init__(self, repo):
        self.proc = subprocess.Popen(
            ["git", "--no-replace-objects", "-C", str(repo), "cat-file", "--batch"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        )

    def read(self, oid, limit=None):
        if not re.fullmatch(r"[0-9a-fA-F]{40,64}", oid):
            raise RuntimeError("Invalid object ID")
        self.proc.stdin.write(oid.encode("ascii") + b"\n")
        self.proc.stdin.flush()
        header = self.proc.stdout.readline().split()
        if len(header) != 3:
            raise RuntimeError("Missing or unreadable Git object")
        kind, size = header[1], int(header[2])
        if limit is not None and size > limit:
            remaining = size
            while remaining:
                block = self.proc.stdout.read(min(remaining, 1 << 20))
                if not block:
                    raise RuntimeError("Incomplete oversized Git object")
                remaining -= len(block)
            if self.proc.stdout.read(1) != b"\n":
                raise RuntimeError("Invalid object terminator")
            return kind, None
        body = self.proc.stdout.read(size)
        if len(body) != size or self.proc.stdout.read(1) != b"\n":
            raise RuntimeError("Incomplete Git object")
        return kind, body

    def close(self):
        self.proc.stdin.close()
        self.proc.stdout.close()
        self.proc.wait()


class Audit:
    def __init__(self, repo, policy):
        self.repo = Path(repo)
        self.policy = policy
        self.objects = Objects(repo)
        self.trees = {}
        self.visited = set()
        self.blobs = set()
        self.findings = {}
        self.commits_checked = 0

    def issue(self, path, reason):
        self.findings.setdefault(path, set()).add(reason)

    def private(self, path):
        path = path.casefold()
        if path in [p.casefold() for p in self.policy["allow_private_paths"]]:
            return False
        return any(fnmatch.fnmatchcase(path, p.casefold()) for p in self.policy["private_globs"])

    def entry(self, mode, oid, path):
        if self.private(path):
            self.issue(path, "local_only_path")
            return
        if mode == "160000":
            self.issue(path, "submodule_requires_separate_publication_review")
            return
        if mode == "120000":
            self.issue(path, "symlink_requires_separate_publication_review")
            return
        context = path.casefold().startswith(("pipeline/", "crawlers/"))
        key = (oid, context)
        if key in self.blobs:
            # Content findings must still be attributed to every alias/path.
            for reason in self.blob_reasons[key]:
                self.issue(path, reason)
            return
        self.blobs.add(key)
        kind, body = self.objects.read(oid, self.policy["max_public_blob_bytes"])
        if kind != b"blob":
            raise RuntimeError("Expected blob")
        reasons = []
        if body is None:
            reasons.append("large_blob_requires_publication_review")
        else:
            text = body.decode("utf-8", errors="replace")
            patterns = dict(self.policy["secret_patterns"])
            if context:
                patterns.update(self.policy["pipeline_content_patterns"])
            for label, expression in patterns.items():
                if re.search(expression, text, re.I):
                    reasons.append(label)
        self.blob_reasons[key] = reasons
        for reason in reasons:
            self.issue(path, reason)

    def index(self):
        for entry in git(self.repo, "ls-files", "--stage", "-z").split(b"\0"):
            if not entry:
                continue
            meta, name = entry.split(b"\t", 1)
            mode, oid, stage = meta.decode("ascii").split()
            if stage != "0":
                raise RuntimeError("Unmerged index")
            self.entry(mode, oid, name.decode("utf-8", errors="strict"))

    def tree(self, oid, prefix=""):
        key = (oid, prefix)
        if key in self.visited:
            return
        self.visited.add(key)
        if oid not in self.trees:
            kind, raw = self.objects.read(oid)
            if kind != b"tree":
                raise RuntimeError("Expected tree")
            entries, pos, oid_bytes = [], 0, len(oid) // 2
            while pos < len(raw):
                space = raw.index(b" ", pos)
                end = raw.index(b"\0", space)
                mode = raw[pos:space].decode("ascii")
                name = raw[space + 1:end].decode("utf-8", errors="strict")
                child = raw[end + 1:end + 1 + oid_bytes].hex()
                entries.append((mode, child, name))
                pos = end + 1 + oid_bytes
            self.trees[oid] = entries
        for mode, child, name in self.trees[oid]:
            path = prefix + name
            if mode == "40000":
                prefix_cf = (path + "/").casefold()
                has_allowed_descendant = any(
                    allowed.casefold().startswith(prefix_cf) for allowed in self.policy["allow_private_paths"]
                )
                if not has_allowed_descendant and (self.private(path) or self.private(path + "/")):
                    self.issue(path + "/", "local_only_path")
                else:
                    self.tree(child, path + "/")
            else:
                self.entry(mode, child, path)

    def history(self, refs=None, all_refs=False):
        if git(self.repo, "rev-parse", "--is-shallow-repository").strip() == b"true":
            raise RuntimeError("A complete history is required")
        grafts = git(self.repo, "rev-parse", "--git-path", "info/grafts").decode().strip()
        grafts = Path(grafts) if Path(grafts).is_absolute() else self.repo / grafts
        if grafts.exists():
            raise RuntimeError("History grafts require manual review")
        args = ["rev-list", "--all"] if all_refs else ["rev-list", *refs]
        for oid in git(self.repo, *args).decode("ascii").splitlines():
            kind, commit = self.objects.read(oid)
            if kind != b"commit" or not commit.startswith(b"tree "):
                raise RuntimeError("Expected commit")
            root = commit.split(b"\n", 1)[0][5:].decode("ascii")
            self.tree(root)
            self.commits_checked += 1

    def report(self):
        return {
            "ok": not self.findings,
            "commits_checked": self.commits_checked,
            "findings": [{"path": p, "reasons": sorted(v)} for p, v in sorted(self.findings.items())],
        }

    def run(self, refs=None, all_refs=False, index=False):
        self.blob_reasons = {}
        try:
            if index:
                self.index()
            if refs or all_refs:
                self.history(refs, all_refs)
            return self.report()
        finally:
            self.objects.close()


def push_tips(stream):
    tips = []
    for line in stream:
        parts = line.split()
        if len(parts) != 4:
            raise RuntimeError("Malformed pre-push update")
        oid = parts[1]
        if not re.fullmatch(r"[0-9a-fA-F]{40,64}", oid):
            raise RuntimeError("Invalid push object ID")
        if set(oid) != {"0"}:
            tips.append(oid)
    return tips


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--ref", action="append", default=[])
    parser.add_argument("--all-refs", action="store_true")
    parser.add_argument("--index", action="store_true")
    parser.add_argument("--pre-push", action="store_true")
    parser.add_argument("--json", type=Path)
    args = parser.parse_args(argv)
    try:
        policy = json.loads((args.repo / ".github/public-boundary.json").read_text(encoding="utf-8"))
        refs = push_tips(sys.stdin) if args.pre_push else args.ref
        if args.pre_push and not refs:
            return 0  # Ref deletion transfers no source history.
        if not refs and not args.all_refs and not args.index:
            refs = ["HEAD"]
        # Peel annotated tags; tags pointing to non-commits are deliberately denied.
        refs = [git(args.repo, "rev-parse", "--verify", ref + "^{commit}").decode("ascii").strip() for ref in refs]
        report = Audit(args.repo, policy).run(refs, args.all_refs, args.index or args.pre_push)
        if args.json:
            args.json.parent.mkdir(parents=True, exist_ok=True)
            args.json.write_text(json.dumps(report, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")
        print(f"Public boundary: {'PASS' if report['ok'] else 'BLOCKED'}; "
              f"{report['commits_checked']} commits, {len(report['findings'])} flagged paths")
        for item in report["findings"][:12]:
            print(f"  {item['path']}: {', '.join(item['reasons'])}")
        if len(report["findings"]) > 12:
            print("  Additional paths omitted; use --json for the complete local report.")
        return 0 if report["ok"] else 1
    except Exception as exc:
        detail = str(exc) if isinstance(exc, RuntimeError) else "inspection failed"
        print(f"Public boundary: BLOCKED ({type(exc).__name__}); {detail}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
