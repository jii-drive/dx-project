/**
 * 압축 없는(store) zip 만들기 · 읽기. 소냐 폴더 내보내기용이라 외부 라이브러리 없이 둡니다.
 * - 파일 이름은 UTF-8로 적고 표시(플래그 bit 11)를 켭니다 → 한글 이름이 macOS · Windows에서 그대로 보임
 * - 읽기는 소냐가 만든 zip(압축 없음)만 받습니다. 압축된 파일은 건너뜁니다.
 */
export interface ZipEntry {
  path: string;
  data: Uint8Array;
}

/** zip이 아니거나 망가졌을 때 */
export class ZipReadError extends Error {}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export class ZipArchive {
  /** zip 표준의 CRC-32 표 (한 번만 만듦) */
  private static readonly crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  static crc32(data: Uint8Array): number {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) crc = ZipArchive.crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  static textEntry(path: string, text: string): ZipEntry {
    return { path, data: textEncoder.encode(text) };
  }

  static entryText(entry: ZipEntry): string {
    return textDecoder.decode(entry.data);
  }

  /** 파일들을 zip 한 덩어리로 (각 파일 앞의 "지역 머리" + 끝의 "중앙 목록" + "끝 표시") */
  static create(entries: ZipEntry[]): Uint8Array {
    const localParts: Uint8Array[] = [];
    const centralParts: Uint8Array[] = [];
    let offset = 0;
    for (const entry of entries) {
      const name = textEncoder.encode(entry.path);
      const crc = ZipArchive.crc32(entry.data);
      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true); // 지역 머리 표시
      lv.setUint16(4, 20, true); // 풀 때 필요한 버전 2.0
      lv.setUint16(6, 0x0800, true); // 이름이 UTF-8
      lv.setUint16(8, 0, true); // 압축 없음
      lv.setUint32(14, crc, true);
      lv.setUint32(18, entry.data.length, true);
      lv.setUint32(22, entry.data.length, true);
      lv.setUint16(26, name.length, true);
      local.set(name, 30);
      localParts.push(local, entry.data);

      const central = new Uint8Array(46 + name.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true); // 중앙 목록 표시
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, entry.data.length, true);
      cv.setUint32(24, entry.data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true); // 이 파일의 지역 머리가 시작하는 곳
      central.set(name, 46);
      centralParts.push(central);
      offset += local.length + entry.data.length;
    }
    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); // 끝 표시
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const zip = new Uint8Array(offset + centralSize + 22);
    let position = 0;
    for (const part of [...localParts, ...centralParts, end]) {
      zip.set(part, position);
      position += part.length;
    }
    return zip;
  }

  /** zip을 읽어 파일들로 (끝 표시 → 중앙 목록 → 각 파일 순서로 따라감) */
  static read(bytes: Uint8Array): ZipEntry[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let endPosition = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        endPosition = i;
        break;
      }
    }
    if (endPosition < 0) throw new ZipReadError('zip 파일이 아니에요.');
    const entryCount = view.getUint16(endPosition + 10, true);
    let position = view.getUint32(endPosition + 16, true);
    const entries: ZipEntry[] = [];
    for (let n = 0; n < entryCount; n++) {
      if (view.getUint32(position, true) !== 0x02014b50) throw new ZipReadError('zip 파일이 망가졌어요.');
      const method = view.getUint16(position + 10, true);
      const size = view.getUint32(position + 20, true);
      const nameLength = view.getUint16(position + 28, true);
      const extraLength = view.getUint16(position + 30, true);
      const commentLength = view.getUint16(position + 32, true);
      const localHeaderAt = view.getUint32(position + 42, true);
      const path = textDecoder.decode(bytes.subarray(position + 46, position + 46 + nameLength));
      position += 46 + nameLength + extraLength + commentLength;
      if (method !== 0) continue; // 압축된 파일은 건너뜀
      const dataStart = localHeaderAt + 30 + view.getUint16(localHeaderAt + 26, true) + view.getUint16(localHeaderAt + 28, true);
      entries.push({ path, data: bytes.subarray(dataStart, dataStart + size) });
    }
    return entries;
  }
}
