import { useEffect, useMemo, useState, type ReactNode } from "react";
import { readCatalog, type Catalog } from "./domain/catalog";
import { emptyProfile, rankFounders, type Profile } from "./domain/matching";
import { captureDraft, createDraft, reviseDraft, type Draft } from "./domain/outreach";
import { Background } from "./pages/Background";
import { FounderDetail, Matches } from "./pages/Discovery";
import { DraftPage, Tracker } from "./pages/Outreach";
import { getOwnerTestConfigured } from "./services/api";
import { loadWorkspace, saveWorkspace } from "./storage/workspace";
import { EmptyState, Link, Navigation } from "./ui/navigation";

export function App() {
  const [initialWorkspace] = useState(loadWorkspace);
  const [workspace, setWorkspace] = useState(initialWorkspace.data);
  const [restricted, setRestricted] = useState(initialWorkspace.restricted);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogState, setCatalogState] = useState<"loading" | "ready" | "error">("loading");
  const [ownerTestConfigured, setOwnerTestConfigured] = useState(false);
  const [route, setRoute] = useState(window.location.pathname);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/catalog/v1.json", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Catalog is unavailable.");
        return readCatalog(await response.json());
      })
      .then((data) => { setCatalog(data); setCatalogState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setCatalogState("error"); });
    void getOwnerTestConfigured().then((configured) => { if (!controller.signal.aborted) setOwnerTestConfigured(configured); });
    return () => controller.abort();
  }, []);

  useEffect(() => { setRestricted(!saveWorkspace(workspace)); }, [workspace]);
  useEffect(() => {
    const onHistory = () => setRoute(window.location.pathname);
    addEventListener("popstate", onHistory);
    return () => removeEventListener("popstate", onHistory);
  }, []);

  function navigate(path: string) {
    if (window.location.pathname !== path) window.history.pushState({}, "", path);
    setRoute(path);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => document.getElementById("main")?.focus({ preventScroll: true }));
  }

  function confirm(profile: Profile) {
    setWorkspace((previous) => ({ ...previous, profile }));
    navigate("/matches");
  }

  const matches = useMemo(() => catalog ? rankFounders(catalog, workspace.profile ?? emptyProfile) : [],
    [catalog, workspace.profile]);
  const founderId = route.match(/^\/founders\/([\w-]+)$/)?.[1];
  const draftId = route.match(/^\/drafts\/([\w-]+)$/)?.[1];
  const match = matches.find((item) => item.founder.id === founderId);
  const draft = workspace.drafts.find((item) => item.id === draftId);
  const draftMatch = draft && matches.find((item) => item.founder.id === draft.founderId);
  const isMatchRoute = route === "/matches" || Boolean(founderId) || Boolean(draftId);
  let page: ReactNode;

  if (route === "/") page = <Background profile={workspace.profile} catalog={catalog} onConfirm={confirm} />;
  else if (route === "/tracker") page = <Tracker captures={workspace.captures} attempts={workspace.ownerAttempts} matches={matches}
    onReply={(id) => setWorkspace((state) => ({ ...state, captures: state.captures.map((item) => item.id === id ? { ...item, demoStage: "replied" } : item) }))}
    onNote={(id, note) => setWorkspace((state) => ({ ...state, captures: state.captures.map((item) => item.id === id ? { ...item, note } : item) }))}
    onReceipt={(id) => setWorkspace((state) => ({ ...state, ownerAttempts: state.ownerAttempts.map((item) =>
      item.id === id ? { ...item, state: "received_confirmed" } : item) }))} />;
  else if (draft) page = <DraftPage key={draft.id} draft={draft} match={draftMatch}
    evidence={catalog?.catalogVersion === draft.catalogVersion ? draftMatch?.evidence.find((item) => item.id === draft.evidenceId) : undefined}
    ownerTestConfigured={ownerTestConfigured}
    onChange={(changes) => setWorkspace((state) => ({ ...state, drafts: state.drafts.map((item) => item.id === draft.id ? reviseDraft(item, changes) : item) }))}
    onCapture={() => {
      setWorkspace((state) => ({ ...state, captures: captureDraft(draft, state.captures) }));
      navigate("/tracker");
    }}
    onAttempt={(attempt) => setWorkspace((state) => ({ ...state, ownerAttempts: [attempt, ...state.ownerAttempts] }))} />;
  else if ((route === "/matches" || founderId) && catalogState === "loading") {
    page = <section className="panel content-panel" role="status">Loading founders…</section>;
  } else if ((route === "/matches" || founderId) && catalogState === "error") {
    page = <EmptyState title="The founder list couldn't load" action={<button className="button secondary" onClick={() => window.location.reload()}>Try again</button>}>
      You can still open your saved drafts in the tracker.
    </EmptyState>;
  } else if (route === "/matches") page = <Matches matches={matches} profile={workspace.profile} />;
  else if (match && catalog) page = <FounderDetail match={match} profile={workspace.profile}
    savedDraftId={workspace.drafts.find((item) => item.founderId === match.founder.id)?.id} onDraft={() => {
    if (!workspace.profile) return;
    const next: Draft = createDraft(match, workspace.profile, catalog.catalogVersion);
    setWorkspace((state) => ({ ...state, drafts: [next, ...state.drafts] }));
    navigate(`/drafts/${next.id}`);
  }} />;
  else page = <EmptyState title={draftId ? "Draft not found" : "Page not found"} action={<Link to="/matches" className="button primary">Go to matches</Link>}>
    Open a founder from the reviewed list to start a draft.
  </EmptyState>;

  return <Navigation.Provider value={navigate}>
    <a href="#main" className="skip-link">Skip to content</a>
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="wordmark" aria-label="FirstReach home"><span aria-hidden="true" className="logo-mark">F</span>FirstReach</Link>
        <nav aria-label="Main navigation">
          <Link to="/" aria-current={route === "/" ? "page" : undefined}>Background</Link>
          <Link to="/matches" aria-current={isMatchRoute ? "page" : undefined}>Matches</Link>
          <Link to="/tracker" aria-current={route === "/tracker" ? "page" : undefined}>Tracker</Link>
        </nav>
        <span className="workspace-label"><span aria-hidden="true" /> Local workspace</span>
      </div>
    </header>
    <main id="main" tabIndex={-1} className="shell">
      {restricted && <p className="notice error" role="status">Browser storage is blocked. Your changes may be lost after a refresh.</p>}
      {page}
    </main>
  </Navigation.Provider>;
}
