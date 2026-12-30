import App from "./App.svelte";

import "./index.css";
import "./lib/theme";
import { mount } from "svelte";
import { IS_WEB, whoAmI, syncSettings } from "./lib/webseller";
import { webMe } from "./contexts";

async function start() {
  if (!IS_WEB) return mount(App, { target: document.body });
  // Browser version: sign in first (e-mail code), then the same app as on the desktop.
  const me = await whoAmI().catch(() => null);
  if (!me) {
    const { default: SignIn } = await import("./views/SellSignIn.svelte");
    return mount(SignIn, { target: document.body });
  }
  webMe.me = me;
  await syncSettings();
  return mount(App, { target: document.body });
}

export default start();
