/**
 * 서버 쪽 도서관 저장소 경계 (로그인한 사람만).
 * 지금: Supabase의 libraries 표. 다음에 바뀌어도(직접 만든 서버 · 다른 DB) LibrarySync는 그대로.
 *
 * 서버에는 사용자마다 도서관 한 덩어리(document)와, 고칠 때마다 1씩 오르는 revision이 있습니다.
 */
export interface CloudLibrarySnapshot {
  /** 서버에 저장된 도서관 JSON (옛 버전일 수 있어 LibraryMigrator로 옮겨 씀) */
  document: unknown;
  revision: number;
}

export type CloudSaveResult =
  | { saved: true; revision: number }
  /** 그새 다른 기기가 고쳐서 저장을 거절함. 서버의 지금 것을 돌려받아 합친 뒤 다시 올림 */
  | { saved: false; current: CloudLibrarySnapshot | null };

export interface CloudLibraryStore {
  /** 로그인한 사람의 도서관. 아직 없으면 null */
  fetchLibrary(): Promise<CloudLibrarySnapshot | null>;
  /**
   * "내가 마지막으로 본 revision이 아직 그대로라면" 저장합니다 (낙관적 잠금).
   * 처음 올릴 때는 expectedRevision = 0.
   */
  saveIfUnchanged(expectedRevision: number, library: unknown, deviceId: string): Promise<CloudSaveResult>;
  /** 계정과 서버의 도서관을 모두 지웁니다 (되돌릴 수 없음) */
  deleteAccountAndCloudLibrary(): Promise<void>;
}
