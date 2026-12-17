/**
 * 소냐 사용자 조사 설문 — Google Apps Script 웹앱.
 *
 * Google 시트에 붙은(컨테이너 바인딩) 스크립트로 쓴다.
 *   웹앱 주소            → 설문 페이지
 *   웹앱 주소?page=stats → 응답 통계 페이지
 *
 * 통계 페이지를 아무나 못 보게 하려면 스크립트 속성 STATS_KEY에 값을 넣고
 * 웹앱 주소?page=stats&key=그값 으로 연다. 비워 두면 주소를 아는 누구나 집계를 본다
 * (집계 숫자만 보여 주고 주관식 원문은 보여 주지 않는다).
 */

var SHEET_NAME = 'responses';
var META_COLUMNS = ['submittedAt', 'surveyVersion'];
var MULTI_SEPARATOR = ' | ';

/** 복수 선택 문항. 시트 맨 오른쪽에 문항마다 '선택 개수' 칸을 붙인다(직업별 비교 등 분석용). */
function multiQuestions_() {
  return QUESTIONS.filter(function (q) { return q.type === 'multi'; });
}

function doGet(e) {
  var page = (e && e.parameter && e.parameter.page) || '';
  var isStats = page === 'stats';
  var template = HtmlService.createTemplateFromFile(isStats ? 'Stats' : 'Survey');
  template.questionsJson = toSafeJson_(QUESTIONS);
  template.statsKeyJson = toSafeJson_(isStats ? String((e.parameter && e.parameter.key) || '') : '');
  return template.evaluate()
    .setTitle(isStats ? '소냐 설문 응답 통계' : '저장해 둔 링크, 다시 보시나요? — 소냐 설문')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/** 설문 페이지에서 google.script.run.submitResponse(answers)로 부른다. */
function submitResponse(raw) {
  var clean = validateAnswers(raw);
  if (clean === null) return { ok: true }; // 봇으로 보이는 제출은 저장하지 않고 성공처럼 답한다
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    getSheet_().appendRow(toRow_(clean));
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

/** 통계 페이지에서 google.script.run.getStats(key)로 부른다. */
function getStats(key) {
  var expected = PropertiesService.getScriptProperties().getProperty('STATS_KEY');
  if (expected && key !== expected) throw new Error('통계를 볼 권한이 없어요. 주소의 key 값을 확인해 주세요.');
  var sheet = getSheet_();
  var lastRow = sheet.getLastRow();
  var rows = lastRow > 1
    ? sheet.getRange(2, 1, lastRow - 1, META_COLUMNS.length + QUESTIONS.length).getValues()
    : [];
  return computeStats(rows.map(rowToAnswers_));
}

/** 처음 한 번 실행하면 응답 시트와 머리글을 만든다(웹앱 첫 응답 때도 자동으로 만든다). */
function setup() {
  getSheet_();
}

// ---------------------------------------------------------------------------
// 순수 로직: 시트·HTML과 무관하게 테스트할 수 있다.

function isVisible(question, answers) {
  if (!question.showIf) return true;
  return Object.keys(question.showIf).every(function (id) {
    return answers[id] === question.showIf[id];
  });
}

/**
 * 제출값을 문항 정의에 맞춰 검사하고 정리한다.
 * 안 보이는 문항은 빈 값으로 바꾼다. 형식이 틀리면 Error를 던진다.
 * 봇 방지 칸(_hp)이 채워져 있으면 null을 돌려준다.
 */
function validateAnswers(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('응답 형식이 올바르지 않아요.');
  if (raw._hp) return null;
  var clean = {};
  QUESTIONS.forEach(function (q) {
    if (!isVisible(q, clean)) {
      clean[q.id] = q.type === 'multi' ? [] : '';
      return;
    }
    var v = raw[q.id];
    var empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
    if (empty) {
      if (q.required) throw new Error('"' + q.short + '" 문항에 답해 주세요.');
      clean[q.id] = q.type === 'multi' ? [] : '';
      return;
    }
    if (q.type === 'single') {
      if (q.options.indexOf(v) === -1) throw new Error('"' + q.short + '" 선택지가 올바르지 않아요.');
      clean[q.id] = v;
    } else if (q.type === 'multi') {
      if (!Array.isArray(v)) throw new Error('"' + q.short + '" 선택지가 올바르지 않아요.');
      var seen = {};
      clean[q.id] = q.options.filter(function (opt) { return v.indexOf(opt) !== -1 && !seen[opt] && (seen[opt] = true); });
      if (clean[q.id].length !== v.length) throw new Error('"' + q.short + '" 선택지가 올바르지 않아요.');
    } else if (q.type === 'scale') {
      var n = Number(v);
      if (!(n % 1 === 0 && n >= q.min && n <= q.max)) throw new Error('"' + q.short + '" 값이 올바르지 않아요.');
      clean[q.id] = n;
    } else if (q.type === 'text') {
      if (typeof v !== 'string') throw new Error('"' + q.short + '" 형식이 올바르지 않아요.');
      clean[q.id] = v.trim().slice(0, q.maxLength || 300);
    }
  });
  return clean;
}

/** 응답 목록으로 전체와 직업별(segment 문항의 선택지별) 문항 집계를 만든다. */
function computeStats(responses) {
  var segmentQ = QUESTIONS.filter(function (q) { return q.segment; })[0];
  var segments = { all: responses };
  if (segmentQ) {
    segmentQ.options.forEach(function (opt) {
      segments[opt] = responses.filter(function (r) { return r[segmentQ.id] === opt; });
    });
  }
  var out = { updatedAt: new Date().toISOString(), segmentQuestionId: segmentQ ? segmentQ.id : null, segments: {} };
  Object.keys(segments).forEach(function (name) {
    var list = segments[name];
    var questions = {};
    QUESTIONS.forEach(function (q) {
      var answered = list.filter(function (r) {
        var v = r[q.id];
        return Array.isArray(v) ? v.length > 0 : v !== '' && v !== null && v !== undefined;
      });
      var stat = { answered: answered.length };
      if (q.type === 'single' || q.type === 'multi') {
        stat.counts = {};
        q.options.forEach(function (opt) { stat.counts[opt] = 0; });
        answered.forEach(function (r) {
          [].concat(r[q.id]).forEach(function (opt) { if (opt in stat.counts) stat.counts[opt] += 1; });
        });
        if (q.type === 'multi') {
          var picked = 0;
          answered.forEach(function (r) { picked += r[q.id].length; });
          stat.selectedMean = answered.length ? Math.round((picked / answered.length) * 100) / 100 : null;
        }
      } else if (q.type === 'scale') {
        stat.counts = {};
        var sum = 0;
        for (var s = q.min; s <= q.max; s++) stat.counts[String(s)] = 0;
        answered.forEach(function (r) { stat.counts[String(r[q.id])] += 1; sum += Number(r[q.id]); });
        stat.mean = answered.length ? Math.round((sum / answered.length) * 100) / 100 : null;
      }
      questions[q.id] = stat;
    });
    out.segments[name] = { total: list.length, questions: questions };
  });
  return out;
}

// ---------------------------------------------------------------------------
// 시트 읽고 쓰기

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(META_COLUMNS
      .concat(QUESTIONS.map(function (q) { return q.id + ' ' + q.short; }))
      .concat(multiQuestions_().map(function (q) { return q.id + ' 선택 개수'; })));
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function toRow_(clean) {
  var answers = QUESTIONS.map(function (q) {
    var v = clean[q.id];
    if (q.type === 'multi') return v.join(MULTI_SEPARATOR);
    if (q.type === 'text') return neutralizeFormula_(v);
    return v;
  });
  // 안 보여서 건너뛴 문항은 0이 아니라 빈칸으로 둔다(답하지 않음과 0개를 구분).
  var selectedCounts = multiQuestions_().map(function (q) { return clean[q.id].length || ''; });
  return [new Date(), SURVEY_VERSION].concat(answers, selectedCounts);
}

function rowToAnswers_(row) {
  var answers = {};
  QUESTIONS.forEach(function (q, i) {
    var cell = row[META_COLUMNS.length + i];
    if (q.type === 'multi') answers[q.id] = cell === '' ? [] : String(cell).split(MULTI_SEPARATOR);
    else if (q.type === 'scale') answers[q.id] = cell === '' ? '' : Number(cell);
    else answers[q.id] = cell === '' ? '' : String(cell);
  });
  return answers;
}

/** 주관식이 =, +, -, @로 시작하면 시트가 수식으로 실행하지 않도록 앞에 '를 붙인다. */
function neutralizeFormula_(text) {
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function toSafeJson_(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** HTML 템플릿에서 다른 파일(공통 스타일)을 끼워 넣을 때 쓴다. */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}
