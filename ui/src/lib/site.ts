// The PeerCraft website the app talks to. The browser version (VITE_TARGET=web) is served by the
// website itself, so it uses its own address: the test site's panel stays on the test site.
export const SITE = import.meta.env.VITE_TARGET === "web" ? location.origin : "https://peer-craft.com";
