import { SONIA_SETTINGS, type SoniaSettings } from '../config';
import { DateMath } from './DateMath';
import { LibraryMigrator, UnreadableLibraryError } from './LibraryMigrator';
import type { FolderFile, MarkdownExporter } from './MarkdownExporter';
import type { Clock, Library } from './model';
import { ZipArchive, ZipReadError } from './ZipArchive';

/** 불러오기를 할 수 없을 때. message는 사용자에게 그대로 보여 줄 수 있는 문장입니다 */
export class BackupImportError extends Error {}

/** 백업 알림을 띄울 이유 */
export type BackupReminder = { reason: 'neverBackedUp' } | { reason: 'tooLongSinceLastBackup'; daysSinceLastBackup: number };

/**
 * 내보내기 · 불러오기 · 백업 알림.
 * 로그인하지 않은 사람에게는 브라우저 데이터를 지우면 사라지는 위험이 있어 꼭 필요하고,
 * 로그인한 사람에게도 "내 파일로 갖고 있기"(Obsidian 등에서 열기) 용도로 남깁니다.
 */
export class BackupService {
  constructor(
    private readonly clock: Clock,
    private readonly exporter: MarkdownExporter,
    private readonly settings: SoniaSettings = SONIA_SETTINGS,
  ) {}

  /** 내보내기: 백업한 날을 기록한 도서관 + 소냐 폴더 파일들 + zip 묶음 */
  createBackup(library: Library): { library: Library; files: FolderFile[]; zip: Uint8Array } {
    const updated = { ...library, lastBackupAt: this.clock.today() };
    const files = this.exporter.allFolderFiles(updated);
    const zip = ZipArchive.create(files.map((file) => ZipArchive.textEntry(file.path, file.text)));
    return { library: updated, files, zip };
  }

  /** 불러오기: 소냐가 내보낸 zip(.sonia/library.json) 또는 library.json 파일 */
  readBackupFile(fileName: string, bytes: Uint8Array): Library {
    const json = /\.json$/i.test(fileName) ? new TextDecoder().decode(bytes) : this.libraryJsonInsideZip(bytes);
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      throw new BackupImportError('파일 내용을 읽지 못했어요. 망가진 파일일 수 있어요.');
    }
    let library: Library;
    try {
      library = LibraryMigrator.migrate(raw);
    } catch (error) {
      throw new BackupImportError(error instanceof UnreadableLibraryError ? '이 앱보다 새 버전에서 만든 백업이거나, 소냐 백업이 아니에요.' : '파일을 읽지 못했어요.');
    }
    const looksComplete = Array.isArray(library.shelves) && Array.isArray(library.items) && Array.isArray(library.stamps) && !!library.recommendations;
    if (!looksComplete) throw new BackupImportError('백업 내용이 비어 있거나 망가졌어요.');
    return library;
  }

  /** 백업 알림을 띄울지. null이면 띄우지 않음 */
  reminderFor(library: Library): BackupReminder | null {
    if (library.items.length < this.settings.itemsBeforeFirstBackupReminder) return null;
    if (!library.lastBackupAt) return { reason: 'neverBackedUp' };
    const daysSinceLastBackup = DateMath.daysBetween(library.lastBackupAt, this.clock.today());
    return daysSinceLastBackup >= this.settings.backupReminderDays ? { reason: 'tooLongSinceLastBackup', daysSinceLastBackup } : null;
  }

  private libraryJsonInsideZip(bytes: Uint8Array): string {
    let entries;
    try {
      entries = ZipArchive.read(bytes);
    } catch (error) {
      throw new BackupImportError(error instanceof ZipReadError ? `${error.message} 소냐에서 내보낸 zip 파일을 골라 주세요.` : '파일을 읽지 못했어요.');
    }
    // zip을 풀었다가 폴더째 다시 묶은 경우("소냐 도서관/.sonia/library.json")도 받습니다
    const libraryEntry = entries.find((entry) => entry.path.replace(/^[^/]+\/(?=\.sonia\/)/, '') === '.sonia/library.json');
    if (!libraryEntry) throw new BackupImportError('소냐 도서관 백업이 아니에요 (.sonia/library.json이 없어요).');
    return ZipArchive.entryText(libraryEntry);
  }
}
