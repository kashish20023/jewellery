/**
 * A template re-mounts on every navigation, so the class below replays its
 * animation each time a new page arrives — the storefront's page transition.
 *
 * It is deliberately CSS rather than Motion, for two reasons. It still runs if
 * the client bundle fails, so a navigation can never leave a blank page; and it
 * animates opacity alone, because a transform here would turn this wrapper into
 * the containing block for every `position: fixed` child beneath it (the cart
 * drawer, the zoom gallery, the mobile menu) and pin them to the page instead
 * of the viewport.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
