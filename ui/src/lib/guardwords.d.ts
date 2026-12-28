// The website's banned-words list (web/src/guardwords.js), shared through the "@guardwords" alias (vite.config.ts).
declare module "@guardwords" {
  export const TOPICS: Record<string, string>;
  export function wordCheck(text: string): { topic: string; hits: string[] }[];
}
