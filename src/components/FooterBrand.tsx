import Link from "next/link";
import { Wordmark } from "@/lib/brand";
import styles from "./Footer.module.css";

// Collex at the top of the footer: the name and the line under it. The mark sits large and faint behind it (Footer).
export default function FooterBrand() {
  return (
    <Link href="/" className={styles.brand} aria-label="Collex home">
      <Wordmark size={46} />
      <span className={styles.tagline}>Sydney Model UN, in one place</span>
    </Link>
  );
}
