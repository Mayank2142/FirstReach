import { Hero } from "./Hero";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { readCatalog, type Catalog } from "./domain/catalog";
import { emptyProfile, findCampusMatches, rankFounders, type Profile } from "./domain/matching";
import { captureDraft, createDraft, reviseDraft, type Draft } from "./domain/outreach";
import { Background } from "./pages/Background";
import { CampusMatches, FounderDetail, Matches } from "./pages/Discovery";
import { Login } from "./pages/Login";
import { DraftPage, Tracker } from "./pages/Outreach";
import { getOwnerTestConfigured } from "./services/api";
import { authErrorMessage, firebaseAuth } from "./services/auth";
import { accountWorkspaceKey, loadWorkspace, saveWorkspace } from "./storage/workspace";
import { EmptyState, Link, Navigation } from "./ui/navigation";

export function App() {
  const [user, setUser] = useState<User | null | undefined>(firebaseAuth ? undefined : null);
  const [signingOut, setSigningOut] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [route, setRoute] = useState(window.location.pathname);

  useEffect(() => {
    if (firebaseAuth) return onAuthStateChanged(firebaseAuth, setUser);
  }, []);

  useEffect(() => {
    const onHistory = () => setRoute(window.location.pathname);
    addEventListener("popstate", onHistory);
    return () => removeEventListener("popstate", onHistory);
  }, []);

  useEffect(() => {
    if (user === null && route !== "/" && route !== "/login") {
      window.history.replaceState({ afterSignIn: route }, "", "/login");
      setRoute("/login");
    } else if (user && route === "/login") {
      const saved: unknown = window.history.state?.afterSignIn;
      const destination = typeof saved === "string" && /^\/[a-z][\w/-]*$/i.test(saved) && saved !== "/login"
        ? saved : "/background";
      window.history.replaceState({}, "", destination);
      setRoute(destination);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => document.getElementById("main")?.focus({ preventScroll: true }));
    }
  }, [user, route]);

  function navigate(path: string) {
    if (window.location.pathname !== path) window.history.pushState({}, "", path);
    setRoute(path);
    setSessionError("");
    window.scrollTo(0, 0);
    requestAnimationFrame(() => document.getElementById("main")?.focus({ preventScroll: true }));
  }

  async function signOutAccount() {
    if (!firebaseAuth || signingOut) return;
    setSigningOut(true);
    try {
      await signOut(firebaseAuth);
      setUser(null);
      window.history.replaceState({}, "", "/login");
      setRoute("/login");
      setSessionError("");
      window.scrollTo(0, 0);
      requestAnimationFrame(() => document.getElementById("main")?.focus({ preventScroll: true }));
    } catch (error) {
      setSessionError(authErrorMessage(error));
    } finally {
      setSigningOut(false);
    }
  }

  const accountName = user?.email || user?.displayName || "Signed in";
  const isMatchRoute = route === "/matches" || route.startsWith("/matches/campus") || /^\/(?:founders|drafts)\/[\w-]+$/.test(route);

  if (route === "/") return <Hero navigate={navigate} signedIn={Boolean(user)} />;
  return <Navigation.Provider value={navigate}>
    <div className="workspace-cinema" aria-hidden="true"><video autoPlay muted loop playsInline src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260328_115001_bcdaa3b4-03de-47e7-ad63-ae3e392c32d4.mp4" /></div>
    <a href="#main" className="skip-link">Skip to content</a>
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="wordmark" aria-label="FirstReach home"><span aria-hidden="true" className="logo-mark">F</span>FirstReach</Link>
        {user && <>
          <nav aria-label="Main navigation">
            <Link to="/background" aria-current={route === "/background" ? "page" : undefined}>Background</Link>
            <Link to="/matches" aria-current={isMatchRoute ? "page" : undefined}>Matches</Link>
            <Link to="/tracker" aria-current={route === "/tracker" ? "page" : undefined}>Tracker</Link>
          </nav>
          <div className="account-controls">
            <span className="account-identity" title={accountName}>{accountName}</span>
            <button type="button" className="button secondary" disabled={signingOut} onClick={() => void signOutAccount()}>Sign out</button>
          </div>
        </>}
      </div>
    </header>
    <main id="main" tabIndex={-1} className="shell">
      {sessionError && <p className="notice error" role="alert">{sessionError}</p>}
      {user === undefined ? <p role="status">Checking your session.</p>
        : !user ? <Login />
        : route !== "/login" && <WorkspaceApp key={user.uid} account={user} route={route} navigate={navigate} />}
    </main>
  </Navigation.Provider>;
}

function WorkspaceApp({ account, route, navigate }: {
  account: User; route: string; navigate: (path: string) => void;
}) {
  const storageKey = accountWorkspaceKey(firebaseAuth?.app.options.projectId ?? "", account.uid);
  const [initialWorkspace] = useState(() => loadWorkspace(storageKey));
  const [workspace, setWorkspace] = useState(initialWorkspace.data);
  const [restricted, setRestricted] = useState(initialWorkspace.restricted);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogState, setCatalogState] = useState<"loading" | "ready" | "error">("loading");
  const [ownerTestConfigured, setOwnerTestConfigured] = useState(false);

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

  useEffect(() => { setRestricted(!saveWorkspace(workspace, storageKey)); }, [workspace, storageKey]);

  function confirm(profile: Profile, view: "all" | "campus" = "all") {
    setWorkspace((previous) => ({ ...previous, profile }));
    navigate(view === "campus" ? "/matches/campus" : "/matches");
  }

  const matches = useMemo(() => catalog ? rankFounders(catalog, workspace.profile ?? emptyProfile) : [],
    [catalog, workspace.profile]);
  const school = workspace.profile?.school ?? "";
  const campusMatches = useMemo(() => catalog ? findCampusMatches(matches, catalog, school) : [], [catalog, matches, school]);
  const campusDetailId = route.match(/^\/matches\/campus\/([\w-]+)$/)?.[1];
  const founderId = campusDetailId ?? route.match(/^\/founders\/([\w-]+)$/)?.[1];
  const draftId = route.match(/^\/drafts\/([\w-]+)$/)?.[1];
  const match = (campusDetailId ? campusMatches : matches).find((item) => item.founder.id === founderId);
  const draft = workspace.drafts.find((item) => item.id === draftId);
  const draftMatch = draft && matches.find((item) => item.founder.id === draft.founderId);
  const needsCatalog = route === "/matches" || route === "/matches/campus" || Boolean(founderId);
  let page: ReactNode;

  if (route === "/background") page = <Background profile={workspace.profile} catalog={catalog} onConfirm={confirm} />;
  else if (route === "/tracker") page = <Tracker captures={workspace.captures} attempts={workspace.ownerAttempts}
    gmailAttempts={workspace.gmailAttempts} matches={matches}
    onReply={(id) => setWorkspace((state) => ({ ...state, captures: state.captures.map((item) => item.id === id ? { ...item, demoStage: "replied" } : item) }))}
    onNote={(id, note) => setWorkspace((state) => ({ ...state, captures: state.captures.map((item) => item.id === id ? { ...item, note } : item) }))}
    onReceipt={(id) => setWorkspace((state) => ({ ...state, ownerAttempts: state.ownerAttempts.map((item) =>
      item.id === id ? { ...item, state: "received_confirmed" } : item) }))} />;
  else if (draft) page = <DraftPage key={draft.id} draft={draft} match={draftMatch}
    evidence={catalog?.catalogVersion === draft.catalogVersion ? draftMatch?.evidence.find((item) => item.id === draft.evidenceId) : undefined}
    ownerTestConfigured={ownerTestConfigured}
    account={account} gmailAttempts={workspace.gmailAttempts}
    onGmailAttempt={(attempt) => setWorkspace((state) => ({ ...state, gmailAttempts: [attempt, ...state.gmailAttempts] }))}
    onChange={(changes) => setWorkspace((state) => ({ ...state, drafts: state.drafts.map((item) => item.id === draft.id ? reviseDraft(item, changes) : item) }))}
    onCapture={() => {
      setWorkspace((state) => ({ ...state, captures: captureDraft(draft, state.captures) }));
      navigate("/tracker");
    }}
    onAttempt={(attempt) => setWorkspace((state) => ({ ...state, ownerAttempts: [attempt, ...state.ownerAttempts] }))} />;
  else if (needsCatalog && catalogState === "loading") {
    page = <section className="panel content-panel" role="status">Loading founders…</section>;
  } else if (needsCatalog && catalogState === "error") {
    page = <EmptyState title="The founder list couldn't load" action={<button className="button secondary" onClick={() => window.location.reload()}>Try again</button>}>
      You can still open your saved drafts in the tracker.
    </EmptyState>;
  } else if (route === "/matches") page = <Matches matches={matches} profile={workspace.profile} />;
  else if (route === "/matches/campus") page = <CampusMatches matches={campusMatches} school={school} />;
  else if (match && catalog) page = <FounderDetail match={match} profile={workspace.profile}
    backTo={campusDetailId ? "/matches/campus" : "/matches"}
    savedDraftId={workspace.drafts.find((item) => item.founderId === match.founder.id)?.id} onDraft={() => {
    if (!workspace.profile) return;
    const next: Draft = createDraft(match, workspace.profile, catalog.catalogVersion);
    setWorkspace((state) => ({ ...state, drafts: [next, ...state.drafts] }));
    navigate(`/drafts/${next.id}`);
  }} />;
  else page = <EmptyState title={draftId ? "Draft not found" : "Page not found"} action={<Link to="/matches" className="button primary">Go to matches</Link>}>
    Open a founder from the reviewed list to start a draft.
  </EmptyState>;

  return <>
    {restricted && <p className="notice error" role="status">Browser storage is blocked. Your changes may be lost after a refresh.</p>}
    {page}
  </>;
}
