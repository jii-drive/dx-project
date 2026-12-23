import type { SoniaSettings } from '../config';
import type { ItemAnalysis } from '../domain/ItemClassifier';
import type { Shelf, Task } from '../domain/model';
import { AiHelperError, type AiHelper } from '../ports/AiHelper';
import type { AiKeyStore } from '../ports/AiKeyStore';

/** fetch를 바꿔 끼울 수 있게 (시험에서는 가짜 응답) */
export type FetchLike = (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

/**
 * OpenAI로 사서를 돕습니다 (사용자 키, 브라우저에서 직접 부름).
 *
 * 보내는 것은 최소한만 (01 8절, CLAUDE.md "AI"):
 * - 링크 분석: 링크 주소와 서가 이름 목록. 페이지 내용은 읽지 않습니다(브라우저가 남의 페이지를 열 수 없으므로)
 * - 위키 요약: 자료 제목과 할 일 · 요약 몇 줄
 * - 사서에게 묻기: 사용자의 질문과 후보 자료의 제목
 * 메모 원문 · 위키 전체 · 이메일은 보내지 않습니다.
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

  async analyzeLink(link: string, shelves: Shelf[]): Promise<ItemAnalysis> {
    const shelfNames = shelves.map((shelf) => shelf.name);
    const answer = await this.askForJson(
      [
        '너는 개인 도서관의 사서야. 사용자가 맡긴 링크 주소만 보고 자료를 분류해. 페이지 내용은 볼 수 없으니 주소에서 읽히는 만큼만 짐작해.',
        'JSON으로만 답해: {"title": 짧은 한국어 제목, "branch": "todo" 또는 "know", "shelf": 아래 서가 이름 중 하나 또는 null,',
        ' "tasks": branch가 todo면 해 볼 일 1~3개(짧은 한국어, "~하기"), 아니면 [], "summary": 알 수 있는 내용 0~3줄 (모르면 [])}',
        'branch: 따라 하거나 해 볼 일이면 todo, 읽고 알아 둘 지식이면 know. 짐작할 수 없으면 shelf는 null.',
        `서가 이름: ${JSON.stringify(shelfNames)}`,
      ].join('\n'),
      link,
    );
    const title = OpenAiHelper.text(answer.title);
    const branch = answer.branch === 'todo' ? 'todo' : answer.branch === 'know' ? 'know' : null;
    if (!title || !branch) throw new AiHelperError('bad-answer');
    const shelf = shelves.find((s) => s.name === answer.shelf) ?? null;
    const tasks: Task[] = branch === 'todo' ? OpenAiHelper.lines(answer.tasks, 3).map((text) => ({ text, done: false })) : [];
    const host = link.replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
    return {
      title,
      type: 'link',
      src: link.trim(),
      via: host,
      branch,
      shelfId: shelf?.id ?? null,
      tasks: branch === 'todo' && !tasks.length ? [{ text: '원본 보며 할 일 정리하기', done: false }] : tasks,
      summary: OpenAiHelper.lines(answer.summary, 3),
    };
  }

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
