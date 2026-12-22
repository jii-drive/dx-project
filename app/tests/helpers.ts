import { emptyLibrary, addItem } from '../src/domain/library';
import { analyzeLink, analyzeMemo } from '../src/domain/classify';
import type { Library } from '../src/domain/schema';

export const ids = () => {
  let n = 0;
  return () => `id${++n}`;
};

export function libWith(today = '2026-12-22') {
  const newId = ids();
  let lib: Library = emptyLibrary(today, { kinds: ['study', 'work', 'cook'], newId });
  const add = (a: ReturnType<typeof analyzeLink>) => {
    const r = addItem(lib, a, today, newId, true);
    lib = r.lib;
    return r.item;
  };
  return {
    get lib() {
      return lib;
    },
    set lib(v: Library) {
      lib = v;
    },
    newId,
    todo: (text: string) => add(analyzeMemo(text, lib.shelves, { branch: 'todo' })),
    know: (url: string) => add(analyzeLink(url, lib.shelves)),
  };
}
