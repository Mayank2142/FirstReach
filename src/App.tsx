import { Hero } from "./Hero";
import firstReachLogo from "./assets/firstreach-logo.png";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { readCatalog, type Catalog } from "./domain/catalog";
import { emptyProfile, findCampusMatches, rankFounders, samples, type Profile } from "./domain/matching";
import { captureDraft, createDraft, reviseDraft, type Draft } from "./domain/outreach";
import { outreachId, recordOutreach, testRecipients } from "./domain/pipeline";
import { Background } from "./pages/Background";
import { CampusMatches, FounderDetail, Matches } from "./pages/Discovery";
import { Login } from "./pages/Login";
import { DraftPage, Tracker } from "./pages/Outreach";
import { Opportunities, OpportunityDetail, OutreachPipeline } from "./pages/Pipeline";
import { getApolloProfile, getOwnerTestConfigured, getReviewedEmail } from "./services/api";
import { authErrorMessage, firebaseAuth } from "./services/auth";
import { accountWorkspaceKey, loadWorkspace, newWorkspace, reviewerWorkspaceKey, saveWorkspace } from "./storage/workspace";
import { WorkspaceSync } from "./ui/WorkspaceSync";
import { usableContact } from "./ui/ContactEvidence";
import { EmptyState, Link, Navigation, workspaceHref, workspacePath } from "./ui/navigation";

const reviewer = import.meta.env.MODE === "reviewer";

export function App() {
  const [user, setUser] = useState<User | null | undefined>(!reviewer && firebaseAuth ? undefined : null);
  const [signingOut, setSigningOut] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [route, setRoute] = useState(() => workspacePath(window.location.pathname));

  useEffect(() => {
    if (!reviewer && firebaseAuth) return onAuthStateChanged(firebaseAuth, setUser);
  }, []);

  useEffect(() => {
    const onHistory = () => setRoute(workspacePath(window.location.pathname));
    addEventListener("popstate", onHistory);
    return () => removeEventListener("popstate", onHistory);
  }, []);

  useEffect(() => {
    if (reviewer) return;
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
    const href = workspaceHref(path);
    if (window.location.pathname !== href) window.history.pushState({}, "", href);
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
  const workspaceRoute = reviewer && ["/", "/demo", "/login"].includes(route) ? "/matches" : route;
  const isMatchRoute = /^\/(?:matches|founders|drafts|opportunities)(?:\/|$)/.test(workspaceRoute);

  if (route === "/" && !reviewer) return <Hero navigate={navigate} signedIn={Boolean(user)} />;
  return <Navigation.Provider value={navigate}>
    {!reviewer && <div className="workspace-cinema" aria-hidden="true"><video autoPlay muted loop playsInline src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260328_115001_bcdaa3b4-03de-47e7-ad63-ae3e392c32d4.mp4" /></div>}
    <a href="#main" className="skip-link">Skip to content</a>
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="wordmark" aria-label="FirstReach home"><img className="logo-mark" src={firstReachLogo} alt="" width={32} height={32} />FirstReach</Link>
        {(reviewer || user) && <>
          <nav aria-label="Main navigation">
            <Link to="/background" aria-current={route === "/background" ? "page" : undefined}>Background</Link>
            <Link to="/matches" aria-current={isMatchRoute ? "page" : undefined}>Matches</Link>
            <Link to="/tracker" aria-current={route === "/tracker" ? "page" : undefined}>Tracker</Link>
          </nav>
          {reviewer ? <span className="account-identity">Reviewer demo</span> : <div className="account-controls">
            <span className="account-identity" title={accountName}>{accountName}</span>
            <button type="button" className="button secondary" disabled={signingOut} onClick={() => void signOutAccount()}>Sign out</button>
          </div>}
        </>}
      </div>
    </header>
    <main id="main" tabIndex={-1} className="shell">
      {sessionError && <p className="notice error" role="alert">{sessionError}</p>}
      {reviewer ? <WorkspaceApp mode={{ kind: "reviewer" }} route={workspaceRoute} navigate={navigate} />
        : user === undefined ? <p role="status">Checking your session.</p>
        : !user ? <Login />
        : route !== "/login" && <WorkspaceApp key={user.uid} mode={{ kind: "account", account: user }} route={route} navigate={navigate} />}
    </main>
  </Navigation.Provider>;
}

type WorkspaceMode = { kind: "reviewer" } | { kind: "account"; account: User };

function WorkspaceApp({ mode, route, navigate }: {
  mode: WorkspaceMode; route: string; navigate: (path: string) => void;
}) {
  const account = mode.kind === "account" ? mode.account : undefined;
  const storageKey = account ? accountWorkspaceKey(firebaseAuth?.app.options.projectId ?? "", account.uid) : reviewerWorkspaceKey;
  const [initialWorkspace] = useState(() => loadWorkspace(storageKey, account ? null : samples.engineering));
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
    if (account) void getOwnerTestConfigured().then((configured) => { if (!controller.signal.aborted) setOwnerTestConfigured(configured); });
    return () => controller.abort();
  }, [mode.kind]);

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
  const opportunityRoute = route.match(/^\/opportunities\/([\w-]+)(?:\/founders\/([\w-]+))?$/);
  const opportunity = workspace.opportunities.find((item) => item.id === opportunityRoute?.[1]);
  const founderId = campusDetailId ?? opportunityRoute?.[2] ?? route.match(/^\/founders\/([\w-]+)$/)?.[1];
  const draftId = route.match(/^\/drafts\/([\w-]+)$/)?.[1];
  const match = (campusDetailId ? campusMatches : matches).find((item) => item.founder.id === founderId &&
    (!opportunityRoute || item.company.id === opportunity?.companyId));
  const draft = workspace.drafts.find((item) => item.id === draftId);
  const draftMatch = draft && matches.find((item) => item.founder.id === draft.founderId);
  const contextId = opportunity?.id;
  const savedDraft = workspace.drafts.find((item) => item.founderId === founderId && item.opportunityId === contextId);
  const pastDraftIds = new Set([...workspace.captures, ...workspace.gmailAttempts, ...workspace.ownerAttempts]
    .filter((item) => item.founderId === founderId).map((item) => item.draftId));
  const previousDraftId = workspace.drafts.find((item) => pastDraftIds.has(item.id))?.id;
  const contactRoutes = (catalog?.contacts ?? []).filter((item) => item.founderId === (draft?.founderId ?? founderId));
  const revealEmail = account ? async (contactId: string) => getReviewedEmail(contactId, await account.getIdToken()) : undefined;
  const needsCatalog = route === "/matches" || route === "/matches/campus" || route === "/opportunities" || Boolean(founderId || opportunityRoute);
  let page: ReactNode;

  if (route === "/background") page = <Background profile={workspace.profile} catalog={catalog} onConfirm={confirm} reviewer={!account} />;
  else if (route === "/tracker") page = <>
    {account && firebaseAuth && <WorkspaceSync app={firebaseAuth.app} uid={account.uid} workspace={workspace} onRestore={setWorkspace} />}
    <Tracker captures={workspace.captures} attempts={workspace.ownerAttempts}
    gmailAttempts={workspace.gmailAttempts} matches={matches}
    onGmailReply={account ? (attempt) => setWorkspace(state => ({ ...state,
      outreach: recordOutreach(state.outreach, attempt.founderId,
        state.drafts.find(draft => draft.id === attempt.draftId)?.opportunityId, "replied"),
    })) : undefined}
    pipeline={workspace.outreach.length > 0 && <OutreachPipeline records={workspace.outreach} opportunities={workspace.opportunities} drafts={workspace.drafts}
      matches={matches} reviewer={!account} onChange={(id, changes) => setWorkspace((state) => ({
        ...state, outreach: state.outreach.map((item) => item.id === id ? { ...item, ...changes } : item),
      }))} />}
    onReply={(id) => setWorkspace((state) => {
      const captured = state.captures.find((item) => item.id === id);
      if (!captured) return state;
      const source = state.drafts.find((item) => item.id === captured.draftId);
      return { ...state, captures: state.captures.map((item) => item.id === id ? { ...item, demoStage: "replied" } : item),
        outreach: account ? state.outreach : recordOutreach(state.outreach, captured.founderId, source?.opportunityId, "replied") };
    })}
    onNote={(id, note) => setWorkspace((state) => ({ ...state, captures: state.captures.map((item) => item.id === id ? { ...item, note } : item) }))}
    onReceipt={(id) => setWorkspace((state) => ({ ...state, ownerAttempts: state.ownerAttempts.map((item) =>
      item.id === id ? { ...item, state: "received_confirmed" } : item) }))} />
    </>;
  else if (draft) page = <DraftPage key={draft.id} draft={draft} match={draftMatch}
    evidence={catalog?.catalogVersion === draft.catalogVersion ? draftMatch?.evidence.find((item) => item.id === draft.evidenceId) : undefined}
    ownerTestConfigured={ownerTestConfigured}
    contacts={contactRoutes} revealEmail={revealEmail} contactsReady={catalogState !== "loading"}
    hasEarlierOutreach={[...workspace.captures, ...workspace.ownerAttempts, ...workspace.gmailAttempts]
      .some((item) => item.founderId === draft.founderId && item.draftId !== draft.id)}
    opportunity={workspace.opportunities.find((item) => item.id === draft.opportunityId)}
    account={account} gmailAttempts={workspace.gmailAttempts}
    onGmailAttempt={(attempt) => setWorkspace((state) => ({ ...state, gmailAttempts: [attempt, ...state.gmailAttempts],
      outreach: attempt.state === "sent" ? recordOutreach(state.outreach, draft.founderId, draft.opportunityId, "sent") : state.outreach,
    }))}
    onChange={(changes) => setWorkspace((state) => ({ ...state, drafts: state.drafts.map((item) => item.id === draft.id ? reviseDraft(item, changes) : item) }))}
    onCapture={() => {
      setWorkspace((state) => ({ ...state, captures: captureDraft(draft, state.captures),
        outreach: recordOutreach(state.outreach, draft.founderId, draft.opportunityId, "captured") }));
      navigate("/tracker");
    }}
    onAttempt={(attempt) => setWorkspace((state) => ({ ...state, ownerAttempts: [attempt, ...state.ownerAttempts],
      outreach: attempt.state === "provider_accepted" ? recordOutreach(state.outreach, draft.founderId, draft.opportunityId, "test_sent") : state.outreach,
    }))} />;
  else if (needsCatalog && catalogState === "loading") {
    page = <section className="panel content-panel" role="status">Loading founders…</section>;
  } else if (needsCatalog && catalogState === "error") {
    page = <EmptyState title="The profile list couldn't load" action={<button className="button secondary" onClick={() => window.location.reload()}>Try again</button>}>
      You can still open your saved drafts in the tracker.
    </EmptyState>;
  } else if (route === "/matches" && catalog) page = <Matches matches={matches} profile={workspace.profile} onPrepare={(ids) => {
    const profile = workspace.profile;
    if (!profile) return 0;
    const eligible = matches.filter(({ founder }) => ids.includes(founder.id) && !workspace.drafts.some((draft) =>
      draft.founderId === founder.id && !draft.opportunityId && (draft.intent ?? "intro") === "intro")).slice(0, 10);
    const prepared = eligible.map((match) => {
      const contactId = catalog.contacts?.find((item) => item.founderId === match.founder.id && usableContact(item))?.id;
      const draft = createDraft(match, profile, catalog.catalogVersion, { contactId });
      return account ? draft : { ...draft, testRecipient: testRecipients[0] };
    });
    setWorkspace((state) => ({
      ...state, drafts: [...prepared, ...state.drafts],
      outreach: prepared.reduce((items, draft) => recordOutreach(items, draft.founderId, undefined, "drafted"), state.outreach),
    }));
    return prepared.length;
  }} />;
  else if (route === "/matches/campus") page = <CampusMatches matches={campusMatches} school={school} />;
  else if (route === "/opportunities" && catalog) page = <Opportunities catalog={catalog} reviewer={reviewer} items={workspace.opportunities} onSave={(item) => {
    setWorkspace((state) => state.opportunities.some((existing) => existing.id === item.id)
      ? state : { ...state, opportunities: [item, ...state.opportunities] });
    navigate("/opportunities/" + item.id);
  }} />;
  else if (opportunity && !founderId && catalog) page = <OpportunityDetail opportunity={opportunity} catalog={catalog}
    profile={workspace.profile ?? emptyProfile} matches={matches} onChange={(changes) => setWorkspace((state) => ({
      ...state, opportunities: state.opportunities.map((item) => item.id === opportunity.id
        ? { ...item, ...changes, updatedAt: new Date().toISOString() } : item),
    }))} />;
  else if (match && catalog) page = <FounderDetail key={outreachId(match.founder.id, contextId)} match={match} profile={workspace.profile}
    lookupApollo={account ? async () => getApolloProfile(match.founder.id, await account.getIdToken()) : undefined}
    backTo={opportunity ? "/opportunities/" + opportunity.id : campusDetailId ? "/matches/campus" : "/matches"}
    contacts={contactRoutes} revealEmail={revealEmail} savedDraftId={savedDraft?.id} previousDraftId={previousDraftId}
    shortlisted={workspace.outreach.some((item) => item.id === outreachId(match.founder.id, contextId))}
    onShortlist={() => setWorkspace((state) => ({
      ...state, outreach: recordOutreach(state.outreach, match.founder.id, contextId, "saved"),
    }))}
    onDraft={(intent) => {
    if (!workspace.profile || (intent === "follow_up" && !previousDraftId)) return;
    const draft = createDraft(match, workspace.profile, catalog.catalogVersion, {
      intent, opportunity, previousDraftId: intent === "follow_up" ? previousDraftId : undefined,
      contactId: contactRoutes.find(usableContact)?.id,
    });
    const next: Draft = account ? draft : { ...draft, testRecipient: testRecipients[0] };
    setWorkspace((state) => ({ ...state, drafts: [next, ...state.drafts],
      outreach: recordOutreach(state.outreach, next.founderId, next.opportunityId, "drafted") }));
    navigate(`/drafts/${next.id}`);
  }} />;
  else page = <EmptyState title={draftId ? "Draft not found" : "Page not found"} action={<Link to="/matches" className="button primary">Go to matches</Link>}>
    Open a profile from the reviewed list to start a draft.
  </EmptyState>;

  return <>
    {restricted && <p className="notice error" role="status">Browser storage is blocked. Your changes may be lost after a refresh.</p>}
    {!account && <div className="list-heading">
      <span>Reviewer demo · Sample profile and test drafts</span>
      <div className="sample-actions">
        <button className="button secondary" onClick={() => confirm(samples.campus, "campus")}>Try campus sample</button>
        <button className="button text-button" onClick={() => {
          setWorkspace(newWorkspace(samples.engineering));
          navigate("/matches");
        }}>Reset demo</button>
      </div>
    </div>}
    {page}
  </>;
}
