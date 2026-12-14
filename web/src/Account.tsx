import { useEffect, useState, type ReactElement } from "react";
import { fetchSignedInEmail } from "./api";

/** One request per page load, shared by the sidebar and the phone's filter sheet. */
let signedIn: Promise<string | null> | null = null;

function signedInEmail(): Promise<string | null> {
  signedIn ??= fetchSignedInEmail().catch((error: unknown) => {
    signedIn = null;
    throw error;
  });
  return signedIn;
}

/**
 * Who is signed in, and the way out. A real form post, so the browser follows the
 * answer to the signed-out page. Nothing when sign-in is off.
 */
export function SignedIn({ email }: { email: string | null }): ReactElement | null {
  if (email === null) return null;
  return (
    <div className="side-account">
      <span className="side-email" title={`Signed in as ${email}`}>
        <span className="sr-only">Signed in as </span>
        {email}
      </span>
      <form method="post" action="/auth/logout">
        <button type="submit" className="btn side-signout">
          Sign out
        </button>
      </form>
    </div>
  );
}

export function Account(): ReactElement | null {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    signedInEmail().then(
      (e) => {
        if (live) setEmail(e);
      },
      // The page's own requests report what is wrong; this corner stays empty.
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  return <SignedIn email={email} />;
}
