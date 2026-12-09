/* ===== 위두 메이커스 — 앱 UI ===== */
(function () {
  const $ = (s) => document.querySelector(s);
  const C = window.WEDO_COLORS;
  const STORE_KEY = 'wedo2-codinglab-project'; // 이전 버전과 호환 (이름 바꾸지 않음)
  const VERSION = '1.6.0';
  const REPORT_EMAIL = 'robot-league@naver.com';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // 여러 허브: 허브 목록 (1번부터). 화면은 hubSel 번째 허브를 보여 준다
  const hubs = [new WeDo.Hub(1)];
  let hubSel = 0;
  let hub = hubs[0];
  window.WEDO_HUBS = { count: () => hubs.length };
  // 프로젝트를 불러오거나 블록을 붙여 넣기 전에, 그 안의 가장 큰 허브 번호만큼 허브 칸을 먼저 만든다
  // (허브가 1대뿐일 때 '허브 3' 값을 고를 수 없어 허브 1로 바뀌는 것을 막음)
  function maxHubIn(o) {
    let m = 0;
    const walk = (x) => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (x.fields && x.fields.HUB) m = Math.max(m, Number(x.fields.HUB) || 0);
      Object.values(x).forEach(walk);
    };
    walk(o); return m;
  }
  function preHubs(n) { n = Math.min(n, WeDo.MAX_HUBS); while (hubs.length < n) addHub(true); }
  ['workspaces', 'blocks'].forEach((k) => {
    const ns = Blockly.serialization[k], fn = k === 'workspaces' ? 'load' : 'append';
    const orig = ns[fn];
    try { ns[fn] = function (state, ...rest) { try { preHubs(maxHubIn(state)); } catch (e) { /* 무시 */ } return orig.call(this, state, ...rest); }; } catch (e) { console.warn('hub preload', e); }
  });
  const origDom = Blockly.Xml.domToWorkspace;
  try {
    Blockly.Xml.domToWorkspace = function (xml, w) {
      try { let m = 0; xml.querySelectorAll('field[name="HUB"]').forEach((f) => { m = Math.max(m, Number(f.textContent) || 0); }); preHubs(m); } catch (e) { /* 무시 */ }
      return origDom.call(this, xml, w);
    };
  } catch (e) { console.warn('hub preload xml', e); }

  /* ---------- 대화상자 (sandbox 에서도 동작하도록 직접 구현) ---------- */
  const modalBg = $('#modalBg'), modal = $('#modal');
  function openModal(html, onOpen) { modal.innerHTML = html; modalBg.classList.add('on'); if (onOpen) onOpen(modal); }
  function closeModal() { modalBg.classList.remove('on'); modal.innerHTML = ''; }
  modalBg.addEventListener('mousedown', (e) => { if (e.target === modalBg) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalBg.classList.contains('on')) closeModal(); });
  const closeBtn = (label) => `<div class="actions"><button class="btn primary" data-close>${esc(label || t('ok'))}</button></div>`;
  modal.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });

  Blockly.dialog.setPrompt((msg, dflt, cb) => {
    openModal(`<h3>${esc(msg)}</h3><input type="text" id="pIn" value="${esc(dflt || '')}">
      <div class="actions"><button class="btn" id="pNo">${t('cancel')}</button><button class="btn primary" id="pOk">${t('ok')}</button></div>`, (m) => {
      const inp = m.querySelector('#pIn'); inp.focus(); inp.select();
      const ok = () => { const v = inp.value; closeModal(); cb(v); };
      m.querySelector('#pOk').onclick = ok;
      m.querySelector('#pNo').onclick = () => { closeModal(); cb(null); };
      inp.onkeydown = (e) => { if (e.key === 'Enter') ok(); };
    });
  });
  Blockly.dialog.setConfirm((msg, cb) => {
    openModal(`<p>${esc(msg)}</p><div class="actions"><button class="btn" id="cNo">${t('cancel')}</button><button class="btn primary" id="cOk">${t('ok')}</button></div>`, (m) => {
      m.querySelector('#cOk').onclick = () => { closeModal(); cb(true); };
      m.querySelector('#cNo').onclick = () => { closeModal(); cb(false); };
    });
  });
  Blockly.dialog.setAlert((msg, cb) => {
    openModal(`<p>${esc(msg)}</p><div class="actions"><button class="btn primary" id="aOk">${t('ok')}</button></div>`, (m) => {
      m.querySelector('#aOk').onclick = () => { closeModal(); if (cb) cb(); };
    });
  });

  let toastT;
  function toast(msg, ms = 2600) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms);
  }

  /* ---------- 블록 글씨 가독성 ---------- */
  // 밝은 색 블록(이벤트·제어)은 진한 글씨로, 나머지는 흰 글씨(대비 4.5:1 이상 색상 사용)
  const lum = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 0;
    const [r, g, b] = [0, 2, 4].map((i) => { const c = parseInt(m[1].substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const origApply = Blockly.BlockSvg.prototype.applyColour;
  Blockly.BlockSvg.prototype.applyColour = function () {
    origApply.call(this);
    const root = this.getSvgRoot && this.getSvgRoot();
    if (root) root.classList.toggle('wm-dark', !this.isShadow() && lum(this.getColour()) > 0.32);
  };

  /* ---------- 테마 ---------- */
  ['controls_if', 'controls_repeat_ext', 'controls_whileUntil'].forEach((type) => {
    const o = Blockly.Blocks[type].init;
    Blockly.Blocks[type].init = function () { o.call(this); this.setStyle('loop_blocks'); };
  });
  const FONT = '"Noto Sans KR", "Noto Sans JP", "Noto Sans SC", system-ui, sans-serif';
  const theme = Blockly.Theme.defineTheme('wedomakers', {
    base: Blockly.Themes.Classic,
    blockStyles: {
      logic_blocks: { colourPrimary: C.op }, math_blocks: { colourPrimary: C.op }, text_blocks: { colourPrimary: C.op },
      loop_blocks: { colourPrimary: C.control }, variable_blocks: { colourPrimary: C.variable }, procedure_blocks: { colourPrimary: '#c2185b' }
    },
    componentStyles: {
      workspaceBackgroundColour: '#f4f6fa', toolboxBackgroundColour: '#ffffff', toolboxForegroundColour: '#1d2433',
      flyoutBackgroundColour: '#e9eef5', flyoutOpacity: 1, scrollbarColour: '#c9d2de', scrollbarOpacity: 0.7,
      insertionMarkerColour: '#000', insertionMarkerOpacity: 0.2
    },
    fontStyle: { family: FONT, weight: '700', size: 13.5 },
    startHats: true
  });

  /* ---------- 도구상자 (언어별) ---------- */
  const n = (v) => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
  const B = (type, inputs, extra) => Object.assign({ kind: 'block', type }, inputs ? { inputs } : {}, extra || {});
  function buildToolbox() {
    return {
      kind: 'categoryToolbox',
      contents: [
        { kind: 'category', name: t('cat_event'), colour: C.event, contents: [
          B('wedo_when_start'), B('wedo_when_button'), B('wedo_when_key'), B('wedo_when_distance'), B('wedo_when_tilt'),
          B('wedo_when_cond', { COND: { block: { type: 'wedo_cam_arm_up', fields: { SIDE: 'RIGHT' } } } }),
          { kind: 'label', text: '✉ ' + t('msg_label') },
          B('wedo_when_msg'), B('wedo_send_msg'), B('wedo_send_msg_wait')] },
        { kind: 'category', name: t('cat_motor'), colour: C.motor, contents: [
          B('wedo_motor_on_for', { SECS: n(1) }), B('wedo_motor_on'), B('wedo_motor_off'),
          B('wedo_motor_power', { POWER: n(50) }), B('wedo_motor_dir'), B('wedo_motor_reverse')] },
        { kind: 'category', name: t('cat_light'), colour: C.light, contents: [
          B('wedo_light_color'), B('wedo_light_rgb', { R: n(255), G: n(0), B: n(120) }), B('wedo_light_off')] },
        { kind: 'category', name: t('cat_sound'), colour: C.sound, contents: [
          B('wedo_sound_note', { SECS: n(0.5) }), B('wedo_sound_tone', { FREQ: n(440), SECS: n(0.5) }), B('wedo_sound_stop')] },
        { kind: 'category', name: t('cat_sensor'), colour: C.sensor, contents: [
          B('wedo_distance'), B('wedo_distance_cmp', { VAL: n(30) }), B('wedo_tilt_is'), B('wedo_tilt_angle'),
          B('wedo_button'), B('wedo_key_pressed'), B('wedo_timer'), B('wedo_reset_timer')] },
        { kind: 'category', name: t('cat_cam'), colour: C.cam, contents: [
          { kind: 'label', text: '🦴 ' + t('cam_m_pose') },
          B('wedo_cam_person'), B('wedo_cam_arm_up', null, { fields: { SIDE: 'RIGHT' } }), B('wedo_cam_body_pos', null, { fields: { PART: 'RIGHT_WRIST' } }),
          B('wedo_cam_elbow'), B('wedo_cam_tilt'),
          { kind: 'label', text: '✋ ' + t('cam_m_hand') },
          B('wedo_cam_hand_seen'), B('wedo_cam_gesture', null, { fields: { G: 'Thumb_Up' } }), B('wedo_cam_fingers'), B('wedo_cam_hand_pos'),
          { kind: 'label', text: '📦 ' + t('cam_m_object') },
          B('wedo_cam_object_seen', null, { fields: { OBJ: 'cup' } }), B('wedo_cam_object_pos', null, { fields: { OBJ: 'cup' } }), B('wedo_cam_object_count', null, { fields: { OBJ: 'person' } }),
          { kind: 'label', text: '🎨 ' + t('cam_m_color') },
          B('wedo_cam_color_seen'), B('wedo_cam_color_pos'),
          { kind: 'label', text: '🧠 ' + t('cam_m_learn') },
          { kind: 'button', text: t('learn_btn'), callbackkey: 'WEDO_LEARN' },
          B('wedo_cam_learned_is'), B('wedo_cam_learned_name'), B('wedo_cam_learned_conf'),
          B('wedo_when_cond', { COND: { block: { type: 'wedo_cam_learned_is' } } }),
          { kind: 'label', text: '🖐 ' + t('cam_m_handl') },
          { kind: 'button', text: t('learn_hand_btn'), callbackkey: 'WEDO_LEARN_HAND' },
          B('wedo_cam_handl_is'), B('wedo_cam_handl_name'), B('wedo_cam_handl_conf'),
          B('wedo_when_cond', { COND: { block: { type: 'wedo_cam_handl_is' } } }),
          { kind: 'label', text: '🤸 ' + t('cam_m_posel') },
          { kind: 'button', text: t('learn_pose_btn'), callbackkey: 'WEDO_LEARN_POSE' },
          B('wedo_cam_pose_is'), B('wedo_cam_pose_name'), B('wedo_cam_pose_conf'),
          B('wedo_when_cond', { COND: { block: { type: 'wedo_cam_pose_is' } } }),
          { kind: 'label', text: '🙂 ' + t('cam_m_facel') },
          { kind: 'button', text: t('learn_face_btn'), callbackkey: 'WEDO_LEARN_FACE' },
          B('wedo_cam_face_seen'), B('wedo_cam_face_is'), B('wedo_cam_face_name'), B('wedo_cam_face_conf'),
          B('wedo_when_cond', { COND: { block: { type: 'wedo_cam_face_is' } } }),
          { kind: 'sep', gap: 20 },
          B('wedo_motor_power', { POWER: { block: { type: 'wedo_cam_hand_pos', fields: { AXIS: 'y' } } } }, { fields: { PORT: '1' } }),
          B('wedo_when_cond', { COND: { block: { type: 'wedo_cam_gesture', fields: { G: 'Closed_Fist' } } } })] },
        { kind: 'category', name: t('cat_control'), colour: C.control, contents: [
          B('wedo_wait', { SECS: n(1) }), B('controls_repeat_ext', { TIMES: n(10) }), B('wedo_forever'),
          B('controls_if'), B('controls_if', null, { extraState: { hasElse: true } }),
          B('wedo_wait_until'), B('controls_whileUntil'), B('wedo_stop')] },
        { kind: 'category', name: t('cat_op'), colour: C.op, contents: [
          B('math_number'), B('math_arithmetic', { A: n(1), B: n(1) }), B('math_random_int', { FROM: n(1), TO: n(10) }),
          B('logic_compare', { A: n(0), B: n(0) }), B('logic_operation'), B('logic_negate'), B('logic_boolean'),
          B('math_round', { NUM: n(3.1) }), B('math_modulo', { DIVIDEND: n(10), DIVISOR: n(3) }), B('math_single', { NUM: n(9) }),
          B('text'), B('text_join')] },
        { kind: 'category', name: t('cat_var'), colour: C.variable, custom: 'WEDO_VARIABLE' },
        { kind: 'category', name: t('cat_list'), colour: C.list, contents: [
          B('wedo_list_clear'), B('wedo_list_setall', { TEXT: { shadow: { type: 'text', fields: { TEXT: '1, 2, 3' } } } }),
          B('wedo_list_add', { X: n(10) }), B('wedo_list_insert', { I: n(1), X: n(10) }), B('wedo_list_set', { I: n(1), X: n(10) }),
          B('wedo_list_delete', { I: n(1) }), B('wedo_list_add', { X: { block: { type: 'wedo_distance' } } }),
          { kind: 'sep', gap: 24 },
          B('wedo_list_get', { I: n(1) }), B('wedo_list_length'), B('wedo_list_contains', { X: n(10) }), B('wedo_list_index', { X: n(10) }),
          B('wedo_list_stat'), B('wedo_list_foreach')] },
        { kind: 'category', name: t('cat_out'), colour: C.out, contents: [
          B('wedo_print', { TEXT: { shadow: { type: 'text', fields: { TEXT: t('print_default') } } } })] }
      ]
    };
  }

  /* ---------- 작업 공간 (언어를 바꾸면 다시 만든다) ---------- */
  let ws = null;
  let suppressSave = false;
  function applyBlocklyMessages(lang) {
    Object.assign(Blockly.Msg, window.BLOCKLY_MSGS.en, window.BLOCKLY_MSGS[I18N.BLOCKLY_CODE[lang]] || {});
    // 여러 블록 선택 메뉴 글
    Object.assign(Blockly.Msg, { CROSS_TAB_COPY: t('ms_copy'), CROSS_TAB_COPY_X_BLOCKS: t('ms_copyN'), CROSS_TAB_PASTE: t('ms_paste'),
      CROSS_TAB_PASTE_X_ELEMENTS: t('ms_pasteN'), DUPLICATE_X_BLOCKS: t('ms_dupN') });
  }
  /* 여러 블록 선택: Shift 를 누른 채 클릭 = 하나씩 더 선택, Shift 를 누른 채 빈 곳 끌기 = 상자로 선택.
     함께 끌기·Ctrl+C·Ctrl+V·Delete·복제. 오른쪽 아래 단추를 켜면 Shift 없이 (태블릿 터치용).
     MIT App Inventor 의 workspace-multiselect 플러그인 (vendor/multiselect, Apache-2.0) */
  let multiselect = null;
  const MS_ON = '', MS_OFF = ''; // 플러그인 단추를 숨겨 그림은 쓰지 않음
  function initMultiselect() {
    if (!window.Multiselect) return;
    try {
      multiselect = new window.Multiselect(ws);
      multiselect.init({
        useDoubleClick: false, bumpNeighbours: false,
        multiFieldUpdate: false,   // 같은 블록 여러 개의 값이 한꺼번에 바뀌면 헷갈려 끔
        workspaceAutoFocus: false, // 마우스만 올려도 블록 화면이 키 입력을 가져가지 않게
        // 플러그인 단추는 숨기고, 오른쪽 아래 확대 단추 줄의 #zMulti 로 켜고 끔
        multiselectIcon: { hideIcon: true, weight: 3, enabledIcon: MS_ON, disabledIcon: MS_OFF },
        multiSelectKeys: ['Shift'],
        multiselectCopyPaste: { crossTab: true, menu: true },
      });
    } catch (e) { console.warn('multiselect', e); multiselect = null; }
    document.getElementById('zMulti')?.setAttribute('aria-pressed', 'false');
  }
  // 플러그인은 블록 화면에 초점이 있을 때만 Shift 를 알아채므로, 문서 전체에서 넘겨 줌 (글 쓰는 칸 빼고)
  {
    const typing = (el) => el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
    const inWs = () => ws && ws.getInjectionDiv().contains(document.activeElement);
    document.addEventListener('keydown', (e) => { if (multiselect && e.key === 'Shift' && !e.repeat && !typing(e.target) && !inWs()) multiselect.onKeyDown_?.(e); });
    document.addEventListener('keyup', (e) => { if (multiselect && e.key === 'Shift' && !inWs()) multiselect.onKeyUp_?.(e); });
    window.addEventListener('blur', () => multiselect?.onKeyUp_?.({ key: 'Shift' }));
  }
  function createWorkspace(state) {
    if (ws) { suppressSave = true; try { multiselect?.dispose(true); } catch (e) { /* 무시 */ } multiselect = null; ws.dispose(); }
    ws = Blockly.inject('blockArea', {
      toolbox: buildToolbox(), theme, renderer: 'zelos', sounds: false, trashcan: false,
      zoom: { controls: false, wheel: true, startScale: 0.8, maxScale: 2, minScale: 0.35, scaleSpeed: 1.15, pinch: true },
      grid: { spacing: 28, length: 2, colour: '#dbe2ec', snap: false },
      move: { scrollbars: true, drag: true, wheel: false }
    });
    ws.addChangeListener(Blockly.Events.disableOrphans);
    initMultiselect();
    // 변수 분류: 숫자를 바로 넣을 수 있게
    ws.registerButtonCallback('WEDO_LEARN', () => { ensureDefaultClasses(); openLearn('obj'); });
    ws.registerButtonCallback('WEDO_LEARN_POSE', () => { ensureDefaultPoses(); openLearn('pose'); });
    ws.registerButtonCallback('WEDO_LEARN_HAND', () => { ensureDefaultHands(); openLearn('hand'); });
    ws.registerButtonCallback('WEDO_LEARN_FACE', () => { ensureDefaultFaces(); openLearn('face'); });
    ws.registerButtonCallback('WEDO_CREATE_VAR', (btn) => Blockly.Variables.createVariableButtonHandler(btn.getTargetWorkspace(), null, ''));
    ws.registerToolboxCategoryCallback('WEDO_VARIABLE', (w) => {
      const items = [{ kind: 'button', text: t('var_create'), callbackkey: 'WEDO_CREATE_VAR' }];
      const vars = w.getAllVariables().sort((a, b) => a.name.localeCompare(b.name));
      if (!vars.length) { items.push({ kind: 'label', text: t('var_hint') }); return items; }
      const first = { VAR: { id: vars[0].getId() } };
      items.push(
        { kind: 'block', type: 'variables_set', fields: first, inputs: { VALUE: n(0) } },
        { kind: 'block', type: 'math_change', fields: first, inputs: { DELTA: n(1) } },
        { kind: 'block', type: 'variables_set', fields: first, inputs: { VALUE: { block: { type: 'wedo_distance' } } } },
        { kind: 'sep', gap: 24 });
      vars.forEach((v) => items.push({ kind: 'block', type: 'variables_get', fields: { VAR: { id: v.getId() } } }));
      return items;
    });
    ws.addChangeListener((e) => tutorWatch(e));
    ws.addChangeListener((e) => {
      if (e.type === Blockly.Events.VAR_CREATE || e.type === Blockly.Events.VAR_DELETE || e.type === Blockly.Events.VAR_RENAME || e.type === Blockly.Events.FINISHED_LOADING) renderVars();
      if (e.isUiEvent) return;
      if (e.type === Blockly.Events.BLOCK_CREATE || e.type === Blockly.Events.FINISHED_LOADING) ensureHubsForBlocks();
      refreshCode();
      if (!suppressSave) autosave();
    });
    if (state) {
      try { Blockly.serialization.workspaces.load(state, ws); } catch (e) { toast(e.message); }
    }
    suppressSave = false;
    return ws;
  }
  $('#zIn').onclick = () => ws.zoomCenter(1);
  // 여러 블록 선택 켜기·끄기 (태블릿처럼 Shift 가 없을 때)
  $('#zMulti').onclick = () => {
    const c = multiselect?.controls_;
    if (!c) return;
    c.enabled = !c.enabled;
    c.enabled ? c.enableMultiselect(true) : c.disableMultiselect(true);
    $('#zMulti').setAttribute('aria-pressed', String(c.enabled));
  };
  $('#zOut').onclick = () => ws.zoomCenter(-1);
  $('#zFit').onclick = () => { ws.zoomToFit(); if (ws.scale > 1) ws.setScale(1); ws.scrollCenter(); };

  /* ---------- 예제 ---------- */
  const chain = (...bs) => { for (let i = bs.length - 2; i >= 0; i--) bs[i].next = { block: bs[i + 1] }; return bs[0]; };
  function example() {
    const ifElse = {
      type: 'controls_if', extraState: { hasElse: true }, inputs: {
        IF0: { block: { type: 'wedo_distance_cmp', fields: { OP: 'LT' }, inputs: { VAL: n(30) } } },
        DO0: { block: chain({ type: 'wedo_light_color', fields: { COLOR: 'RED' } }, { type: 'wedo_motor_on_for', fields: { PORT: '1' }, inputs: { SECS: n(1) } }) },
        ELSE: { block: { type: 'wedo_light_color', fields: { COLOR: 'GREEN' } } }
      }
    };
    return { blocks: { languageVersion: 0, blocks: [
      chain({ type: 'wedo_when_start', x: 40, y: 40 }, { type: 'wedo_light_color', fields: { COLOR: 'GREEN' } },
        { type: 'wedo_sound_note', fields: { NOTE: '523' }, inputs: { SECS: n(0.2) } }, { type: 'wedo_forever', inputs: { DO: { block: ifElse } } }),
      chain({ type: 'wedo_when_button', x: 520, y: 40 },
        { type: 'wedo_print', inputs: { TEXT: { shadow: { type: 'text', fields: { TEXT: t('ex_button_msg') } } } } },
        { type: 'wedo_motor_reverse', fields: { PORT: '0' } })
    ] } };
  }

  /* ---------- 저장/불러오기 ---------- */
  function loadProject(obj, name) {
    cam.importLearning(obj.learning || null); // 학습 내용을 먼저 (블록 목록이 학습한 이름을 쓰므로)
    createWorkspace(obj.workspace || obj);
    if (name || obj.name) $('#projName').value = name || obj.name;
    setTimeout(() => $('#zFit').onclick(), 30);
    refreshCode(); renderVars();
    return true;
  }
  function currentProject() {
    const p = { app: 'wedomakers', version: 1, name: $('#projName').value, workspace: Blockly.serialization.workspaces.save(ws) };
    if (cam.hasLearning()) p.learning = cam.exportLearning();
    return p;
  }
  // 블록을 바꿀 때마다 프로젝트 전체(학습 사진 포함)를 저장하면 저사양 기기가 멈칫함 → 잠깐 모았다가 한 번만
  let saveT = 0;
  function saveNow() { clearTimeout(saveT); saveT = 0; try { localStorage.setItem(STORE_KEY, JSON.stringify(currentProject())); } catch (e) { /* 저장소 없음 */ } }
  function autosave() { if (!saveT) saveT = setTimeout(saveNow, 400); }
  addEventListener('pagehide', () => saveT && saveNow());
  document.addEventListener('visibilitychange', () => document.hidden && saveT && saveNow());

  function safeName(s) { return (s || 'wedo').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'wedo'; }
  let dlCap;
  async function hostDownloads() {
    if (dlCap !== undefined) return dlCap;
    try { dlCap = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) { dlCap = null; }
    return dlCap;
  }
  async function download(filename, text, mime) {
    const cap = await hostDownloads();
    if (cap) {
      try { await cap.save({ filename, data: text }); return; }
      catch (e) {
        try { await cap.save({ filename, data: new Blob([text], { type: mime || 'text/plain' }) }); return; }
        catch (e2) { toast(t('save_blocked')); return; }
      }
    }
    try {
      const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(`${t('saved_as')} ${filename}`);
    } catch (e) { toast(t('save_blocked')); }
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast(t('copied')); }
    catch (e) {
      openModal(`<p class="muted">${t('copy_manual')}</p><textarea style="width:100%;height:300px;font-family:monospace">${esc(text)}</textarea>${closeBtn(t('close'))}`);
    }
  }
  $('#btnSave').onclick = () => download(safeName($('#projName').value) + '.wedo.json', JSON.stringify(currentProject(), null, 2), 'application/json');
  $('#btnOpen').onclick = () => $('#fileIn').click();
  $('#fileIn').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const obj = JSON.parse(await f.text()); loadProject(obj, obj.name || f.name.replace(/\.wedo\.json$|\.json$/, '')); toast(t('opened')); }
    catch (err) { toast(t('open_fail')); }
    e.target.value = '';
  };
  $('#btnNew').onclick = () => Blockly.dialog.confirm(t('confirm_new'), (ok) => {
    if (!ok) return;
    loadProject({ blocks: { languageVersion: 0, blocks: [{ type: 'wedo_when_start', x: 40, y: 40 }] } }, t('proj_new'));
    autosave();
  });
  $('#projName').addEventListener('change', autosave);

  /* ---------- Python 코드 ---------- */
  const PY_KW = new Set('False None True and as break continue def elif else for from global if import in is lambda not or pass return while with'.split(' '));
  const PY_BI = new Set('print range int float str len abs round min max random math'.split(' '));
  const PY_CONST = new Set(['ALL', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'ANY', 'CLOCKWISE', 'COUNTERCLOCKWISE'].concat(window.WEDO_GEN.COLOR_KEYS));
  function highlightPy(src) {
    const re = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(@[\w.]+)|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b(\s*\()?/g;
    return src.split('\n').map((line) => {
      let out = '', last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(line))) {
        out += esc(line.slice(last, m.index));
        if (m[1]) out += `<span class="tk-c">${esc(m[1])}</span>`;
        else if (m[2]) out += `<span class="tk-s">${esc(m[2])}</span>`;
        else if (m[3]) out += `<span class="tk-d">${esc(m[3])}</span>`;
        else if (m[4]) out += `<span class="tk-n">${m[4]}</span>`;
        else if (m[5]) {
          const w = m[5];
          const cls = PY_KW.has(w) ? 'tk-k' : PY_BI.has(w) ? 'tk-b' : PY_CONST.has(w) ? 'tk-cn' : m[6] ? 'tk-f' : '';
          out += cls ? `<span class="${cls}">${w}</span>` : w;
          if (m[6]) out += esc(m[6]);
        }
        last = re.lastIndex;
      }
      out += esc(line.slice(last));
      return `<span class="l">${out || ' '}</span>`;
    }).join('');
  }
  function genPython() {
    window.WEDO_GEN.resetSeq();
    let body = python.pythonGenerator.workspaceToCode(ws).replace(/\n{3,}/g, '\n\n').trim();
    const name = $('#projName').value.replace(/\n/g, ' ');
    let head = `# ${name}\n# ${t('py_head1')}\n# ${t('py_head2')}\n\nfrom wedo2 import *\n`;
    // 학습한 사물·색을 쓰면 Python 에서도 같은 학습 내용을 불러온다
    const used = ws.getAllBlocks(false).filter((b) => b.isEnabled());
    const usesLearned = used.some((b) => /^wedo_cam_learned_/.test(b.type));
    const usesPose = used.some((b) => /^wedo_cam_pose_/.test(b.type));
    const usesHand = used.some((b) => /^wedo_cam_handl_/.test(b.type));
    const usesFace = used.some((b) => /^wedo_cam_face_(is|name|conf)$/.test(b.type));
    const colorIds = new Set(used.map((b) => (b.getField('COLOR') && b.type.startsWith('wedo_cam_color') ? b.getFieldValue('COLOR') : '')).filter((v) => v.startsWith('u:')));
    const extra = [];
    const hubNums = [...new Set(used.filter((b) => b.getField('HUB')).map((b) => window.WEDO_HUB_OF(b)))].sort((a, b) => a - b);
    const maxHub = Math.max(1, ...hubNums);
    if (maxHub > 1) {
      // 허브 1 은 지금처럼 함수 이름만 (motor_on…), 허브 2부터는 hub2.motor_on…
      for (let n = 2; n <= maxHub; n++) extra.push(`hub${n} = Hub(${n})  # ${t('py_hub_comment').replace('%1', n)}`);
    }
    if ((usesLearned && cam.classes.length) || (usesPose && cam.poseClasses.length) || (usesHand && cam.handClasses.length) || (usesFace && cam.faceClasses.length)) extra.push(`load_learning('${learnFileName()}')`);
    cam.learnedColors.filter((c) => colorIds.has('u:' + c.id)).forEach((c) => {
      extra.push(`learn_color(${JSON.stringify(c.name)}, hue=${c.h}, hue_range=${c.hr}, min_s=${c.smin}, min_v=${c.vmin})`);
    });
    if (extra.length) head += '\n' + extra.join('\n') + '\n';
    if (!body) body = '# ' + t('py_empty');
    return `${head}\n${body}\n\nrun()\n`;
  }
  function learnFileName() { return safeName($('#projName').value).replace(/\s+/g, '_') + '_learning.json'; }
  function genJS() {
    const G = javascript.javascriptGenerator;
    G.STATEMENT_PREFIX = 'W.hl(%1, __t);\n';
    G.INFINITE_LOOP_TRAP = 'await W.tick();\n';
    G.addReservedWords('W,__t');
    try {
      let code = G.workspaceToCode(ws);
      // 변수 모니터용 읽기 함수
      const vs = ws.getAllVariables();
      if (vs.length) {
        G.init(ws);
        const pairs = vs.map((v) => `${JSON.stringify(v.name)}: ${G.nameDB_.getName(v.getId(), Blockly.Names.NameType.VARIABLE)}`);
        code += `\nW.vars = () => ({ ${pairs.join(', ')} });\n`;
      }
      return code;
    } finally { G.STATEMENT_PREFIX = null; G.INFINITE_LOOP_TRAP = null; if (G.nameDB_) G.nameDB_.reset(); G.isInitialized = false; }
  }
  let pySrc = '', genT;
  function refreshCode() {
    clearTimeout(genT);
    genT = setTimeout(() => {
      if (!ws) return;
      try { pySrc = genPython(); $('#pyCode').innerHTML = highlightPy(pySrc); }
      catch (e) { $('#pyCode').textContent = `# ${t('code_err')}: ${e.message}`; }
    }, 80);
  }
  $('#projName').addEventListener('input', refreshCode);
  $('#btnCopyPy').onclick = () => copy(pySrc);
  $('#btnSavePy').onclick = () => download(safeName($('#projName').value).replace(/\s+/g, '_') + '.py', pySrc);
  $('#btnPyHelp').onclick = () => openModal(`
    <h3>${t('pyhelp_title')}</h3>${t('pyhelp_body')}${t('pycam_note')}
    <div class="actions" style="justify-content:flex-start"><button class="btn primary" id="dlLib">${t('lib_save')}</button><button class="btn" id="cpLib">${t('lib_copy')}</button></div>
    <h3 style="margin-top:18px">${t('funcs')}</h3>
    <pre><code>motor_on(1) / motor_off(ALL) / motor_on_for(1, 2)
motor_power(1, 50) / motor_direction(1, CLOCKWISE) / motor_reverse(2)
light_color(RED) / light_rgb(255, 0, 120) / light_off()
play_tone(440, 0.5) / stop_sound()
distance()  → 0~100     is_tilted(UP) / tilt_angle(LEFT)
is_button_pressed()     is_key_pressed('space')
timer() / reset_timer()
wait(1) / wait_until(lambda: distance() &lt; 30) / stop_all()

is_person_seen() / is_arm_up(RIGHT) / body_x('NOSE') / elbow_angle(LEFT) / shoulder_tilt()
is_hand_seen() / is_gesture('Thumb_Up') / finger_count() / hand_x() / hand_y()
is_object_seen('cup') / object_x('cup') / object_count('person')
is_color_seen('red') / color_x('red') / color_size('red')

@on_start  @on_button  @on_key('up')  @when(lambda: ...)   →  run()</code></pre>
    ${closeBtn(t('close'))}`, (m) => {
    m.querySelector('#dlLib').onclick = () => download('wedo2.py', window.WEDO2_PY);
    m.querySelector('#cpLib').onclick = () => copy(window.WEDO2_PY);
  });
  $('#btnHelp').onclick = () => openModal(`<h3>${t('help_title')}</h3>${t('help_body')}<ol start="7">${t('cam_help')}</ol>
    <p class="muted">${t('report_line')} <b>${REPORT_EMAIL}</b> · v${VERSION}</p>${closeBtn()}`);

  /* ---------- 오류 신고 ---------- */
  function diagnostics() {
    const lines = [...document.querySelectorAll('#logs .log')].slice(-40).map((d) => d.textContent.replace(/^(\d\d:\d\d:\d\d)/, '$1 '));
    return [
      `WeDo Makers v${VERSION}`,
      `Lang: ${I18N.lang}`,
      `Browser: ${navigator.userAgent}`,
      `Bluetooth: ${'bluetooth' in navigator ? 'yes' : 'no'} · secure: ${window.isSecureContext}`,
      ...hubs.map((h) => `Hub ${h.index}: ${h.connected ? h.state.name + ' · ports ' + JSON.stringify(h.state.ports) + ' · battery ' + h.state.battery : 'not connected'}`),
      `Page: ${location.href.split('#')[0]}`,
      `Learning: ${cam.classes.map((c) => c.name + '=' + c.samples.length).join(', ') || '-'} · colors ${cam.learnedColors.length} · trained ${!!cam.model} · poses ${cam.poseClasses.map((c) => c.name + '=' + c.samples.length).join(', ') || '-'}`,
      `Camera: ${cam.on ? 'on' : 'off'} · ${['pose', 'hand', 'object', 'color', 'learn', 'posel', 'handl', 'facel'].map((m) => m + '=' + cam.status(m) + (cam.errors[m] ? '(' + cam.errors[m] + ')' : '')).join(' ')}`,
      '', '--- console ---', ...lines
    ].join('\n');
  }
  function openReport() {
    const subject = encodeURIComponent(`[WeDo Makers] ${t('report_subject')}`);
    const diag = diagnostics();
    const body = encodeURIComponent(`${t('report_body_hint')}\n\n\n${diag}`.slice(0, 1800));
    openModal(`<h3>${t('report_title')}</h3>
      <p>${t('report_desc')}</p>
      <p class="mailline"><b>${REPORT_EMAIL}</b></p>
      <div class="actions" style="justify-content:flex-start;flex-wrap:wrap">
        <a class="btn primary" href="mailto:${REPORT_EMAIL}?subject=${subject}&body=${body}">${t('report_mail')}</a>
        <button class="btn" id="cpMail">${t('report_copy_mail')}</button>
        <button class="btn" id="cpDiag">${t('report_copy_diag')}</button>
      </div>
      <p class="muted" style="margin-top:12px">${t('report_diag_note')}</p>
      <pre style="max-height:180px">${esc(diag)}</pre>${closeBtn(t('close'))}`, (m) => {
      m.querySelector('#cpMail').onclick = () => copy(REPORT_EMAIL);
      m.querySelector('#cpDiag').onclick = () => copy(diag);
    });
  }
  $('#btnReport').onclick = openReport;

  /* ---------- 콘솔 ---------- */
  let errCount = 0;
  const logs = $('#logs');
  function log(msg, kind) {
    const d = document.createElement('div');
    d.className = 'log ' + (kind || '');
    d.innerHTML = `<span class="t">${new Date().toTimeString().slice(0, 8)}</span>${esc(msg)}`;
    if (kind === 'err') {
      const a = document.createElement('button'); a.className = 'linkbtn'; a.textContent = t('report_btn'); a.onclick = openReport; d.appendChild(a);
      lastErr = String(msg).slice(0, 300);
      const tb = document.createElement('button'); tb.className = 'linkbtn'; tb.textContent = '🤖 ' + t('tt_error'); tb.onclick = () => { showTab('tutorPane'); askAI('error'); }; d.appendChild(tb);
    }
    logs.appendChild(d);
    while (logs.children.length > 500) logs.firstChild.remove();
    const pane = $('#consolePane'); pane.scrollTop = pane.scrollHeight;
    if (kind === 'err' && !pane.classList.contains('on')) { errCount++; $('#errCnt').textContent = errCount; $('#errCnt').hidden = false; }
    if (!kind && !pane.classList.contains('on')) showTab('consolePane');
  }
  $('#btnClear').onclick = () => { logs.innerHTML = ''; };
  function showTab(id) {
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === id));
    document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.id === id));
    if (id === 'consolePane') { errCount = 0; $('#errCnt').hidden = true; }
    if (id === 'tutorPane' && typeof renderTutor === 'function') renderTutor();
  }
  document.querySelectorAll('.tab').forEach((x) => (x.onclick = () => showTab(x.dataset.tab)));

  /* ---------- 소리 (가상 허브) ---------- */
  let actx = null;
  function ensureAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { actx = null; } }
  function beep(freq, ms) {
    if (!actx) return;
    try {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'square'; o.frequency.value = freq; g.gain.value = 0.05;
      o.connect(g).connect(actx.destination);
      const tm = actx.currentTime; o.start(tm); g.gain.setValueAtTime(0.05, tm + ms / 1000 - 0.02); g.gain.linearRampToValueAtTime(0, tm + ms / 1000); o.stop(tm + ms / 1000 + 0.01);
    } catch (e) { /* 무시 */ }
  }

  /* ---------- 허브 + 런타임 ---------- */
  const highlighted = new Set();
  hubs.forEach(wireHub);
  const ui = {
    log, beep, t,
    highlight(id, on) {
      if (on) highlighted.add(id); else highlighted.delete(id);
      try { ws.highlightBlock(id, on); } catch (e) { /* 블록이 지워짐 */ }
    },
    clearHighlights() { highlighted.forEach((id) => { try { ws.highlightBlock(id, false); } catch (e) {} }); highlighted.clear(); }
  };
  const rt = new WeDo.Runtime(hubs, ui);
  const cam = new WeCam.Camera();
  rt.cam = cam;
  rt.addEventListener('state', () => {
    document.body.classList.toggle('running', rt.running);
    $('#btnStop').disabled = !rt.running;
    renderVars();
  });

  // 프로그램에 들어 있는 카메라 블록으로 필요한 기능을 정한다
  function neededCamModes() {
    const set = new Set();
    ws.getAllBlocks(false).forEach((b) => { if (b.isEnabled() && window.WEDO_CAM.CAM_MODE[b.type]) set.add(window.WEDO_CAM.CAM_MODE[b.type]); });
    return [...set];
  }
  async function prepareCamera(modes) {
    if (!modes.length) return true;
    showCamWin(true);
    const sup = WeCam.Camera.support();
    if (sup !== 'ok') { log(t(sup === 'insecure' ? 'cam_insecure' : 'cam_unsupported'), 'err'); return false; }
    try { await cam.start(); } catch (e) { log(t('cam_denied') + ` (${e.name || e})`, 'err'); return false; }
    const todo = modes.filter((m) => !cam.isReady(m));
    if (todo.length) log(t('cam_wait'), 'sys');
    await Promise.all(modes.map((m) => cam.enable(m, true)));
    if (modes.includes('learn')) {
      if (!cam.model && cam.canTrain()) cam.train();
      if (!cam.model) log(t('learn_need'), 'warn');
    }
    if (modes.includes('posel') && !cam.poseReady()) log(t('learn_pose_need'), 'warn');
    if (modes.includes('handl') && !cam.handReady()) log(t('learn_hand_need'), 'warn');
    if (modes.includes('facel') && !cam.faceReady() && cam.faceClasses.length) log(t('learn_face_need'), 'warn');
    const failed = modes.filter((m) => cam.errors[m]);
    if (failed.length) { failed.forEach((m) => log(`${t('cam_err_model')} — ${t('cam_m_' + m)}: ${cam.errors[m]}`, 'err')); return false; }
    if (todo.length) log(t('cam_ready_log'), 'sys');
    return true;
  }
  let starting = false;
  $('#btnRun').onclick = async () => {
    if (starting) return;
    ensureAudio();
    const code = genJS();
    const modes = neededCamModes();
    if (modes.length) {
      starting = true;
      try { if (!(await prepareCamera(modes))) return; } finally { starting = false; }
    }
    const anyReal = hubs.some((h) => h.connected);
    if (!anyReal) toast(t('run_sim_toast'), 2000);
    log(`▶ "${$('#projName').value}" ${t('run_log')}` + (anyReal ? '' : t('run_sim_suffix')), 'sys');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // 스페이스가 버튼을 누르지 않도록
    rt.run(code);
  };
  $('#btnStop').onclick = () => rt.stop('user');

  const btnConnect = $('#btnConnect');
  btnConnect.onclick = async () => {
    const h = hub;
    if (h.connected) { rt.stop('user'); h.disconnect(); return; }
    const sup = WeDo.Hub.support();
    if (sup !== 'ok') { showBtHelp(sup); return; }
    $('#connLabel').textContent = t('btn_connecting');
    try {
      await h.connect(hubs.filter((x) => x !== h && x.connected && x.device).map((x) => x.device.id));
      const label = hubs.length > 1 ? `${hubName(h)} · ` : '';
      log(`${t('connected_log')}: ${label}${h.state.name}`, 'sys'); toast(t('connected_toast'));
    } catch (e) {
      if (e && e.name === 'NotFoundError') { /* 사용자가 취소 */ }
      else if (e && e.name === 'AlreadyConnected') { toast(t('hub_dup'), 4000); log(t('hub_dup'), 'warn'); }
      else if (e && (e.name === 'SecurityError' || /permission|policy|allowed/i.test(e.message))) showBtHelp('blocked', e);
      else { log(`${t('connect_fail')} (${e && e.message ? e.message : e})`, 'err'); toast(t('connect_fail')); }
    }
    renderHub();
  };
  /* ---------- 여러 허브 ---------- */
  function hubName(h) { return `${t('hub_word')} ${h.index}`; }
  function wireHub(h) {
    h.addEventListener('disconnected', () => {
      rt.stop('user');
      const msg = hubs.length > 1 ? `${hubName(h)}: ${t('disconnected')}` : t('disconnected');
      log(msg, 'warn'); toast(msg);
    });
    h.addEventListener('change', () => {
      if (h === hub) scheduleRender();
      else renderHubTabs();
    });
  }
  function selectHub(i) {
    hubSel = Math.max(0, Math.min(hubs.length - 1, i)); hub = hubs[hubSel];
    renderHub();
  }
  function onHubCount() {
    renderHub();
    if (!ws) return;
    ws.getAllBlocks(false).forEach((b) => window.WEDO_HUB_FIELD_SYNC(b));
    try { ws.updateToolbox(buildToolbox()); ws.refreshToolboxSelection(); } catch (e) { /* 무시 */ }
    refreshCode();
  }
  function addHub(silent) {
    if (hubs.length >= WeDo.MAX_HUBS) { if (!silent) toast(t('hub_max').replace('%1', WeDo.MAX_HUBS)); return null; }
    const h = new WeDo.Hub(hubs.length + 1);
    hubs.push(h); wireHub(h);
    if (!silent) selectHub(hubs.length - 1);
    onHubCount();
    return h;
  }
  function removeLastHub() {
    if (hubs.length <= 1) return;
    const h = hubs[hubs.length - 1];
    const usedBy = ws && ws.getAllBlocks(false).some((b) => b.getField('HUB') && window.WEDO_HUB_OF(b) === h.index);
    if (usedBy) { toast(t('hub_in_use').replace('%1', h.index), 4000); return; }
    if (rt.running) rt.stop('user');
    if (h.connected) h.disconnect();
    hubs.pop();
    if (hubSel >= hubs.length) hubSel = hubs.length - 1;
    hub = hubs[hubSel];
    onHubCount();
  }
  // 불러온 프로젝트가 허브 3 을 쓰면 허브 칸도 3 개로
  function ensureHubsForBlocks() {
    if (!ws) return;
    let need = 1;
    ws.getAllBlocks(false).forEach((b) => { if (b.getField('HUB')) need = Math.max(need, window.WEDO_HUB_OF(b)); });
    need = Math.min(need, WeDo.MAX_HUBS);
    if (need > hubs.length) { while (hubs.length < need) addHub(true); }
    else ws.getAllBlocks(false).forEach((b) => window.WEDO_HUB_FIELD_SYNC(b));
  }
  function renderHubTabs() {
    const box = $('#hubTabs');
    if (!box) return;
    const multi = hubs.length > 1;
    box.innerHTML = hubs.map((h, i) => {
      const [r, g, b] = h.idColor;
      return `<button class="hubtab ${i === hubSel ? 'on' : ''} ${h.connected ? 'conn' : ''}" data-hub="${i}" title="${esc(h.connected ? h.state.name : t('chip_sim'))}">
        <i style="--hc:rgb(${r},${g},${b})"></i>${esc(hubName(h))}${h.connected ? '' : ` <span class="muted">${esc(t('hub_virtual'))}</span>`}</button>`;
    }).join('') +
      `<button class="hubtab add" id="hubAdd" title="${esc(t('hub_add_tip'))}">＋ ${esc(t('hub_add'))}</button>` +
      (multi ? `<button class="hubtab del" id="hubDel" title="${esc(t('hub_remove'))}">−</button>` : '');
    box.querySelectorAll('[data-hub]').forEach((b) => (b.onclick = () => selectHub(Number(b.dataset.hub))));
    $('#hubAdd').onclick = () => addHub(false);
    if (multi) $('#hubDel').onclick = removeLastHub;
  }
  function showBtHelp(kind, e) {
    openModal(`<h3>${t('bt_title')}</h3><p>${t('bt_' + kind)}</p><ul>${t('bt_tips')}</ul>
      ${e ? `<p class="muted">(${esc(e.name)}: ${esc(e.message)})</p>` : ''}${closeBtn()}`);
  }

  /* ---------- 허브 패널 ---------- */
  const GEAR = '<svg class="gear" viewBox="0 0 24 24" fill="currentColor"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/></svg>';
  const DEV_KEY = { 1: 'dev_motor', 34: 'dev_tilt', 35: 'dev_dist' };
  function renderPort(p) {
    const s = hub.state, type = s.ports[p], el = $('#port' + p);
    const name = hub.connected ? (type ? (DEV_KEY[type] ? t(DEV_KEY[type]) : `${t('dev_unknown')} #${type}`) : t('dev_empty')) : t('dev_motor_sim');
    const key = I18N.lang + p + name;
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      el.innerHTML = `<h4>${t('port')} ${p} <span class="muted">${esc(name)}</span></h4><div class="motor-vis">${GEAR}<div><div class="val" data-pw>0</div><div class="meter"><i data-bar></i></div></div></div>`;
    }
    const pw = s.motors[p].power;
    const pct = Math.round(Math.abs(pw) === 127 ? 0 : Math.abs(pw));
    el.querySelector('[data-pw]').textContent = pw === 0 || Math.abs(pw) === 127 ? t('stopped') : `${pw > 0 ? '↻' : '↺'} ${pct}%`;
    el.querySelector('[data-bar]').style.width = pct + '%';
    const g = el.querySelector('.gear');
    g.classList.toggle('spin', pw !== 0 && Math.abs(pw) !== 127);
    g.classList.toggle('rev', pw < 0);
    g.style.setProperty('--spd', (2.2 - pct / 60).toFixed(2) + 's');
  }
  function renderHub() {
    const s = hub.state, c = hub.connected;
    renderHubTabs();
    btnConnect.classList.toggle('on', c);
    const multi = hubs.length > 1;
    $('#connLabel').textContent = multi ? t(c ? 'btn_connected_n' : 'btn_connect_n').replace('%1', hubName(hub)) : (c ? t('btn_connected') : t('btn_connect'));
    if (multi) { const [r, g, b] = hub.idColor; btnConnect.style.setProperty('--hc', `rgb(${r},${g},${b})`); } else btnConnect.style.removeProperty('--hc');
    $('#modeChip').className = 'chip ' + (c ? 'real' : 'sim');
    $('#modeChip').textContent = c ? t('chip_real') : t('chip_sim');
    $('#hubName').innerHTML = c ? `<b>${esc(s.name)}</b>` : esc(t('hub_none'));
    $('#battery').textContent = c && s.battery != null ? `🔋 ${s.battery}%` : '';
    renderPort(1); renderPort(2);
    const [r, g, b] = s.led, lit = r || g || b;
    $('#ledVis').style.background = lit ? `rgb(${r},${g},${b})` : '#20242c';
    $('#ledVis').style.boxShadow = lit ? `0 0 14px rgba(${r},${g},${b},.75)` : 'none';
    $('#ledTxt').textContent = lit ? `RGB ${r}, ${g}, ${b}` : t('off');
    $('#toneTxt').textContent = s.tone ? `♪ ${s.tone} Hz` : t('no_sound');
    $('#btnTxt').textContent = s.button ? t('pressed') : t('released');
    $('#simBtn').classList.toggle('on', !!s.button);
    $('#simBtn').disabled = c; $('#simBtn').textContent = c ? t('press_real_btn') : t('hold_btn');
    $('#distTxt').textContent = Math.round(s.distance);
    const dv = Math.max(0, Math.min(100, Math.round(s.distance)));
    const bar = $('#distBar'); bar.style.width = dv + '%'; bar.style.setProperty('--dh', Math.round(dv * 1.2)); // 0 빨강 → 100 초록
    // 슬라이더는 가상 허브에서 값을 바꾸는 조작용 — 실제 허브가 연결되면 숨긴다
    const dSlider = $('#distSlider');
    dSlider.hidden = c; if (!c && document.activeElement !== dSlider) dSlider.value = dv;
    const hasDist = !c || Object.values(s.ports).includes(WeDo.DEV.DISTANCE);
    $('#distNote').textContent = c ? (hasDist ? t('dist_real') : t('dist_missing')) : t('dist_sim');
    const dir = ['UP', 'DOWN', 'LEFT', 'RIGHT'].find((d) => hub.tiltAngle(d) >= 15);
    $('#tiltTxt').textContent = dir ? `${t('d_' + dir)} ${hub.tiltAngle(dir)}°` : t('level');
    document.querySelectorAll('#tiltPad button').forEach((bt) => {
      bt.disabled = c;
      bt.classList.toggle('on', (bt.dataset.d === 'NONE' && !dir) || bt.dataset.d === dir);
    });
  }
  let rq = false;
  function scheduleRender() { if (!rq) { rq = true; requestAnimationFrame(() => { rq = false; renderHub(); }); } }

  $('#distSlider').oninput = (e) => { if (!hub.connected) { hub.state.distance = Number(e.target.value); hub.emit(); } };
  document.querySelectorAll('#tiltPad button').forEach((bt) => (bt.onclick = () => { if (!hub.connected) hub.simSetTilt(bt.dataset.d, 30); }));
  const sb = $('#simBtn');
  const press = (v) => (e) => { if (hub.connected) return; e.preventDefault(); hub.state.button = v; hub.emit(); };
  sb.addEventListener('pointerdown', press(true));
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => sb.addEventListener(ev, press(false)));

  /* ---------- AI 카메라 창 ---------- */
  const camWin = $('#camWin');
  cam.attach($('#camCanvas'));
  function showCamWin(on) {
    camWin.hidden = !on;
    $('#btnCam').classList.toggle('on', on);
    try { localStorage.setItem('wedomakers-cam', on ? '1' : ''); } catch (e) {}
  }
  $('#btnCam').onclick = () => showCamWin(camWin.hidden);
  $('#camClose').onclick = () => { showCamWin(false); };
  $('#camPower').onclick = async () => {
    if (cam.on) { cam.stop(); return; }
    const sup = WeCam.Camera.support();
    if (sup !== 'ok') { toast(t(sup === 'insecure' ? 'cam_insecure' : 'cam_unsupported')); return; }
    try { await cam.start(); } catch (e) { toast(t('cam_denied')); log(t('cam_denied') + ` (${e.name || e})`, 'err'); }
  };
  camWin.querySelectorAll('[data-mode]').forEach((cb) => {
    cb.onchange = async () => {
      if (cb.checked && !cam.on) { try { await cam.start(); } catch (e) { cb.checked = false; toast(t('cam_denied')); return; } }
      cam.enable(cb.dataset.mode, cb.checked);
    };
  });
  $('#camSize').onclick = () => {
    const sizes = ['s', 'm', 'l'];
    const cur = sizes.find((x) => camWin.classList.contains('sz-' + x)) || 'm';
    const next = sizes[(sizes.indexOf(cur) + 1) % 3];
    sizes.forEach((x) => camWin.classList.toggle('sz-' + x, x === next));
    try { localStorage.setItem('wedomakers-cam-size', next); } catch (e) {}
  };
  try { const sz = localStorage.getItem('wedomakers-cam-size') || 'm'; camWin.classList.add('sz-' + sz); } catch (e) { camWin.classList.add('sz-m'); }
  // 창 끌어서 옮기기
  (function () {
    const head = $('#camHead'); let sx, sy, ox, oy, drag = false;
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button,select,input')) return;
      drag = true; head.setPointerCapture(e.pointerId);
      const r = camWin.getBoundingClientRect(), pr = $('#blockWrap').getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; ox = r.left - pr.left; oy = r.top - pr.top;
    });
    head.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const pr = $('#blockWrap').getBoundingClientRect(), r = camWin.getBoundingClientRect();
      const x = Math.max(0, Math.min(pr.width - r.width, ox + e.clientX - sx));
      const y = Math.max(0, Math.min(pr.height - 40, oy + e.clientY - sy));
      camWin.style.left = x + 'px'; camWin.style.top = y + 'px'; camWin.style.bottom = 'auto'; camWin.style.right = 'auto';
    });
    head.addEventListener('pointerup', () => { drag = false; });
  })();
  const yes = (b) => (b ? '✓ ' + t('cam_seen') : '– ' + t('cam_notseen'));
  function renderCam() {
    $('#camPower').textContent = cam.on ? t('cam_stop') : t('cam_start');
    $('#camPower').classList.toggle('primary', !cam.on);
    camWin.classList.toggle('live', cam.on);
    camWin.querySelectorAll('[data-mode]').forEach((cb) => {
      const m = cb.dataset.mode, st = cam.status(m);
      cb.checked = !!cam.want[m];
      cb.parentElement.dataset.st = st;
      cb.parentElement.title = st === 'error' ? cam.errors[m] : '';
    });
    const busy = ['pose', 'hand', 'object', 'learn', 'posel', 'handl', 'facel'].some((m) => cam.status(m) === 'loading');
    $('#camStatus').textContent = !cam.on ? t('cam_off') : busy ? t('cam_loading') : `${cam.fps} fps`;
  }
  function renderCamRead() {
    if (!cam.on) { $('#camRead').innerHTML = `<span class="muted">${esc(t('cam_hint'))}</span>`; return; }
    const out = [];
    if (cam.want.pose) out.push(`<span><b>${t('cam_person')}</b> ${yes(cam.personSeen())}</span>`);
    if (cam.want.hand) out.push(`<span><b>${t('cam_m_hand')}</b> ${cam.hand ? esc(t('g_' + cam.hand.gesture)) : '–'}</span>`, `<span><b>${t('cam_fingers')}</b> ${cam.hand ? cam.fingerCount() : '–'}</span>`);
    if (cam.want.object) { const names = [...new Set(cam.objects.map((o) => window.CAM_LABEL(o.name)))]; out.push(`<span><b>${t('cam_m_object')}</b> ${names.length ? esc(names.join(', ')) : '–'}</span>`); }
    if (cam.want.color || cam.learnedColors.length) { const cs = Object.keys(cam.colors).filter((k) => cam.colors[k].seen).map((k) => (k.startsWith('u:') ? '★ ' + window.WEDO_LEARN.colorName(k) : t('cc_' + k))); out.push(`<span><b>${t('cam_m_color')}</b> ${cs.length ? esc(cs.join(', ')) : '–'}</span>`); }
    if (cam.want.learn && cam.model) { const nm = cam.learnedName(); out.push(`<span><b>🧠</b> ${nm ? esc(nm) + ' ' + cam.pred.conf + '%' : '–'}</span>`); }
    if (cam.want.facel) { const nm = cam.faceName(); out.push(`<span><b>🙂</b> ${nm ? esc(nm) + ' ' + cam.facePred.conf + '%' : cam.faceSeen() ? '?' : '–'}</span>`); }
    if (cam.want.handl && cam.handReady()) { const nm = cam.handName(); out.push(`<span><b>🖐</b> ${nm ? esc(nm) + ' ' + cam.handPred.conf + '%' : '–'}</span>`); }
    if (cam.want.posel && cam.poseReady()) { const nm = cam.poseName(); out.push(`<span><b>🤸</b> ${nm ? esc(nm) + ' ' + cam.posePred.conf + '%' : '–'}</span>`); }
    const html = out.join('');
    if ($('#camRead').innerHTML !== html) $('#camRead').innerHTML = html;
  }
  cam.addEventListener('change', renderCam);
  setInterval(() => { if (cam.on && !camWin.hidden) renderCamRead(); }, 200);
  try { if (localStorage.getItem('wedomakers-cam')) showCamWin(true); } catch (e) {}

  /* ---------- AI 학습 창 (사물 학습 · 색 학습 · 학습 방법 안내) ---------- */
  window.WEDO_LEARN = {
    classes: () => cam.classes,
    colors: () => cam.learnedColors,
    poses: () => cam.poseClasses,
    hands: () => cam.handClasses,
    faces: () => cam.faceClasses,
    faceName: (id) => { const c = cam.faceClasses.find((q) => q.id === id); return c ? c.name : ''; },
    handName: (id) => { const c = cam.handClasses.find((q) => q.id === id); return c ? c.name : ''; },
    className: (id) => { const c = cam.classes.find((q) => q.id === id); return c ? c.name : ''; },
    poseName: (id) => { const c = cam.poseClasses.find((q) => q.id === id); return c ? c.name : ''; },
    colorName: (id) => { const c = cam.learnedColors.find((q) => 'u:' + q.id === id); return c ? c.name : ''; }
  };
  const learnBg = $('#learnBg'), learnEl = learnBg.querySelector('.learn');
  const lctx = $('#learnCanvas').getContext('2d');
  let ltab = 'obj', learnLoop = 0;
  const LMODE = () => ({ pose: 'posel', hand: 'handl', face: 'facel' })[ltab] || 'learn';
  function openLearn(tab) {
    learnBg.hidden = false;
    setLTab(tab || ltab);
    renderLearn();
    if (cam.on) cam.enable(LMODE(), true);
    const draw = () => {
      if (learnBg.hidden) return;
      const src = $('#camCanvas');
      if (cam.on) lctx.drawImage(src, 0, 0, 640, 480); else { lctx.fillStyle = '#111'; lctx.fillRect(0, 0, 640, 480); }
      learnLoop = requestAnimationFrame(draw);
    };
    cancelAnimationFrame(learnLoop); draw();
  }
  function closeLearn() { learnBg.hidden = true; cancelAnimationFrame(learnLoop); stopRec(); }
  $('#learnClose').onclick = closeLearn;
  learnBg.addEventListener('mousedown', (e) => { if (e.target === learnBg) closeLearn(); });
  function setLTab(tab) {
    ltab = tab;
    learnBg.querySelectorAll('[data-ltab]').forEach((b) => b.classList.toggle('on', b.dataset.ltab === tab));
    learnBg.querySelectorAll('.lpane').forEach((p) => p.classList.toggle('on', p.id === 'lp-' + tab));
    learnEl.classList.toggle('color-tab', tab === 'color');
    if (tab === 'guide') $('#lp-guide').innerHTML = t('guide_html');
    if (tab === 'color' && cam.on) cam.enable('color', true);
    if (tab === 'pose' && cam.on) cam.enable('posel', true);
    if (tab === 'pose') ensureDefaultPoses();
    if (tab === 'hand' && cam.on) cam.enable('handl', true);
    if (tab === 'hand') ensureDefaultHands();
    if (tab === 'face' && cam.on) cam.enable('facel', true);
    if (tab === 'face') ensureDefaultFaces();
    renderLearn();
  }
  learnBg.querySelectorAll('[data-ltab]').forEach((b) => (b.onclick = () => setLTab(b.dataset.ltab)));
  async function camOnForLearn() {
    const sup = WeCam.Camera.support();
    if (sup !== 'ok') { toast(t(sup === 'insecure' ? 'cam_insecure' : 'cam_unsupported')); return false; }
    try { await cam.start(); } catch (e) { toast(t('cam_denied')); return false; }
    showCamWin(true);
    cam.enable(LMODE(), true);
    if (ltab === 'color') cam.enable('color', true);
    return true;
  }
  $('#learnCamOn').onclick = camOnForLearn;

  // 기본 클래스: 물건 1, 물건 2, 배경
  function ensureDefaultClasses() {
    if (cam.classes.length) return;
    cam.addClass(t('learn_cls_default') + ' 1'); cam.addClass(t('learn_cls_default') + ' 2'); cam.addClass(t('learn_cls_bg'));
  }
  // 기본 자세 클래스: 자세 1, 자세 2, 서 있기
  function ensureDefaultPoses() {
    if (cam.poseClasses.length) return;
    cam.addPoseClass(t('learn_pose_default') + ' 1'); cam.addPoseClass(t('learn_pose_default') + ' 2'); cam.addPoseClass(t('learn_pose_stand'));
  }
  // 기본 손 모양 클래스: 손 모양 1, 손 모양 2, 손 모양 3
  function ensureDefaultHands() {
    if (cam.handClasses.length) return;
    [1, 2, 3].forEach((n) => cam.addHandClass(t('learn_hand_default') + ' ' + n));
  }
  // 기본 얼굴 클래스: 사람 1, 사람 2
  function ensureDefaultFaces() {
    if (cam.faceClasses.length) return;
    [1, 2].forEach((n) => cam.addFaceClass(t('learn_face_default') + ' ' + n));
  }
  let rec = null, lastSeq = 0;
  function startRec(id, btn) {
    stopRec();
    if (!cam.on) { toast(t('learn_cam_needed')); return; }
    rec = { id, btn }; btn.classList.add('rec');
    lastSeq = cam.embSeq || 0;
  }
  function stopRec() {
    if (rec) { rec.btn.classList.remove('rec'); rec = null; renderLearn(); }
    if (cam.poseRecId) { const b = document.querySelector('[data-phold].rec'); if (b) b.classList.remove('rec'); cam.poseRecId = null; cam._changed(); }
    if (cam.handRecId) { const b = document.querySelector('[data-hhold].rec'); if (b) b.classList.remove('rec'); cam.handRecId = null; cam._changed(); }
    if (cam.faceRecId) { const b = document.querySelector('[data-fhold].rec'); if (b) b.classList.remove('rec'); cam.faceRecId = null; cam._changed(); }
  }
  function startFaceRec(id, btn) {
    stopRec();
    if (!cam.on) { toast(t('learn_cam_needed')); return; }
    if (!cam.isReady('facel')) { toast(t('cam_loading')); return; }
    btn.classList.add('rec');
    cam.faceRecId = id;
  }
  cam.addEventListener('learning', (e) => {
    if (e.detail !== 'samples' || !cam.faceRecId) return;
    const c = cam.faceClasses.find((q) => q.id === cam.faceRecId);
    const el = document.querySelector(`[data-fcls="${cam.faceRecId}"] .cls-count`);
    if (c && el) el.textContent = `${c.samples.length} ${t('learn_poses')}`;
  });
  function startHandRec(id, btn) {
    stopRec();
    if (!cam.on) { toast(t('learn_cam_needed')); return; }
    if (!cam.isReady('handl')) { toast(t('cam_loading')); return; }
    btn.classList.add('rec');
    cam.handRecId = id;
  }
  cam.addEventListener('learning', (e) => {
    if (e.detail !== 'samples' || !cam.handRecId) return;
    const c = cam.handClasses.find((q) => q.id === cam.handRecId);
    const el = document.querySelector(`[data-hcls="${cam.handRecId}"] .cls-count`);
    if (c && el) el.textContent = `${c.samples.length} ${t('learn_poses')}`;
  });
  function startPoseRec(id, btn) {
    stopRec();
    if (!cam.on) { toast(t('learn_cam_needed')); return; }
    if (!cam.isReady('posel')) { toast(t('cam_loading')); return; }
    btn.classList.add('rec');
    cam.poseRecId = id;
  }
  // 모으는 동안 개수만 바꿈 (목록 전체를 다시 그리면 누르고 있는 버튼이 사라짐)
  cam.addEventListener('learning', (e) => {
    if (e.detail !== 'samples' || !cam.poseRecId) return;
    const c = cam.poseClasses.find((q) => q.id === cam.poseRecId);
    const el = document.querySelector(`[data-pcls="${cam.poseRecId}"] .cls-count`);
    if (c && el) el.textContent = `${c.samples.length} ${t('learn_poses')}`;
  });
  cam.addEventListener('embed', () => {
    if (rec && cam.embSeq !== lastSeq) {
      lastSeq = cam.embSeq;
      if (cam.addSample(rec.id)) {
        const c = cam.classes.find((q) => q.id === rec.id);
        const el = document.querySelector(`[data-cls="${rec.id}"]`);
        if (c && el) { el.querySelector('.cls-count').textContent = `${c.samples.length} ${t('learn_photos')}`; }
      }
    }
    if (!learnBg.hidden) renderPredict();
  });
  window.addEventListener('pointerup', stopRec);

  function renderLearn() {
    if (learnBg.hidden) return;
    $('#learnCamOn').style.display = cam.on ? 'none' : '';
    const busy = cam.status('learn') === 'loading';
    $('#learnStatus').textContent = !cam.on ? t('learn_cam_needed') : busy ? t('cam_loading') : (cam.model ? `✓ ${t('learn_trained')}` : '');
    // 클래스 목록
    $('#clsList').innerHTML = cam.classes.map((c) => `
      <div class="cls" data-cls="${c.id}">
        <div class="cls-top"><input value="${esc(c.name)}" data-rename="${c.id}" aria-label="${t('learn_rename')}"><span class="cls-count">${c.samples.length} ${t('learn_photos')}</span></div>
        <div class="cls-thumbs">${c.thumbs.map((u) => `<img src="${u}" alt="">`).join('')}</div>
        <div class="cls-btns">
          <button class="btn hold" data-hold="${c.id}">${t('learn_hold')}</button>
          <button class="btn small" data-clear="${c.id}">${t('learn_clear')}</button>
          <button class="btn small ghost" data-del="${c.id}">${t('learn_delete')}</button>
        </div>
      </div>`).join('');
    $('#clsList').querySelectorAll('[data-hold]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); startRec(b.dataset.hold, b); }));
    $('#clsList').querySelectorAll('[data-clear]').forEach((b) => (b.onclick = () => cam.clearSamples(b.dataset.clear)));
    $('#clsList').querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => Blockly.dialog.confirm(t('learn_delete') + '?', (ok) => ok && cam.removeClass(b.dataset.del))));
    $('#clsList').querySelectorAll('[data-rename]').forEach((inp) => (inp.onchange = () => { cam.renameClass(inp.dataset.rename, inp.value.trim() || '?'); refreshLearnBlocks(); }));
    const total = cam.classes.reduce((a, c) => a + c.samples.length, 0);
    $('#trainBtn').disabled = !cam.canTrain();
    $('#trainInfo').textContent = !cam.canTrain() ? t('learn_need') : cam.model ? `✓ ${t('learn_trained')} — ${cam.classes.filter((c) => c.samples.length >= 3).length} × ${total} ${t('learn_photos')}` : t('learn_retrain');
    // 자세 목록
    $('#poseList').innerHTML = cam.poseClasses.map((c) => `
      <div class="cls" data-pcls="${c.id}">
        <div class="cls-top"><input value="${esc(c.name)}" data-prename="${c.id}" aria-label="${t('learn_rename')}"><span class="cls-count">${c.samples.length} ${t('learn_poses')}</span></div>
        <div class="cls-btns">
          <button class="btn hold" data-phold="${c.id}">${t('learn_pose_hold')}</button>
          <button class="btn small" data-pclear="${c.id}">${t('learn_pose_clear')}</button>
          <button class="btn small ghost" data-pdel="${c.id}">${t('learn_pose_delete')}</button>
        </div>
      </div>`).join('');
    $('#poseList').querySelectorAll('[data-phold]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); startPoseRec(b.dataset.phold, b); }));
    $('#poseList').querySelectorAll('[data-pclear]').forEach((b) => (b.onclick = () => cam.clearPoseSamples(b.dataset.pclear)));
    $('#poseList').querySelectorAll('[data-pdel]').forEach((b) => (b.onclick = () => Blockly.dialog.confirm(t('learn_pose_delete') + '?', (ok) => ok && cam.removePoseClass(b.dataset.pdel))));
    $('#poseList').querySelectorAll('[data-prename]').forEach((inp) => (inp.onchange = () => { cam.renamePoseClass(inp.dataset.prename, inp.value.trim() || '?'); refreshLearnBlocks(); }));
    $('#poseInfo').textContent = cam.poseReady() ? `✓ ${t('learn_pose_ready')}` : t('learn_pose_need');
    // 손 모양 목록
    $('#handList').innerHTML = cam.handClasses.map((c) => `
      <div class="cls" data-hcls="${c.id}">
        <div class="cls-top"><input value="${esc(c.name)}" data-hrename="${c.id}" aria-label="${t('learn_rename')}"><span class="cls-count">${c.samples.length} ${t('learn_poses')}</span></div>
        <div class="cls-btns">
          <button class="btn hold" data-hhold="${c.id}">${t('learn_hand_hold')}</button>
          <button class="btn small" data-hclear="${c.id}">${t('learn_hand_clear')}</button>
          <button class="btn small ghost" data-hdel="${c.id}">${t('learn_hand_delete')}</button>
        </div>
      </div>`).join('');
    $('#handList').querySelectorAll('[data-hhold]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); startHandRec(b.dataset.hhold, b); }));
    $('#handList').querySelectorAll('[data-hclear]').forEach((b) => (b.onclick = () => cam.clearHandSamples(b.dataset.hclear)));
    $('#handList').querySelectorAll('[data-hdel]').forEach((b) => (b.onclick = () => Blockly.dialog.confirm(t('learn_hand_delete') + '?', (ok) => ok && cam.removeHandClass(b.dataset.hdel))));
    $('#handList').querySelectorAll('[data-hrename]').forEach((inp) => (inp.onchange = () => { cam.renameHandClass(inp.dataset.hrename, inp.value.trim() || '?'); refreshLearnBlocks(); }));
    $('#handInfo').textContent = cam.handReady() ? `✓ ${t('learn_hand_ready')}` : t('learn_hand_need');
    // 얼굴 목록
    $('#faceList').innerHTML = cam.faceClasses.map((c) => `
      <div class="cls" data-fcls="${c.id}">
        <div class="cls-top"><input value="${esc(c.name)}" data-frename="${c.id}" aria-label="${t('learn_rename')}"><span class="cls-count">${c.samples.length} ${t('learn_poses')}</span></div>
        <div class="cls-btns">
          <button class="btn hold" data-fhold="${c.id}">${t('learn_face_hold')}</button>
          <button class="btn small" data-fclear="${c.id}">${t('learn_face_clear')}</button>
          <button class="btn small ghost" data-fdel="${c.id}">${t('learn_face_delete')}</button>
        </div>
      </div>`).join('');
    $('#faceList').querySelectorAll('[data-fhold]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); startFaceRec(b.dataset.fhold, b); }));
    $('#faceList').querySelectorAll('[data-fclear]').forEach((b) => (b.onclick = () => cam.clearFaceSamples(b.dataset.fclear)));
    $('#faceList').querySelectorAll('[data-fdel]').forEach((b) => (b.onclick = () => Blockly.dialog.confirm(t('learn_face_delete') + '?', (ok) => ok && cam.removeFaceClass(b.dataset.fdel))));
    $('#faceList').querySelectorAll('[data-frename]').forEach((inp) => (inp.onchange = () => { cam.renameFaceClass(inp.dataset.frename, inp.value.trim() || '?'); refreshLearnBlocks(); }));
    $('#faceInfo').textContent = cam.faceReady() ? `✓ ${t('learn_face_ready')}` : t('learn_face_need');
    // 색 목록
    $('#colorList').innerHTML = cam.learnedColors.length ? cam.learnedColors.map((c) => `
      <div class="lcolor" data-col="${c.id}">
        <div class="sw" style="background:${c.rgb}"></div>
        <div class="row"><input type="text" value="${esc(c.name)}" data-cname="${c.id}" aria-label="${t('learn_color_name')}"><span class="found" data-found="${c.id}"></span>
          <button class="btn small ghost" data-cdel="${c.id}">${t('learn_cdelete')}</button></div>
        <div class="row"><span class="muted">${t('learn_color_range')}</span><input type="range" min="4" max="40" value="${c.hr}" data-crange="${c.id}"><span class="muted" data-crv="${c.id}">±${c.hr}°</span></div>
      </div>`).join('') : `<p class="muted">${t('learn_color_empty')}</p>`;
    $('#colorList').querySelectorAll('[data-cname]').forEach((inp) => (inp.onchange = () => { cam.updateColor(inp.dataset.cname, { name: inp.value.trim() || '?' }); refreshLearnBlocks(); }));
    $('#colorList').querySelectorAll('[data-cdel]').forEach((b) => (b.onclick = () => cam.removeColor(b.dataset.cdel)));
    $('#colorList').querySelectorAll('[data-crange]').forEach((r) => (r.oninput = () => {
      const c = cam.learnedColors.find((q) => q.id === r.dataset.crange); if (!c) return;
      c.hr = Number(r.value); document.querySelector(`[data-crv="${c.id}"]`).textContent = `±${c.hr}°`; scheduleSave();
    }));
    renderPredict();
  }
  function renderPredict() {
    if (learnBg.hidden) return;
    const box = $('#learnPredict');
    if (ltab === 'color') {
      cam.learnedColors.forEach((c) => {
        const el = document.querySelector(`[data-found="${c.id}"]`); if (!el) return;
        const seen = cam.colorSeen('u:' + c.id);
        el.textContent = seen ? `✓ ${t('learn_color_found')} (${cam.colorPos('u:' + c.id, 'size')}%)` : t('learn_color_missing');
        el.classList.toggle('yes', seen);
      });
      box.innerHTML = '';
      return;
    }
    if (ltab === 'pose') {
      if (!cam.poseReady()) { box.innerHTML = `<p class="muted">${t('learn_pose_need')}</p>`; return; }
      const p = cam.posePred;
      box.innerHTML = `<b>${t('learn_result')}</b>` + cam.poseClasses.map((c) => {
        const v = p ? (p.scores[c.id] || 0) : 0;
        return `<div class="pbar ${p && p.top === c.id && v >= WeCam.CONF_MIN ? 'top' : ''}"><span class="nm">${esc(c.name)}</span><span class="tr"><i style="width:${v}%"></i></span><span class="pc">${v}%</span></div>`;
      }).join('');
      return;
    }
    if (ltab === 'face') {
      if (!cam.faceReady()) { box.innerHTML = `<p class="muted">${cam.on && cam.isReady('facel') && !cam.faceSeen() ? t('learn_face_none') : t('learn_face_need')}</p>`; return; }
      const p = cam.facePred;
      if (!p) { box.innerHTML = `<p class="muted">${t('learn_face_none')}</p>`; return; }
      box.innerHTML = `<b>${t('learn_result')}</b>` + cam.faceClasses.map((c) => {
        const v = p.scores[c.id] || 0;
        return `<div class="pbar ${p.top === c.id && v >= WeCam.CONF_MIN ? 'top' : ''}"><span class="nm">${esc(c.name)}</span><span class="tr"><i style="width:${v}%"></i></span><span class="pc">${v}%</span></div>`;
      }).join('');
      return;
    }
    if (ltab === 'hand') {
      if (!cam.handReady()) { box.innerHTML = `<p class="muted">${t('learn_hand_need')}</p>`; return; }
      const p = cam.handPred;
      box.innerHTML = `<b>${t('learn_result')}</b>` + cam.handClasses.map((c) => {
        const v = p ? (p.scores[c.id] || 0) : 0;
        return `<div class="pbar ${p && p.top === c.id && v >= WeCam.CONF_MIN ? 'top' : ''}"><span class="nm">${esc(c.name)}</span><span class="tr"><i style="width:${v}%"></i></span><span class="pc">${v}%</span></div>`;
      }).join('');
      return;
    }
    if (!cam.model) { box.innerHTML = `<p class="muted">${t('learn_test_hint')}</p>`; return; }
    const p = cam.pred;
    box.innerHTML = `<b>${t('learn_result')}</b>` + cam.classes.map((c) => {
      const v = p ? (p.scores[c.id] || 0) : 0;
      return `<div class="pbar ${p && p.top === c.id && v >= WeCam.CONF_MIN ? 'top' : ''}"><span class="nm">${esc(c.name)}</span><span class="tr"><i style="width:${v}%"></i></span><span class="pc">${v}%</span></div>`;
    }).join('');
  }
  setInterval(() => { if (!learnBg.hidden && (ltab === 'color' || ltab === 'pose' || ltab === 'hand' || ltab === 'face')) renderPredict(); }, 250);
  $('#addFace').onclick = () => { cam.addFaceClass(`${t('learn_face_default')} ${cam.faceClasses.length + 1}`); };
  $('#addHand').onclick = () => { cam.addHandClass(`${t('learn_hand_default')} ${cam.handClasses.length + 1}`); };
  $('#addPose').onclick = () => { cam.addPoseClass(`${t('learn_pose_default')} ${cam.poseClasses.length + 1}`); };
  $('#addCls').onclick = () => { cam.addClass(`${t('learn_cls_default')} ${cam.classes.length + 1}`); };
  $('#trainBtn').onclick = () => { if (cam.train()) { toast(`✓ ${t('learn_trained')}`); log(`🧠 ${t('learn_trained')}: ${cam.classes.map((c) => `${c.name}(${c.samples.length})`).join(', ')}`, 'sys'); } };
  $('#takeColor').onclick = async () => {
    if (!cam.on && !(await camOnForLearn())) return;
    const smp = cam.sampleCenterColor();
    if (!smp || !smp.ok) { $('#colorMsg').hidden = false; $('#colorMsg').textContent = t('learn_color_fail'); return; }
    $('#colorMsg').hidden = true;
    Blockly.dialog.prompt(t('learn_color_name'), `${t('learn_color_default')} ${cam.learnedColors.length + 1}`, (name) => {
      if (name == null) return;
      cam.addColor(name.trim() || t('learn_color_default'), smp);
      cam.enable('color', true);
      refreshLearnBlocks();
    });
  };
  $('#exportLearn').onclick = () => download(learnFileName(), JSON.stringify(cam.exportLearning()), 'application/json');
  $('#importLearn').onclick = () => $('#learnFile').click();
  learnBg.querySelectorAll('[data-io]').forEach((b) => (b.onclick = () => $(b.dataset.io === 'export' ? '#exportLearn' : '#importLearn').click()));
  $('#learnFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { cam.importLearning(JSON.parse(await f.text())); refreshLearnBlocks(); toast(t('opened')); } catch (err) { toast(t('open_fail')); }
    e.target.value = '';
  };
  // 학습 이름이 바뀌면 블록 글씨와 Python 코드도 바로 바꾼다
  function refreshLearnBlocks() {
    if (!ws) return;
    ws.getAllBlocks(false).forEach((b) => { ['CLS', 'COLOR', 'POSE', 'HAND', 'FACE'].forEach((f) => { const fld = b.getField(f); if (fld && fld instanceof Blockly.FieldDropdown) { try { fld.getOptions(false); fld.forceRerender(); } catch (e) {} } }); });
    refreshCode();
  }
  let learnSaveT;
  function scheduleSave() { clearTimeout(learnSaveT); learnSaveT = setTimeout(() => { autosave(); refreshCode(); }, 400); }
  cam.addEventListener('learning', (e) => { if (e.detail !== 'samples') renderLearn(); scheduleSave(); });
  cam.addEventListener('change', renderLearn);
  $('#btnLearn').onclick = () => { ensureDefaultClasses(); openLearn(); };
  // 🪞 거울 토글 (기억함)
  const setMirror = (on) => { cam.mirror = on; $('#camMirror').setAttribute('aria-pressed', on ? 'true' : 'false'); try { localStorage.setItem('rm-cam-mirror', on ? '1' : '0'); } catch (e) { /* 무시 */ } };
  $('#camMirror').onclick = () => setMirror(!cam.mirror);
  try { setMirror(localStorage.getItem('rm-cam-mirror') !== '0'); } catch (e) { setMirror(true); }

  /* ---------- AI 튜터 (점검·설명·미션은 AI 없이, 질문은 이 컴퓨터 안의 AI 로) ---------- */
  let lastErr = '';
  const tutor = new WeTutor.Tutor({
    ws: () => ws, get hub() { return hub; }, hubs, cam, rt,
    pySrc: () => pySrc,
    lastError: () => lastErr,
    logs: () => [...document.querySelectorAll('#logs .log')].map((d) => d.textContent)
  });
  const { Chrome, Open, QUESTION, tf, blocksToText } = WeTutor;
  const RB = window.RMTutorBench;
  const AI_STORE = 'wedomakers-tutor-ai';
  let ai = { engine: '', size: 'rec' };
  try { ai = Object.assign(ai, JSON.parse(localStorage.getItem(AI_STORE) || '{}')); } catch (e) {}
  ai.size = RB.key(ai.size); // 예전 이름 small/large → light/old
  let lastInst = {};
  const keepAI = () => { try { localStorage.setItem(AI_STORE, JSON.stringify(ai)); } catch (e) {} };
  let active = null, aiBusy = false, lineMap = [];
  const chatLog = []; // { kind, html }
  let tmode = 'check', selectedId = null;
  const mres = {}; // 미션 확인 결과 (다시 그려도 남도록)
  const tbody = $('#tutorBody');
  const bot = (html) => `<div class="tmsg"><div class="av">🤖</div><div class="bub">${html}</div></div>`;
  const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  function showTutor(mode) { showTab('tutorPane'); if (mode) setTMode(mode); else renderTutor(); }
  function setTMode(m) {
    tmode = m;
    document.querySelectorAll('[data-tmode]').forEach((b) => b.classList.toggle('on', b.dataset.tmode === m));
    $('#tutorInput').hidden = m !== 'chat';
    renderTutor();
  }
  document.querySelectorAll('[data-tmode]').forEach((b) => (b.onclick = () => setTMode(b.dataset.tmode)));
  const ICON = { err: '⛔', warn: '⚠️', tip: '💡', ok: '✅' };

  // 블록 강조 (AI 답의 [L4] 를 누르면)
  let glowT = 0;
  function glow(ids) {
    clearTimeout(glowT);
    ws.getAllBlocks(false).forEach((b) => b.getSvgRoot() && b.getSvgRoot().classList.remove('wm-glow'));
    const bs = ids.map((id) => ws.getBlockById(id)).filter(Boolean);
    bs.forEach((b) => b.getSvgRoot().classList.add('wm-glow'));
    if (bs[0]) ws.centerOnBlock(bs[0].id);
    glowT = setTimeout(() => bs.forEach((b) => b.getSvgRoot() && b.getSvgRoot().classList.remove('wm-glow')), 8000);
  }
  const linkify = (src) => WeTutor.md(src).replace(/\[L(\d+)(?:\s*[-–~]\s*L?(\d+))?\]/g, (m, x, y) => {
    const from = +x, to = +(y || x);
    const ids = lineMap.filter((l) => l.n >= from && l.n <= to).map((l) => l.id);
    return ids.length ? `<a href="#" class="tt-ln" data-ids="${ids.join(',')}">${y ? `${x}–${y}` : x}</a>` : m;
  });
  tbody.addEventListener('click', (e) => {
    const a = e.target.closest('[data-ids]'); if (!a) return;
    e.preventDefault(); glow(a.dataset.ids.split(',').filter(Boolean));
  });

  function renderStatus() {
    const st = $('#tutorSet');
    st.classList.toggle('online', !!active);
    const name = active ? (active === Chrome ? t('tt_chrome') : RB.label(ai.size, I18N.lang)) : t('tt_off');
    $('#tutorState').textContent = active ? tf('tt_ready', name.replace(/\s*\(.*\)$/, '')) : t('tt_off');
  }
  function renderTutor() {
    renderStatus();
    if (!$('#tutorPane').classList.contains('on')) return;
    if (tmode === 'check') {
      const items = tutor.check();
      tbody.innerHTML = bot(t('tutor_hello')) + items.map((it) => `<div class="chk ${it.lv}"><span class="ic">${ICON[it.lv]}</span><div>${it.html}${it.id ? ` <button class="linkbtn" data-show="${it.id}">${t('tutor_show')}</button>` : ''}${it.action === 'learn' ? ` <button class="linkbtn" data-learn>${t('tutor_open_learn')}</button>` : ''}${it.action === 'learnHand' ? ` <button class="linkbtn" data-learn-hand>${t('tutor_open_learn')}</button>` : ''}${it.action === 'learnFace' ? ` <button class="linkbtn" data-learn-face>${t('tutor_open_learn')}</button>` : ''}${it.action === 'learnPose' ? ` <button class="linkbtn" data-learn-pose>${t('tutor_open_learn')}</button>` : ''}</div></div>`).join('') +
        (lastErr ? `<div class="chk err"><span class="ic">⛔</span><div>${esc(tf('tt_lastError', lastErr))} <button class="linkbtn" data-askerr>${t('tt_error')}</button></div></div>` : '');
      tbody.querySelectorAll('[data-show]').forEach((b) => (b.onclick = () => { const bl = ws.getBlockById(b.dataset.show); if (bl) { glow([bl.id]); bl.select(); } }));
      tbody.querySelectorAll('[data-learn]').forEach((b) => (b.onclick = () => { ensureDefaultClasses(); openLearn('obj'); }));
      tbody.querySelectorAll('[data-learn-hand]').forEach((b) => (b.onclick = () => { ensureDefaultHands(); openLearn('hand'); }));
      tbody.querySelectorAll('[data-learn-face]').forEach((b) => (b.onclick = () => { ensureDefaultFaces(); openLearn('face'); }));
      tbody.querySelectorAll('[data-learn-pose]').forEach((b) => (b.onclick = () => { ensureDefaultPoses(); openLearn('pose'); }));
      tbody.querySelectorAll('[data-askerr]').forEach((b) => (b.onclick = () => { setTMode('chat'); askAI('error'); }));
    } else if (tmode === 'explain') {
      const bl = selectedId && ws.getBlockById(selectedId);
      const x = bl && tutor.explain(bl);
      tbody.innerHTML = !x ? bot(t('tutor_select_hint')) : `<div class="xcard"><div class="xh" style="background:${x.colour}">${esc(x.cat)}</div><div class="xb"><p><b>${esc(x.text)}</b></p><p>${x.desc}</p>${x.py ? `<div class="muted">${t('tutor_in_python')}</div><pre>${esc(x.py)}</pre>` : ''}</div></div>`;
    } else if (tmode === 'missions') {
      tbody.innerHTML = tutor.missions().map((m) => {
        const done = (() => { try { return m.check(); } catch (e) { return false; } })();
        return `<div class="mis ${done ? 'done' : ''}" data-mis="${m.id}"><h5>${done ? '✅' : '⬜'} ${t(m.id + '_t')}</h5><p class="goal">${t(m.id + '_g')}</p>
          <details><summary>${t('m_hint')}</summary>${t(m.id + '_h')}</details>
          <button class="btn small" data-mcheck="${m.id}">${t('m_check')}</button><span class="res">${mres[m.id] === undefined ? '' : done ? t('m_done') : t('m_not_yet')}</span></div>`;
      }).join('');
      tbody.querySelectorAll('[data-mcheck]').forEach((b) => (b.onclick = () => {
        const m = tutor.missions().find((q) => q.id === b.dataset.mcheck);
        const ok = (() => { try { return m.check(); } catch (e) { return false; } })();
        mres[m.id] = ok;
        const box = b.closest('.mis'); box.classList.toggle('done', ok);
        box.querySelector('h5').innerHTML = `${ok ? '✅' : '⬜'} ${t(m.id + '_t')}`;
        box.querySelector('.res').textContent = ok ? t('m_done') : t('m_not_yet');
        if (!ok) box.querySelector('details').open = true;
      }));
    } else renderChat();
  }

  // ---- AI 에게 묻기 화면 ----
  function renderChat() {
    tbody.innerHTML = `<div class="tt-setup" id="ttSetup"></div>
      <div class="tt-actions"><button data-q="check">${t('tt_check')}</button><button data-q="error">${t('tt_error')}</button><button data-q="hint">${t('tt_hint')}</button></div>
      <div class="tt-log" id="ttLog">${chatLog.map((m) => `<div class="tt-msg ${m.kind}">${m.html}</div>`).join('')}</div>
      <p class="tt-note">${t('tt_privacy')}</p>`;
    tbody.querySelector('.tt-actions').onclick = (e) => { const q = e.target.closest('[data-q]'); if (q) askAI(q.dataset.q); };
    $('#chatIn').placeholder = t('tt_ask');
    $('#chatSend').textContent = t('tt_send');
    renderSetup();
    tbody.scrollTop = tbody.scrollHeight;
  }
  function addMsg(kind, html) {
    chatLog.push({ kind, html });
    const log = $('#ttLog'); if (!log) return null;
    const d = document.createElement('div'); d.className = 'tt-msg ' + kind; d.innerHTML = html; log.appendChild(d);
    tbody.scrollTop = tbody.scrollHeight;
    return { el: d, rec: chatLog[chatLog.length - 1] };
  }
  async function renderSetup() {
    const box = $('#ttSetup'); if (!box) return;
    const lang = I18N.lang;
    const chrome = await Chrome.state(lang);
    const gpu = await Open.gpu();
    const inst = {};
    if (gpu) for (const k of ['light', 'rec', 'pro', 'old']) inst[k] = await Open.installed(k);
    lastInst = inst;
    const sizes = gpu ? RB.rows(inst).map((k) => [k, inst[k]]) : [];
    if (!$('#ttSetup')) return;
    box.innerHTML = `${active ? '' : `<p class="tt-none">${t('tt_none')}</p>`}
      <details class="tt-eng" ${active ? '' : 'open'}><summary>${t('tt_setup')}</summary>
        <div class="tt-opt"><b>${t('tt_webllm')}</b><small>${t('tt_webllm_d')}</small>
          ${gpu ? sizes.map(([k, ok]) => `<div class="tt-row"><span>${esc(RB.label(k, I18N.lang))}${RB.desc(k, I18N.lang) ? `<small>${esc(RB.desc(k, I18N.lang))}</small>` : ''}</span>
            ${ok ? `<em>${t('tt_installed')}</em><button data-use="webllm:${k}">${t('tt_use')}</button><button data-rm="${k}" title="${t('tt_remove')}">🗑</button>`
              : `<button class="primary" data-use="webllm:${k}">${t('tt_install')}</button>`}</div>`).join('') : `<small class="tt-bad">${t('tt_nogpu')}</small>`}
        </div>
        <div class="tt-opt"><b>${t('tt_chrome')}</b><small>${t('tt_chrome_d')}</small>
          ${chrome.ok ? `<div class="tt-row"><span>Gemini Nano</span>${chrome.installed ? `<em>${t('tt_installed')}</em>` : ''}
            <button class="${chrome.installed ? '' : 'primary'}" data-use="chrome">${t(chrome.installed ? 'tt_use' : 'tt_install')}</button></div>` : `<small class="tt-bad">${t(chrome.why)}</small>`}
        </div>
        <div class="tt-prog" hidden><i></i><span></span></div>
        <small class="tt-net">${t('tt_needNet')}</small>
        ${gpu || chrome.ok ? `<button class="tt-bench" data-bench="1">${esc(RB.text('bench', I18N.lang))}</button>` : ''}
      </details>`;
    box.onclick = async (e) => {
      if (e.target.closest('[data-bench]')) return openBench();
      const use = e.target.closest('[data-use]') && e.target.closest('[data-use]').dataset.use;
      const rm = e.target.closest('[data-rm]') && e.target.closest('[data-rm]').dataset.rm;
      if (rm) { await Open.remove(rm); if (active === Open && ai.size === rm) active = null; renderStatus(); return renderSetup(); }
      if (!use || aiBusy) return;
      const prog = box.querySelector('.tt-prog');
      const bar = (pc, txt) => { prog.hidden = false; prog.querySelector('i').style.width = pc + '%'; prog.querySelector('span').textContent = tf('tt_installing', pc) + (txt ? ' · ' + String(txt).slice(0, 60) : ''); };
      aiBusy = true;
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // 큰 모델 파일을 지우지 않도록
      try {
        if (use === 'chrome') { await Chrome.load(I18N.lang, bar); active = Chrome; ai.engine = 'chrome'; }
        else { ai.size = use.split(':')[1]; await Open.load(ai.size, I18N.lang, bar); active = Open; ai.engine = 'webllm'; }
        keepAI();
        toast(tf('tt_ready', use === 'chrome' ? t('tt_chrome') : RB.label(ai.size, I18N.lang)));
      } catch (err) { addMsg('err', esc(tf('tt_failed', err.message || err))); }
      finally { aiBusy = false; renderStatus(); renderSetup(); }
    };
  }
  // 🧪 모델 비교 시험 (선생님용 — Robomakers_APP 와 같은 화면)
  async function openBench() {
    const lang = I18N.lang;
    const g = await Open.gpu();
    const chrome = await Chrome.state(lang);
    RB.open({
      lang, cases: WeTutor.BENCH_CASES.map((c) => Object.assign({}, c, { title: c.titles[['ko', 'en', 'ja', 'zh', 'es'].indexOf(lang)] || c.title })), systemPrompt: WeTutor.systemPrompt,
      lib: () => Open.lib(), f16: !!(g && g.f16), installed: lastInst,
      chrome: chrome.ok && chrome.installed ? {
        ok: true, label: t('tt_chrome'),
        ask: async function* (system, user) {
          const s = await LanguageModel.create({ ...Chrome.opts(lang), initialPrompts: [{ role: 'system', content: system }] });
          let prev = '';
          for await (const chunk of s.promptStreaming(user)) {
            const piece = chunk.startsWith(prev) && prev ? chunk.slice(prev.length) : chunk;
            prev = chunk.startsWith(prev) ? chunk : prev + chunk;
            yield piece;
          }
          if (s.destroy) s.destroy();
        }
      } : null,
      before: () => { if (active === Open) active = null; Open.unload(); renderStatus(); },
      after: () => restoreAI(),
      onUse: (k) => { ai.size = k; ai.engine = 'webllm'; keepAI(); restoreAI(); },
      toast
    });
  }
  // 예전에 쓰던 엔진을 다시 불러오기 (설치돼 있을 때만 → 인터넷 없이)
  async function restoreAI() {
    try {
      if (ai.engine === 'webllm' && (await Open.installed(ai.size))) { $('#tutorState').textContent = t('tt_loading'); await Open.load(ai.size, I18N.lang, () => {}); active = Open; }
      else if (ai.engine === 'chrome' && (await Chrome.state(I18N.lang)).installed) { await Chrome.load(I18N.lang, () => {}); active = Chrome; }
    } catch (e) { active = null; }
    renderStatus();
    if (tmode === 'chat') renderSetup();
  }
  async function askAI(kind, free) {
    if (aiBusy) return;
    if (tmode !== 'chat') setTMode('chat');
    const rulesItems = tutor.check().filter((r) => r.lv !== 'ok');
    lineMap = blocksToText(ws).lines;
    addMsg('me', esc(kind ? t('tt_' + kind) : free));
    if (kind === 'check' || kind === 'error') {
      if (kind === 'error' && !lastErr) { addMsg('rule', esc(t('tt_noError'))); return; }
      const shown = kind === 'error' ? [{ lv: 'err', html: esc(tf('tt_lastError', lastErr)) }] : rulesItems;
      addMsg('rule', `<b>${t('tt_rules')}</b><br>` + (shown.length ? shown.map((r) => `<a href="#" class="tt-rule lv-${r.lv}" data-ids="${r.id || ''}">${ICON[r.lv]} ${plain(r.html)}</a>`).join('<br>') : esc(t('tt_noIssue'))));
    }
    if (!active) { if (!kind || kind === 'hint') addMsg('sys', esc(t('tt_none'))); return; }
    aiBusy = true;
    const out = addMsg('ai', `<span class="tt-dots">${t('tt_thinking')}</span>`);
    let txt = '';
    try {
      const user = `${kind ? QUESTION[kind] : 'Question: ' + free}\n\n${tutor.context(rulesItems.map((r) => plain(r.html)))}`;
      for await (const piece of active.ask(user, I18N.lang)) {
        txt += piece;
        const clean = txt.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim(); // Qwen 의 생각 표시는 숨김
        out.rec.html = linkify(clean) || `<span class="tt-dots">${t('tt_thinking')}</span>`;
        if (out.el.isConnected) out.el.innerHTML = out.rec.html;
        tbody.scrollTop = tbody.scrollHeight;
      }
    } catch (err) {
      out.rec.html = esc(tf('tt_failed', err.message || err)); out.rec.kind = 'err';
      if (out.el.isConnected) { out.el.innerHTML = out.rec.html; out.el.classList.add('err'); }
    } finally { aiBusy = false; }
  }
  $('#chatSend').onclick = () => { const v = $('#chatIn').value.trim(); if (!v) return; $('#chatIn').value = ''; askAI(null, v); };
  $('#chatIn').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#chatSend').click(); } });
  $('#btnTutor').onclick = () => showTutor();
  $('#tutorSet').onclick = () => showTutor('chat');
  // 블록을 누르면 설명이 따라오고, 코드가 바뀌면 점검·미션을 새로 고친다
  let tutorT;
  function tutorWatch(e) {
    if (e.type === Blockly.Events.SELECTED) { selectedId = e.newElementId || selectedId; if (tmode === 'explain') renderTutor(); return; }
    if (e.isUiEvent) return;
    clearTimeout(tutorT); tutorT = setTimeout(() => { if (tmode === 'check' || tmode === 'missions') renderTutor(); }, 500);
  }
  hubs[0].addEventListener('change', () => { if (tmode === 'check') { clearTimeout(tutorT); tutorT = setTimeout(renderTutor, 500); } });
  if (ai.engine) setTimeout(restoreAI, 800);

  /* ---------- 변수 모니터 (블록 화면 위에 떠 있는 창) ---------- */
  const vm = $('#varMon');
  function fmt(v) {
    if (v === undefined || v === null) return '–';
    if (typeof v === 'number') return String(Math.round(v * 1000) / 1000);
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (Array.isArray(v)) { const s = v.map(fmt).join(', '); return `[${v.length}] ${s.length > 40 ? s.slice(0, 39) + '…' : s}`; }
    return String(v);
  }
  function renderVars() {
    if (!ws) return;
    const names = ws.getAllVariables().map((v) => v.name);
    vm.hidden = names.length === 0;
    if (!names.length) return;
    let vals = {};
    try { vals = rt.vars ? rt.vars() : {}; } catch (e) { vals = {}; }
    const html = names.map((nm) => `<div class="vm-row"><span class="vm-name">${esc(nm)}</span><span class="vm-val${Array.isArray(vals[nm]) ? ' long' : ''}">${esc(fmt(vals[nm]))}</span></div>`).join('');
    const list = $('#vmList');
    if (list.innerHTML !== html) list.innerHTML = html;
  }
  setInterval(() => { if (rt.running) renderVars(); }, 100);
  $('#vmFold').onclick = () => {
    vm.classList.toggle('folded');
    $('#vmFold').textContent = vm.classList.contains('folded') ? '+' : '−';
    try { localStorage.setItem('wedomakers-vm-folded', vm.classList.contains('folded') ? '1' : ''); } catch (e) {}
  };
  try { if (localStorage.getItem('wedomakers-vm-folded')) { vm.classList.add('folded'); $('#vmFold').textContent = '+'; } } catch (e) {}

  /* ---------- PC 키보드 → 신호 ---------- */
  function keyName(e) {
    const c = e.code || '';
    if (c === 'Space') return 'space';
    if (c === 'Enter' || c === 'NumpadEnter') return 'enter';
    if (c.startsWith('Arrow')) return c.slice(5).toLowerCase();
    if (/^Key[A-Z]$/.test(c)) return c.slice(3).toLowerCase();
    if (/^(Digit|Numpad)[0-9]$/.test(c)) return c.slice(-1);
    return null;
  }
  const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) && el.type !== 'range';
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || modalBg.classList.contains('on') || typing(e.target) || document.querySelector('.blocklyWidgetDiv .blocklyHtmlInput')) return;
    const k = keyName(e); if (!k) return;
    rt.keyDown(k);
    if (rt.running) { e.preventDefault(); e.stopPropagation(); } // 실행 중에는 스크롤·블록 삭제 등 기본 동작 막기
  }, true);
  window.addEventListener('keyup', (e) => {
    const k = keyName(e); if (!k) return;
    rt.keyUp(k);
    if (rt.running && !typing(e.target)) e.preventDefault();
  }, true);
  window.addEventListener('blur', () => rt.clearKeys());
  function renderKeys() {
    const label = (k) => (Object.fromEntries(window.WEDO_KEYS)[k] || k);
    const down = [...rt.keys].map(label);
    $('#keyTxt').textContent = down.length ? down.join(' + ') : (rt.lastKey ? `${t('last')}: ${label(rt.lastKey)}` : t('none'));
    $('#keyVis').classList.toggle('on', down.length > 0);
  }
  rt.addEventListener('keys', renderKeys);

  // 단축키: Ctrl+Enter 실행, Esc 정지
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); $('#btnRun').click(); }
    else if (e.key === 'Escape' && rt.running && !modalBg.classList.contains('on')) rt.stop('user');
  });

  /* ---------- 창 크기 조절: 좌우(블록 | 오른쪽 패널) + 위아래(Python | 허브·콘솔) ---------- */
  function makeSplitter(el, onMove, storeKey, cssVar) {
    let drag = false;
    try { const v = localStorage.getItem(storeKey); if (v) document.documentElement.style.setProperty(cssVar, v); } catch (e) {}
    el.addEventListener('pointerdown', (e) => { drag = true; el.classList.add('drag'); document.body.classList.add('resizing'); el.setPointerCapture(e.pointerId); e.preventDefault(); });
    el.addEventListener('pointermove', (e) => { if (drag) { onMove(e); if (ws) Blockly.svgResize(ws); } });
    const end = () => {
      if (!drag) return;
      drag = false; el.classList.remove('drag'); document.body.classList.remove('resizing');
      try { localStorage.setItem(storeKey, getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim()); } catch (e) {}
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', () => { document.documentElement.style.removeProperty(cssVar); try { localStorage.removeItem(storeKey); } catch (e) {} if (ws) Blockly.svgResize(ws); });
  }
  makeSplitter($('#splitter'), (e) => {
    const w = Math.max(300, Math.min(window.innerWidth * 0.7, window.innerWidth - e.clientX));
    document.documentElement.style.setProperty('--side-w', w + 'px');
  }, 'wedo2-side-w', '--side-w');
  makeSplitter($('#vsplit'), (e) => {
    const box = $('aside').getBoundingClientRect();
    const h = Math.max(90, Math.min(box.height - 120, e.clientY - box.top));
    document.documentElement.style.setProperty('--py-h', Math.round(h / box.height * 1000) / 10 + '%');
  }, 'wedomakers-py-h', '--py-h');
  window.addEventListener('resize', () => ws && Blockly.svgResize(ws));

  /* ---------- 언어 ---------- */
  const langSel = $('#langSel');
  langSel.innerHTML = I18N.LANGS.map(([code, name]) => `<option value="${code}">${name}</option>`).join('');
  function applyStaticText() {
    document.documentElement.lang = I18N.lang === 'zh' ? 'zh-Hans' : I18N.lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); });
    document.title = `${t('app_name')} — ${t('app_sub')}`;
    langSel.value = I18N.lang;
  }
  function setLanguage(lang, first) {
    const state = ws ? Blockly.serialization.workspaces.save(ws) : null;
    I18N.set(lang);
    applyBlocklyMessages(lang);
    window.WEDO_GEN.defineBlocks();
    applyStaticText();
    if (!first) {
      // 프로젝트 이름이 기본 이름(예제·새 프로젝트)이면 새 언어로 바꿔 준다
      const nm = $('#projName').value;
      ['proj_example', 'proj_new', 'proj_default'].forEach((k) => { if (I18N.all(k).includes(nm)) $('#projName').value = t(k); });
      createWorkspace(state);
      refreshCode(); renderHub(); renderKeys(); renderVars(); renderCam(); renderCamRead(); renderLearn(); if (ltab === 'guide') setLTab('guide'); renderTutor(); autosave();
    }
  }
  langSel.onchange = () => { rt.stop('user'); setLanguage(langSel.value); };

  /* ---------- 시작 ---------- */
  setLanguage(I18N.lang, true);

  /* ===== 앱 설치 (PWA) ===== */
  (function setupInstall() {
    const btn = $('#btnInstall');
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn('service worker:', e)));
    }
    if (standalone) return; // 이미 앱으로 열림
    let deferred = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
    window.addEventListener('appinstalled', () => { deferred = null; btn.hidden = true; toast(t('install_done'), 5000); });
    // iPhone·iPad Safari 는 설치 창을 띄울 수 없어 방법을 알려 준다
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios) btn.hidden = false;
    btn.onclick = async () => {
      if (deferred) {
        deferred.prompt();
        const { outcome } = await deferred.userChoice;
        if (outcome === 'accepted') btn.hidden = true;
        deferred = null;
      } else if (ios) toast(t('install_ios'), 7000);
    };
  })();
  (function initLoad() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { saved = null; }
    if (saved && saved.workspace) loadProject(saved);
    else loadProject(example(), t('proj_example'));
  })();
  renderHub(); renderKeys(); renderVars(); renderCam(); renderCamRead(); renderTutor();

  window.__wedo = { get ws() { return ws; }, get hub() { return hub; }, hubs, addHub, selectHub, cam, rt, genJS, genPython, setLanguage, tutor, currentProject, get ms() { return multiselect; } };
  log(t('ready'), 'sys');
})();
