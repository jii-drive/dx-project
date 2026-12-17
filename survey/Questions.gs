/**
 * 소냐 사용자 조사 설문 문항.
 * 02-user-research-questions-notes.md 4절과 같은 내용을 유지한다.
 * 문항을 바꾸면 SURVEY_VERSION을 올린다(시트에 응답마다 기록되어, 어느 판 문항에 대한 응답인지 구분된다).
 *
 * type: single(하나 고르기) | multi(여러 개 고르기) | scale(1~5 척도) | text(주관식)
 * showIf: 모든 조건이 맞을 때만 보이는 문항. 안 보인 문항은 빈칸으로 저장된다.
 * ordinal: 선택지에 순서가 있는 문항. 통계에서 선택지 순서를 유지한다(없으면 많이 고른 순).
 * 선택지에는 '|' 문자를 쓰지 않는다(시트에 여러 선택을 ' | '로 이어 저장하기 때문).
 */
var SURVEY_VERSION = 1;

var SCREENED = { q1: '예' };

var QUESTIONS = [
  {
    id: 'q0', short: '직업',
    title: '귀하의 직업은 무엇인가요?',
    hint: '여러 개에 해당하면 요즘 시간을 가장 많이 쓰는 쪽을 골라 주세요',
    type: 'single', required: true, segment: true,
    options: ['직장인', '학생 (대학 · 대학원)', '취업 준비 중', '프리랜서 · 개인사업', '기타']
  },
  {
    id: 'q1', short: '선별: 최근 한 달 저장 경험',
    title: '최근 한 달 안에 "나중에 봐야지" 하고 웹페이지나 링크를 저장한 적이 있나요?',
    type: 'single', required: true,
    options: ['예', '아니요']
  },
  {
    id: 'q2', short: '요즘 신경 쓰는 항목',
    title: '요즘 신경 쓰고 있는 항목을 모두 골라 주세요.',
    type: 'multi', required: true, showIf: SCREENED,
    options: ['직무 · 커리어 공부', '자격증', '운동 · 건강', '식단 · 다이어트', '재테크', '독서 · 교양', '취미 · 여행', '기타']
  },
  {
    id: 'q3', short: '저장하는 곳',
    title: '링크나 글을 저장할 때 주로 쓰는 곳을 모두 골라 주세요.',
    type: 'multi', required: true, showIf: SCREENED,
    options: ['브라우저 북마크', "메신저 '나에게 보내기'", '노션 등 노트 앱', '휴대폰 메모', '스크린샷', '읽기 목록 · 나중에 읽기 앱', '기타']
  },
  {
    id: 'q4', short: '최근 일주일 저장 개수',
    title: '최근 일주일 동안 저장한 링크나 글은 대략 몇 개인가요?',
    type: 'single', required: true, showIf: SCREENED, ordinal: true,
    options: ['0개', '1~4개', '5~9개', '10~19개', '20개 이상']
  },
  {
    id: 'q5', short: '다시 열어 본 비율',
    title: '그동안 저장한 것 가운데 다시 열어 본 것은 어느 정도인가요?',
    type: 'single', required: true, showIf: SCREENED, ordinal: true,
    options: ['거의 없음 (10% 미만)', '10~30%', '30~50%', '50~70%', '70% 이상']
  },
  {
    id: 'q6', short: '최근 한 달 실행 횟수',
    title: '최근 한 달 안에, 저장해 둔 것을 실제로 따라 하거나 실행해 본 적이 있나요?',
    hint: '예: 저장한 운동 루틴을 해 봄, 저장한 강의를 들음',
    type: 'single', required: true, showIf: SCREENED, ordinal: true,
    options: ['없음', '1~2번', '3~5번', '6번 이상']
  },
  {
    id: 'q7', short: '다시 안 보는 가장 큰 이유',
    title: '저장한 것을 다시 열어 보지 않게 되는 가장 큰 이유 하나를 골라 주세요.',
    type: 'single', required: true, showIf: SCREENED,
    options: ['어디에 저장했는지 찾기 어려워서', '너무 많이 쌓여서 무엇부터 볼지 몰라서', '언제 할지 정해 두지 않아서', '시간이 없어서', '관심이 식어서', '저장한 것만으로 충분해서', '기타']
  },
  {
    id: 'q8', short: '관리 도구 사용 경험',
    title: '지난 1년 동안 할 일 · 목표 · 습관 관리 도구(노션, 투두 앱, 습관 앱 등)를 쓰다가 그만둔 적이 있나요?',
    type: 'single', required: true, showIf: SCREENED,
    options: ['그만둔 적 있음', '지금도 쓰고 있음', '써 본 적 없음']
  },
  {
    id: 'q9', short: '관리 도구를 그만둔 이유',
    title: '그만둔 이유를 모두 골라 주세요.',
    type: 'multi', required: true, showIf: { q1: '예', q8: '그만둔 적 있음' },
    options: ['처음 세팅이 번거로워서', '매번 기록하기 귀찮아서', '할 일이 너무 쌓여서', '효과가 느껴지지 않아서', '다른 도구로 옮겨서', '기타']
  },
  {
    id: 'q10', short: '게임 요소 앱 경험',
    title: '레벨 · 캐릭터 · 연속 기록 같은 게임 요소가 있는 습관 · 공부 앱을 써 본 적이 있나요?',
    type: 'single', required: true, showIf: SCREENED,
    options: ['써 본 적 없음', '써 봤고 지금도 씀', '써 봤지만 그만둠']
  },
  {
    id: 'q11', short: '서버 보관 신경 쓰임 (1~5)',
    title: '내가 저장한 링크나 관심사가 서비스 제공 회사의 서버에 보관되는 것이 얼마나 신경 쓰이나요?',
    type: 'scale', required: true, showIf: SCREENED, ordinal: true,
    min: 1, max: 5, minLabel: '전혀 신경 쓰이지 않음', maxLabel: '매우 신경 쓰임'
  },
  {
    id: 'q12', short: '저장하고 하지 못한 것 (주관식)',
    title: '(선택) 최근에 저장해 두고 결국 하지 못한(또는 안 한) 것과, 그 이유를 적어 주세요.',
    type: 'text', required: false, maxLength: 300
  }
];
