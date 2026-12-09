/**
 * Lessons gloss German texts with a collapsible English translation:
 *
 *   <details>
 *   <summary>🇬🇧 English translation</summary>
 *
 * That HTML reaches rehype as a `raw` node. This plugin marks each such <details>
 * as English help (#484), so the site-wide "Englische Hilfe" setting can hide it:
 * class `en-help` plus `data-en-default` from the lesson's level (on for A1/A2,
 * off from B1; see core/services/english-help.ts).
 */
import { visit } from 'unist-util-visit';

const GLOSS = /<details>(\s*<summary>\s*🇬🇧)/g;
const LEVEL = /(?:^|[\\/])([ABC][12])[\\/]/;

/** Level of the markdown file being rendered, from its path ("…/A1/03-…/lesson.md"). */
function levelOf(file) {
  const p = file?.path ?? file?.history?.[0] ?? '';
  return LEVEL.exec(p)?.[1] ?? null;
}

export default function rehypeEnglishHelp() {
  return (tree, file) => {
    const level = levelOf(file);
    const def = level === null || level === 'A1' || level === 'A2' ? 'on' : 'off';
    visit(tree, 'raw', node => {
      if (!node.value.includes('🇬🇧')) return;
      node.value = node.value.replace(GLOSS, `<details class="en-help" data-en-default="${def}" lang="en">$1`);
    });
  };
}
