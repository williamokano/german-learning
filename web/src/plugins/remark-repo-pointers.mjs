/**
 * Lessons are written to be read in the repo too, so they point at files there:
 * "➡️ Now do `exercises.md`. Check yourself with `solutions.md` only afterwards."
 * On the website the exercises are a page with inline checking, and solutions.md
 * is never shown, so these pointers are rewritten:
 *
 * - A "➡️ …" paragraph that points at the files is dropped: the lesson page
 *   already ends with a "Zu den Übungen" button.
 * - Any other `exercises.md` becomes a link to the lesson's exercise page.
 * - A sentence that mentions `solutions.md` is dropped.
 * - A parenthetical "(`exercises.md`)" is dropped.
 *
 * Lesson pages live at /<base>/<level>/<lesson>/, so the relative link
 * `uebungen/` reaches /<base>/<level>/<lesson>/uebungen/.
 */
import { visit, SKIP } from 'unist-util-visit';

export default function remarkRepoPointers() {
  return (tree) => {
    // 1. Drop "➡️ …" paragraphs that point at the repo files.
    visit(tree, 'paragraph', (node, index, parent) => {
      if (!parent || index == null) return;
      const text = toString(node);
      if (text.trimStart().startsWith('➡️') && /(?:exercises|solutions)\.md/.test(text)) {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
    });

    // 2. Rewrite inline mentions.
    visit(tree, 'inlineCode', (node, index, parent) => {
      if (!parent || index == null) return;
      const siblings = parent.children;
      const prev = siblings[index - 1];
      const next = siblings[index + 1];

      if (node.value === 'solutions.md' || node.value === 'exercises.yml') {
        dropSentence(siblings, index);
        return [SKIP, Math.max(0, index - 1)];
      }
      if (node.value !== 'exercises.md') return;

      // "Das Übungsblatt (`exercises.md`) ist …" → "Das Übungsblatt ist …"
      if (prev?.type === 'text' && next?.type === 'text' && prev.value.endsWith(' (') && next.value.startsWith(')')) {
        prev.value = prev.value.slice(0, -2);
        next.value = next.value.slice(1);
        siblings.splice(index, 1);
        return [SKIP, index];
      }

      let label = 'Übungen';
      if (prev?.type === 'text') {
        if (/\bexam in $/.test(prev.value)) {           // English: "the mock exam in the exercises"
          prev.value = prev.value.replace(/in $/, 'in the ');
          label = 'exercises';
        } else if (/\bin $/.test(prev.value)) {         // "Block C in den Übungen"
          prev.value = prev.value.replace(/in $/, 'in den ');
        }
      }
      siblings[index] = { type: 'link', url: 'uebungen/', children: [{ type: 'text', value: label }] };
      return SKIP;
    });
  };
}

/** Removes the sentence around siblings[index]: back to the previous sentence end
 *  in the text before it, forward through the next full stop in the text after it. */
function dropSentence(siblings, index) {
  const prev = siblings[index - 1];
  const next = siblings[index + 1];
  let start = index;
  let end = index + 1;

  if (prev?.type === 'text') {
    const m = prev.value.match(/^(.*[.!?:])\s+[^.!?:]*$/s);
    if (m) prev.value = m[1];
    else start = index - 1;          // whole text node belongs to the dropped sentence
  }
  if (next?.type === 'text') {
    const stop = next.value.search(/[.!?]/);
    if (stop >= 0) next.value = next.value.slice(stop + 1).replace(/^\s*/, ' ');
    else end = index + 2;
  }
  siblings.splice(start, end - start);
}


/** Plain text of an mdast node, inline code included. */
function toString(node) {
  if (typeof node.value === 'string') return node.value;
  return (node.children ?? []).map(toString).join('');
}
