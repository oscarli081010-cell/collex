"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "./AuthProvider";
import { Logo } from "@/lib/brand";
import CommandBar from "./CommandBar";

type NavLink = { href: string; label: string };
type NavGroup = { label: string; items: NavLink[] };
// Three menus: the home page and what Collex is, browsing, and the tools for running a conference.
export const NAV_GROUPS: NavGroup[] = [
  { label: "Home", items: [
    { href: "/", label: "Home" },
    { href: "/about", label: "About us" },
  ] },
  { label: "Browse", items: [
    { href: "/conferences", label: "Conferences" },
    { href: "/calendar", label: "Calendar" },
    { href: "/guides", label: "Guides" },
  ] },
  { label: "Organisers", items: [
    { href: "/list", label: "List a conference" },
    { href: "/listings", label: "Your conferences" },
    { href: "/chambers", label: "Committees" },
  ] },
];

const groupId = (g: NavGroup) => `nav-${g.label.toLowerCase().replace(/\W+/g, "-")}`;
const links = (el: HTMLElement | null) => [...(el?.querySelectorAll<HTMLElement>("a") ?? [])];

export default function TopBar() {
  // When Vercel refreshes the home page in the background it renders it as "/index", which would leave Home unmarked
  // (and React keeps the server's attribute on hydration), so that name counts as "/".
  const raw = usePathname();
  const pathname = raw === "/index" ? "/" : raw;
  const { ready, session, profile } = useAuth();
  const who = profile?.full_name || session?.user.email || "";
  const initials = who.split(/[\s@]/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  // The menu whose sheet is down, if any. The sheet is the bar itself carried further down the page, with that menu's
  // pages laid out across it; moving to another menu swaps what is on it without lifting it.
  const [menu, setMenu] = useState("");
  const headerRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  // The open menu's pages start under the menu itself, not at the page's edge: the sheet is told how far in the menu sits.
  const navRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const nav = navRef.current, sheet = sheetRef.current;
      if (!nav || !sheet) return;
      const inner = sheet.querySelector<HTMLElement>(".navSheetInner");
      if (inner) inner.style.setProperty("--menu-x", `${Math.max(0, nav.getBoundingClientRect().left - inner.getBoundingClientRect().left)}px`);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [menu]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Opened just by the pointer resting on it: the click that follows keeps it open rather than closing it.
  const byHover = useRef(false);
  const here = (n: NavLink) => pathname === n.href;
  const current = NAV_GROUPS.find((g) => g.items.some(here))?.label ?? "";
  const hovers = () => window.matchMedia("(hover: hover)").matches;
  const clear = () => clearTimeout(timer.current);
  const trigger = (label: string) => headerRef.current?.querySelector<HTMLElement>(`[data-menu="${label}"]`);
  const sheetLinks = (label: string) => links(sheetRef.current?.querySelector<HTMLElement>(`[data-group="${label}"]`) ?? null);

  const close = () => {
    if (!open || closing) return;
    setClosing(true);
    setTimeout(() => { setOpen(false); setClosing(false); }, 150);
  };

  useEffect(() => clear, []);
  useEffect(() => { setOpen(false); setClosing(false); setMenu(""); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  // A sheet that is down goes back up on Escape or a click anywhere below the bar.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => { if (!headerRef.current?.contains(e.target as Node)) setMenu(""); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { const t = trigger(menu); setMenu(""); t?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); };
  }, [menu]);

  // Resting on a menu opens it after a beat, so a pointer crossing the bar on its way somewhere else doesn't pull the
  // sheet down; once a sheet is down, moving along the menus swaps it at once.
  const enter = (label: string) => {
    clear();
    if (menu === label) return;
    if (menu) { setMenu(label); return; }
    timer.current = setTimeout(() => { byHover.current = true; setMenu(label); }, 50);
  };
  const leave = () => { clear(); byHover.current = false; timer.current = setTimeout(() => setMenu(""), 120); };

  const onTriggerKey = (label: string) => (e: React.KeyboardEvent) => {
    // The sheet comes after the whole bar in the page, so Tab and the arrows hop straight into it from its menu.
    if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey && menu === label)) {
      e.preventDefault();
      setMenu(label);
      setTimeout(() => sheetLinks(label)[0]?.focus(), 0);
    }
  };
  const onSheetKey = (label: string) => (e: React.KeyboardEvent) => {
    const all = sheetLinks(label);
    const i = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); all[(i + 1) % all.length]?.focus(); }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); all[(i <= 0 ? all.length : i) - 1]?.focus(); }
    if (e.key === "Tab" && e.shiftKey && i === 0) { e.preventDefault(); trigger(label)?.focus(); }
    if (e.key === "Tab" && !e.shiftKey && i === all.length - 1) {
      // On from the last page to the next menu along (or whatever follows the menus).
      const next = NAV_GROUPS[NAV_GROUPS.findIndex((g) => g.label === label) + 1];
      e.preventDefault();
      setMenu("");
      (next ? trigger(next.label) : headerRef.current?.querySelector<HTMLElement>(".topbarEnd a, .topbarEnd button"))?.focus();
    }
  };

  return (
    <header
      ref={headerRef}
      className="topbar"
      data-sheet={menu || undefined}
      onPointerEnter={(e) => { if (e.pointerType === "mouse" && menu) clear(); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") leave(); }}
      onBlur={(e) => { if (menu && !headerRef.current?.contains(e.relatedTarget as Node)) setMenu(""); }}
    >
      <div className="container topbarInner">
        <Link href="/" className="wordmark" aria-label="Collex home"><Logo /></Link>
        <nav ref={navRef} className="navlinks" aria-label="Main">
          {NAV_GROUPS.map((g) => (
            <button
              key={g.label}
              type="button"
              className="navTrigger"
              data-menu={g.label}
              data-here={current === g.label || undefined}
              aria-expanded={menu === g.label}
              aria-controls={groupId(g)}
              onPointerEnter={(e) => { if (e.pointerType === "mouse" && hovers()) enter(g.label); }}
              onClick={() => { clear(); if (byHover.current && menu === g.label) byHover.current = false; else setMenu(menu === g.label ? "" : g.label); }}
              onKeyDown={onTriggerKey(g.label)}
            >
              {g.label}
            </button>
          ))}
        </nav>
        <div className="topbarEnd">
        <CommandBar />
        <div className="topbarRight" data-ready={ready}>
          {profile?.is_admin && <Link href="/admin" className="button">Admin</Link>}
          {/* "Log In" is there from the first paint and is swapped for the avatar once the login check says so; the slot holds its width. */}
          <span className="topbarAccount">
            {session ? (
              <Link href="/account" className="avatarLink" aria-label="Your account" title={who}>
                {profile?.avatar_url
                  // eslint-disable-next-line @next/next/no-img-element -- the account photo, already small
                  ? <img src={profile.avatar_url} alt="" width={36} height={36} />
                  : initials}
              </Link>
            ) : (
              <Link href="/login" className="button">Log In</Link>
            )}
          </span>
        </div>
        </div>
        <button
          className="menu-toggle"
          aria-expanded={open && !closing}
          aria-controls="mobile-nav"
          onClick={() => (open ? close() : setOpen(true))}
        >
          {open && !closing ? "Close" : "Menu"}
        </button>
      </div>
      {/* The sheet: every menu's pages, one set showing at a time, on the bar's own navy. */}
      <div ref={sheetRef} className="navSheet" data-open={menu ? "" : undefined} aria-hidden={!menu || undefined}>
        <div className="navSheetPanel">
        <div className="container navSheetInner">
          {NAV_GROUPS.map((g) => (
            <div key={g.label} id={groupId(g)} className="navSheetGroup" data-group={g.label} data-on={menu === g.label || undefined} role="group" aria-label={g.label} inert={menu !== g.label} onKeyDown={onSheetKey(g.label)}>
              {g.items.map((n, i) => (
                <Link key={n.href} href={n.href} aria-current={here(n) ? "page" : undefined} onClick={() => setMenu("")} style={{ "--i": i } as React.CSSProperties}>
                  {n.label}
                </Link>
              ))}
            </div>
          ))}
        </div>
        </div>
      </div>
      <div className="navScrim" aria-hidden="true" />
      <nav
        id="mobile-nav"
        className={`mobileNav t-dropdown${open && !closing ? " is-open" : closing ? " is-closing" : ""}`}
        data-origin="top-right"
        aria-label="Main"
        inert={!open || closing}
      >
        {NAV_GROUPS.map((g) => (
          <div key={g.label} className="mobileGroup" role="group" aria-label={g.label}>
            <span className="mobileHead" aria-hidden="true">{g.label}</span>
            {g.items.map((n) => (
              <Link key={n.href} href={n.href} aria-current={here(n) ? "page" : undefined} onClick={close}>{n.label}</Link>
            ))}
          </div>
        ))}
        <div className="mobileGroup" role="group" aria-label="Account">
          {profile?.is_admin && <Link href="/admin" onClick={close}>Admin</Link>}
          {session ? <Link href="/account" aria-current={pathname === "/account" ? "page" : undefined} onClick={close}>Your account</Link> : <Link href="/login" onClick={close}>Log In</Link>}
        </div>
      </nav>
    </header>
  );
}
