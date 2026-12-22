import { render } from 'preact';
import { IdbStorage } from './adapters/idb-storage';
import { App } from './ui/App';
import './ui/styles.css';

// 구현을 고르는 곳은 여기 한 군데입니다. 화면은 Storage 인터페이스만 압니다.
const storage = new IdbStorage();

render(<App storage={storage} />, document.getElementById('app')!);
