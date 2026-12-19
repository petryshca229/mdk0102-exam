(function () {
  'use strict';

  var STORAGE_KEY_V2 = 'mdk0102_exam_state_v2';
  var STORAGE_KEY_V1 = 'mdk0102_exam_state_v1';

  var SUBJECTS = {
    mdk0102: {
      id: 'mdk0102',
      shortName: 'МДК 01.02',
      fullName: 'МДК 01.02 · Эксплуатация и ремонт',
      ticketDesc: '1 технический + 1 по ПТЭ / ИСИ / ИДП',
      questions: Array.isArray(window.EXAM_QUESTIONS) ? window.EXAM_QUESTIONS : [],
      slot1Categories: ['tech'],
      slot2Categories: ['pte'],
      categories: {
        tech: { label: 'Техника / Тормоза', pill: 'pill-tech' },
        pte: { label: 'ПТЭ · ИСИ · ИДП', pill: 'pill-pte' }
      },
      filterDefs: [
        { id: 'all', label: 'Все' },
        { id: 'tech', label: 'Техника', cat: 'tech' },
        { id: 'pte', label: 'ПТЭ / ИДП', cat: 'pte' },
        { id: 'repeat', label: 'Повторить' },
        { id: 'known', label: 'Знаю' },
        { id: 'new', label: 'Новые' }
      ],
      offlineNote: 'МДК 01.02 (49 вопр., ПТЭ № 250 / № 151) и ОП.08 (63 вопр., ТК РФ / ПП № 2464 / № 220н / ГОСТ Р 56020)'
    },
    op08: {
      id: 'op08',
      shortName: 'ОП.08',
      fullName: 'ОП.08 · Охрана труда и бережливое пр-во',
      ticketDesc: '1 Охрана труда + 1 Бережливое / Первая помощь',
      questions: Array.isArray(window.OP08_QUESTIONS) ? window.OP08_QUESTIONS : [],
      slot1Categories: ['ot'],
      slot2Categories: ['lean', 'firstaid'],
      categories: {
        ot: { label: 'Охрана труда', pill: 'pill-tech' },
        lean: { label: 'Бережливое пр-во', pill: 'pill-lean' },
        firstaid: { label: 'Первая помощь', pill: 'pill-aid' }
      },
      filterDefs: [
        { id: 'all', label: 'Все' },
        { id: 'ot', label: 'Охрана труда', cat: 'ot' },
        { id: 'lean', label: 'Бережливое', cat: 'lean' },
        { id: 'firstaid', label: 'Первая помощь', cat: 'firstaid' },
        { id: 'repeat', label: 'Повторить' },
        { id: 'known', label: 'Знаю' },
        { id: 'new', label: 'Новые' }
      ],
      offlineNote: 'МДК 01.02 (49 вопр., ПТЭ № 250 / № 151) и ОП.08 (63 вопр., ТК РФ / ПП № 2464 / № 220н / ГОСТ Р 56020)'
    }
  };

  // Индексы вопросов для каждого предмета
  var SUBJECT_INDEX = {};
  var subjKeys = Object.keys(SUBJECTS);
  for (var sIdx = 0; sIdx < subjKeys.length; sIdx++) {
    var sk = subjKeys[sIdx];
    var cfg = SUBJECTS[sk];
    var byId = {};
    var slot1Ids = [];
    var slot2Ids = [];
    var catCounts = {};
    for (var qi = 0; qi < cfg.questions.length; qi++) {
      var qItem = cfg.questions[qi];
      byId[qItem.id] = qItem;
      catCounts[qItem.category] = (catCounts[qItem.category] || 0) + 1;
      if (cfg.slot1Categories.indexOf(qItem.category) !== -1) slot1Ids.push(qItem.id);
      if (cfg.slot2Categories.indexOf(qItem.category) !== -1) slot2Ids.push(qItem.id);
    }
    SUBJECT_INDEX[sk] = {
      byId: byId,
      slot1Ids: slot1Ids,
      slot2Ids: slot2Ids,
      catCounts: catCounts
    };
  }

  // Безопасное хранилище (не падает в приватном режиме Safari на iOS)
  var memoryStore = {};
  function readStore(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return memoryStore[key] || null;
    }
  }
  function writeStore(key, val) {
    memoryStore[key] = val;
    try {
      window.localStorage.setItem(key, val);
    } catch (e) {
      // Игнорируем ограничения приватного режима
    }
  }

  function defaultSubjectData() {
    return {
      mode: 'tickets', // 'tickets' | 'marathon'
      statuses: {}, // { [id]: 'known' | 'repeat' }
      tickets: {
        number: 0,
        pair: [],
        recentSlot1: [],
        recentSlot2: []
      },
      marathon: {
        phase: 'idle', // 'idle' | 'running' | 'summary'
        round: 1,
        isReviewRound: false,
        queue: [],
        index: 0,
        openedMap: {},
        excludedMap: {},
        manualRepeatMap: {}
      }
    };
  }

  function defaultState() {
    return {
      subject: 'mdk0102',
      theme: 'graphite',
      font: 'md',
      sound: false,
      smartWeight: true,
      subjects: {
        mdk0102: defaultSubjectData(),
        op08: defaultSubjectData()
      }
    };
  }

  function sanitizeSubjectData(raw, subjId) {
    var out = defaultSubjectData();
    if (!raw || typeof raw !== 'object') return out;
    var byId = SUBJECT_INDEX[subjId].byId;

    if (raw.mode === 'tickets' || raw.mode === 'marathon') out.mode = raw.mode;
    if (raw.statuses && typeof raw.statuses === 'object') {
      var stKeys = Object.keys(raw.statuses);
      for (var i = 0; i < stKeys.length; i++) {
        var k = stKeys[i];
        if (byId[k] && (raw.statuses[k] === 'known' || raw.statuses[k] === 'repeat')) {
          out.statuses[k] = raw.statuses[k];
        }
      }
    }
    if (raw.tickets && typeof raw.tickets === 'object') {
      out.tickets.number = Number(raw.tickets.number) || 0;
      if (Array.isArray(raw.tickets.pair)) {
        out.tickets.pair = raw.tickets.pair.filter(function (id) { return !!byId[id]; });
      }
      var r1 = raw.tickets.recentSlot1 || raw.tickets.recentTech;
      var r2 = raw.tickets.recentSlot2 || raw.tickets.recentPte;
      if (Array.isArray(r1)) out.tickets.recentSlot1 = r1.filter(function (id) { return !!byId[id]; }).slice(-8);
      if (Array.isArray(r2)) out.tickets.recentSlot2 = r2.filter(function (id) { return !!byId[id]; }).slice(-8);
    }
    if (raw.marathon && typeof raw.marathon === 'object') {
      var m = raw.marathon;
      if (['idle', 'running', 'summary'].indexOf(m.phase) !== -1) out.marathon.phase = m.phase;
      out.marathon.round = Number(m.round) || 1;
      out.marathon.isReviewRound = !!m.isReviewRound;
      if (Array.isArray(m.queue)) {
        out.marathon.queue = m.queue.filter(function (id) { return !!byId[id]; });
      }
      out.marathon.index = Math.max(0, Math.min(Number(m.index) || 0, Math.max(0, out.marathon.queue.length - 1)));
      if (m.openedMap && typeof m.openedMap === 'object') out.marathon.openedMap = m.openedMap;
      if (m.excludedMap && typeof m.excludedMap === 'object') out.marathon.excludedMap = m.excludedMap;
      if (m.manualRepeatMap && typeof m.manualRepeatMap === 'object') out.marathon.manualRepeatMap = m.manualRepeatMap;
      if (out.marathon.phase !== 'idle' && out.marathon.queue.length === 0) {
        out.marathon.phase = 'idle';
      }
    }
    return out;
  }

  function loadState() {
    var base = defaultState();
    var rawV2 = readStore(STORAGE_KEY_V2);
    if (rawV2) {
      try {
        var parsed = JSON.parse(rawV2);
        if (parsed && typeof parsed === 'object') {
          if (SUBJECTS[parsed.subject]) base.subject = parsed.subject;
          if (['graphite', 'cab', 'steel', 'daylight'].indexOf(parsed.theme) !== -1) base.theme = parsed.theme;
          if (['md', 'lg', 'xl'].indexOf(parsed.font) !== -1) base.font = parsed.font;
          if (typeof parsed.sound === 'boolean') base.sound = parsed.sound;
          if (typeof parsed.smartWeight === 'boolean') base.smartWeight = parsed.smartWeight;
          if (parsed.subjects && typeof parsed.subjects === 'object') {
            base.subjects.mdk0102 = sanitizeSubjectData(parsed.subjects.mdk0102, 'mdk0102');
            base.subjects.op08 = sanitizeSubjectData(parsed.subjects.op08, 'op08');
          }
          return base;
        }
      } catch (e) {
        return base;
      }
    }

    // Бесшовная миграция прогресса МДК 01.02 из v1
    var rawV1 = readStore(STORAGE_KEY_V1);
    if (rawV1) {
      try {
        var p1 = JSON.parse(rawV1);
        if (p1 && typeof p1 === 'object') {
          if (['graphite', 'cab', 'steel', 'daylight'].indexOf(p1.theme) !== -1) base.theme = p1.theme;
          if (['md', 'lg', 'xl'].indexOf(p1.font) !== -1) base.font = p1.font;
          if (typeof p1.sound === 'boolean') base.sound = p1.sound;
          if (typeof p1.smartWeight === 'boolean') base.smartWeight = p1.smartWeight;
          base.subjects.mdk0102 = sanitizeSubjectData(p1, 'mdk0102');
        }
      } catch (e) {
        // Оставляем значения по умолчанию
      }
    }
    return base;
  }

  var state = loadState();

  function curCfg() {
    return SUBJECTS[state.subject] || SUBJECTS.mdk0102;
  }

  function curIdx() {
    return SUBJECT_INDEX[state.subject] || SUBJECT_INDEX.mdk0102;
  }

  function curData() {
    if (!state.subjects[state.subject]) {
      state.subjects[state.subject] = defaultSubjectData();
    }
    return state.subjects[state.subject];
  }

  // Временное состояние интерфейса
  var ui = {
    openAnswers: {}, // { [qId]: 'short' | 'detailed' }
    activeSheet: null, // null | 'progress' | 'settings'
    dirSearch: '',
    dirFilter: 'all',
    dirFiltersVisible: false,
    dirExpandedId: null,
    dirAnswerMode: {},
    confirmReset: false,
    confirmRestartMarathon: false
  };

  function saveState() {
    writeStore(STORAGE_KEY_V2, JSON.stringify(state));
  }

  // =========================================================================
  // Тихий приглушённый звук клика (Web Audio API)
  // =========================================================================
  var audioCtx = null;
  function playTapSound(accent) {
    if (!state.sound) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      var now = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(accent ? 210 : 155, now);
      osc.frequency.exponentialRampToValueAtTime(accent ? 120 : 88, now + 0.024);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(accent ? 0.14 : 0.10, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.032);
    } catch (e) {
      // Беззвучный фоллбэк
    }
  }

  // =========================================================================
  // Утилиты форматирования и выбора вопросов
  // =========================================================================
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatRichText(str) {
    var html = escHtml(str);
    // Выделяем критические запреты и экстренные команды (с учётом кириллических границ)
    html = html.replace(
      /(^|[^А-Яа-яЁёA-Za-z0-9_])(КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНО|КАТЕГОРИЧЕСКИ ЗАПРЕЩАЕТСЯ|КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНЫ|ЗАПРЕЩАЕТСЯ|ЗАПРЕЩЕНО|ЗАПРЕЩЕНЫ|НЕМЕДЛЕННО)(?=$|[^А-Яа-яЁёA-Za-z0-9_])/g,
      '$1<span class="hl-danger">$2</span>'
    );
    // Выделяем документы, аббревиатуры, номера приказов/статей и числовые нормы
    html = html.replace(
      /(^|[^А-Яа-яЁёA-Za-z0-9_])((?:ДУ|ТУ|ВУ|ОУ|ОП)-\d+|Н-1|30:2|80\/20|103\s*\/\s*112|ПТЭ|ИСИ|ИДП|АЛСН|КЛУБ-У|ЭПК|БВ-1|БВ-2|БВЗ-2|ТЭД|ТО-2|ПТОЛ|ПТО|ТК РФ|КоАП РФ|УК РФ|СОУТ|СУОТ|СИЗ|СКЗ|СЛР|ПДК|ПДУ|ПРМО|ГИТ|СФР|ОВП|ОВЭ|АУПТ|ПОТЭЭ|ППР|TPM|SMED|OEE|PDCA|5С|5S|№\s*\d+(?:-[А-Яа-яЁё]+|[а-яё]+)?|\d+(?:[–-]\d+)?(?:,\d+)?\s*(?:км\/ч|кВ|В|мА|Гц|дБА|мм|см|м|км|секунд[а-яё]*|мин(?:ут[а-яё]*)?|час(?:а|ов)?|сут(?:ок|ки)?|дн(?:ей|я)|месяц(?:ев|а)?|год(?:а)?|лет|МПа|%))(?=$|[^А-Яа-яЁёA-Za-z0-9_])/g,
      '$1<span class="hl-code">$2</span>'
    );
    return html;
  }

  function shuffle(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function getWeight(id) {
    if (!state.smartWeight) return 1;
    var st = curData().statuses[id];
    if (st === 'repeat') return 6;
    if (st === 'known') return 1;
    return 3;
  }

  function pickWeighted(pool, recentList) {
    var candidates = pool.filter(function (id) {
      return recentList.indexOf(id) === -1;
    });
    if (candidates.length === 0) candidates = pool.slice();

    var total = 0;
    for (var i = 0; i < candidates.length; i++) {
      total += getWeight(candidates[i]);
    }
    var r = Math.random() * total;
    for (var k = 0; k < candidates.length; k++) {
      r -= getWeight(candidates[k]);
      if (r <= 0) return candidates[k];
    }
    return candidates[candidates.length - 1];
  }

  function generateNextTicket() {
    var idx = curIdx();
    var data = curData();
    var id1 = pickWeighted(idx.slot1Ids, data.tickets.recentSlot1);
    var id2 = pickWeighted(idx.slot2Ids, data.tickets.recentSlot2);

    data.tickets.number = (data.tickets.number || 0) + 1;
    data.tickets.pair = [id1, id2];

    data.tickets.recentSlot1.push(id1);
    if (data.tickets.recentSlot1.length > 7) data.tickets.recentSlot1.shift();

    data.tickets.recentSlot2.push(id2);
    if (data.tickets.recentSlot2.length > 7) data.tickets.recentSlot2.shift();

    ui.openAnswers = {};
    saveState();
  }

  function getStats() {
    var questions = curCfg().questions;
    var statuses = curData().statuses;
    var known = 0;
    var repeat = 0;
    for (var i = 0; i < questions.length; i++) {
      var st = statuses[questions[i].id];
      if (st === 'known') known++;
      else if (st === 'repeat') repeat++;
    }
    return {
      total: questions.length,
      known: known,
      repeat: repeat,
      fresh: questions.length - known - repeat
    };
  }

  function getMarathonRepeatIds() {
    var m = curData().marathon;
    var list = [];
    for (var i = 0; i < m.queue.length; i++) {
      var id = m.queue[i];
      var opened = !!m.openedMap[id] && !m.excludedMap[id];
      var manual = !!m.manualRepeatMap[id];
      if (opened || manual) list.push(id);
    }
    return list;
  }

  function startMarathon(ids, isReviewRound) {
    var data = curData();
    data.marathon = {
      phase: 'running',
      round: isReviewRound ? (data.marathon.round + 1) : 1,
      isReviewRound: !!isReviewRound,
      queue: shuffle(ids),
      index: 0,
      openedMap: {},
      excludedMap: {},
      manualRepeatMap: {}
    };
    ui.openAnswers = {};
    ui.confirmRestartMarathon = false;
    saveState();
    scrollToTop();
  }

  function scrollToTop() {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      window.scrollTo(0, 0);
    }
  }

  var toastTimer = null;
  function showToast(msg) {
    var host = document.getElementById('toast-host');
    if (!host) return;
    host.innerHTML = '<div class="toast">' + escHtml(msg) + '</div>';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      host.innerHTML = '';
    }, 1800);
  }

  // =========================================================================
  // Тема и масштаб шрифта
  // =========================================================================
  var THEME_META_COLORS = {
    graphite: '#0B0C0F',
    cab: '#06110D',
    steel: '#070D19',
    daylight: '#F2F1EC'
  };

  function applyAppearance() {
    var html = document.documentElement;
    html.setAttribute('data-theme', state.theme);
    html.setAttribute('data-font', state.font);
    var meta = document.getElementById('meta-theme-color');
    if (meta) {
      meta.setAttribute('content', THEME_META_COLORS[state.theme] || '#0B0C0F');
    }
  }

  function getCategoryMeta(cat) {
    var map = curCfg().categories;
    return map[cat] || { label: cat, pill: 'pill-topic' };
  }

  // =========================================================================
  // Рендеринг компонентов
  // =========================================================================
  function renderAnswerBox(q, ansMode, isDir) {
    if (!ansMode) return '';
    var html = '<div class="answer-box">';
    html += '<div class="answer-box-head">';
    html += '<span class="answer-mode-tag">' + (ansMode === 'short' ? 'Краткий ответ · Главное' : 'Подробный ответ · По нормам') + '</span>';
    html += '<button type="button" class="hide-ans-btn" data-action="' + (isDir ? 'dir-toggle-ans' : 'toggle-ans') + '" data-qid="' + q.id + '" data-ans="' + ansMode + '">Скрыть</button>';
    html += '</div>';

    if (ansMode === 'short') {
      html += '<ul class="ans-list">';
      for (var i = 0; i < q.short.length; i++) {
        html += '<li>' + formatRichText(q.short[i]) + '</li>';
      }
      html += '</ul>';
    } else {
      for (var s = 0; s < q.detailed.length; s++) {
        var sec = q.detailed[s];
        html += '<div class="ans-section">';
        html += '<h4 class="ans-section-title">' + escHtml(sec.title) + '</h4>';
        html += '<ul class="ans-list">';
        for (var p = 0; p < sec.points.length; p++) {
          html += '<li>' + formatRichText(sec.points[p]) + '</li>';
        }
        html += '</ul></div>';
      }
      if (q.docs && q.docs.length) {
        html += '<div class="ans-docs">';
        html += '<div class="ans-docs-label">Нормативная база</div>';
        html += '<ul class="ans-docs-list">';
        for (var d = 0; d < q.docs.length; d++) {
          html += '<li>• ' + escHtml(q.docs[d]) + '</li>';
        }
        html += '</ul></div>';
      }
    }

    html += '</div>';
    return html;
  }

  function renderQuestionCard(q, opts) {
    opts = opts || {};
    var data = curData();
    var status = data.statuses[q.id] || '';
    var ansMode = ui.openAnswers[q.id] || null;
    var cardClass = 'q-card';
    if (status === 'known') cardClass += ' status-known';
    else if (status === 'repeat') cardClass += ' status-repeat';

    var catMeta = getCategoryMeta(q.category);

    var html = '<article class="' + cardClass + '" data-qid="' + q.id + '">';

    html += '<div class="q-card-top">';
    html += '<div class="q-badges">';
    if (opts.slotLabel) {
      html += '<span class="pill pill-num">' + escHtml(opts.slotLabel) + '</span>';
    }
    html += '<span class="pill ' + catMeta.pill + '">' + escHtml(catMeta.label) + '</span>';
    html += '<span class="pill pill-topic">' + escHtml(q.topic) + '</span>';
    html += '</div>';

    if (status === 'known') {
      html += '<span class="pill pill-known">Знаю</span>';
    } else if (status === 'repeat') {
      html += '<span class="pill pill-repeat">Повторить</span>';
    }
    html += '</div>';

    html += '<p class="q-text">' + escHtml(q.question) + '</p>';

    if (opts.inMarathon) {
      var m = data.marathon;
      var wasOpened = !!m.openedMap[q.id];
      var isExcluded = !!m.excludedMap[q.id];
      if (wasOpened) {
        if (!isExcluded) {
          html += '<div class="opened-banner">';
          html += '<span>Ответ открывался — попадёт в повтор в конце</span>';
          html += '<button type="button" class="opened-toggle-btn" data-action="marathon-toggle-exclude" data-qid="' + q.id + '">Не повторять</button>';
          html += '</div>';
        } else {
          html += '<div class="opened-banner is-excluded">';
          html += '<span>Убрано из повтора в конце марафона</span>';
          html += '<button type="button" class="opened-toggle-btn" data-action="marathon-toggle-exclude" data-qid="' + q.id + '">Вернуть</button>';
          html += '</div>';
        }
      }
    }

    html += '<div class="answer-controls">';
    html += '<button type="button" class="ans-btn' + (ansMode === 'short' ? ' is-active' : '') + '" data-action="toggle-ans" data-qid="' + q.id + '" data-ans="short" aria-expanded="' + (ansMode === 'short' ? 'true' : 'false') + '">';
    html += 'Краткий ответ</button>';
    html += '<button type="button" class="ans-btn' + (ansMode === 'detailed' ? ' is-active' : '') + '" data-action="toggle-ans" data-qid="' + q.id + '" data-ans="detailed" aria-expanded="' + (ansMode === 'detailed' ? 'true' : 'false') + '">';
    html += 'Подробный ответ</button>';
    html += '</div>';

    html += renderAnswerBox(q, ansMode, false);

    html += '<div class="rate-row">';
    html += '<button type="button" class="rate-btn' + (status === 'repeat' ? ' is-repeat-active' : '') + '" data-action="rate" data-qid="' + q.id + '" data-status="repeat">';
    html += '<svg class="icon-sm" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10a6 6 0 1 1 1.6 4.1M4 10V6m0 4h4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    html += 'Повторить</button>';
    html += '<button type="button" class="rate-btn' + (status === 'known' ? ' is-known-active' : '') + '" data-action="rate" data-qid="' + q.id + '" data-status="known">';
    html += '<svg class="icon-sm" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 10.5L8.2 14.2L15.8 6.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    html += 'Знаю</button>';
    html += '</div>';

    html += '</article>';
    return html;
  }

  function renderTicketsView() {
    var data = curData();
    var byId = curIdx().byId;
    if (!data.tickets.pair || data.tickets.pair.length < 2) {
      generateNextTicket();
    }
    var q1 = byId[data.tickets.pair[0]];
    var q2 = byId[data.tickets.pair[1]];
    var stats = getStats();

    var html = '<div class="session-bar">';
    html += '<div class="session-heading">';
    html += '<h1 class="ticket-label">Билет № <span class="mono-num">' + data.tickets.number + '</span></h1>';
    if (stats.repeat > 0 && state.smartWeight) {
      html += '<span class="sub-pill is-accent">На повторе: ' + stats.repeat + '</span>';
    } else if (state.smartWeight) {
      html += '<span class="sub-pill">Умный подбор</span>';
    }
    html += '</div>';
    html += '</div>';

    html += '<div class="cards-stack">';
    if (q1) html += renderQuestionCard(q1, { slotLabel: 'Вопрос 1' });
    if (q2) html += renderQuestionCard(q2, { slotLabel: 'Вопрос 2' });
    html += '</div>';

    return html;
  }

  function renderMarathonView() {
    var cfg = curCfg();
    var data = curData();
    var byId = curIdx().byId;
    var m = data.marathon;
    var stats = getStats();

    if (m.phase === 'idle') {
      var weakIds = cfg.questions.filter(function (q) { return data.statuses[q.id] !== 'known'; }).map(function (q) { return q.id; });
      var html = '<section class="hero-card">';
      html += '<span class="sub-pill is-accent" style="align-self:flex-start;">Марафон · ' + escHtml(cfg.shortName) + '</span>';
      html += '<h1 class="hero-title">Все вопросы в случайном порядке</h1>';
      html += '<p class="hero-desc">Пройди всю базу по предмету «' + escHtml(cfg.shortName) + '» по одному вопросу. Каждый вопрос, на который ты откроешь краткий или подробный ответ, автоматически сохранится — в конце марафона можно сразу повторить только их.</p>';

      html += '<div class="metrics-grid">';
      html += '<div class="metric-box"><span class="metric-val mono-num is-accent">' + stats.total + '</span><span class="metric-lbl">Всего вопросов</span></div>';
      html += '<div class="metric-box"><span class="metric-val mono-num is-good">' + stats.known + '</span><span class="metric-lbl">Уже знаю</span></div>';
      html += '<div class="metric-box"><span class="metric-val mono-num is-warn">' + stats.repeat + '</span><span class="metric-lbl">На повторе</span></div>';
      html += '</div>';

      html += '<div class="cta-stack">';
      html += '<button type="button" class="primary-btn" data-action="marathon-start-all">Начать марафон (' + stats.total + ')</button>';
      if (weakIds.length > 0 && weakIds.length < stats.total) {
        html += '<button type="button" class="secondary-btn" data-action="marathon-start-weak">Только невыученные (' + weakIds.length + ')</button>';
      }
      html += '</div>';
      html += '</section>';
      return html;
    }

    if (m.phase === 'running') {
      var curId = m.queue[m.index];
      var q = byId[curId];
      if (!q) {
        data.marathon.phase = 'idle';
        saveState();
        return renderMarathonView();
      }
      var pct = Math.round(((m.index + 1) / m.queue.length) * 100);
      var repeatSoFar = getMarathonRepeatIds().length;

      var html = '<div class="session-bar">';
      html += '<div class="session-heading">';
      html += '<h1 class="ticket-label">' + (m.isReviewRound ? 'Повтор' : 'Марафон') + ' <span class="mono-num">' + (m.index + 1) + ' / ' + m.queue.length + '</span></h1>';
      if (repeatSoFar > 0) {
        html += '<span class="sub-pill is-accent">Открыто: ' + repeatSoFar + '</span>';
      }
      html += '</div>';
      html += '<button type="button" class="ghost-mini-btn" data-action="marathon-restart-ask">' + (ui.confirmRestartMarathon ? 'Точно сбросить?' : 'Сначала') + '</button>';
      html += '</div>';

      html += '<div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:' + pct + '%"></div></div>';
      html += renderQuestionCard(q, { inMarathon: true });
      return html;
    }

    var repeatIds = getMarathonRepeatIds();
    var totalInRound = m.queue.length;
    var cleanCount = totalInRound - repeatIds.length;

    var sum = '<section class="hero-card">';
    sum += '<span class="sub-pill ' + (repeatIds.length === 0 ? 'pill-known' : 'is-accent') + '" style="align-self:flex-start;">';
    sum += (m.isReviewRound ? ('Раунд повторения ' + m.round + ' завершён') : 'Марафон завершён') + ' · ' + escHtml(cfg.shortName);
    sum += '</span>';

    if (repeatIds.length === 0) {
      sum += '<h1 class="hero-title">Отлично! Все вопросы пройдены без подсказок</h1>';
      sum += '<p class="hero-desc">Ты не открывал ответы ни на один вопрос в этом раунде — база отработана уверенно.</p>';
    } else {
      sum += '<h1 class="hero-title">Есть вопросы для повторения</h1>';
      sum += '<p class="hero-desc">Ты открывал ответы (или отметил «Повторить») на ' + repeatIds.length + ' вопр. Запусти раунд повторения, чтобы добить именно их.</p>';
    }

    sum += '<div class="metrics-grid">';
    sum += '<div class="metric-box"><span class="metric-val mono-num">' + totalInRound + '</span><span class="metric-lbl">Пройдено</span></div>';
    sum += '<div class="metric-box"><span class="metric-val mono-num is-good">' + cleanCount + '</span><span class="metric-lbl">Без подсказок</span></div>';
    sum += '<div class="metric-box"><span class="metric-val mono-num is-warn">' + repeatIds.length + '</span><span class="metric-lbl">На повтор</span></div>';
    sum += '</div>';

    sum += '<div class="cta-stack">';
    if (repeatIds.length > 0) {
      sum += '<button type="button" class="primary-btn" data-action="marathon-repeat-opened">Повторить вопросы с ответами (' + repeatIds.length + ')</button>';
    }
    sum += '<button type="button" class="secondary-btn" data-action="marathon-start-all">Новый марафон (все ' + cfg.questions.length + ')</button>';
    sum += '<button type="button" class="secondary-btn" data-action="set-mode" data-mode="tickets">Перейти к бесконечным билетам</button>';
    sum += '</div>';

    if (repeatIds.length > 0) {
      sum += '<div class="review-list">';
      sum += '<h3 class="settings-title" style="margin-top:4px;">Вопросы, где открывались ответы (' + repeatIds.length + ')</h3>';
      for (var r = 0; r < repeatIds.length; r++) {
        var rq = byId[repeatIds[r]];
        if (!rq) continue;
        var cm = getCategoryMeta(rq.category);
        sum += '<div class="review-item">';
        sum += '<div class="review-item-head">';
        sum += '<span class="pill ' + cm.pill + '">' + escHtml(rq.topic) + '</span>';
        sum += '</div>';
        sum += '<p class="review-item-q">' + escHtml(rq.question) + '</p>';
        sum += '</div>';
      }
      sum += '</div>';
    }

    sum += '</section>';
    return sum;
  }

  function renderBottomBar() {
    var bar = document.getElementById('bottom-bar');
    if (!bar) return;
    var data = curData();

    if (data.mode === 'tickets') {
      bar.innerHTML =
        '<div class="bottom-bar-inner">' +
        '<button type="button" class="primary-btn" data-action="next-ticket">' +
        '<span>Следующий билет</span>' +
        '<svg class="icon-md" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</button>' +
        '</div>';
      return;
    }

    if (data.mode === 'marathon' && data.marathon.phase === 'running') {
      var m = data.marathon;
      var isLast = m.index >= m.queue.length - 1;
      var backHtml = m.index > 0
        ? '<button type="button" class="nav-back-btn" data-action="marathon-prev" aria-label="Предыдущий вопрос"><svg class="icon-md" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 12H5m6 6-6-6 6-6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>'
        : '';

      bar.innerHTML =
        '<div class="bottom-bar-inner">' +
        backHtml +
        '<button type="button" class="primary-btn" data-action="marathon-next">' +
        '<span>' + (isLast ? 'Завершить и посмотреть итоги' : 'Следующий вопрос') + '</span>' +
        '<svg class="icon-md" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</button>' +
        '</div>';
      return;
    }

    bar.innerHTML = '';
  }

  // =========================================================================
  // Шторка «Прогресс и база вопросов»
  // =========================================================================
  function renderProgressSheetShell() {
    var titleEl = document.getElementById('progress-sheet-title');
    if (titleEl) titleEl.textContent = 'База · ' + curCfg().shortName;

    var body = document.getElementById('progress-sheet-body');
    if (!body) return;
    var stats = getStats();

    var html = '<div class="metrics-grid">';
    html += '<div class="metric-box"><span class="metric-val mono-num is-good">' + stats.known + '</span><span class="metric-lbl">Знаю</span></div>';
    html += '<div class="metric-box"><span class="metric-val mono-num is-warn">' + stats.repeat + '</span><span class="metric-lbl">Повторить</span></div>';
    html += '<div class="metric-box"><span class="metric-val mono-num">' + stats.fresh + '</span><span class="metric-lbl">Новые</span></div>';
    html += '</div>';

    html += '<div class="search-row">';
    html += '<div class="search-input-wrap">';
    html += '<input type="search" id="dir-search-input" class="search-input" placeholder="Поиск по вопросам и ответам..." value="' + escHtml(ui.dirSearch) + '" autocomplete="off" autocorrect="off" spellcheck="false">';
    html += '</div>';
    html += '<button type="button" id="dir-filter-btn" class="filter-toggle-btn' + (ui.dirFiltersVisible || ui.dirFilter !== 'all' ? ' is-active' : '') + '" data-action="dir-toggle-filters" aria-label="Фильтры">';
    html += '<svg class="icon-md" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    html += '</button>';
    html += '</div>';

    html += '<div class="filter-chips" id="dir-filter-chips"' + (ui.dirFiltersVisible ? '' : ' hidden') + '></div>';
    html += '<div class="dir-list" id="dir-results"></div>';

    body.innerHTML = html;

    var searchInput = document.getElementById('dir-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function (ev) {
        ui.dirSearch = ev.target.value || '';
        renderDirectoryListOnly();
      });
    }

    renderDirectoryFiltersOnly();
    renderDirectoryListOnly();
  }

  function renderDirectoryFiltersOnly() {
    var box = document.getElementById('dir-filter-chips');
    var btn = document.getElementById('dir-filter-btn');
    if (btn) {
      btn.classList.toggle('is-active', ui.dirFiltersVisible || ui.dirFilter !== 'all');
    }
    if (!box) return;
    box.hidden = !ui.dirFiltersVisible;

    var cfg = curCfg();
    var idx = curIdx();
    var html = '';
    for (var i = 0; i < cfg.filterDefs.length; i++) {
      var f = cfg.filterDefs[i];
      var lbl = f.label;
      if (f.id === 'all') lbl += ' (' + cfg.questions.length + ')';
      else if (f.cat) lbl += ' (' + (idx.catCounts[f.cat] || 0) + ')';
      html += '<button type="button" class="chip-btn' + (ui.dirFilter === f.id ? ' is-active' : '') + '" data-action="dir-set-filter" data-filter="' + f.id + '">' + escHtml(lbl) + '</button>';
    }
    box.innerHTML = html;
  }

  function renderDirectoryListOnly() {
    var listEl = document.getElementById('dir-results');
    if (!listEl) return;

    var cfg = curCfg();
    var statuses = curData().statuses;
    var needle = ui.dirSearch.trim().toLowerCase();

    var matched = cfg.questions.filter(function (q) {
      var st = statuses[q.id] || 'new';
      if (ui.dirFilter === 'repeat' && st !== 'repeat') return false;
      if (ui.dirFilter === 'known' && st !== 'known') return false;
      if (ui.dirFilter === 'new' && st !== 'new') return false;
      if (cfg.categories[ui.dirFilter] && q.category !== ui.dirFilter) return false;

      if (!needle) return true;
      if (q.question.toLowerCase().indexOf(needle) !== -1) return true;
      if (q.topic.toLowerCase().indexOf(needle) !== -1) return true;
      if (q.short.join(' ').toLowerCase().indexOf(needle) !== -1) return true;
      return false;
    });

    if (matched.length === 0) {
      listEl.innerHTML = '<div class="pwa-help-box" style="text-align:center;">Ничего не найдено по этому фильтру.</div>';
      return;
    }

    var html = '';
    for (var i = 0; i < matched.length; i++) {
      var q = matched[i];
      var st = statuses[q.id] || '';
      var isExp = ui.dirExpandedId === q.id;
      var ansMode = ui.dirAnswerMode[q.id] || 'short';
      var cm = getCategoryMeta(q.category);

      html += '<div class="dir-item">';
      html += '<button type="button" class="dir-item-btn" data-action="dir-toggle-item" data-qid="' + q.id + '" aria-expanded="' + (isExp ? 'true' : 'false') + '">';
      html += '<div class="q-badges">';
      html += '<span class="pill ' + cm.pill + '">' + escHtml(q.topic) + '</span>';
      if (st === 'known') html += '<span class="pill pill-known">Знаю</span>';
      else if (st === 'repeat') html += '<span class="pill pill-repeat">Повторить</span>';
      html += '</div>';
      html += '<span class="dir-item-q">' + escHtml(q.question) + '</span>';
      html += '</button>';

      if (isExp) {
        html += '<div class="dir-item-expanded">';
        html += '<div class="answer-controls">';
        html += '<button type="button" class="ans-btn' + (ansMode === 'short' ? ' is-active' : '') + '" data-action="dir-toggle-ans" data-qid="' + q.id + '" data-ans="short">Краткий ответ</button>';
        html += '<button type="button" class="ans-btn' + (ansMode === 'detailed' ? ' is-active' : '') + '" data-action="dir-toggle-ans" data-qid="' + q.id + '" data-ans="detailed">Подробный ответ</button>';
        html += '</div>';
        html += renderAnswerBox(q, ansMode, true);
        html += '<div class="rate-row">';
        html += '<button type="button" class="rate-btn' + (st === 'repeat' ? ' is-repeat-active' : '') + '" data-action="rate" data-qid="' + q.id + '" data-status="repeat">Повторить</button>';
        html += '<button type="button" class="rate-btn' + (st === 'known' ? ' is-known-active' : '') + '" data-action="rate" data-qid="' + q.id + '" data-status="known">Знаю</button>';
        html += '</div>';
        html += '</div>';
      }

      html += '</div>';
    }

    listEl.innerHTML = html;
  }

  // =========================================================================
  // Шторка «Настройки»
  // =========================================================================
  function renderSettingsSheet() {
    var body = document.getElementById('settings-sheet-body');
    if (!body) return;
    var cfg = curCfg();

    var themes = [
      { id: 'graphite', name: 'Графит', swatch: 'swatch-graphite' },
      { id: 'cab', name: 'Ночной пульт', swatch: 'swatch-cab' },
      { id: 'steel', name: 'Сигнальный', swatch: 'swatch-steel' },
      { id: 'daylight', name: 'Светлый день', swatch: 'swatch-daylight' }
    ];

    var html = '';

    html += '<div class="settings-group">';
    html += '<h3 class="settings-title">Тема оформления</h3>';
    html += '<div class="theme-grid">';
    for (var i = 0; i < themes.length; i++) {
      var t = themes[i];
      html += '<button type="button" class="theme-card-btn' + (state.theme === t.id ? ' is-active' : '') + '" data-action="set-theme" data-theme="' + t.id + '">';
      html += '<span class="swatch ' + t.swatch + '" aria-hidden="true"></span>';
      html += '<span>' + t.name + '</span>';
      html += '</button>';
    }
    html += '</div></div>';

    html += '<div class="settings-group">';
    html += '<h3 class="settings-title">Размер текста</h3>';
    html += '<div class="seg-3">';
    html += '<button type="button" class="seg-btn' + (state.font === 'md' ? ' is-active' : '') + '" data-action="set-font" data-font="md">Обычный</button>';
    html += '<button type="button" class="seg-btn' + (state.font === 'lg' ? ' is-active' : '') + '" data-action="set-font" data-font="lg">Крупный</button>';
    html += '<button type="button" class="seg-btn' + (state.font === 'xl' ? ' is-active' : '') + '" data-action="set-font" data-font="xl">Максимум</button>';
    html += '</div></div>';

    html += '<div class="settings-group">';
    html += '<h3 class="settings-title">Поведение</h3>';

    html += '<button type="button" class="toggle-row' + (state.smartWeight ? ' is-on' : '') + '" data-action="toggle-smart" role="switch" aria-checked="' + (state.smartWeight ? 'true' : 'false') + '">';
    html += '<span class="toggle-label"><strong>Умный подбор билетов</strong><span>Вопросы «Повторить» и новые выпадают чаще</span></span>';
    html += '<span class="switch-pill" aria-hidden="true"></span>';
    html += '</button>';

    html += '<button type="button" class="toggle-row' + (state.sound ? ' is-on' : '') + '" data-action="toggle-sound" role="switch" aria-checked="' + (state.sound ? 'true' : 'false') + '">';
    html += '<span class="toggle-label"><strong>Тихий отклик нажатий</strong><span>Мягкий приглушённый клик при нажатии кнопок</span></span>';
    html += '<span class="switch-pill" aria-hidden="true"></span>';
    html += '</button>';
    html += '</div>';

    html += '<div class="settings-group">';
    html += '<h3 class="settings-title">Установка на экран «Домой» (офлайн)</h3>';
    html += '<div class="pwa-help-box">';
    html += '<strong>iPhone (Safari):</strong> нажми внизу «Поделиться» → «На экран „Домой“».<br>';
    html += '<strong>Android (Chrome):</strong> меню ⋮ → «Добавить на главный экран» / «Установить приложение».<br>';
    html += 'Оба предмета (' + escHtml(cfg.offlineNote) + ') работают офлайн; прогресс по каждому предмету хранится отдельно.';
    html += '</div></div>';

    html += '<div class="settings-group">';
    html += '<h3 class="settings-title">Прогресс · ' + escHtml(cfg.shortName) + '</h3>';
    html += '<button type="button" class="danger-btn" data-action="reset-progress">';
    html += ui.confirmReset ? ('Нажми ещё раз для сброса «' + escHtml(cfg.shortName) + '»') : ('Сбросить прогресс по «' + escHtml(cfg.shortName) + '»');
    html += '</button>';
    html += '</div>';

    body.innerHTML = html;
  }

  // =========================================================================
  // Главный рендер
  // =========================================================================
  function renderHeader() {
    var stats = getStats();
    var data = curData();
    var knownEl = document.getElementById('known-count');
    if (knownEl) knownEl.textContent = String(stats.known);

    var subjMdk = document.getElementById('subj-mdk0102');
    var subjOp = document.getElementById('subj-op08');
    if (subjMdk && subjOp) {
      var isMdk = state.subject === 'mdk0102';
      subjMdk.classList.toggle('is-active', isMdk);
      subjMdk.setAttribute('aria-selected', isMdk ? 'true' : 'false');
      subjOp.classList.toggle('is-active', !isMdk);
      subjOp.setAttribute('aria-selected', !isMdk ? 'true' : 'false');
    }

    var tabTickets = document.getElementById('tab-tickets');
    var tabMarathon = document.getElementById('tab-marathon');
    if (tabTickets && tabMarathon) {
      var isTickets = data.mode === 'tickets';
      tabTickets.classList.toggle('is-active', isTickets);
      tabTickets.setAttribute('aria-selected', isTickets ? 'true' : 'false');
      tabMarathon.classList.toggle('is-active', !isTickets);
      tabMarathon.setAttribute('aria-selected', !isTickets ? 'true' : 'false');
    }
  }

  function renderMain() {
    renderHeader();
    var main = document.getElementById('main-content');
    if (!main) return;
    main.innerHTML = curData().mode === 'tickets' ? renderTicketsView() : renderMarathonView();
    renderBottomBar();
  }

  function syncSheets() {
    var sheetProg = document.getElementById('sheet-progress');
    var sheetSet = document.getElementById('sheet-settings');
    var isProg = ui.activeSheet === 'progress';
    var isSet = ui.activeSheet === 'settings';

    if (sheetProg) {
      sheetProg.hidden = !isProg;
      sheetProg.setAttribute('aria-hidden', isProg ? 'false' : 'true');
    }
    if (sheetSet) {
      sheetSet.hidden = !isSet;
      sheetSet.setAttribute('aria-hidden', isSet ? 'false' : 'true');
    }
    document.body.classList.toggle('sheet-open', !!(isProg || isSet));

    if (isProg) renderProgressSheetShell();
    if (isSet) renderSettingsSheet();
  }

  // =========================================================================
  // Единый обработчик нажатий
  // =========================================================================
  function handleAction(el) {
    var action = el.getAttribute('data-action');
    if (!action) return;

    if (action !== 'reset-progress') ui.confirmReset = false;
    if (action !== 'marathon-restart-ask') ui.confirmRestartMarathon = false;

    switch (action) {
      case 'set-subject': {
        var nextSubj = el.getAttribute('data-subject');
        if (SUBJECTS[nextSubj] && nextSubj !== state.subject) {
          state.subject = nextSubj;
          ui.openAnswers = {};
          ui.dirSearch = '';
          ui.dirFilter = 'all';
          ui.dirExpandedId = null;
          ui.confirmReset = false;
          ui.confirmRestartMarathon = false;
          if (curData().tickets.pair.length < 2) {
            generateNextTicket();
          }
          saveState();
          playTapSound(false);
          renderMain();
          scrollToTop();
        }
        break;
      }

      case 'set-mode': {
        var nextMode = el.getAttribute('data-mode');
        if (nextMode === 'tickets' || nextMode === 'marathon') {
          curData().mode = nextMode;
          ui.openAnswers = {};
          saveState();
          playTapSound(false);
          renderMain();
          scrollToTop();
        }
        break;
      }

      case 'next-ticket': {
        generateNextTicket();
        playTapSound(true);
        renderMain();
        scrollToTop();
        break;
      }

      case 'toggle-ans': {
        var qid = el.getAttribute('data-qid');
        var mode = el.getAttribute('data-ans');
        if (!qid || !mode) return;
        var data = curData();
        if (ui.openAnswers[qid] === mode) {
          delete ui.openAnswers[qid];
        } else {
          ui.openAnswers[qid] = mode;
          if (data.mode === 'marathon' && data.marathon.phase === 'running') {
            if (!data.marathon.openedMap[qid]) {
              data.marathon.openedMap[qid] = true;
              delete data.marathon.excludedMap[qid];
              saveState();
            }
          }
        }
        playTapSound(false);
        renderMain();
        break;
      }

      case 'rate': {
        var rQid = el.getAttribute('data-qid');
        var nextSt = el.getAttribute('data-status');
        if (!rQid || !nextSt) return;
        var d = curData();
        if (d.statuses[rQid] === nextSt) {
          delete d.statuses[rQid];
        } else {
          d.statuses[rQid] = nextSt;
        }
        if (d.mode === 'marathon' && d.marathon.phase === 'running') {
          if (d.statuses[rQid] === 'repeat') {
            d.marathon.manualRepeatMap[rQid] = true;
            delete d.marathon.excludedMap[rQid];
          } else {
            delete d.marathon.manualRepeatMap[rQid];
          }
        }
        saveState();
        playTapSound(nextSt === 'known');
        renderMain();
        if (ui.activeSheet === 'progress') {
          renderHeader();
          renderDirectoryListOnly();
          var metrics = document.querySelector('#progress-sheet-body .metrics-grid');
          if (metrics) {
            var s = getStats();
            metrics.innerHTML =
              '<div class="metric-box"><span class="metric-val mono-num is-good">' + s.known + '</span><span class="metric-lbl">Знаю</span></div>' +
              '<div class="metric-box"><span class="metric-val mono-num is-warn">' + s.repeat + '</span><span class="metric-lbl">Повторить</span></div>' +
              '<div class="metric-box"><span class="metric-val mono-num">' + s.fresh + '</span><span class="metric-lbl">Новые</span></div>';
          }
        }
        break;
      }

      case 'marathon-start-all': {
        startMarathon(curCfg().questions.map(function (q) { return q.id; }), false);
        playTapSound(true);
        renderMain();
        break;
      }

      case 'marathon-start-weak': {
        var stMap = curData().statuses;
        var weak = curCfg().questions.filter(function (q) { return stMap[q.id] !== 'known'; }).map(function (q) { return q.id; });
        if (weak.length === 0) weak = curCfg().questions.map(function (q) { return q.id; });
        startMarathon(weak, false);
        playTapSound(true);
        renderMain();
        break;
      }

      case 'marathon-repeat-opened': {
        var rep = getMarathonRepeatIds();
        if (rep.length > 0) {
          startMarathon(rep, true);
          playTapSound(true);
          renderMain();
        }
        break;
      }

      case 'marathon-toggle-exclude': {
        var exId = el.getAttribute('data-qid');
        if (!exId) return;
        var mEx = curData().marathon;
        if (mEx.excludedMap[exId]) {
          delete mEx.excludedMap[exId];
        } else {
          mEx.excludedMap[exId] = true;
          delete mEx.manualRepeatMap[exId];
        }
        saveState();
        playTapSound(false);
        renderMain();
        break;
      }

      case 'marathon-next': {
        var m = curData().marathon;
        ui.openAnswers = {};
        if (m.index < m.queue.length - 1) {
          m.index++;
        } else {
          m.phase = 'summary';
        }
        saveState();
        playTapSound(true);
        renderMain();
        scrollToTop();
        break;
      }

      case 'marathon-prev': {
        var mPrev = curData().marathon;
        if (mPrev.index > 0) {
          mPrev.index--;
          ui.openAnswers = {};
          saveState();
          playTapSound(false);
          renderMain();
          scrollToTop();
        }
        break;
      }

      case 'marathon-restart-ask': {
        if (!ui.confirmRestartMarathon) {
          ui.confirmRestartMarathon = true;
          playTapSound(false);
          renderMain();
        } else {
          ui.confirmRestartMarathon = false;
          var mR = curData().marathon;
          mR.phase = 'idle';
          mR.queue = [];
          mR.index = 0;
          mR.openedMap = {};
          mR.excludedMap = {};
          mR.manualRepeatMap = {};
          saveState();
          playTapSound(true);
          renderMain();
        }
        break;
      }

      case 'open-sheet': {
        ui.activeSheet = el.getAttribute('data-sheet');
        ui.confirmReset = false;
        playTapSound(false);
        syncSheets();
        break;
      }

      case 'close-sheets': {
        ui.activeSheet = null;
        ui.confirmReset = false;
        playTapSound(false);
        syncSheets();
        break;
      }

      case 'dir-toggle-filters': {
        ui.dirFiltersVisible = !ui.dirFiltersVisible;
        playTapSound(false);
        renderDirectoryFiltersOnly();
        break;
      }

      case 'dir-set-filter': {
        ui.dirFilter = el.getAttribute('data-filter') || 'all';
        playTapSound(false);
        renderDirectoryFiltersOnly();
        renderDirectoryListOnly();
        break;
      }

      case 'dir-toggle-item': {
        var dId = el.getAttribute('data-qid');
        ui.dirExpandedId = ui.dirExpandedId === dId ? null : dId;
        playTapSound(false);
        renderDirectoryListOnly();
        break;
      }

      case 'dir-toggle-ans': {
        var daId = el.getAttribute('data-qid');
        var daMode = el.getAttribute('data-ans');
        if (ui.dirAnswerMode[daId] === daMode) {
          ui.dirExpandedId = null;
        } else {
          ui.dirAnswerMode[daId] = daMode;
        }
        playTapSound(false);
        renderDirectoryListOnly();
        break;
      }

      case 'set-theme': {
        var th = el.getAttribute('data-theme');
        if (['graphite', 'cab', 'steel', 'daylight'].indexOf(th) !== -1) {
          state.theme = th;
          saveState();
          applyAppearance();
          playTapSound(false);
          renderSettingsSheet();
        }
        break;
      }

      case 'set-font': {
        var fn = el.getAttribute('data-font');
        if (['md', 'lg', 'xl'].indexOf(fn) !== -1) {
          state.font = fn;
          saveState();
          applyAppearance();
          playTapSound(false);
          renderSettingsSheet();
        }
        break;
      }

      case 'toggle-smart': {
        state.smartWeight = !state.smartWeight;
        saveState();
        playTapSound(false);
        renderSettingsSheet();
        renderMain();
        break;
      }

      case 'toggle-sound': {
        state.sound = !state.sound;
        saveState();
        if (state.sound) playTapSound(true);
        renderSettingsSheet();
        break;
      }

      case 'reset-progress': {
        if (!ui.confirmReset) {
          ui.confirmReset = true;
          playTapSound(false);
          renderSettingsSheet();
        } else {
          state.subjects[state.subject] = defaultSubjectData();
          ui.openAnswers = {};
          ui.confirmReset = false;
          generateNextTicket();
          saveState();
          playTapSound(true);
          renderSettingsSheet();
          renderMain();
          showToast('Прогресс по «' + curCfg().shortName + '» сброшен');
        }
        break;
      }
    }
  }

  document.addEventListener('click', function (ev) {
    var target = ev.target;
    if (!target || typeof target.closest !== 'function') return;
    var actionEl = target.closest('[data-action]');
    if (!actionEl) return;
    handleAction(actionEl);
  });

  document.addEventListener('touchstart', function () {}, { passive: true });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && ui.activeSheet) {
      ui.activeSheet = null;
      syncSheets();
    }
  });

  if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    var hadController = !!navigator.serviceWorker.controller;
    var swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !swReloaded) {
        swReloaded = true;
        window.location.reload();
      }
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }

  // Инициализация
  applyAppearance();
  if (curData().tickets.pair.length < 2) {
    generateNextTicket();
  }
  renderMain();
})();
