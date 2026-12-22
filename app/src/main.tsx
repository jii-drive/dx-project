import { render } from 'preact';
import { IdbStorage } from './adapters/idb-storage';
import { noAI } from './adapters/no-ai';
import { App } from './ui/App';
import './ui/styles.css';

// 구현을 고르는 곳은 여기 한 군데입니다. 화면은 Storage 인터페이스만 압니다.
const storage = new IdbStorage();
const ai = noAI; // 설정에서 키를 넣으면 OpenAI 제공자로 바꿈 (다음 단계)

render(<App storage={storage} ai={ai} />, document.getElementById('app')!);
