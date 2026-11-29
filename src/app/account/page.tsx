import type { Metadata } from "next";
import { AccountView } from "@/components/account/AccountView";
import s from "@/components/account/auth.module.css";

export const metadata: Metadata = { title: "Your account · Collex", description: "Your Collex profile, password and saved conferences.", robots: { index: false } };

export default function Page() {
  return (
    <main id="top" className={`container ${s.banded}`} data-ui="account">
      <AccountView />
    </main>
  );
}
