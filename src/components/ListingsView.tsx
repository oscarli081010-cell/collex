"use client";

import Link from "next/link";
import { useAuth } from "./AuthProvider";
import PageBand from "./PageBand";
import SignInGate from "./SignInGate";
import { ListingsPanel } from "./listing/Listings";
import { useMyListings } from "./listing/useMyListings";
import { FormSkeleton } from "./Skeleton";

// Your conferences: the conferences you run or help run, with where each stands. It used to be a card on the account page.
export default function ListingsView() {
  const { ready, session } = useAuth();
  const rows = useMyListings(session?.user.id ?? "");

  if (!ready) return <FormSkeleton fields={3} width={640} />;
  if (!session) {
    return (
      <>
        <PageBand title="Your" accent="conferences" />
        <SignInGate title="Log in to see" accent="your conferences" text="The conferences you run or help run are kept on your Collex account." />
      </>
    );
  }

  const live = rows?.filter((r) => r.status === "published").length;
  const review = rows?.filter((r) => r.status === "pending").length;
  const num = (n: number | undefined) => (n === undefined ? "–" : String(n));
  return (
    <>
      <PageBand centre title="Your" accent="conferences"
        figures={[
          { label: "Conferences", value: num(rows?.length) },
          { label: "Live", value: num(live) },
          { label: "In review", value: num(review) },
        ]}
        aside={<div className="btnStack one"><Link href="/list" className="button secondary lg">List a Conference</Link></div>} />
      <ListingsPanel rows={rows} />
    </>
  );
}
