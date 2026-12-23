import type { Branch, Library } from './model';

/** 사용자가 어떤 종류의 링크를 어느 갈래로 골라 왔나 (예: 맛집·카페·여행지 → 할 일 2번) */
export interface BranchHabit {
  linkKind: string;
  branch: Branch;
  times: number;
}

/**
 * 갈래 습관 (12/23, link-reading-skill.md 3절): 사서가 같은 질문을 계속 하지 않게 하는 규칙.
 * 사용자가 "할 일로 구분해 줘 / 지식으로 정리해 줘"를 고른 자료(branchCheck 'user')를 링크 종류별로 셉니다.
 * 같은 종류를 같은 갈래로 정한 횟수(settings.branchChoicesBeforeNotAsking)만큼 고르면 그 뒤로는 묻지 않고 그쪽으로 정합니다.
 * 따로 저장하지 않고 자료에서 그때그때 셉니다: 다른 기기와 합쳐도 · 자료를 방출해도 저절로 맞아서입니다.
 */
export class BranchHabits {
  constructor(private readonly choicesBeforeNotAsking: number) {}

  /** 지금까지의 습관 (많이 고른 순) */
  habitsIn(library: Library): BranchHabit[] {
    const counts = new Map<string, BranchHabit>();
    for (const item of library.items) {
      if (item.branchCheck !== 'user' || !item.linkKind) continue;
      const key = `${item.linkKind}|${item.branch}`;
      const habit = counts.get(key) ?? { linkKind: item.linkKind, branch: item.branch, times: 0 };
      counts.set(key, { ...habit, times: habit.times + 1 });
    }
    return [...counts.values()].sort((a, b) => b.times - a.times);
  }

  /**
   * 이 종류는 이미 정해진 갈래가 있나. 정해졌으면 그 갈래, 아니면 null.
   * 양쪽을 섞어 골랐으면(맛집을 할 일로도 지식으로도) 더 많이 고른 쪽이 기준만큼이고 다른 쪽보다 많을 때만 정해진 것으로 봅니다.
   */
  settledBranchFor(library: Library, linkKind: string | undefined): Branch | null {
    if (!linkKind) return null;
    const habits = this.habitsIn(library).filter((habit) => habit.linkKind === linkKind);
    const times = (branch: Branch) => habits.find((habit) => habit.branch === branch)?.times ?? 0;
    for (const branch of ['todo', 'know'] as Branch[]) {
      const other = branch === 'todo' ? 'know' : 'todo';
      if (times(branch) >= this.choicesBeforeNotAsking && times(branch) > times(other)) return branch;
    }
    return null;
  }

  /** AI에게 줄 한 줄짜리 습관 목록 (예: "맛집·카페·여행지 → 할 일 2번") */
  describeFor(library: Library): string[] {
    return this.habitsIn(library).map((habit) => `${habit.linkKind} → ${habit.branch === 'todo' ? '할 일' : '지식'} ${habit.times}번`);
  }
}
