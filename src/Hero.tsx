import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Globe, Users, Bookmark } from "lucide-react";
import firstReachLogo from "./assets/firstreach-logo.png";
import "./hero.css";

const heroAction = "liquid-glass inline-flex min-h-11 items-center justify-center rounded-full px-5 py-3 text-sm font-medium leading-5 transition-colors sm:px-8";

export function Hero({ navigate, signedIn }: { navigate: (path: string) => void; signedIn: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frame = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fadingOutRef = useRef(false);
  const [manifesto, setManifesto] = useState(false);
  function fade(target: number) {
    cancelAnimationFrame(frame.current);
    const video = videoRef.current;
    if (!video) return;
    const initial = Number(video.style.opacity || 0);
    const start = performance.now();
    function tick(now: number) {
      const progress = Math.min((now - start) / 500, 1);
      video!.style.opacity = String(initial + (target - initial) * progress);
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      videoRef.current?.pause();
    }
    return () => { cancelAnimationFrame(frame.current); clearTimeout(timer.current); };
  }, []);
  return <div className="firstreach-hero min-h-screen bg-black overflow-hidden flex flex-col">
    <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover translate-y-[17%]" style={{ opacity: 0 }} muted autoPlay playsInline
      onPlay={() => { fadingOutRef.current = false; fade(1); }}
      onTimeUpdate={() => { const v = videoRef.current; if (v && v.duration - v.currentTime <= .55 && !fadingOutRef.current) { fadingOutRef.current = true; fade(0); } }}
      onEnded={() => { cancelAnimationFrame(frame.current); const v = videoRef.current; if (!v) return; v.style.opacity = "0"; timer.current = setTimeout(() => { v.currentTime = 0; void v.play().catch(() => { if (v) v.style.opacity = "1"; }); }, 100); }}
      src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260328_115001_bcdaa3b4-03de-47e7-ad63-ae3e392c32d4.mp4" />
    <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-black/60 pointer-events-none" />
    <header className="relative z-20 px-4 py-6 sm:px-6">
      <nav aria-label="Main navigation" className="liquid-glass mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-full px-4 py-3 sm:px-6">
        <div className="flex items-center gap-8">
          <a href="/" className="flex items-center gap-2 text-lg font-semibold" aria-label="FirstReach home"><img className="logo-mark" src={firstReachLogo} alt="" width={32} height={32} />FirstReach</a>
          <div className="hidden md:flex gap-8 text-sm font-medium text-white/80">
            {[["Your background", "/background"], ["Matches", "/matches"], ["Tracker", "/tracker"]].map(([label, path]) =>
              <button key={path} onClick={() => navigate(path)} className="bg-transparent border-0 text-inherit hover:text-white">{label}</button>)}
          </div>
        </div>
        <button onClick={() => navigate(signedIn ? "/background" : "/login")} className="liquid-glass whitespace-nowrap rounded-full px-3 py-2 text-sm sm:px-6">
          {signedIn ? "Open workspace" : "Sign in"}
        </button>
      </nav>
    </header>
    <main id="main" tabIndex={-1} className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-12 text-center md:-translate-y-[20%]">
      <p className="text-white/60 text-xs uppercase tracking-[.25em] mb-6">Your ambition. Their next chapter.</p>
      <h1 className="text-5xl md:text-6xl lg:text-7xl text-white mb-8 tracking-tight" style={{ fontFamily: "'Instrument Serif', serif" }}>A first hello.<br className="md:hidden" /> A world of possibility.</h1>
      <div className="max-w-xl w-full space-y-4">
        <button onClick={() => navigate("/background")} className="liquid-glass rounded-full pl-6 pr-2 py-2 flex items-center justify-between gap-3 text-left w-full">
          <span className="text-white/80">Find people whose work fits your interests</span><span className="bg-white rounded-full p-3 text-black"><ArrowRight size={20} /></span>
        </button>
        <p className="text-white text-sm leading-relaxed px-4">Discover founders, recruiters, and engineers at companies with ties to India. Find common ground through your projects, interests, or campus.</p>
        <div className="flex flex-wrap items-stretch justify-center gap-3">
          <button type="button" onClick={() => setManifesto(open => !open)} aria-expanded={manifesto} className={heroAction}>Our belief</button>
          {import.meta.env.MODE === "hosted" && <a href="/demo/" className={heroAction}>Try the demo</a>}
        </div>
        {manifesto && <p className="liquid-glass rounded-2xl p-5 text-sm leading-relaxed">Opportunity starts with a thoughtful introduction. FirstReach helps you understand the person behind a startup, find common ground, and write a message in your own voice.</p>}
      </div>
    </main>
    <footer className="relative z-10 flex flex-col items-center gap-3 px-4 pb-10">
      <div className="flex justify-center gap-4">
        {[{ icon: Users, label: "Explore profiles", path: "/matches" }, { icon: Bookmark, label: "Open your tracker", path: "/tracker" }, { icon: Globe, label: "Build your background", path: "/background" }].map(({icon: Icon, label, path}) => <button key={path} aria-label={label} title={label} onClick={() => navigate(path)} className="liquid-glass rounded-full p-4 text-white/80 hover:text-white hover:bg-white/5 transition-all"><Icon size={20}/></button>)}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <a href="https://github.com/Mayank2142/FirstReach" target="_blank" rel="noopener noreferrer" className="liquid-glass inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium">
          GitHub <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <a href="https://first-reach-iota.vercel.app/" target="_blank" rel="noopener noreferrer" className="liquid-glass inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium">
          Live site <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </footer>
  </div>;
}
