import { render } from 'preact';
import { SoniaServices } from './services/SoniaServices';
import { App } from './ui/App';
import { SoniaContext } from './ui/SoniaContext';
// 글꼴은 앱과 함께 올립니다 (12/23 기획자 결정, docs/grip T11).
// 외부(Google Fonts · jsdelivr)에서 불러오면 로그인하지 않은 사람의 브라우저도 다른 서버에 요청을 보내게 되므로.
import 'galmuri/dist/galmuri.css';
import '@fontsource/noto-sans-kr/400.css';
import '@fontsource/noto-sans-kr/700.css';
import '@fontsource/silkscreen/400.css';
import './ui/styles.css';

// 어떤 구현(저장소 · 서버 · AI)을 쓸지는 SoniaServices.forBrowser() 한 군데에서 정합니다.
const services = SoniaServices.forBrowser();

render(
  <SoniaContext.Provider value={services}>
    <App />
  </SoniaContext.Provider>,
  document.getElementById('app')!,
);
