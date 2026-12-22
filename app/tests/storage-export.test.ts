import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { IdbStorage } from '../src/adapters/idb-storage';
import { exportFiles, wikiSection } from '../src/domain/markdown';
import { migrate, SchemaError } from '../src/domain/schema';
import { completeTask } from '../src/domain/growth';
import { libWith } from './helpers';

describe('storage · export', () => {
  it('IndexedDB에 저장하고 다시 읽는다', async () => {
    const t = libWith();
    t.todo('이력서 고치기');
    const st = new IdbStorage('test-' + Math.random());
    expect(await st.load()).toBeNull();
    await st.save(t.lib);
    expect(await st.load()).toEqual(t.lib);
  });

  it('모르는 schemaVersion은 받지 않는다', () => {
    expect(() => migrate({ schemaVersion: 99 })).toThrow(SchemaError);
    expect(() => migrate('nope')).toThrow(SchemaError);
  });

  it('소냐 폴더 모양으로 내보낸다 (키 없음)', () => {
    const t = libWith();
    const a = t.todo('이력서 고치기');
    t.lib = completeTask(t.lib, a.id, 0, '2026-12-22').lib;
    t.know('https://ex.com/고양이-사진-모음');
    const files = exportFiles(t.lib);
    const paths = files.map((f) => f.path);
    expect(paths).toContain('일 서가/_위키.md');
    expect(paths).toContain('일 서가/이력서 고치기.md');
    expect(paths).toContain('새로운 도서/고양이 사진 모음.md');
    expect(paths).toContain('.sonia/library.json');
    const md = files.find((f) => f.path === '일 서가/이력서 고치기.md')!.text;
    expect(md).toContain('- [x] 이력서 고치기');
    expect(md).toContain('shelf: "일 서가"');
    expect(files.some((f) => /sk-|apiKey|openai/i.test(f.text))).toBe(false);
  });

  it('위키 한 절은 [[자료 이름]]으로 엮인다', () => {
    const t = libWith();
    const a = t.todo('면접 질문: 세 묶음으로');
    expect(wikiSection(a, ['요약 하나'])).toBe('## 면접 질문: 세 묶음으로\n- 요약 하나\n- [[면접 질문 세 묶음으로]]\n');
  });
});
