<script lang="ts">
  import type { Faq } from "../lib/shopfaq";
  let { list }: { list: Faq[] } = $props();
</script>

{#each list as x}<details><summary>{x.q}</summary><p>{x.a}</p></details>{/each}

<style>
  details { border-top: 1px solid var(--line); padding: 12px 0; } details:first-child { border-top: 0; }
  summary { cursor: pointer; font-weight: 600; } p { margin: 8px 0 0; white-space: pre-line; line-height: 1.5; }
</style>
