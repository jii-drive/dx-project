import type { SceneLand, SceneWeather } from './model';

/**
 * 사용자가 적은 말에서 풍경 · 날씨를 알아봅니다 (12/24, 순수 코드).
 * AI가 "눈 오는 산"에서 눈이나 산을 빠뜨려도 방에는 꼭 보이게 하려는 안전망입니다. AI가 고른 것이 있으면 그것을 따릅니다.
 */
const LANDS: [SceneLand, RegExp][] = [
  ['space', /우주|은하|행성|로켓|space/i],
  ['sea', /바다|해변|해안|바닷가|파도|섬|항구|호수|sea|beach|ocean/i],
  ['desert', /사막|오아시스|desert/i],
  ['mountain', /(^|\s)산(?=$|\s|[속에의이을과장정])|설산|등산|산장|스키|알프스|mountain/i],
  ['forest', /숲|캠핑|정글|나무|forest|camp/i],
  ['city', /도시|야경|빌딩|골목|거리|city/i],
  ['field', /들판|초원|언덕|꽃밭|공원|정원|시골|농장|field|park/i],
];
const WEATHERS: [SceneWeather, RegExp][] = [
  // "눈"은 몸의 눈일 수도 있어, 내리거나 쌓인 말일 때만
  ['snow', /눈(이|도)?\s*(오|온|내리|내린|덮|쌓|사람|밭|꽃)|첫눈|함박눈|설산|설원|겨울|크리스마스|스키|snow|winter/i],
  ['rain', /(^|\s)비\s*(가|오는|온|내)|장마|소나기|빗|rain/i],
  ['petals', /벚꽃|꽃잎|(^|\s)봄|cherry/i],
  ['leaves', /단풍|낙엽|가을|autumn/i],
  ['stars', /별|은하|우주|star/i],
];

export class SceneWords {
  static land(wish: string): SceneLand | undefined {
    return LANDS.find(([, words]) => words.test(wish))?.[0];
  }

  static weather(wish: string): SceneWeather | undefined {
    return WEATHERS.find(([, words]) => words.test(wish))?.[0];
  }

  static isNight(wish: string): boolean {
    return /(^|\s)밤(?!나무|송이|빵)|별|야경|달빛|우주|night/i.test(wish);
  }
}
