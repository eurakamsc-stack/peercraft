<script lang="ts">
  // What the "About" tab shows after the shop's text: video, workshop photos, people.
  import { t } from "../lib/i18n";
  import { lookImageUrl, type About } from "../lib/look";
  let { about, storeId }: { about: About; storeId: string } = $props();
  let host = $derived.by(() => { try { return new URL(about.video).hostname.replace(/^(www|m|player|vm)\./, ""); } catch { return ""; } });
</script>

{#if about.video}
  <a class="vid" href={about.video} target="_blank" rel="noopener noreferrer"><span class="play" aria-hidden="true">▶</span> {$t("abWatch")} <span class="small">{host} ↗</span></a>
{/if}
{#if about.photos.length}
  <div class="abph">
    {#each about.photos as p (p.id)}
      <figure><img src={lookImageUrl(storeId, p.id)} alt={p.text} loading="lazy" />{#if p.text}<figcaption>{p.text}</figcaption>{/if}</figure>
    {/each}
  </div>
{/if}
{#if about.team.some(p => p.name)}
  <h2>{$t("abTeam")}</h2>
  <div class="team">
    {#each about.team.filter(p => p.name) as p}
      <div class="who">
        {#if p.id}<img src={lookImageUrl(storeId, p.id)} alt="" loading="lazy" />{:else}<span class="ini">{p.name.charAt(0).toUpperCase()}</span>{/if}
        <div><b>{p.name}</b>{#if p.role}<div class="muted">{p.role}</div>{/if}{#if p.text}<p>{p.text}</p>{/if}</div>
      </div>
    {/each}
  </div>
{/if}

<style>
  .vid { display: inline-flex; align-items: center; gap: 12px; margin: 6px 0 20px; padding: 12px 20px 12px 12px; border: 1px solid var(--line); border-radius: 999px; font-weight: 700; color: inherit; text-decoration: none; }
  .vid:hover { background: var(--hover); }
  .vid .small { color: var(--soft); font-weight: 400; }
  .play { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--sc, var(--ink)); color: var(--sct, var(--bg)); padding-left: 3px; }
  .abph { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; margin: 6px 0 26px; }
  figure { margin: 0; } figure img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 14px; display: block; }
  figcaption { color: var(--soft); font-size: 14px; margin-top: 6px; }
  .team { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 20px; margin-bottom: 26px; }
  .who { display: flex; gap: 14px; align-items: start; } .who p { margin: 6px 0 0; }
  .who img, .ini { width: 72px; height: 72px; flex: none; border-radius: 50%; object-fit: cover; }
  .ini { display: grid; place-items: center; background: var(--card); font-size: 28px; font-weight: 700; }
</style>
