<script lang="ts">
  // Shop Manager > Apps: every helper tool in one place (all built in, all free).
  import { t } from "../lib/i18n";
  type Target = "set-ai" | "shop" | "import" | "set-options";
  let { go }: { go: (v: Target) => void } = $props();
  const all: { icon: string; k: string; p: string; to: Target }[] = [
    { icon: "✦", k: "aiTitle", p: "appAiP", to: "set-ai" },
    { icon: "▣", k: "appFill", p: "appFillP", to: "shop" },
    { icon: "⇪", k: "appImport", p: "appImportP", to: "import" },
    { icon: "✉", k: "appMail", p: "appMailP", to: "set-options" },
    { icon: "⛁", k: "appBackup", p: "appBackupP", to: "set-options" },
  ];
  const apps = all.filter(a => !(import.meta.env.VITE_TARGET === "web" && a.to === "set-ai")); // the AI bridge needs the desktop app
</script>

<h1>{$t("nApps")}</h1>
<p class="muted">{$t("appsIntro")}</p>
<div class="apps">
  {#each apps as a (a.k)}
    <div class="app">
      <span class="ic" aria-hidden="true">{a.icon}</span>
      <div class="tx"><b>{$t(a.k as "aiTitle")}</b><p class="muted small">{$t(a.p as "aiTitle")}</p></div>
      <button class="ghost sm" onclick={() => go(a.to)}>{$t("appsOpen")}</button>
    </div>
  {/each}
</div>
<p class="muted small more">{$t("appsMore")}</p>

<style>
  .apps { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; margin-top: 18px; }
  .app { display: flex; gap: 14px; align-items: flex-start; padding: 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--card, transparent); }
  .ic { width: 42px; height: 42px; flex: none; display: grid; place-items: center; border-radius: 10px; background: var(--accent-soft, #e8f0ec); font-size: 20px; }
  .tx { flex: 1; }
  .tx p { margin: 4px 0 0; }
  .more { margin-top: 18px; }
</style>
