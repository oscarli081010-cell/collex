"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Notice from "./Notice";

type Props = {
  /** What logging in opens, finishing "Log in to …": the last words go in the navy italic. */
  title: string; accent: string;
  /** One line on why the page needs an account. */
  text: string;
  /** Where to come back to after logging in or signing up; this page by default. Include the query when it matters. */
  next?: string;
  /** Other actions in place of Log In and Create an Account (signed in, but not allowed here). */
  children?: React.ReactNode;
};

// The one way a page says it needs an account: under the page's own header, a panel with the home page's globe, the
// serif "Log in to …" with its italic words, one line on why, and Log In and Create an Account, both bringing the person
// back here afterwards.
export default function SignInGate({ title, accent, text, next, children }: Props) {
  const path = usePathname() ?? "/";
  // This page's address with its query (a committee's id, a join code), read once the page has loaded so the server
  // and the browser render the same links first.
  const [here, setHere] = useState(path);
  useEffect(() => { setHere(window.location.pathname + window.location.search); }, [path]); // eslint-disable-line react-hooks/set-state-in-effect
  const back = encodeURIComponent(next ?? here);
  return (
    <Notice title={title} accent={accent} text={text}>
      {children ?? <>
        <Link href={`/login?next=${back}`} className="button lg">Log In</Link>
        <Link href={`/signup?next=${back}`} className="button secondary lg">Create an Account</Link>
      </>}
    </Notice>
  );
}
