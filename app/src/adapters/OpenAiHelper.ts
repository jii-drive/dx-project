import type { SoniaSettings } from '../config';
import type { ItemAnalysis } from '../domain/ItemClassifier';
import type { ReadFrom, Shelf, Task } from '../domain/model';
import { SummaryText } from '../domain/SummaryText';
import type { TopicGroup } from '../domain/ShelfSuggester';
import type { PropCatalog } from '../domain/ThemeDesign';
import { AiHelperError, type AiHelper, type BookToGroup, type LinkContext, type MemoContext } from '../ports/AiHelper';
import linkReadingSkill from '../ai/link-reading-skill.md?raw';
import memoReadingSkill from '../ai/memo-reading-skill.md?raw';
import shelfTopicSkill from '../ai/shelf-topic-skill.md?raw';
import themeDesignSkill from '../ai/theme-design-skill.md?raw';
import type { AiKeyStore } from '../ports/AiKeyStore';

/** fetch를 바꿔 끼울 수 있게 (시험에서는 가짜 응답) */
export type FetchLike = (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

/**
 * OpenAI로 사서를 돕습니다 (사용자 키, 브라우저에서 직접 부름).
 *
 * 보내는 것은 최소한만 (01 8절, CLAUDE.md "AI"):
 * - 링크 읽기: 링크 주소, 중계가 읽어 온 페이지 글, 서가 이름 목록
 * - 위키 요약: 자료 제목과 할 일 · 요약 몇 줄
 * - 사서에게 묻기: 사용자의 질문과 후보 자료의 제목
 * - 메모 읽기 (12/23 기획자 결정): 갈래나 꽂을 곳을 "사서가 정하기"로 둔 메모만 본문(앞 2,000자)을 보냄
 * - 서가 미정 책 묶기 (12/24): 서가 미정 책의 제목 · 요약과 서가 이름 (하루 한 번까지)
 * - 테마 만들기 (12/24): 사용자가 적은 분위기와 서가 이름
 * 사용자가 서가에 한 줄 소개 · 낱말을 적어 두었으면 링크 · 메모를 읽을 때 함께 보냅니다 (꽂을 곳을 더 잘 고르려고).
 * 위키 전체 · 이메일은 보내지 않습니다.
 *
 * 키가 없으면 isEnabled가 false라서 부르는 쪽이 규칙으로 갑니다. 실패하면 AiHelperError를 던지고, 역시 규칙으로 이어 갑니다.
 * 12/23: OpenAI가 거절 답(401 · 429)에 CORS 헤더를 붙이지 않아 브라우저가 이유를 가립니다.
 * 그래서 우리 사이트의 중계(/api/ai/chat, src/relay/AiRelay.ts)로 보냅니다. 중계는 키를 저장하지 않고 그대로 넘깁니다.
 * 내 컴퓨터(npm run dev)에서는 vite.config.ts의 proxy가 같은 일을 합니다.
 */
export class OpenAiHelper implements AiHelper {
  static readonly endpoint = '/api/ai/chat';

  constructor(
    private readonly keyStore: AiKeyStore,
    private readonly settings: Pick<SoniaSettings, 'aiModel' | 'aiTimeoutMs'>,
    private readonly fetchFn: FetchLike = (url, init) => fetch(url, init),
  ) {}

  get isEnabled(): boolean {
    return !!this.keyStore.read();
  }

  /**
   * 설정 창의 "연결 확인": 아주 짧은 질문 하나로 키가 맞는지 봅니다.
   * JSON 답 모드(response_format json_object)는 메시지에 "JSON"이라는 낱말이 꼭 있어야 해서(없으면 OpenAI가 400으로 거절) 넣어 둡니다 (12/23 고침).
   */
  async checkConnection(): Promise<void> {
    await this.askForJson('Reply in JSON only: {"ok":true}', 'ping');
  }

  /**
   * 링크 읽기 (12/23): 사서가 할 일은 마크다운 skill(src/ai/link-reading-skill.md)에 있고, 그 문서를 그대로 AI에게 줍니다.
   * 기획자는 그 문서만 고치면 되고, 이 코드는 재료(주소 · 페이지 · 서가 · 습관)를 건네고 답 모양을 지키게 할 뿐입니다.
   */
  async analyzeLink(link: string, shelves: Shelf[], context: LinkContext = {}): Promise<ItemAnalysis> {
    const page = context.page ?? null;
    const answer = await this.askForJson(
      linkReadingSkill,
      JSON.stringify({
        link: link.trim(),
        page: page && { title: page.title, description: page.description, text: page.text },
        shelves: shelves.map((shelf) => shelf.name),
        ...OpenAiHelper.shelfNotes(shelves),
        habits: context.habits ?? [],
        // 사용자가 갈래를 골랐으면 사서는 묻지 않고 그 갈래로 자세히 정리 (skill 5 · 6절)
        chosenBranch: context.chosenBranch ?? null,
      }),
    );
    const title = OpenAiHelper.text(answer.title).slice(0, 40) || page?.title.slice(0, 40) || '';
    const branch = context.chosenBranch ?? (answer.branch === 'todo' ? 'todo' : answer.branch === 'know' ? 'know' : null);
    if (!title || !branch) throw new AiHelperError('bad-answer');
    const shelf = shelves.find((s) => s.name === answer.shelf) ?? null;
    const deadline = typeof answer.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(answer.deadline) ? answer.deadline : null;
    // 제목만 읽었으면(막힌 유튜브 등) 사서가 단계 · 요약을 지어내도 쓰지 않음 (12/24). 갈래 · 서가 짐작만 받음
    const readTitleOnly = !!page && !page.description && !page.text;
    const steps = branch === 'todo' && !readTitleOnly ? OpenAiHelper.steps(answer.tasks) : [];
    // 마감이 보이면 마지막 할 일(대개 "신청하기")에 "마감 전"을 적어 둠 (WhenToDo: 날짜로 바꾸지 않고 적어 두기만)
    const tasks: Task[] = steps.map((step, index) => ({ ...step, done: false, ...(deadline && index === steps.length - 1 ? { when: '마감 전' } : {}) }));
    const { conclusion, body } = readTitleOnly ? { conclusion: [], body: [] } : OpenAiHelper.notes(answer, branch);
    const readFrom: ReadFrom = readTitleOnly ? 'title' : (['text', 'description', 'title', 'link-only'] as const).find((r) => r === answer.readFrom) ?? (page ? 'title' : 'link-only');
    const host = link.replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
    return {
      title,
      type: 'link',
      src: link.trim(),
      via: host,
      branch,
      shelfId: shelf?.id ?? null,
      tasks: branch === 'todo' && !tasks.length ? [{ text: '원본 열어 할 일 정리하기', done: false }] : tasks,
      // 마감은 소제목 아래에 섞이지 않게 결론 바로 뒤에
      summary: [...conclusion, ...(deadline ? [`마감: ${deadline}`] : []), ...body],
      linkKind: OpenAiHelper.text(answer.kind) || undefined,
      // 사용자가 이미 골랐으면 다시 묻지 않음. 아니면 사서가 확신이 낮을 때만 물음 (skill 3절 "확신도")
      needsBranchChoice: !context.chosenBranch && answer.confidence === 'low',
      readFrom,
      why: OpenAiHelper.text(answer.why) || undefined,
    };
  }

  /**
   * 메모 읽기 (12/23): 링크 읽기와 같은 틀. 사서가 할 일은 src/ai/memo-reading-skill.md에 있고, 그 문서를 그대로 줍니다.
   * 사용자의 원문은 note로 남기고(사서가 다듬어도 잃지 않게), 사용자가 직접 고른 갈래는 그대로 지킵니다.
   */
  async analyzeMemo(memo: string, shelves: Shelf[], context: MemoContext): Promise<ItemAnalysis> {
    const answer = await this.askForJson(
      memoReadingSkill,
      JSON.stringify({
        memo: memo.trim().slice(0, OpenAiHelper.memoCharacterLimit),
        today: context.today,
        shelves: shelves.map((shelf) => shelf.name),
        ...OpenAiHelper.shelfNotes(shelves),
        habits: context.habits ?? [],
        chosenBranch: context.chosenBranch ?? null,
        shelfChosen: !!context.shelfChosen,
      }),
    );
    const firstLine = memo.trim().split('\n')[0].slice(0, 40);
    const title = OpenAiHelper.text(answer.title).slice(0, 40) || firstLine;
    const branch = context.chosenBranch ?? (answer.branch === 'todo' ? 'todo' : answer.branch === 'know' ? 'know' : null);
    if (!title || !branch) throw new AiHelperError('bad-answer');
    const deadline = typeof answer.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(answer.deadline) ? answer.deadline : null;
    const taskTexts = branch === 'todo' ? OpenAiHelper.lines(answer.tasks, 5) : [];
    // 할 일인데 사서가 단계를 못 만들었으면 메모 첫 줄을 할 일로 (빈 할 일 자료는 해낼 수 없으니)
    const tasks: Task[] = (taskTexts.length || branch === 'know' ? taskTexts : [firstLine]).map((text, index, all) => ({
      text,
      done: false,
      ...(deadline && index === all.length - 1 ? { when: '마감 전' } : {}),
    }));
    const summary = branch === 'know' ? OpenAiHelper.lines(answer.summary, 5) : [];
    return {
      title,
      type: 'memo',
      branch,
      shelfId: shelves.find((s) => s.name === answer.shelf)?.id ?? null,
      tasks,
      summary: deadline ? [...summary, `마감: ${deadline}`] : summary.length || branch === 'todo' ? summary : [firstLine],
      linkKind: OpenAiHelper.text(answer.kind) || undefined,
      needsBranchChoice: !context.chosenBranch && answer.confidence === 'low',
      why: OpenAiHelper.text(answer.why) || undefined,
      note: memo.trim(),
      tasksSplitByLibrarian: branch === 'todo' && answer.completed === 'split',
    };
  }

  /** 메모를 보낼 때 앞에서부터 이만큼만 (긴 메모 전체를 보내지 않으려고, 개인정보 안내와 같은 값) */
  static readonly memoCharacterLimit = 2000;

  async summarize(title: string, lines: string[]): Promise<string[]> {
    const answer = await this.askForJson(
      '너는 개인 도서관의 사서야. 자료를 서가 위키에 남길 한국어 요약 3줄 이하로 줄여. JSON으로만 답해: {"lines": ["…"]}',
      JSON.stringify({ title, lines: lines.slice(0, 10) }),
    );
    const summary = OpenAiHelper.lines(answer.lines, 3);
    if (!summary.length) throw new AiHelperError('bad-answer');
    return summary;
  }

  async pickOne(question: string, candidates: { key: string; label: string }[]): Promise<{ key: string; why: string }> {
    if (!candidates.length) throw new AiHelperError('bad-answer');
    const answer = await this.askForJson(
      [
        '너는 개인 도서관의 사서야. 사용자의 질문에 맞춰 후보 가운데 지금 하기 좋은 것 하나를 골라.',
        'JSON으로만 답해: {"pick": 후보 번호(0부터), "why": 고른 이유 한국어 한두 문장, 다정하고 짧게}',
      ].join('\n'),
      JSON.stringify({ question, candidates: candidates.map((c, index) => ({ index, title: c.label })) }),
    );
    const index = Number(answer.pick);
    const why = OpenAiHelper.text(answer.why);
    if (!Number.isInteger(index) || !candidates[index] || !why) throw new AiHelperError('bad-answer');
    return { key: candidates[index].key, why };
  }

  async groupTopics(books: BookToGroup[], shelves: Shelf[], themes: { key: string; label: string }[], atLeast: number): Promise<TopicGroup[]> {
    const sent = books.slice(0, 40);
    const answer = await this.askForJson(
      shelfTopicSkill,
      JSON.stringify({
        books: sent.map((book, n) => ({ n, title: book.title, summary: SummaryText.plain(book.summary).slice(0, 2) })),
        shelves: shelves.map((shelf) => shelf.name),
        themes,
        atLeast,
      }),
    );
    if (!Array.isArray(answer.groups)) throw new AiHelperError('bad-answer');
    return (answer.groups as unknown[]).slice(0, 5).flatMap((raw): TopicGroup[] => {
      const group = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const plainName = OpenAiHelper.text(group.name).slice(0, 16);
      const hintWords = OpenAiHelper.lines(group.hintWords, 8).filter((word) => word.length >= 2 && word.length <= 15);
      const itemIds = Array.isArray(group.books) ? group.books.map((n) => sent[Number(n)]?.id).filter((id): id is string => !!id) : [];
      if (!plainName || !hintWords.length || !itemIds.length) return [];
      const name = plainName.endsWith('서가') ? plainName : `${plainName} 서가`;
      const theme = themes.find((t) => t.key === group.theme)?.key ?? 'study';
      return [{ topic: { key: `ai:${name}`, name, kind: 'custom', theme, hintWords, intro: OpenAiHelper.text(group.intro).slice(0, 40) }, itemIds }];
    });
  }

  designTheme(wish: string, shelfName: string, catalog: PropCatalog): Promise<Record<string, unknown>> {
    return this.askForJson(themeDesignSkill, JSON.stringify({ wish: wish.trim().slice(0, 100), shelf: shelfName, wallProps: catalog.wall, floorProps: catalog.floor }));
  }

  // ── 안에서만 쓰는 도우미 ──────────────────────────────────

  /** 한 번 묻고 JSON 답을 받습니다. HTTP 상태를 AiHelperError 코드로 바꿔 화면이 알맞은 말을 하게 합니다 */
  private async askForJson(instruction: string, input: string): Promise<Record<string, unknown>> {
    const key = this.keyStore.read();
    if (!key) throw new AiHelperError('no-key');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.settings.aiTimeoutMs);
    let response: Awaited<ReturnType<FetchLike>>;
    try {
      response = await this.fetchFn(OpenAiHelper.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: this.settings.aiModel,
          response_format: { type: 'json_object' },
          temperature: 0.3,
          messages: [
            { role: 'system', content: instruction },
            { role: 'user', content: input },
          ],
        }),
        signal: controller.signal,
      });
    } catch (error) {
      throw new AiHelperError(controller.signal.aborted ? 'timeout' : 'network', error instanceof Error ? error.message : undefined);
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 401 || response.status === 403) throw new AiHelperError('bad-key');
    if (response.status === 429) throw new AiHelperError('quota');
    // 그 밖의 거절(400 등)은 인터넷 문제가 아니므로 따로 알려 줍니다. 상태 번호를 문구에 보여 원인을 찾기 쉽게
    if (!response.ok) throw new AiHelperError('refused', `HTTP ${response.status}`);
    try {
      const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const parsed = JSON.parse(body.choices?.[0]?.message?.content ?? '');
      if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
      return parsed as Record<string, unknown>;
    } catch {
      throw new AiHelperError('bad-answer');
    }
  }

  /** 사용자가 성격을 적어 둔 서가만: 한 줄 소개와 낱말 */
  private static shelfNotes(shelves: Shelf[]) {
    const notes = shelves.filter((shelf) => shelf.intro || shelf.hintWords?.length).map((shelf) => ({ name: shelf.name, intro: shelf.intro || undefined, words: shelf.hintWords?.slice(-20) }));
    return notes.length ? { shelfNotes: notes } : {};
  }

  /** 사서가 정리한 글의 한도 (AI가 끝없이 길게 쓰지 못하게). 링크 읽기 skill 5 · 6절의 개수와 맞춤 */
  private static readonly noteLimits = { steps: 8, prepare: 20, sections: 6, points: 7, lineLength: 240 };

  /** 할 일 단계: {text, how}. 글만 온 답도 받음 */
  private static steps(value: unknown): Pick<Task, 'text' | 'detail'>[] {
    if (!Array.isArray(value)) return [];
    return value
      .map((raw) => {
        const step = (raw && typeof raw === 'object' ? raw : { text: raw }) as Record<string, unknown>;
        const text = OpenAiHelper.noteLine(step.text);
        const detail = OpenAiHelper.noteLine(step.how);
        // 할 일 이름을 되풀이한 설명은 뺌
        return { text, ...(detail && detail !== text ? { detail } : {}) };
      })
      .filter((step) => step.text)
      .slice(0, OpenAiHelper.noteLimits.steps);
  }

  /** 한 줄 결론과, 준비물(할 일) 또는 소제목별 요점(지식) */
  private static notes(answer: Record<string, unknown>, branch: 'todo' | 'know'): { conclusion: string[]; body: string[] } {
    const { prepare, sections, points } = OpenAiHelper.noteLimits;
    const lines = (value: unknown, max: number) => (Array.isArray(value) ? value.map(OpenAiHelper.noteLine).filter(Boolean).slice(0, max) : []);
    const conclusionText = OpenAiHelper.noteLine(answer.conclusion);
    const conclusion = conclusionText ? [SummaryText.conclusion(conclusionText)] : [];
    if (branch === 'todo') {
      const things = lines(answer.prepare, prepare);
      return { conclusion, body: [...lines(answer.summary, 2), ...(things.length ? [SummaryText.heading(SummaryText.prepareHeading), ...things] : [])] };
    }
    const body = (Array.isArray(answer.sections) ? answer.sections : []).slice(0, sections).flatMap((raw) => {
      const section = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const inside = lines(section.points, points);
      const heading = OpenAiHelper.noteLine(section.heading);
      return inside.length ? [...(heading ? [SummaryText.heading(heading)] : []), ...inside] : [];
    });
    return { conclusion, body: body.length ? body : lines(answer.summary, points) };
  }

  /** 한 줄로 다듬음: 줄바꿈을 없애고, AI가 앞에 붙인 "- " · "## " 같은 표시를 뗌 (표시는 SummaryText가 붙임) */
  private static noteLine(value: unknown): string {
    if (typeof value !== 'string') return '';
    return value.replace(/\s+/g, ' ').replace(/^\s*(?:[-*•>]\s+|#+\s+)+/, '').trim().slice(0, OpenAiHelper.noteLimits.lineLength);
  }

  private static text(value: unknown): string {
    return typeof value === 'string' ? value.trim().slice(0, 120) : '';
  }

  private static lines(value: unknown, max: number): string[] {
    return Array.isArray(value) ? value.map(OpenAiHelper.text).filter(Boolean).slice(0, max) : [];
  }
}

/** 화면에 보일 AI 오류 문구 */
export function explainAiError(error: unknown): string {
  const code = error instanceof AiHelperError ? error.code : 'network';
  if (code === 'refused') return `AI가 요청을 받지 않았어요 (${(error as Error).message}). 잠시 뒤 다시 해 보고, 계속되면 이 문구를 알려 주세요.`;
  const messages: Record<string, string> = {
    'no-key': 'AI 도움이 꺼져 있어요.',
    'bad-key': '키가 맞지 않아요. OpenAI에서 키를 다시 확인해 주세요.',
    quota: '사용 한도에 걸렸어요. OpenAI 결제 · 한도를 확인해 주세요.',
    timeout: 'AI가 너무 오래 걸렸어요. 잠시 뒤 다시 해 주세요.',
    network: 'AI에 연결하지 못했어요. 인터넷을 확인하고 잠시 뒤 다시 해 주세요.',
    'bad-answer': 'AI의 답을 알아듣지 못했어요. 다시 해 주세요.',
  };
  return messages[code] ?? messages.network;
}
