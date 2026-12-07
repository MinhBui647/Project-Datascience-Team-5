import { redirect } from "next/navigation";

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstParam(val: string | string[] | undefined): string | null {
  if (typeof val === "string") return val.trim() || null;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0].trim() || null;
  return null;
}

export default async function PrematchAnalystPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const tab = firstParam(sp.tab);
  const mode = firstParam(sp.mode);
  const match = firstParam(sp.match) ?? firstParam(sp.match_id);
  const home = firstParam(sp.home);
  const away = firstParam(sp.away);
  const season = firstParam(sp.season);

  const q = new URLSearchParams();
  q.set("tab", "predict");

  if (tab === "played" || mode === "verify") {
    q.set("mode", "replay");
    if (match) q.set("match", match);
    if (home) q.set("home", home);
    if (away) q.set("away", away);
  } else if (match && mode !== "pair") {
    q.set("match", match);
  } else if (home && away) {
    q.set("home", home);
    q.set("away", away);
  } else if (home) {
    q.set("home", home);
  } else if (away) {
    q.set("away", away);
  }

  if (season) q.set("season", season);
  redirect(`/?${q.toString()}`);
}
