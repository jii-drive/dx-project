import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';

/** 지도 위에 뜨는 창. Esc · 닫기 · 바깥 누르기로 닫힘 */
export function Win({ title, onClose, children, tone, wide }: { title: string; onClose: () => void; children: ComponentChildren; tone?: 'err'; wide?: boolean | 'folder' }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div class="veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class={`win ${tone ?? ''} ${wide ? 'wide' : ''} ${wide === 'folder' ? 'folderwin' : ''}`} role="dialog" aria-label={title}>
        <div class="tb">
          <span>{title}</span>
          <button class="btn sm" onClick={onClose} aria-label="닫기">닫기 ✕</button>
        </div>
        <div class="bd">{children}</div>
      </div>
    </div>
  );
}
