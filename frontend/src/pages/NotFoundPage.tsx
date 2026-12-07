import { SiteHeader } from "../components/SiteHeader";
import { ButtonLink } from "../design";

export default function NotFoundPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto grid min-h-[60dvh] max-w-xl place-items-center px-5 text-center">
        <div>
          <p className="font-mono text-sm text-accent">404</p>
          <h1 className="mt-2 text-3xl font-bold">No page here</h1>
          <p className="mt-3 text-muted">The link may be old, or the page has moved.</p>
          <ButtonLink to="/" className="mt-8">Back to the home page</ButtonLink>
        </div>
      </main>
    </>
  );
}
