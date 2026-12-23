import { describe, expect, it } from 'vitest';
import { LibraryActivity } from '../src/domain/LibraryActivity';
import { TestLibrary } from './testWorld';

describe('LibraryActivity (사서 활동 기록)', () => {
  it('맡김 · 해냄을 최근 것부터 보여 준다', () => {
    const world = new TestLibrary();
    const memo = world.addTodoMemo('이력서 고치기');
    world.library = world.services.growth.completeTask(world.library, memo.id, 0).library;
    const lines = new LibraryActivity().recentLines(world.library, 5);
    expect(lines[0].text).toContain('이력서 고치기');
    expect(lines.some((line) => line.text.includes('맡겨서'))).toBe(true);
    expect(lines.some((line) => line.text.includes('해냈어요'))).toBe(true);
    // 같은 날이면 해냄 · 꽂힘이 맡김보다 위
    expect(lines.findIndex((l) => l.text.includes('맡겨서'))).toBeGreaterThan(lines.findIndex((l) => l.text.includes('해냈어요')));
  });

  it('빈 도서관이면 빈 목록', () => {
    expect(new LibraryActivity().recentLines(new TestLibrary().library, 5)).toEqual([]);
  });
});
