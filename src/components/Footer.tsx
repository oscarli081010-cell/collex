import Link from "next/link";
import { Mark, Wordmark } from "@/lib/brand";
import styles from "./Footer.module.css";

export const CONTACT = "hello@collex.au";

const COLUMNS: { head: string; links: { href: string; label: string; mail?: boolean; out?: boolean }[] }[] = [
  { head: "Conferences", links: [
    { href: "/calendar", label: "Calendar" },
    { href: "/conferences", label: "Conferences" },
    { href: "/past", label: "Past conferences" },
    { href: "/guides", label: "Guides" },
  ] },
  { head: "New to MUN?", links: [
    { href: "/start", label: "Start here" },
    { href: "/teachers", label: "For teachers" },
    { href: "/practice", label: "Practice" },
  ] },
  { head: "Organisers", links: [
    { href: "/list", label: "List a conference" },
    { href: "/chambers", label: "Committees" },
    { href: "/conferences/demo_listing", label: "Demo page" },
    { href: `mailto:${CONTACT}?subject=Correction%20to%20a%20listing`, label: "Correct a listing", mail: true },
  ] },
  { head: "Collex", links: [
    { href: "/about", label: "About" },
    { href: `mailto:${CONTACT}`, label: CONTACT, mail: true },
    { href: "https://www.instagram.com/collex.au/", label: "Instagram", out: true },
  ] },
];

// The foot of every page: the home page's dark navy band, with its line and a way into the conferences, then Collex
// itself and the links, all centred.
export default function Footer() {
  return (
    <footer className={`${styles.footer} siteFooter`}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.close}>
          <p className={`serif ${styles.line}`}>Sydney Model UN, <em>in one place.</em></p>
          <Link href="/conferences" className={`button lg ${styles.cta}`}>Browse Conferences</Link>
        </div>

        <Link href="/" className={styles.brand} aria-label="Collex home">
          <span className={styles.mark}><Mark size={56} /></span>
          <span className={styles.brandText}>
            <Wordmark height={34} />
            <span className={styles.tagline}>The Sydney Model UN calendar</span>
          </span>
        </Link>

        <nav className={styles.cols} aria-label="Footer">
          {COLUMNS.map((c) => (
            <div key={c.head}>
              <p className={styles.head}>{c.head}</p>
              <ul>
                {c.links.map((l) => (
                  <li key={l.label}>
                    {l.mail ? <a href={l.href}>{l.label}</a>
                      : l.out ? <a href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>
                      : <Link href={l.href}>{l.label}</Link>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className={styles.legal}>
          <p>© {new Date().getFullYear()} Collex, Sydney. Not affiliated with the United Nations.</p>
          <p className={styles.legalLinks}>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/cookies">Cookies</Link>
          </p>
        </div>

        <p className={styles.made}>Created by Oscar Li</p>
        <p className={styles.credit}>
          Photo: <a href="https://commons.wikimedia.org/wiki/File:United_Nations_General_Assembly_Hall_(3).jpg">&ldquo;United Nations General Assembly Hall (3)&rdquo;</a> by Basil D Soufi,
          via Wikimedia Commons, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>, resized and cropped
        </p>
      </div>
    </footer>
  );
}
