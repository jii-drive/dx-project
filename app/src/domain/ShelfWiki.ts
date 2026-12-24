import { MarkdownExporter } from './MarkdownExporter';
import type { Item } from './model';

/** 서가 위키의 한 덩어리: "## 제목" 한 줄과 그 아래 줄들 (작은 제목 "### …"은 같은 덩어리의 줄, 12/24) */
export interface WikiSection {
  /** 제목 (## 뒤). 맨 위 "# 서가 이름"이나 제목 없는 앞부분은 '' */
  heading: string;
  /** 제목 아래 줄들 (글머리 "- " 는 떼고, [[링크]] 줄은 빼고) */
  lines: string[];
  /** 이 덩어리가 가리키는 자료 이름 ([[이름]]). 없으면 null */
  linkName: string | null;
}

/**
 * 서가 위키(_위키.md)를 읽기만 하는 도우미 (12/23, 서가 창에서 책 ↔ 위키 오가기).
 * 위키는 사용자가 직접 고쳐도 되는 마크다운이라, 모양이 조금 달라도 깨지지 않게 느슨하게 읽습니다.
 * 자료와 위키 덩어리는 [[자료 이름]]으로 엮고(MarkdownExporter가 위키에 기록할 때 넣는 꼬리), 없으면 제목으로 찾습니다.
 */
export class ShelfWiki {
  static sections(wiki: string): WikiSection[] {
    const sections: WikiSection[] = [];
    let current: WikiSection = { heading: '', lines: [], linkName: null };
    for (const rawLine of wiki.split('\n')) {
      const line = rawLine.trim();
      const heading = line.match(/^##\s+(.*)$/);
      if (heading) {
        sections.push(current);
        current = { heading: heading[1].trim(), lines: [], linkName: null };
        continue;
      }
      if (!line || /^#\s/.test(line)) continue;
      const link = line.match(/^(?:[-*]\s*)?\[\[([^\]]+)\]\]$/);
      if (link) {
        current.linkName = link[1].trim();
        continue;
      }
      current.lines.push(line.replace(/^[-*]\s+/, ''));
    }
    sections.push(current);
    return sections.filter((section) => section.heading || section.lines.length);
  }

  /** 위키에 [[링크]]로 쓰는 자료 이름 (파일 이름과 같음) */
  static linkNameOf(item: Item): string {
    return MarkdownExporter.safeFileName(item.title);
  }

  /** 그 자료의 위키 덩어리: [[링크]]가 맞는 것, 없으면 제목이 같은 것 */
  static sectionFor(wiki: string, item: Item): WikiSection | undefined {
    return ShelfWiki.findSectionIn(ShelfWiki.sections(wiki), item);
  }

  /** 이미 나눈 덩어리들에서 그 자료의 것을 찾음 (화면이 같은 덩어리를 그대로 비추려고) */
  static findSectionIn(sections: WikiSection[], item: Item): WikiSection | undefined {
    const linkName = ShelfWiki.linkNameOf(item);
    return sections.find((section) => section.linkName === linkName) ?? sections.find((section) => section.heading === item.title);
  }

  /**
   * 그 자료의 글을 위키에서 떼어 냅니다 (12/24, 꽂힌 책을 다른 서가로 옮길 때). 사용자가 고친 글 · 작은 제목(###)까지 그대로.
   * 여러 자료를 함께 엮은 덩어리는 이 책만의 글이 아니라서 떼지 않습니다. 뗄 글이 없으면 taken은 ''.
   */
  static takeOut(wiki: string, item: Item): { rest: string; taken: string } {
    // "## 제목"이 시작하는 자리마다 나눔. 첫 조각은 "# 서가 이름"과 머리글
    const blocks = wiki.split(/^(?=##\s)/m);
    const linksIn = (block: string) => [...block.matchAll(/\[\[([^\]]+)\]\]/g)].map((link) => link[1].trim());
    const linkName = ShelfWiki.linkNameOf(item);
    const isBlock = (block: string) => /^##\s/.test(block);
    const standsFor = (block: string) => ShelfWiki.sections(block).some((section) => section.linkName === linkName);
    const headingIs = (block: string) => block.split('\n', 1)[0].replace(/^##\s+/, '').trim() === item.title;
    const mine = blocks.find((block) => isBlock(block) && standsFor(block)) ?? blocks.find((block) => isBlock(block) && headingIs(block) && !linksIn(block).length);
    const otherLinks = [...(mine ?? '').matchAll(/^\s*(?:[-*]\s*)?\[\[([^\]]+)\]\]\s*$/gm)].filter((link) => link[1].trim() !== linkName);
    if (!mine || otherLinks.length) return { rest: wiki, taken: '' };
    const rest = blocks.filter((block) => block !== mine).join('').trimEnd();
    return { rest: rest ? `${rest}\n` : '', taken: `${mine.trimEnd()}\n` };
  }

  /** [[이름]]이 가리키는 자료 (서가 창의 위키에서 링크를 누르면 그 책으로 가려고) */
  static itemForLink(items: Item[], linkName: string): Item | undefined {
    return items.find((item) => ShelfWiki.linkNameOf(item) === linkName) ?? items.find((item) => item.title === linkName);
  }
}
