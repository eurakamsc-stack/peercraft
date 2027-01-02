import "./index.css";
import { refreshTheme } from "./lib/theme";
import { mount } from "svelte";
import { IS_WEB, whoAmI, syncSettings } from "./lib/webseller";
import { webMe } from "./contexts";

// The app is loaded after the seller's settings are here (browser version): its modules read them
// from localStorage once, at the moment they are loaded, and would otherwise start without them
// and save that over the seller's own.
async function start() {
  if (IS_WEB) {
    // Browser version: sign in first (e-mail code), then the same app as on the desktop.
    const me = await whoAmI().catch(() => null);
    if (!me) {
      const { default: SignIn } = await import("./views/SellSignIn.svelte");
      return mount(SignIn, { target: document.body });
    }
    webMe.me = me;
    try { await syncSettings(me); } catch {
      const { default: SellWait } = await import("./views/SellWait.svelte");
      return mount(SellWait, { target: document.body });
    }
    refreshTheme();
  }
  const { default: App } = await import("./App.svelte");
  return mount(App, { target: document.body });
}

export default start();
