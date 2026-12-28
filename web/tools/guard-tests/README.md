# Safety check tests (website guard)

Harmless stand-ins only: "BADPHOTO" is a fake photo that the mock AI flags, and the words are
plain text. Nothing here talks to the real site or the AI.

- `node words.mjs`: the tricky spellings that must wait for a person, and ordinary goods that must not.
- `node attack.mjs`: an attacker's tries on a local copy (new listings, edits after approval,
  swapped photos, hidden fields, reviews, logo, banner, videos, a flood of listings, reports).
  It prints how many tries were stopped and which got through. Pass another list file to use it.
