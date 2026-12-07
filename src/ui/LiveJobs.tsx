import { useEffect, useState } from "react";
import { isObject, type Catalog } from "../domain/catalog";

type Listing = { id: string; companyId: string; title: string; location: string; url: string };
type Feed = { checkedAt: string; jobs: Listing[]; unavailableBoards?: number };

function readFeed(value: unknown): Feed {
  if (!isObject(value) || typeof value.checkedAt !== "string" || !Number.isFinite(Date.parse(value.checkedAt)) ||
    !Array.isArray(value.jobs) || !value.jobs.every(job => isObject(job) &&
      ["id", "companyId", "title", "location", "url"].every(field => typeof job[field] === "string") &&
      /^https:\/\/jobs\.ashbyhq\.com\/[a-z0-9-]+\/[a-f0-9-]{36}\/?$/i.test(String(job.url)))) {
    throw new Error("Invalid job listings.");
  }
  return value as Feed;
}

async function requestFeed(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Job listings are unavailable.");
  return readFeed(await response.json());
}

export function LiveJobs({ catalog, reviewer, onSelect }: {
  catalog: Catalog; reviewer: boolean; onSelect: (job: Listing) => void;
}) {
  const [feed, setFeed] = useState<Feed>();
  const [state, setState] = useState<"loading" | "live" | "snapshot" | "error">("loading");
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const controller = new AbortController();
    async function load() {
      if (!reviewer && import.meta.env.MODE === "hosted") {
        try {
          const live = await requestFeed("/api/jobs", controller.signal);
          setFeed(live);
          setState("live");
          return;
        } catch {
          if (controller.signal.aborted) return;
        }
      }
      try {
        setFeed(await requestFeed("/catalog/jobs.json", controller.signal));
        setState("snapshot");
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [expanded, reviewer]);

  return <section className="panel content-panel login-form pipeline-section" aria-label="Company job boards">
    <h2>Company job boards</h2>
    {!expanded && <button className="button secondary" onClick={() => setExpanded(true)}>Browse company listings</button>}
    {expanded && state === "loading" && <p role="status">Checking listings.</p>}
    {state === "error" && <p>Listings are unavailable. You can still save a posting below.</p>}
    {feed && <>
      <p>{state === "live" ? "Published by participating company boards" : "Reviewed snapshot"} · Checked {feed.checkedAt.slice(0, 10)}.
        {state === "snapshot" && " Check the original posting before applying."}
        {!!feed.unavailableBoards && " Some boards were unavailable."}</p>
      {!feed.jobs.length && <p>No India-based listings were reported by the boards that responded.</p>}
      <ul className="stack">
        {feed.jobs.map(job => {
          const company = catalog.companies.find(candidate => candidate.id === job.companyId);
          if (!company) return null;
          return <li key={job.id}>
            <a className="source" href={job.url} target="_blank" rel="noreferrer">{job.title}</a>
            <p>{company.name} · {job.location}</p>
            <button className="button secondary" onClick={() => onSelect(job)}>Save role</button>
          </li>;
        })}
      </ul>
    </>}
  </section>;
}
