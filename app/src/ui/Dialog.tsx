import { useEffect } from 'preact/hooks';
import { SoniaPortrait } from './SoniaPortrait';

export interface Choice {
  label: string;
  run?: () => void;
  kind?: 'pri' | 'acc';
}
export interface Say {
  text: string;
  choices?: Choice[];
}

/** 사서 대화창. 프로토타입 v2처럼 지도 아래쪽에 겹쳐 뜨고, 왼쪽에 사서 얼굴. 단추를 누르거나 닫으면 onClose */
export function Dialog({ name, say, onClose }: { name: string; say: Say; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !say.choices?.length && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [say, onClose]);
  return (
    <section class="dlg" role="status" aria-live="polite">
      <SoniaPortrait />
      <div class="body">
      <span class="nm">{name}</span>
      <p class="tx">{say.text}</p>
      <div class="ch">
        {(say.choices?.length ? say.choices : [{ label: '계속하기' }]).map((c) => (
          <button
            class={`btn sm ${c.kind ?? ''}`}
            onClick={() => {
              onClose();
              c.run?.();
            }}
          >
            ▶ {c.label}
          </button>
        ))}
      </div>
      </div>
    </section>
  );
}
