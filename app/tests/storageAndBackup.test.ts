import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { IndexedDbLibraryStorage } from '../src/adapters/IndexedDbLibraryStorage';
import { BackupImportError } from '../src/domain/BackupService';
import { LibraryMigrator, UnreadableLibraryError } from '../src/domain/LibraryMigrator';
import { ZipArchive } from '../src/domain/ZipArchive';
import { TestLibrary } from './testWorld';

describe('저장소 · 옮기기', () => {
  it('IndexedDB에 저장하고 다시 읽는다 (동기화 장부도)', async () => {
    const world = new TestLibrary();
    world.addTodoMemo('이력서 고치기');
    const storage = new IndexedDbLibraryStorage('test-' + Math.random());
    expect(await storage.loadLibrary()).toBeNull();
    await storage.saveLibrary(world.library);
    expect(await storage.loadLibrary()).toEqual(world.library);
    await storage.saveSyncLedger({ deviceId: 'd1', linkedAccountId: 'a', knownCloudRevision: 3, lastSyncedAt: 5 });
    expect((await storage.loadSyncLedger())?.knownCloudRevision).toBe(3);
  });

  it('v2 도서관을 옮기면 어느 기기에서나 같은 번호가 붙는다', () => {
    const { libraryId: _, ...rest } = new TestLibrary().library;
    const v2 = { ...rest, schemaVersion: 2 };
    expect(LibraryMigrator.migrate(structuredClone(v2))).toEqual({ ...v2, schemaVersion: 3, libraryId: 'opened-2026-12-22' });
    expect(LibraryMigrator.migrate({ ...v2, libraryId: 'abc' }).libraryId).toBe('abc');
  });

  it('모르는 schemaVersion은 받지 않는다', () => {
    expect(() => LibraryMigrator.migrate({ schemaVersion: 99 })).toThrow(UnreadableLibraryError);
    expect(() => LibraryMigrator.migrate('nope')).toThrow(UnreadableLibraryError);
  });

  it('v1 도서관을 v2로 옮긴다 (할 일 t → text, 도장 id, 추천 상태)', () => {
    const v1 = {
      schemaVersion: 1,
      libName: '하윤 서재',
      librarianName: '소냐',
      createdAt: '2026-12-20',
      shelves: [{ id: 's1', kind: 'work', name: '일 서가', stored: false, createdAt: '2026-12-20', wiki: '# 일 서가\n' }],
      items: [{ id: 'i1', title: '이력서', type: 'memo', branch: 'todo', shelfId: 's1', where: 'new', tasks: [{ t: '이력서 고치기', done: true, doneAt: '2026-12-21' }], summary: [], note: '', addedAt: '2026-12-20', inWiki: false }],
      stamps: [{ shelfId: 's1', kind: 'small', itemId: 'i1', at: '2026-12-21' }],
      rec: { day: '2026-12-21', picks: ['i1:0'], skipToday: [], later: [{ k: 'i1:0', until: '2026-12-24' }], skips: { i1: 1 } },
      lastBackupAt: null,
      telemetryConsent: null,
    };
    const v2 = LibraryMigrator.migrate(v1);
    expect(v2.schemaVersion).toBe(3);
    expect(v2.items[0].tasks[0]).toEqual({ text: '이력서 고치기', done: true, doneAt: '2026-12-21' });
    expect(v2.stamps[0].id).toBe('v1-0');
    expect(v2.recommendations.postponed).toEqual([{ key: 'i1:0', until: '2026-12-24' }]);
    expect(v2.removedItems).toEqual([]);
    expect(v2.items[0].updatedAt).toBe(0);
  });
});

describe('내보내기 · 불러오기 (소냐 폴더 · zip)', () => {
  it('crc32는 알려진 값과 같다', () => {
    expect(ZipArchive.crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('만든 zip을 다시 읽는다 (한글 이름)', () => {
    const zip = ZipArchive.create([ZipArchive.textEntry('일 서가/이력서.md', '# 이력서\n'), ZipArchive.textEntry('.sonia/library.json', '{}')]);
    const entries = ZipArchive.read(zip);
    expect(entries.map((e) => e.path)).toEqual(['일 서가/이력서.md', '.sonia/library.json']);
    expect(ZipArchive.entryText(entries[0])).toBe('# 이력서\n');
  });

  it('소냐 폴더 모양으로 내보낸다 (키 없음)', () => {
    const world = new TestLibrary();
    const memo = world.addTodoMemo('이력서 고치기');
    world.library = world.services.growth.completeTask(world.library, memo.id, 0).library;
    world.addLink('https://ex.com/고양이-사진-모음');
    world.services.aiKeys.save('sk-secret-123'); // 키를 넣어 두어도 내보내기에는 실리지 않음
    const files = world.services.exporter.allFolderFiles(world.library);
    const paths = files.map((f) => f.path);
    expect(paths).toContain('커리어 서가/_위키.md');
    expect(paths).toContain('커리어 서가/이력서 고치기.md');
    expect(paths).toContain('새로운 도서/고양이 사진 모음.md');
    expect(paths).toContain('.sonia/library.json');
    const markdown = files.find((f) => f.path === '커리어 서가/이력서 고치기.md')!.text;
    expect(markdown).toContain('- [x] 이력서 고치기');
    expect(markdown).toContain('shelf: "커리어 서가"');
    expect(files.some((f) => /sk-|apiKey|openai/i.test(f.text))).toBe(false);
    expect(JSON.stringify(world.library)).not.toContain('sk-secret-123'); // 서버 동기화도 도서관만 보냄
  });

  it('위키 한 절은 [[자료 이름]]으로 엮인다', () => {
    const world = new TestLibrary();
    const memo = world.addTodoMemo('면접 질문: 세 묶음으로');
    expect(world.services.exporter.wikiSectionFor(memo, ['요약 하나'])).toBe('## 면접 질문: 세 묶음으로\n- 요약 하나\n- [[면접 질문 세 묶음으로]]\n');
  });

  it('내보내고 불러오면 같은 도서관 (백업한 날 기록)', () => {
    const world = new TestLibrary();
    world.addTodoMemo('이력서 고치기');
    const { backup } = world.services;
    const exported = backup.createBackup(world.library);
    expect(exported.library.lastBackupAt).toBe('2026-12-22');
    expect(backup.readBackupFile('소냐.zip', exported.zip)).toEqual(exported.library);
    const json = new TextEncoder().encode(JSON.stringify(exported.library));
    expect(backup.readBackupFile('library.json', json)).toEqual(exported.library);
  });

  it('같은 이름의 자료는 (2)로 나눠 내보낸다', () => {
    const world = new TestLibrary();
    world.addTodoMemo('이력서 고치기');
    world.addTodoMemo('이력서 고치기');
    const paths = world.services.exporter.allFolderFiles(world.library).map((f) => f.path);
    expect(paths).toContain('새로운 도서/이력서 고치기.md');
    expect(paths).toContain('새로운 도서/이력서 고치기 (2).md');
  });

  it('소냐 백업이 아니면 이유를 알려 준다', () => {
    const { backup } = new TestLibrary().services;
    expect(() => backup.readBackupFile('x.zip', new Uint8Array([1, 2, 3]))).toThrow(BackupImportError);
    expect(() => backup.readBackupFile('x.json', new TextEncoder().encode('{"schemaVersion":99}'))).toThrow(/새 버전/);
    expect(() => backup.readBackupFile('x.json', new TextEncoder().encode('not json'))).toThrow(BackupImportError);
  });

  it('백업 알림: 3권부터, 한 번도 안 했거나 7일 지나면', () => {
    const world = new TestLibrary();
    const { backup } = world.services;
    world.addTodoMemo('하나');
    world.addTodoMemo('둘');
    expect(backup.reminderFor(world.library)).toBeNull();
    world.addTodoMemo('셋');
    expect(backup.reminderFor(world.library)).toEqual({ reason: 'neverBackedUp' });
    const backedUp = backup.createBackup(world.library).library;
    expect(backup.reminderFor(backedUp)).toBeNull();
    world.device.clock.day = '2026-12-29';
    expect(backup.reminderFor(backedUp)).toEqual({ reason: 'tooLongSinceLastBackup', daysSinceLastBackup: 7 });
  });
});
