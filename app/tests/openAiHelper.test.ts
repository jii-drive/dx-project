import { describe, expect, it } from 'vitest';
import { OpenAiHelper, explainAiError, type FetchLike } from '../src/adapters/OpenAiHelper';
import type { Shelf } from '../src/domain/model';
import { AiHelperError } from '../src/ports/AiHelper';
import { MemoryAiKeyStore } from '../src/ports/AiKeyStore';

// 진짜 OpenAI는 부르지 않고, 보낸 요청을 기록하는 가짜 fetch로 봅니다
function fakeOpenAi(reply: { status?: number; content?: unknown }) {
  const sent: { url: string; headers: Record<string, string>; body: any }[] = [];
  const fetchFn: FetchLike = async (url, init) => {
    sent.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    const status = reply.status ?? 200;
    return { ok: status < 400, status, json: async () => ({ choices: [{ message: { content: JSON.stringify(reply.content) } }] }) };
  };
  return { sent, fetchFn };
}

const shelves: Shelf[] = [
  { id: 's-work', kind: 'work', name: '커리어 서가', stored: false, createdAt: '2026-12-22', wiki: '', updatedAt: 1 },
  { id: 's-trip', kind: 'trip', name: '여행 서가', stored: false, createdAt: '2026-12-22', wiki: '', updatedAt: 1 },
];
const settings = { aiModel: 'gpt-4o-mini', aiTimeoutMs: 1000 };

describe('OpenAiHelper', () => {
  it('키가 없으면 꺼져 있고, 부르면 no-key', async () => {
    const helper = new OpenAiHelper(new MemoryAiKeyStore(), settings, fakeOpenAi({}).fetchFn);
    expect(helper.isEnabled).toBe(false);
    await expect(helper.analyzeLink('https://ex.com/a', shelves)).rejects.toMatchObject({ code: 'no-key' });
  });

  it('링크 분석: 주소와 서가 이름만 보내고, 답의 서가 이름을 서가 id로 바꾼다', async () => {
    const { sent, fetchFn } = fakeOpenAi({ content: { title: '이력서 숫자로 쓰기', branch: 'todo', shelf: '커리어 서가', tasks: ['성과 숫자 3개 뽑기'], summary: ['성과를 숫자로'] } });
    const helper = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fetchFn);
    const analysis = await helper.analyzeLink('https://ex.com/resume-numbers', shelves);
    expect(analysis).toMatchObject({ title: '이력서 숫자로 쓰기', branch: 'todo', shelfId: 's-work', type: 'link', via: 'ex.com' });
    expect(analysis.tasks).toEqual([{ text: '성과 숫자 3개 뽑기', done: false }]);
    expect(sent[0].headers.Authorization).toBe('Bearer sk-test');
    // 12/23: 지시는 마크다운 skill 문서 그대로, 재료(주소 · 페이지 · 서가 · 습관)는 JSON 하나로
    expect(sent[0].body.messages[0].content).toContain('# 사서의 링크 읽기');
    expect(JSON.parse(sent[0].body.messages[1].content)).toEqual({
      link: 'https://ex.com/resume-numbers',
      page: null,
      shelves: ['커리어 서가', '여행 서가'],
      habits: [],
      chosenBranch: null,
    });
  });

  it('모르는 서가 이름이면 서가 미정, 답이 이상하면 bad-answer', async () => {
    const helper = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fakeOpenAi({ content: { title: '무언가', branch: 'know', shelf: '없는 서가' } }).fetchFn);
    expect((await helper.analyzeLink('https://ex.com/x', shelves)).shelfId).toBeNull();
    const broken = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fakeOpenAi({ content: { branch: 'maybe' } }).fetchFn);
    await expect(broken.analyzeLink('https://ex.com/x', shelves)).rejects.toMatchObject({ code: 'bad-answer' });
  });

  it('401은 키 오류, 429는 한도로 알려 준다', async () => {
    const badKey = new OpenAiHelper(new MemoryAiKeyStore('sk-wrong'), settings, fakeOpenAi({ status: 401 }).fetchFn);
    const error = await badKey.checkConnection().catch((e) => e);
    expect(error).toBeInstanceOf(AiHelperError);
    expect(explainAiError(error)).toContain('키가 맞지 않아요');
    const quota = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fakeOpenAi({ status: 429 }).fetchFn);
    await expect(quota.checkConnection()).rejects.toMatchObject({ code: 'quota' });
  });

  it('사서에게 묻기: 후보 제목만 보내고 고른 번호를 key로 돌려준다', async () => {
    const { sent, fetchFn } = fakeOpenAi({ content: { pick: 1, why: '30분이면 끝낼 수 있어요.' } });
    const helper = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fetchFn);
    const answer = await helper.pickOne('30분 있어', [
      { key: 'a', label: '토익 LC 파트3' },
      { key: 'b:0', label: '이력서 한 장으로 줄이기' },
    ]);
    expect(answer).toEqual({ key: 'b:0', why: '30분이면 끝낼 수 있어요.' });
    expect(JSON.parse(sent[0].body.messages[1].content).candidates).toEqual([
      { index: 0, title: '토익 LC 파트3' },
      { index: 1, title: '이력서 한 장으로 줄이기' },
    ]);
  });

  // 12/23: OpenAI의 JSON 답 모드는 메시지에 "JSON" 낱말이 없으면 400으로 거절합니다 (연결 확인이 이것 때문에 실패했음)
  it('모든 질문에 JSON 낱말이 들어 있고, 400은 인터넷 문제가 아니라 거절로 알린다', async () => {
    const { sent, fetchFn } = fakeOpenAi({ content: { ok: true, title: 't', branch: 'know', lines: ['a'], pick: 0, why: 'w' } });
    const helper = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fetchFn);
    await helper.checkConnection();
    await helper.analyzeLink('https://ex.com/a', shelves);
    await helper.summarize('제목', ['한 줄']);
    await helper.pickOne('뭐 할까', [{ key: 'a', label: '가' }, { key: 'b', label: '나' }]);
    for (const request of sent) expect(JSON.stringify(request.body.messages)).toMatch(/json/i);
    const refused = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fakeOpenAi({ status: 400 }).fetchFn);
    const error = await refused.checkConnection().catch((e) => e);
    expect(error).toMatchObject({ code: 'refused' });
    expect(explainAiError(error)).toContain('HTTP 400');
  });

  it('제목만 읽은 링크(막힌 유튜브 등)는 AI가 지어낸 단계 · 요약을 쓰지 않는다', async () => {
    const page = { title: '엑셀 VLOOKUP 10분 정리', description: '', text: '' };
    const reply = { title: '엑셀 VLOOKUP', branch: 'todo', confidence: 'high', shelf: null, tasks: ['지어낸 단계'], summary: ['지어낸 요약'], readFrom: 'text' };
    const helper = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fakeOpenAi({ content: reply }).fetchFn);
    expect(await helper.analyzeLink('https://youtu.be/x', shelves, { page })).toMatchObject({ tasks: [{ text: '원본 열어 할 일 정리하기' }], summary: [], readFrom: 'title' });
    expect(await helper.analyzeLink('https://youtu.be/x', shelves, { page, chosenBranch: 'know' })).toMatchObject({ tasks: [], summary: [], readFrom: 'title' });
  });

  it('할 일은 준비물과 단계별 설명을, 지식은 결론과 소제목별 요점을 담는다. 마감은 소제목 앞에', async () => {
    const page = { title: '글', description: '', text: '본문' };
    const read = (content: object) => new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fakeOpenAi({ content }).fetchFn).analyzeLink('https://ex.com/a', shelves, { page });
    const base = { title: '제목', confidence: 'high', shelf: null, readFrom: 'text' };
    const recipe = await read({ ...base, branch: 'todo', conclusion: '7분 찌개', prepare: ['- 김치 3줌', '물\n700ml'], tasks: [{ text: '볶기', how: '중불에서 3분' }, { text: '끓이기', how: '끓이기' }, '담기', { how: '이름 없음' }], sections: [{ heading: '무시', points: ['무시'] }], deadline: '2027-01-31' });
    expect(recipe.summary).toEqual(['> 7분 찌개', '마감: 2027-01-31', '### 준비물', '김치 3줌', '물 700ml']);
    expect(recipe.tasks).toEqual([{ text: '볶기', detail: '중불에서 3분', done: false }, { text: '끓이기', done: false }, { text: '담기', done: false, when: '마감 전' }]);
    const article = await read({ ...base, branch: 'know', conclusion: '> 결론', prepare: ['무시'], tasks: [], sections: [{ heading: '## 까닭', points: ['하나', 3, ''] }, { heading: '빈 칸', points: [] }, null] });
    expect(article).toMatchObject({ summary: ['> 결론', '### 까닭', '하나'], tasks: [] });
  });

  it('링크 읽기 답: 확신이 낮으면 물을 자료로, 마감은 마지막 할 일과 요약에, 사용자가 고른 갈래가 먼저', async () => {
    const page = { title: '청년 월세 지원 신청 안내', description: '1/31 마감', text: '' };
    const reply = { title: '청년 월세 지원', kind: '공고·신청', branch: 'know', confidence: 'low', shelf: null, tasks: ['자격 확인하기', '신청하기'], deadline: '2027-01-31', summary: [], readFrom: 'description', why: '신청이 필요해요' };
    const { sent, fetchFn } = fakeOpenAi({ content: reply });
    const helper = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fetchFn);
    const asked = await helper.analyzeLink('https://ex.com/rent', shelves, { page });
    expect(asked).toMatchObject({ branch: 'know', needsBranchChoice: true, linkKind: '공고·신청', readFrom: 'description' });
    const chosen = await helper.analyzeLink('https://ex.com/rent', shelves, { page, chosenBranch: 'todo' });
    expect(chosen.needsBranchChoice).toBe(false);
    expect(chosen.tasks).toEqual([{ text: '자격 확인하기', done: false }, { text: '신청하기', done: false, when: '마감 전' }]);
    expect(chosen.summary).toContain('마감: 2027-01-31');
    expect(JSON.parse(sent[0].body.messages[1].content).page).toEqual(page);
  });
});

describe('서가 미정 책 묶기 · 테마 만들기 (12/24)', () => {
  const themes = [{ key: 'trip', label: '여행사' }, { key: 'study', label: '독서실' }];
  const books = ['차박 준비물', '텐트 고르기', '캠핑 요리'].map((title, i) => ({ id: `b${i}`, title, summary: ['하나', '둘', '셋'] }));

  it('제목과 요약 두 줄만 보내고, 책 번호를 id로 바꾼다', async () => {
    const { sent, fetchFn } = fakeOpenAi({ content: { groups: [{ name: '캠핑', intro: '주말 캠핑', hintWords: ['캠핑', '텐트', 'x'], theme: '없는 테마', books: [0, 1, 2, 9] }, { name: '', books: [] }, null] } });
    const helper = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fetchFn);
    const groups = await helper.groupTopics(books, shelves, themes, 3);
    expect(groups).toEqual([{ topic: { key: 'ai:캠핑 서가', name: '캠핑 서가', kind: 'custom', theme: 'study', hintWords: ['캠핑', '텐트'], intro: '주말 캠핑' }, itemIds: ['b0', 'b1', 'b2'] }]);
    const payload = JSON.parse(sent[0].body.messages[1].content);
    expect(payload.books[0]).toEqual({ n: 0, title: '차박 준비물', summary: ['하나', '둘'] });
  });

  it('답에 묶음 목록이 없으면 bad-answer', async () => {
    const helper = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fakeOpenAi({ content: { ok: true } }).fetchFn);
    await expect(helper.groupTopics(books, shelves, themes, 3)).rejects.toMatchObject({ code: 'bad-answer' });
  });

  it('테마 만들기는 분위기 · 서가 이름 · 소품 이름만 보내고, 소개를 적은 서가는 링크 읽기에 함께 알린다', async () => {
    const { sent, fetchFn } = fakeOpenAi({ content: { title: '제목', branch: 'know', shelf: null } });
    const helper = new OpenAiHelper(new MemoryAiKeyStore('sk-test'), settings, fetchFn);
    await helper.designTheme('비 오는 캠핑장', '캠핑 서가', { wall: ['액자'], floor: ['화분'] });
    expect(JSON.parse(sent[0].body.messages[1].content)).toEqual({ wish: '비 오는 캠핑장', shelf: '캠핑 서가', wallProps: ['액자'], floorProps: ['화분'] });
    await helper.analyzeLink('https://ex.com/a', [{ ...shelves[0], intro: '봄 이직 준비' }, shelves[1]]);
    expect(JSON.parse(sent[1].body.messages[1].content).shelfNotes).toEqual([{ name: '커리어 서가', intro: '봄 이직 준비' }]);
  });
});
