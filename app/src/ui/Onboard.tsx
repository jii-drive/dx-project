import { useState } from 'preact/hooks';
import { CFG, KINDS, TEXT } from '../config';

/** S09 처음 쓸 때 (뼈대: 이름 · 서가 고르기. AI 키 · 옮겨 오기는 다음 단계) */
export function Onboard({ onDone }: { onDone: (o: { libName: string; librarianName: string; kinds: string[] }) => void }) {
  const [libName, setLib] = useState('');
  const [son, setSon] = useState('');
  const [kinds, setKinds] = useState<string[]>([]);
  const [err, setErr] = useState('');

  const toggle = (k: string) => {
    setErr('');
    setKinds((cur) => {
      if (cur.includes(k)) return cur.filter((x) => x !== k);
      if (cur.length >= CFG.maxShelves) {
        setErr(`${CFG.maxShelves}개까지 고를 수 있어요. 나머지는 나중에 빈 방에 들일 수 있어요.`);
        return cur;
      }
      return [...cur, k];
    });
  };
  const submit = () => {
    if (!kinds.length) return setErr('하나 이상 골라 주세요. 맡긴 자료를 꽂을 서가예요.');
    onDone({ libName, librarianName: son, kinds });
  };

  return (
    <div class="card">
      <h2>어서 오세요, 도서관을 열어 볼게요</h2>
      <div class="field">
        <label for="lib">도서관 이름</label>
        <input id="lib" value={libName} placeholder={TEXT.libDefault} onInput={(e) => setLib(e.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="son">사서 이름</label>
        <input id="son" value={son} placeholder={TEXT.librarianDefault} onInput={(e) => setSon(e.currentTarget.value)} />
        <small>비워 두면 기본 이름을 써요. 나중에 바꿀 수 있어요.</small>
      </div>
      <p style={{ margin: '4px 0 8px' }}>요즘 챙기는 쪽을 골라 주세요 (최대 {CFG.maxShelves}개)</p>
      <div class="picks">
        {Object.entries(KINDS).map(([k, v]) => (
          <button class="btn" aria-pressed={kinds.includes(k)} onClick={() => toggle(k)}>
            {v.pick}
          </button>
        ))}
      </div>
      {err && <p class="ferr">! {err}</p>}
      <button class="btn pri" onClick={submit}>
        도서관 열기
      </button>
    </div>
  );
}
