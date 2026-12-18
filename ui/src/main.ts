import App from "./App.svelte";

import "./index.css";
import "./lib/theme";
import { mount } from "svelte";

export default mount(App, { target: document.body });
