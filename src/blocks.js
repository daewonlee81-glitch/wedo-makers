/* ===== WeDo 2.0 워드블럭 정의 + JavaScript/Python 생성기 ===== */
(function () {
  const JS = javascript.javascriptGenerator, JO = javascript.Order;
  const PY = python.pythonGenerator, PO = python.Order;

  // 글씨가 잘 보이도록: 흰 글씨 블록은 대비 4.5:1 이상, 밝은 블록(이벤트·제어)은 진한 글씨
  const C = {
    event: '#f2b705', motor: '#1f6fd1', light: '#7a4cc8', sound: '#b03aa8',
    sensor: '#0b7fa3', control: '#f08c00', op: '#2b8a3e', variable: '#c8510d', list: '#b3361b', out: '#56657a', cam: '#0f766e', learn: '#6d28d9'
  };
  window.WEDO_COLORS = C;

  const COLOR_KEYS = ['RED', 'ORANGE', 'YELLOW', 'GREEN', 'CYAN', 'BLUE', 'PURPLE', 'PINK', 'WHITE'];
  const NOTE_FREQS = ['262', '294', '330', '349', '392', '440', '494', '523'];
  const KEY_IDS = ['space', 'up', 'down', 'left', 'right', 'enter', 'any']
    .concat('abcdefghijklmnopqrstuvwxyz'.split('')).concat('0123456789'.split(''));
  const keyLabel = (k) => (k.length === 1 ? k.toUpperCase() : t('k_' + k));
  const HATS = ['wedo_when_start', 'wedo_when_button', 'wedo_when_distance', 'wedo_when_tilt', 'wedo_when_key', 'wedo_when_cond', 'wedo_when_msg'];
  // AI 카메라
  const BODY_PARTS = ['NOSE', 'LEFT_WRIST', 'RIGHT_WRIST', 'LEFT_ELBOW', 'RIGHT_ELBOW', 'LEFT_SHOULDER', 'RIGHT_SHOULDER', 'LEFT_HIP', 'RIGHT_HIP', 'LEFT_KNEE', 'RIGHT_KNEE', 'LEFT_ANKLE', 'RIGHT_ANKLE'];
  const GESTURES = ['Closed_Fist', 'Open_Palm', 'Pointing_Up', 'Thumb_Up', 'Thumb_Down', 'Victory', 'ILoveYou'];
  const OBJECTS = ['person', 'cup', 'bottle', 'sports ball', 'cell phone', 'book', 'scissors', 'teddy bear', 'banana', 'apple', 'cat', 'dog', 'chair', 'laptop', 'car', 'any'];
  const CAM_COLORS = ['red', 'green', 'blue', 'yellow'];
  // 블록 종류 → 필요한 카메라 기능
  const CAM_MODE = {
    wedo_cam_person: 'pose', wedo_cam_arm_up: 'pose', wedo_cam_body_pos: 'pose', wedo_cam_elbow: 'pose', wedo_cam_tilt: 'pose',
    wedo_cam_hand_seen: 'hand', wedo_cam_gesture: 'hand', wedo_cam_fingers: 'hand', wedo_cam_hand_pos: 'hand',
    wedo_cam_object_seen: 'object', wedo_cam_object_pos: 'object', wedo_cam_object_count: 'object',
    wedo_cam_color_seen: 'color', wedo_cam_color_pos: 'color',
    wedo_cam_learned_is: 'learn', wedo_cam_learned_name: 'learn', wedo_cam_learned_conf: 'learn',
    wedo_cam_pose_is: 'posel', wedo_cam_pose_name: 'posel', wedo_cam_pose_conf: 'posel',
    wedo_cam_handl_is: 'handl', wedo_cam_handl_name: 'handl', wedo_cam_handl_conf: 'handl',
    wedo_cam_face_seen: 'facel', wedo_cam_face_is: 'facel', wedo_cam_face_name: 'facel', wedo_cam_face_conf: 'facel'
  };
  window.WEDO_CAM = { CAM_MODE, OBJECTS, GESTURES };
  window.WEDO_HATS = HATS;

  // 학생이 학습시킨 클래스·색이 목록에 바로 나타나는 드롭다운
  window.WEDO_LEARN = window.WEDO_LEARN || { classes: () => [], colors: () => [], poses: () => [], hands: () => [], faces: () => [], faceName: (id) => id, className: (id) => id, colorName: (id) => id, poseName: (id) => id, handName: (id) => id };
  class FieldDyn extends Blockly.FieldDropdown {
    static fromJson(o) { return new FieldDyn(DYN[o.source]); }
    doClassValidation_(v) { return v; } // 학습 데이터가 나중에 불러와져도 값을 지키도록
  }
  const DYN = {
    classes: function () {
      const list = window.WEDO_LEARN.classes().map((c) => [c.name, c.id]);
      const cur = this && this.getValue && this.getValue();
      if (cur && !list.some((x) => x[1] === cur)) list.push([window.WEDO_LEARN.className(cur) || '?', cur]);
      return list.length ? list : [[t('learn_none'), '']];
    },
    poses: function () {
      const list = window.WEDO_LEARN.poses().map((c) => [c.name, c.id]);
      const cur = this && this.getValue && this.getValue();
      if (cur && !list.some((x) => x[1] === cur)) list.push([window.WEDO_LEARN.poseName(cur) || '?', cur]);
      return list.length ? list : [[t('learn_none'), '']];
    },
    hands: function () {
      const list = window.WEDO_LEARN.hands().map((c) => [c.name, c.id]);
      const cur = this && this.getValue && this.getValue();
      if (cur && !list.some((x) => x[1] === cur)) list.push([window.WEDO_LEARN.handName(cur) || '?', cur]);
      return list.length ? list : [[t('learn_none'), '']];
    },
    faces: function () {
      const list = window.WEDO_LEARN.faces().map((c) => [c.name, c.id]);
      const cur = this && this.getValue && this.getValue();
      if (cur && !list.some((x) => x[1] === cur)) list.push([window.WEDO_LEARN.faceName(cur) || '?', cur]);
      return list.length ? list : [[t('learn_none'), '']];
    },
    colors: function () {
      const list = CAM_COLORS.map((c) => [t('cc_' + c), c]).concat(window.WEDO_LEARN.colors().map((c) => ['★ ' + c.name, 'u:' + c.id]));
      const cur = this && this.getValue && this.getValue();
      if (cur && !list.some((x) => x[1] === cur)) list.push(['★ ' + (window.WEDO_LEARN.colorName(cur) || '?'), cur]);
      return list;
    }
  };
  if (!Blockly.registry.hasItem(Blockly.registry.Type.FIELD, 'field_dyn')) Blockly.fieldRegistry.register('field_dyn', FieldDyn);

  /* ---- 여러 허브: 허브를 쓰는 블록 앞에 [허브 n ▼] 칸 (허브가 1대뿐이면 숨김) ---- */
  const HUB_BLOCKS = ['wedo_motor_on_for', 'wedo_motor_on', 'wedo_motor_off', 'wedo_motor_power', 'wedo_motor_dir', 'wedo_motor_reverse',
    'wedo_light_color', 'wedo_light_rgb', 'wedo_light_off', 'wedo_sound_note', 'wedo_sound_tone', 'wedo_sound_stop',
    'wedo_distance', 'wedo_distance_cmp', 'wedo_tilt_is', 'wedo_tilt_angle', 'wedo_button',
    'wedo_when_button', 'wedo_when_distance', 'wedo_when_tilt'];
  window.WEDO_HUB_BLOCKS = HUB_BLOCKS;
  window.WEDO_HUBS = window.WEDO_HUBS || { count: () => 1 };
  const hubLabel = (n) => `${t('hub_word')} ${n}`;
  function hubOptions() {
    const cur = this && this.getValue && Number(this.getValue());
    const n = Math.max(window.WEDO_HUBS.count(), cur || 1);
    return Array.from({ length: n }, (_, i) => [hubLabel(i + 1), String(i + 1)]);
  }
  window.WEDO_HUB_FIELD_SYNC = function (block) {
    const f = block.getField && block.getField('HUB');
    if (!f) return;
    const show = window.WEDO_HUBS.count() > 1 || f.getValue() !== '1';
    if (f.isVisible() !== show) { f.setVisible(show); if (block.rendered) block.queueRender ? block.queueRender() : block.render(); }
  };
  function addHubField(type) {
    const def = Blockly.Blocks[type];
    if (!def || def.__hub) return;
    const init = def.init;
    def.init = function () {
      init.call(this);
      const f = new Blockly.FieldDropdown(hubOptions);
      this.inputList[0].insertFieldAt(0, f, 'HUB');
      f.setValue('1');
      f.setVisible(window.WEDO_HUBS.count() > 1);
    };
    def.__hub = true;
  }
  // 허브 번호 → 코드 앞부분 (허브 1은 지금과 똑같은 코드)
  const hubOf = (b) => { const f = b.getField && b.getField('HUB'); return f ? Math.max(1, Number(f.getValue()) || 1) : 1; };
  const JH = (b) => (hubOf(b) === 1 ? 'W.' : `W.h(${hubOf(b)}).`);
  const PH = (b) => (hubOf(b) === 1 ? '' : `hub${hubOf(b)}.`);
  window.WEDO_HUB_OF = hubOf;

  // 언어가 바뀔 때마다 다시 정의 (블록 문장·선택지만 바뀌고, 저장 값은 그대로)
  function defineBlocks() {
    const PORTS = [[t('o_port1'), '1'], [t('o_port2'), '2']];
    const MPORTS = PORTS.concat([[t('o_allports'), '0']]);
    const COLORS = COLOR_KEYS.map((k) => [t('c_' + k), k]);
    const NOTES = NOTE_FREQS.map((f) => [t('n_' + f), f]);
    const TILTS = ['UP', 'DOWN', 'LEFT', 'RIGHT'].map((d) => [t('d_' + d), d]);
    const TILTS_ANY = TILTS.concat([[t('d_ANY'), 'ANY']]);
    const KEYS = KEY_IDS.map((k) => [keyLabel(k), k]);
    const OPS = [['<', 'LT'], ['>', 'GT']];
    const NUM = (name) => ({ type: 'input_value', name, check: 'Number' });
    const DD = (name, options) => ({ type: 'field_dropdown', name, options });
    const st = (o) => Object.assign({ previousStatement: null, nextStatement: null }, o);
    window.WEDO_KEYS = KEYS;
    const PARTS = BODY_PARTS.map((k) => [t('bp_' + k), k]);
    const SIDES = [[t('side_LEFT'), 'LEFT'], [t('side_RIGHT'), 'RIGHT']];
    const XY = [['x', 'x'], ['y', 'y']];
    const GEST = GESTURES.map((g) => [t('g_' + g), g]);
    const OBJS = OBJECTS.map((o) => [t('obj_' + o.replace(' ', '_')), o]);
    const CCOL = CAM_COLORS.map((c) => [t('cc_' + c), c]);
    window.CAM_LABEL = (name) => { const k = 'obj_' + String(name).replace(' ', '_'); const v = t(k); return v === k ? name : v; };

    Blockly.common.defineBlocksWithJsonArray([
      { type: 'wedo_when_start', message0: t('b_when_start'), nextStatement: null, colour: C.event },
      { type: 'wedo_when_button', message0: t('b_when_button'), nextStatement: null, colour: C.event },
      { type: 'wedo_when_key', message0: t('b_when_key'), args0: [DD('KEY', KEYS)], nextStatement: null, colour: C.event },
      { type: 'wedo_when_distance', message0: t('b_when_distance'), args0: [DD('OP', OPS), { type: 'field_number', name: 'VAL', value: 30, min: 0, max: 100 }], nextStatement: null, colour: C.event },
      { type: 'wedo_when_tilt', message0: t('b_when_tilt'), args0: [DD('DIR', TILTS_ANY)], nextStatement: null, colour: C.event },
      { type: 'wedo_when_msg', message0: t('b_when_msg'), args0: [{ type: 'field_input', name: 'MSG', text: t('msg_default') }], nextStatement: null, colour: C.event, tooltip: t('tt_msg') },
      st({ type: 'wedo_send_msg', message0: t('b_send_msg'), args0: [{ type: 'field_input', name: 'MSG', text: t('msg_default') }], colour: C.event, tooltip: t('tt_msg') }),
      st({ type: 'wedo_send_msg_wait', message0: t('b_send_msg_wait'), args0: [{ type: 'field_input', name: 'MSG', text: t('msg_default') }], colour: C.event, tooltip: t('tt_msg_wait') }),
      st({ type: 'wedo_motor_on_for', message0: t('b_motor_on_for'), args0: [DD('PORT', MPORTS), NUM('SECS')], colour: C.motor }),
      st({ type: 'wedo_motor_on', message0: t('b_motor_on'), args0: [DD('PORT', MPORTS)], colour: C.motor }),
      st({ type: 'wedo_motor_off', message0: t('b_motor_off'), args0: [DD('PORT', MPORTS)], colour: C.motor }),
      st({ type: 'wedo_motor_power', message0: t('b_motor_power'), args0: [DD('PORT', MPORTS), NUM('POWER')], colour: C.motor }),
      st({ type: 'wedo_motor_dir', message0: t('b_motor_dir'), args0: [DD('PORT', MPORTS), DD('DIR', [[t('o_cw'), '1'], [t('o_ccw'), '-1']])], colour: C.motor }),
      st({ type: 'wedo_motor_reverse', message0: t('b_motor_reverse'), args0: [DD('PORT', MPORTS)], colour: C.motor }),
      st({ type: 'wedo_light_color', message0: t('b_light_color'), args0: [DD('COLOR', COLORS)], colour: C.light }),
      st({ type: 'wedo_light_rgb', message0: t('b_light_rgb'), args0: [NUM('R'), NUM('G'), NUM('B')], inputsInline: true, colour: C.light }),
      st({ type: 'wedo_light_off', message0: t('b_light_off'), colour: C.light }),
      st({ type: 'wedo_sound_note', message0: t('b_sound_note'), args0: [DD('NOTE', NOTES), NUM('SECS')], colour: C.sound }),
      st({ type: 'wedo_sound_tone', message0: t('b_sound_tone'), args0: [NUM('FREQ'), NUM('SECS')], inputsInline: true, colour: C.sound }),
      st({ type: 'wedo_sound_stop', message0: t('b_sound_stop'), colour: C.sound }),
      { type: 'wedo_distance', message0: t('b_distance'), output: 'Number', colour: C.sensor },
      { type: 'wedo_distance_cmp', message0: t('b_distance_cmp'), args0: [DD('OP', OPS), NUM('VAL')], inputsInline: true, output: 'Boolean', colour: C.sensor },
      { type: 'wedo_tilt_is', message0: t('b_tilt_is'), args0: [DD('DIR', TILTS_ANY)], output: 'Boolean', colour: C.sensor },
      { type: 'wedo_tilt_angle', message0: t('b_tilt_angle'), args0: [DD('DIR', TILTS)], output: 'Number', colour: C.sensor },
      { type: 'wedo_button', message0: t('b_button'), output: 'Boolean', colour: C.sensor },
      { type: 'wedo_key_pressed', message0: t('b_key_pressed'), args0: [DD('KEY', KEYS)], output: 'Boolean', colour: C.sensor },
      { type: 'wedo_timer', message0: t('b_timer'), output: 'Number', colour: C.sensor },
      st({ type: 'wedo_reset_timer', message0: t('b_reset_timer'), colour: C.sensor }),
      st({ type: 'wedo_wait', message0: t('b_wait'), args0: [NUM('SECS')], colour: C.control }),
      st({ type: 'wedo_wait_until', message0: t('b_wait_until'), args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }], colour: C.control }),
      { type: 'wedo_forever', message0: t('b_forever'), args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], previousStatement: null, colour: C.control },
      { type: 'wedo_stop', message0: t('b_stop'), previousStatement: null, colour: C.control },
      st({ type: 'wedo_print', message0: t('b_print'), args0: [{ type: 'input_value', name: 'TEXT' }], colour: C.out }),
      // 조건 이벤트 (카메라 등 아무 조건)
      { type: 'wedo_when_cond', message0: t('b_when_cond'), args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }], nextStatement: null, colour: C.event, tooltip: t('tt_when_cond') },
      // AI 카메라 — 스켈레톤
      { type: 'wedo_cam_person', message0: t('b_cam_person'), output: 'Boolean', colour: C.cam },
      { type: 'wedo_cam_arm_up', message0: t('b_cam_arm_up'), args0: [DD('SIDE', SIDES.concat([[t('side_BOTH'), 'BOTH']]))], output: 'Boolean', colour: C.cam },
      { type: 'wedo_cam_body_pos', message0: t('b_cam_body_pos'), args0: [DD('PART', PARTS), DD('AXIS', XY)], output: 'Number', colour: C.cam, tooltip: t('tt_xy') },
      { type: 'wedo_cam_elbow', message0: t('b_cam_elbow'), args0: [DD('SIDE', SIDES)], output: 'Number', colour: C.cam, tooltip: t('tt_elbow') },
      { type: 'wedo_cam_tilt', message0: t('b_cam_tilt'), output: 'Number', colour: C.cam, tooltip: t('tt_tilt') },
      // 손
      { type: 'wedo_cam_hand_seen', message0: t('b_cam_hand_seen'), output: 'Boolean', colour: C.cam },
      { type: 'wedo_cam_gesture', message0: t('b_cam_gesture'), args0: [DD('G', GEST)], output: 'Boolean', colour: C.cam },
      { type: 'wedo_cam_fingers', message0: t('b_cam_fingers'), output: 'Number', colour: C.cam, tooltip: '0 ~ 5' },
      { type: 'wedo_cam_hand_pos', message0: t('b_cam_hand_pos'), args0: [DD('AXIS', XY)], output: 'Number', colour: C.cam, tooltip: t('tt_xy') },
      // 사물
      { type: 'wedo_cam_object_seen', message0: t('b_cam_object_seen'), args0: [DD('OBJ', OBJS)], output: 'Boolean', colour: C.cam },
      { type: 'wedo_cam_object_pos', message0: t('b_cam_object_pos'), args0: [DD('OBJ', OBJS), DD('AXIS', XY)], output: 'Number', colour: C.cam, tooltip: t('tt_xy') },
      { type: 'wedo_cam_object_count', message0: t('b_cam_object_count'), args0: [DD('OBJ', OBJS)], output: 'Number', colour: C.cam },
      // 색깔
      { type: 'wedo_cam_color_seen', message0: t('b_cam_color_seen'), args0: [{ type: 'field_dyn', name: 'COLOR', source: 'colors' }], output: 'Boolean', colour: C.cam, tooltip: t('tt_learned_color') },
      { type: 'wedo_cam_color_pos', message0: t('b_cam_color_pos'), args0: [{ type: 'field_dyn', name: 'COLOR', source: 'colors' }, DD('AXIS', XY.concat([[t('o_size'), 'size']]))], output: 'Number', colour: C.cam, tooltip: t('tt_xy') },
      // 학습한 사물
      { type: 'wedo_cam_learned_is', message0: t('b_cam_learned_is'), args0: [{ type: 'field_dyn', name: 'CLS', source: 'classes' }], output: 'Boolean', colour: C.learn, tooltip: t('tt_learned') },
      { type: 'wedo_cam_learned_name', message0: t('b_cam_learned_name'), output: 'String', colour: C.learn, tooltip: t('tt_learned') },
      { type: 'wedo_cam_learned_conf', message0: t('b_cam_learned_conf'), args0: [{ type: 'field_dyn', name: 'CLS', source: 'classes' }], output: 'Number', colour: C.learn, tooltip: t('tt_conf') },
      // 학습한 자세
      { type: 'wedo_cam_pose_is', message0: t('b_cam_pose_is'), args0: [{ type: 'field_dyn', name: 'POSE', source: 'poses' }], output: 'Boolean', colour: C.learn, tooltip: t('tt_pose') },
      { type: 'wedo_cam_pose_name', message0: t('b_cam_pose_name'), output: 'String', colour: C.learn, tooltip: t('tt_pose') },
      { type: 'wedo_cam_pose_conf', message0: t('b_cam_pose_conf'), args0: [{ type: 'field_dyn', name: 'POSE', source: 'poses' }], output: 'Number', colour: C.learn, tooltip: t('tt_conf') },
      // 학습한 손 모양
      { type: 'wedo_cam_handl_is', message0: t('b_cam_handl_is'), args0: [{ type: 'field_dyn', name: 'HAND', source: 'hands' }], output: 'Boolean', colour: C.learn, tooltip: t('tt_handl') },
      { type: 'wedo_cam_handl_name', message0: t('b_cam_handl_name'), output: 'String', colour: C.learn, tooltip: t('tt_handl') },
      { type: 'wedo_cam_handl_conf', message0: t('b_cam_handl_conf'), args0: [{ type: 'field_dyn', name: 'HAND', source: 'hands' }], output: 'Number', colour: C.learn, tooltip: t('tt_conf') },
      { type: 'wedo_cam_face_seen', message0: t('b_cam_face_seen'), output: 'Boolean', colour: C.learn, tooltip: t('tt_face') },
      { type: 'wedo_cam_face_is', message0: t('b_cam_face_is'), args0: [{ type: 'field_dyn', name: 'FACE', source: 'faces' }], output: 'Boolean', colour: C.learn, tooltip: t('tt_face') },
      { type: 'wedo_cam_face_name', message0: t('b_cam_face_name'), output: 'String', colour: C.learn, tooltip: t('tt_face') },
      { type: 'wedo_cam_face_conf', message0: t('b_cam_face_conf'), args0: [{ type: 'field_dyn', name: 'FACE', source: 'faces' }], output: 'Number', colour: C.learn, tooltip: t('tt_conf') }
    ]);

    // 리스트 (Robomakers_APP 와 같은 블록 · 번호는 1부터)
    const LV = () => ({ type: 'field_variable', name: 'VAR', variable: t('list_name') });
    const VAL = (name) => ({ type: 'input_value', name });
    const L = (type, args, o) => Object.assign({ type, message0: t('b_' + type.slice(5)), args0: args, colour: C.list, tooltip: t('tt_' + type.slice(5)) }, o);
    const STATS = ['0', '1', '2', '3'].map((k) => [t('o_liststat_' + k), k]);
    Blockly.common.defineBlocksWithJsonArray([
      st(L('wedo_list_clear', [LV()])),
      st(L('wedo_list_setall', [LV(), VAL('TEXT')])),
      st(L('wedo_list_add', [VAL('X'), LV()])),
      st(L('wedo_list_insert', [LV(), NUM('I'), VAL('X')], { inputsInline: true })),
      st(L('wedo_list_set', [LV(), NUM('I'), VAL('X')], { inputsInline: true })),
      st(L('wedo_list_delete', [LV(), NUM('I')], { inputsInline: true })),
      L('wedo_list_get', [LV(), NUM('I')], { output: null, inputsInline: true }),
      L('wedo_list_length', [LV()], { output: 'Number' }),
      L('wedo_list_contains', [LV(), VAL('X')], { output: 'Boolean', inputsInline: true }),
      L('wedo_list_index', [LV(), VAL('X')], { output: 'Number', inputsInline: true }),
      L('wedo_list_stat', [LV(), DD('K', STATS)], { output: 'Number' }),
      st(L('wedo_list_foreach', [{ type: 'field_variable', name: 'ITEM', variable: t('list_item') }, LV(), { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }])),
    ]);
    HATS.forEach((type) => {
      const def = Blockly.Blocks[type];
      const init = def.init;
      def.init = function () { init.call(this); this.suppressPrefixSuffix = true; this.hat = 'cap'; };
    });
    HUB_BLOCKS.forEach(addHubField);
  }
  defineBlocks();

  // 한글 변수 이름을 그대로 쓰도록 (Python 3 · JavaScript 모두 유니코드 식별자 허용)
  Blockly.Names.prototype.safeName = function (name) {
    if (!name) return Blockly.Msg.UNNAMED_KEY || 'unnamed';
    let s = String(name).trim().replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_]/gu, '_');
    if (/^\p{N}/u.test(s)) s = 'my_' + s;
    return s;
  };

  // 모자 블록은 뒤따르는 블록을 함수 몸체로 감싸므로 기본 연결 처리를 막는다
  [JS, PY].forEach((G) => {
    const orig = G.scrub_;
    G.scrub_ = function (block, code, thisOnly) {
      if (HATS.includes(block.type)) return code;
      return orig.call(this, block, code, thisOnly);
    };
  });
  const bodyOf = (block, G) => {
    const next = block.getNextBlock();
    let body = next ? G.blockToCode(next) : '';
    if (Array.isArray(body)) body = body[0];
    return body;
  };

  const v = (G, O, b, name, dflt) => G.valueToCode(b, name, O) || dflt;

  /* ======================= JavaScript (실행용) ======================= */
  const J = JS.forBlock;
  const jsHat = (reg) => function (b, G) {
    const body = G.prefixLines(bodyOf(b, G), G.INDENT);
    return `${reg}(async (__t) => {\n${body}});\n`;
  };
  J.wedo_when_start = jsHat('W.onStart');
  J.wedo_when_button = function (b, G) { return jsHat(JH(b) + 'onButton')(b, G); };
  J.wedo_when_distance = function (b, G) {
    const op = b.getFieldValue('OP') === 'LT' ? '<' : '>';
    const body = G.prefixLines(bodyOf(b, G), G.INDENT);
    return `W.when(() => ${JH(b)}distance() ${op} ${Number(b.getFieldValue('VAL'))}, async (__t) => {\n${body}});\n`;
  };
  J.wedo_when_tilt = function (b, G) {
    const body = G.prefixLines(bodyOf(b, G), G.INDENT);
    return `W.when(() => ${JH(b)}isTilted('${b.getFieldValue('DIR')}'), async (__t) => {\n${body}});\n`;
  };
  // 메시지: PC 가 모든 허브의 프로그램에 전달
  J.wedo_when_msg = function (b, G) {
    const body = G.prefixLines(bodyOf(b, G), G.INDENT);
    return `W.onMessage(${JSON.stringify(String(b.getFieldValue('MSG')).trim())}, async (__t) => {\n${body}});\n`;
  };
  J.wedo_send_msg = (b) => `W.sendMessage(${JSON.stringify(String(b.getFieldValue('MSG')).trim())});\n`;
  J.wedo_send_msg_wait = (b) => `await W.sendMessageAndWait(${JSON.stringify(String(b.getFieldValue('MSG')).trim())});\n`;
  J.wedo_when_key = function (b, G) {
    const body = G.prefixLines(bodyOf(b, G), G.INDENT);
    return `W.onKey('${b.getFieldValue('KEY')}', async (__t) => {\n${body}});\n`;
  };
  J.wedo_key_pressed = (b) => [`W.isKeyPressed('${b.getFieldValue('KEY')}')`, JO.FUNCTION_CALL];
  J.wedo_when_cond = function (b, G) {
    const body = G.prefixLines(bodyOf(b, G), G.INDENT);
    return `W.when(() => (${v(G, JO.NONE, b, 'COND', 'false')}), async (__t) => {\n${body}});\n`;
  };
  const q = (x) => JSON.stringify(x);
  const F = JO.FUNCTION_CALL;
  J.wedo_cam_person = () => ['W.cam.personSeen()', F];
  J.wedo_cam_arm_up = (b) => [`W.cam.armUp(${q(b.getFieldValue('SIDE'))})`, F];
  J.wedo_cam_body_pos = (b) => [`W.cam.bodyPos(${q(b.getFieldValue('PART'))}, ${q(b.getFieldValue('AXIS'))})`, F];
  J.wedo_cam_elbow = (b) => [`W.cam.elbowAngle(${q(b.getFieldValue('SIDE'))})`, F];
  J.wedo_cam_tilt = () => ['W.cam.shoulderTilt()', F];
  J.wedo_cam_hand_seen = () => ['W.cam.handSeen()', F];
  J.wedo_cam_gesture = (b) => [`W.cam.gestureIs(${q(b.getFieldValue('G'))})`, F];
  J.wedo_cam_fingers = () => ['W.cam.fingerCount()', F];
  J.wedo_cam_hand_pos = (b) => [`W.cam.handPos(${q(b.getFieldValue('AXIS'))})`, F];
  J.wedo_cam_object_seen = (b) => [`W.cam.objectSeen(${q(b.getFieldValue('OBJ'))})`, F];
  J.wedo_cam_object_pos = (b) => [`W.cam.objectPos(${q(b.getFieldValue('OBJ'))}, ${q(b.getFieldValue('AXIS'))})`, F];
  J.wedo_cam_object_count = (b) => [`W.cam.objectCount(${q(b.getFieldValue('OBJ'))})`, F];
  J.wedo_cam_color_seen = (b) => [`W.cam.colorSeen(${q(b.getFieldValue('COLOR'))})`, F];
  J.wedo_cam_color_pos = (b) => [`W.cam.colorPos(${q(b.getFieldValue('COLOR'))}, ${q(b.getFieldValue('AXIS'))})`, F];
  J.wedo_cam_learned_is = (b) => [`W.cam.learnedIs(${q(b.getFieldValue('CLS'))})`, F];
  J.wedo_cam_learned_name = () => ['W.cam.learnedName()', F];
  J.wedo_cam_learned_conf = (b) => [`W.cam.learnedConf(${q(b.getFieldValue('CLS'))})`, F];
  J.wedo_cam_pose_is = (b) => [`W.cam.poseIs(${q(b.getFieldValue('POSE'))})`, F];
  J.wedo_cam_pose_name = () => ['W.cam.poseName()', F];
  J.wedo_cam_pose_conf = (b) => [`W.cam.poseConf(${q(b.getFieldValue('POSE'))})`, F];
  J.wedo_cam_handl_is = (b) => [`W.cam.handIs(${q(b.getFieldValue('HAND'))})`, F];
  J.wedo_cam_handl_name = () => ['W.cam.handName()', F];
  J.wedo_cam_handl_conf = (b) => [`W.cam.handConf(${q(b.getFieldValue('HAND'))})`, F];
  J.wedo_cam_face_seen = () => ['W.cam.faceSeen()', F];
  J.wedo_cam_face_is = (b) => [`W.cam.faceIs(${q(b.getFieldValue('FACE'))})`, F];
  J.wedo_cam_face_name = () => ['W.cam.faceName()', F];
  J.wedo_cam_face_conf = (b) => [`W.cam.faceConf(${q(b.getFieldValue('FACE'))})`, F];
  J.wedo_motor_on_for = (b, G) => `await ${JH(b)}motorOnFor(${b.getFieldValue('PORT')}, ${v(G, JO.NONE, b, 'SECS', '1')});\n`;
  J.wedo_motor_on = (b) => `await ${JH(b)}motorOn(${b.getFieldValue('PORT')});\n`;
  J.wedo_motor_off = (b) => `await ${JH(b)}motorOff(${b.getFieldValue('PORT')});\n`;
  J.wedo_motor_power = (b, G) => `await ${JH(b)}motorPower(${b.getFieldValue('PORT')}, ${v(G, JO.NONE, b, 'POWER', '100')});\n`;
  J.wedo_motor_dir = (b) => `await ${JH(b)}motorDirection(${b.getFieldValue('PORT')}, ${b.getFieldValue('DIR')});\n`;
  J.wedo_motor_reverse = (b) => `await ${JH(b)}motorReverse(${b.getFieldValue('PORT')});\n`;
  J.wedo_light_color = (b) => `await ${JH(b)}lightColor('${b.getFieldValue('COLOR')}');\n`;
  J.wedo_light_rgb = (b, G) => `await ${JH(b)}lightRGB(${v(G, JO.NONE, b, 'R', '0')}, ${v(G, JO.NONE, b, 'G', '0')}, ${v(G, JO.NONE, b, 'B', '0')});\n`;
  J.wedo_light_off = (b) => `await ${JH(b)}lightOff();\n`;
  J.wedo_sound_note = (b, G) => `await ${JH(b)}playTone(${b.getFieldValue('NOTE')}, ${v(G, JO.NONE, b, 'SECS', '0.5')});\n`;
  J.wedo_sound_tone = (b, G) => `await ${JH(b)}playTone(${v(G, JO.NONE, b, 'FREQ', '440')}, ${v(G, JO.NONE, b, 'SECS', '0.5')});\n`;
  J.wedo_sound_stop = (b) => `await ${JH(b)}stopSound();\n`;
  J.wedo_distance = (b) => [`${JH(b)}distance()`, JO.FUNCTION_CALL];
  J.wedo_distance_cmp = (b, G) => [`(${JH(b)}distance() ${b.getFieldValue('OP') === 'LT' ? '<' : '>'} ${v(G, JO.RELATIONAL, b, 'VAL', '0')})`, JO.ATOMIC];
  J.wedo_tilt_is = (b) => [`${JH(b)}isTilted('${b.getFieldValue('DIR')}')`, JO.FUNCTION_CALL];
  J.wedo_tilt_angle = (b) => [`${JH(b)}tiltAngle('${b.getFieldValue('DIR')}')`, JO.FUNCTION_CALL];
  J.wedo_button = (b) => [`${JH(b)}isButtonPressed()`, JO.FUNCTION_CALL];
  J.wedo_timer = () => ['W.timer()', JO.FUNCTION_CALL];
  J.wedo_reset_timer = () => 'W.resetTimer();\n';
  J.wedo_wait = (b, G) => `await W.wait(${v(G, JO.NONE, b, 'SECS', '1')});\n`;
  J.wedo_wait_until = (b, G) => `await W.waitUntil(() => ${v(G, JO.NONE, b, 'COND', 'false')});\n`;
  J.wedo_forever = (b, G) => `while (true) {\n${G.INDENT}await W.tick();\n${G.statementToCode(b, 'DO')}}\n`;
  J.wedo_stop = () => 'W.stopAll();\nreturn;\n';
  J.wedo_print = (b, G) => `W.print(${v(G, JO.NONE, b, 'TEXT', "''")});\n`;

  // 리스트: 실행 도우미 (Python 의 list_… 함수와 같은 규칙 · 번호는 1부터, 없는 번호는 0 / 무시)
  const WL = window.WEDO_L = {
    of: (l) => (Array.isArray(l) ? l : []),
    get(l, i) { l = WL.of(l); i = Math.trunc(Number(i)); return i >= 1 && i <= l.length ? l[i - 1] : 0; },
    add(l, x) { l = WL.of(l); l.push(x); return l; },
    set(l, i, x) { l = WL.of(l); i = Math.trunc(Number(i)); if (i >= 1 && i <= l.length) l[i - 1] = x; return l; },
    ins(l, i, x) { l = WL.of(l); i = Math.trunc(Number(i)); l.splice(Math.max(0, Math.min(l.length, i - 1)), 0, x); return l; },
    del(l, i) { l = WL.of(l); i = Math.trunc(Number(i)); if (i >= 1 && i <= l.length) l.splice(i - 1, 1); return l; },
    has: (l, x) => WL.of(l).some((y) => y === x || (typeof y !== typeof x && String(y) === String(x))),
    pos(l, x) { const a = WL.of(l); for (let k = 0; k < a.length; k++) if (a[k] === x || (typeof a[k] !== typeof x && String(a[k]) === String(x))) return k + 1; return 0; },
    stat(l, k) {
      const a = WL.of(l).filter((y) => typeof y === 'number' && isFinite(y));
      if (!a.length) return 0;
      const s = a.reduce((p, y) => p + y, 0);
      return [s, s / a.length, Math.max(...a), Math.min(...a)][k];
    },
    parse: (s) => String(s).split(',').map((w) => w.trim()).filter((w) => w !== '').map((w) => (/^-?\d+(\.\d+)?$/.test(w) ? Number(w) : w)),
  };
  const jvar = (b, G, f = 'VAR') => G.getVariableName(b.getFieldValue(f));
  const lit = (b) => { const tb = b.getInputTargetBlock('TEXT'); return tb && tb.type === 'text' ? WL.parse(tb.getFieldValue('TEXT')) : null; };
  J.wedo_list_clear = (b, G) => `${jvar(b, G)} = [];\n`;
  J.wedo_list_setall = (b, G) => { const l = lit(b); return `${jvar(b, G)} = ${l ? JSON.stringify(l) : `WEDO_L.parse(${v(G, JO.NONE, b, 'TEXT', "''")})`};\n`; };
  J.wedo_list_add = (b, G) => { const n = jvar(b, G); return `${n} = WEDO_L.add(${n}, ${v(G, JO.NONE, b, 'X', '0')});\n`; };
  J.wedo_list_insert = (b, G) => { const n = jvar(b, G); return `${n} = WEDO_L.ins(${n}, ${v(G, JO.NONE, b, 'I', '1')}, ${v(G, JO.NONE, b, 'X', '0')});\n`; };
  J.wedo_list_set = (b, G) => { const n = jvar(b, G); return `${n} = WEDO_L.set(${n}, ${v(G, JO.NONE, b, 'I', '1')}, ${v(G, JO.NONE, b, 'X', '0')});\n`; };
  J.wedo_list_delete = (b, G) => { const n = jvar(b, G); return `${n} = WEDO_L.del(${n}, ${v(G, JO.NONE, b, 'I', '1')});\n`; };
  J.wedo_list_get = (b, G) => [`WEDO_L.get(${jvar(b, G)}, ${v(G, JO.NONE, b, 'I', '1')})`, F];
  J.wedo_list_length = (b, G) => [`WEDO_L.of(${jvar(b, G)}).length`, JO.MEMBER];
  J.wedo_list_contains = (b, G) => [`WEDO_L.has(${jvar(b, G)}, ${v(G, JO.NONE, b, 'X', '0')})`, F];
  J.wedo_list_index = (b, G) => [`WEDO_L.pos(${jvar(b, G)}, ${v(G, JO.NONE, b, 'X', '0')})`, F];
  J.wedo_list_stat = (b, G) => [`WEDO_L.stat(${jvar(b, G)}, ${Number(b.getFieldValue('K'))})`, F];
  J.wedo_list_foreach = (b, G) => {
    const body = G.addLoopTrap(G.statementToCode(b, 'DO'), b);
    return `for (${jvar(b, G, 'ITEM')} of [...WEDO_L.of(${jvar(b, G)})]) {\n${body}}\n`;
  };

  /* ======================= Python (보기/내보내기용) ======================= */
  PY.INDENT = '    ';
  const P = PY.forBlock;
  PY.addReservedWords('wedo2,Hub,hub1,hub2,hub3,hub4,hub5,hub6,on_message,send_message,send_message_and_wait,on_start,on_button,on_key,is_key_pressed,when,run,motor_on,motor_off,motor_on_for,motor_power,' +
    'motor_direction,motor_reverse,light_color,light_rgb,light_off,play_tone,stop_sound,distance,is_tilted,' +
    'tilt_angle,is_button_pressed,timer,reset_timer,wait,wait_until,stop_all,ALL,UP,DOWN,LEFT,RIGHT,ANY,' +
    'CLOCKWISE,COUNTERCLOCKWISE,BOTH,is_person_seen,is_arm_up,body_x,body_y,elbow_angle,shoulder_tilt,is_hand_seen,is_gesture,finger_count,hand_x,hand_y,' +
    'list_add,list_insert,list_replace,list_delete,list_item,list_length,list_contains,list_index,list_sum,list_average,list_max,list_min,list_items,list_from_text,' +
    'is_object_seen,object_x,object_y,object_count,is_color_seen,color_x,color_y,color_size,is_learned,learned_name,learned_confidence,load_learning,learn_color,is_pose,pose_name,pose_confidence,is_hand_shape,hand_shape_name,hand_shape_confidence,is_face_seen,is_face,face_name,face_confidence,' + COLOR_KEYS.join(','));
  let hatSeq = 0;
  const pyGlobals = (b, G) => {
    const names = b.workspace.getAllVariables().map((x) => G.nameDB_.getName(x.getId(), Blockly.Names.NameType.VARIABLE));
    return names.length ? `${G.INDENT}global ${names.join(', ')}\n` : '';
  };
  const pyHat = (deco, fname) => function (b, G) {
    hatSeq++;
    const body = G.prefixLines(bodyOf(b, G), G.INDENT) || `${G.INDENT}pass\n`;
    return `@${deco}\ndef ${fname}_${hatSeq}():\n${pyGlobals(b, G)}${body}\n`;
  };
  P.wedo_when_start = pyHat('on_start', 'when_started');
  P.wedo_when_button = function (b, G) { return pyHat(PH(b) + 'on_button', 'when_button')(b, G); };
  P.wedo_when_distance = function (b, G) {
    const op = b.getFieldValue('OP') === 'LT' ? '<' : '>';
    return pyHat(`when(lambda: ${PH(b)}distance() ${op} ${Number(b.getFieldValue('VAL'))})`, 'when_distance')(b, G);
  };
  P.wedo_when_tilt = function (b, G) {
    return pyHat(`when(lambda: ${PH(b)}is_tilted(${b.getFieldValue('DIR')}))`, 'when_tilted')(b, G);
  };
  P.wedo_when_msg = function (b, G) { return pyHat(`on_message(${pyStr(String(b.getFieldValue('MSG')).trim())})`, 'when_message')(b, G); };
  P.wedo_send_msg = (b) => `send_message(${pyStr(String(b.getFieldValue('MSG')).trim())})\n`;
  P.wedo_send_msg_wait = (b) => `send_message_and_wait(${pyStr(String(b.getFieldValue('MSG')).trim())})\n`;
  P.wedo_when_key = function (b, G) {
    return pyHat(`on_key('${b.getFieldValue('KEY')}')`, 'when_key')(b, G);
  };
  P.wedo_key_pressed = (b) => [`is_key_pressed('${b.getFieldValue('KEY')}')`, PO.FUNCTION_CALL];
  P.wedo_when_cond = function (b, G) {
    return pyHat(`when(lambda: ${v(G, PO.NONE, b, 'COND', 'False')})`, 'when_condition')(b, G);
  };
  const pq = (x) => `'${x}'`;
  const PF = PO.FUNCTION_CALL;
  P.wedo_cam_person = () => ['is_person_seen()', PF];
  P.wedo_cam_arm_up = (b) => [`is_arm_up(${b.getFieldValue('SIDE')})`, PF];
  P.wedo_cam_body_pos = (b) => [`body_${b.getFieldValue('AXIS')}(${pq(b.getFieldValue('PART'))})`, PF];
  P.wedo_cam_elbow = (b) => [`elbow_angle(${b.getFieldValue('SIDE')})`, PF];
  P.wedo_cam_tilt = () => ['shoulder_tilt()', PF];
  P.wedo_cam_hand_seen = () => ['is_hand_seen()', PF];
  P.wedo_cam_gesture = (b) => [`is_gesture(${pq(b.getFieldValue('G'))})`, PF];
  P.wedo_cam_fingers = () => ['finger_count()', PF];
  P.wedo_cam_hand_pos = (b) => [`hand_${b.getFieldValue('AXIS')}()`, PF];
  P.wedo_cam_object_seen = (b) => [`is_object_seen(${pq(b.getFieldValue('OBJ'))})`, PF];
  P.wedo_cam_object_pos = (b) => [`object_${b.getFieldValue('AXIS')}(${pq(b.getFieldValue('OBJ'))})`, PF];
  P.wedo_cam_object_count = (b) => [`object_count(${pq(b.getFieldValue('OBJ'))})`, PF];
  // 학습한 색·사물은 Python 에서 이름으로 쓴다 (따옴표·역슬래시는 안전하게)
  const pyStr = (x) => `'${String(x).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const pyColor = (v) => pyStr(String(v).startsWith('u:') ? window.WEDO_LEARN.colorName(v) : v);
  P.wedo_cam_color_seen = (b) => [`is_color_seen(${pyColor(b.getFieldValue('COLOR'))})`, PF];
  P.wedo_cam_color_pos = (b) => [`color_${b.getFieldValue('AXIS')}(${pyColor(b.getFieldValue('COLOR'))})`, PF];
  P.wedo_cam_learned_is = (b) => [`is_learned(${pyStr(window.WEDO_LEARN.className(b.getFieldValue('CLS')))})`, PF];
  P.wedo_cam_learned_name = () => ['learned_name()', PF];
  P.wedo_cam_learned_conf = (b) => [`learned_confidence(${pyStr(window.WEDO_LEARN.className(b.getFieldValue('CLS')))})`, PF];
  P.wedo_cam_pose_is = (b) => [`is_pose(${pyStr(window.WEDO_LEARN.poseName(b.getFieldValue('POSE')))})`, PF];
  P.wedo_cam_pose_name = () => ['pose_name()', PF];
  P.wedo_cam_pose_conf = (b) => [`pose_confidence(${pyStr(window.WEDO_LEARN.poseName(b.getFieldValue('POSE')))})`, PF];
  P.wedo_cam_handl_is = (b) => [`is_hand_shape(${pyStr(window.WEDO_LEARN.handName(b.getFieldValue('HAND')))})`, PF];
  P.wedo_cam_handl_name = () => ['hand_shape_name()', PF];
  P.wedo_cam_handl_conf = (b) => [`hand_shape_confidence(${pyStr(window.WEDO_LEARN.handName(b.getFieldValue('HAND')))})`, PF];
  P.wedo_cam_face_seen = () => ['is_face_seen()', PF];
  P.wedo_cam_face_is = (b) => [`is_face(${pyStr(window.WEDO_LEARN.faceName(b.getFieldValue('FACE')))})`, PF];
  P.wedo_cam_face_name = () => ['face_name()', PF];
  P.wedo_cam_face_conf = (b) => [`face_confidence(${pyStr(window.WEDO_LEARN.faceName(b.getFieldValue('FACE')))})`, PF];
  const pp = (p) => (p === '0' ? 'ALL' : p);
  P.wedo_motor_on_for = (b, G) => `${PH(b)}motor_on_for(${pp(b.getFieldValue('PORT'))}, ${v(G, PO.NONE, b, 'SECS', '1')})\n`;
  P.wedo_motor_on = (b) => `${PH(b)}motor_on(${pp(b.getFieldValue('PORT'))})\n`;
  P.wedo_motor_off = (b) => `${PH(b)}motor_off(${pp(b.getFieldValue('PORT'))})\n`;
  P.wedo_motor_power = (b, G) => `${PH(b)}motor_power(${pp(b.getFieldValue('PORT'))}, ${v(G, PO.NONE, b, 'POWER', '100')})\n`;
  P.wedo_motor_dir = (b) => `${PH(b)}motor_direction(${pp(b.getFieldValue('PORT'))}, ${b.getFieldValue('DIR') === '1' ? 'CLOCKWISE' : 'COUNTERCLOCKWISE'})\n`;
  P.wedo_motor_reverse = (b) => `${PH(b)}motor_reverse(${pp(b.getFieldValue('PORT'))})\n`;
  P.wedo_light_color = (b) => `${PH(b)}light_color(${b.getFieldValue('COLOR')})\n`;
  P.wedo_light_rgb = (b, G) => `${PH(b)}light_rgb(${v(G, PO.NONE, b, 'R', '0')}, ${v(G, PO.NONE, b, 'G', '0')}, ${v(G, PO.NONE, b, 'B', '0')})\n`;
  P.wedo_light_off = (b) => `${PH(b)}light_off()\n`;
  P.wedo_sound_note = (b, G) => `${PH(b)}play_tone(${b.getFieldValue('NOTE')}, ${v(G, PO.NONE, b, 'SECS', '0.5')})\n`;
  P.wedo_sound_tone = (b, G) => `${PH(b)}play_tone(${v(G, PO.NONE, b, 'FREQ', '440')}, ${v(G, PO.NONE, b, 'SECS', '0.5')})\n`;
  P.wedo_sound_stop = (b) => `${PH(b)}stop_sound()\n`;
  P.wedo_distance = (b) => [`${PH(b)}distance()`, PO.FUNCTION_CALL];
  P.wedo_distance_cmp = (b, G) => [`${PH(b)}distance() ${b.getFieldValue('OP') === 'LT' ? '<' : '>'} ${v(G, PO.RELATIONAL, b, 'VAL', '0')}`, PO.RELATIONAL];
  P.wedo_tilt_is = (b) => [`${PH(b)}is_tilted(${b.getFieldValue('DIR')})`, PO.FUNCTION_CALL];
  P.wedo_tilt_angle = (b) => [`${PH(b)}tilt_angle(${b.getFieldValue('DIR')})`, PO.FUNCTION_CALL];
  P.wedo_button = (b) => [`${PH(b)}is_button_pressed()`, PO.FUNCTION_CALL];
  P.wedo_timer = () => ['timer()', PO.FUNCTION_CALL];
  P.wedo_reset_timer = () => 'reset_timer()\n';
  P.wedo_wait = (b, G) => `wait(${v(G, PO.NONE, b, 'SECS', '1')})\n`;
  P.wedo_wait_until = (b, G) => `wait_until(lambda: ${v(G, PO.NONE, b, 'COND', 'False')})\n`;
  P.wedo_forever = (b, G) => `while True:\n${G.statementToCode(b, 'DO') || G.INDENT + 'pass\n'}`;
  P.wedo_stop = () => 'stop_all()\n';
  P.wedo_print = (b, G) => `print(${v(G, PO.NONE, b, 'TEXT', "''")})\n`;

  // 리스트 (wedo2.py 의 list_… 함수 · 번호는 1부터)
  const pvar = (b, G, f = 'VAR') => G.getVariableName(b.getFieldValue(f));
  const pyLit = (x) => (typeof x === 'number' ? String(x) : pyStr(x));
  P.wedo_list_clear = (b, G) => `${pvar(b, G)} = []\n`;
  P.wedo_list_setall = (b, G) => { const l = lit(b); return `${pvar(b, G)} = ${l ? `[${l.map(pyLit).join(', ')}]` : `list_from_text(${v(G, PO.NONE, b, 'TEXT', "''")})`}\n`; };
  P.wedo_list_add = (b, G) => { const n = pvar(b, G); return `${n} = list_add(${n}, ${v(G, PO.NONE, b, 'X', '0')})\n`; };
  P.wedo_list_insert = (b, G) => { const n = pvar(b, G); return `${n} = list_insert(${n}, ${v(G, PO.NONE, b, 'I', '1')}, ${v(G, PO.NONE, b, 'X', '0')})\n`; };
  P.wedo_list_set = (b, G) => { const n = pvar(b, G); return `${n} = list_replace(${n}, ${v(G, PO.NONE, b, 'I', '1')}, ${v(G, PO.NONE, b, 'X', '0')})\n`; };
  P.wedo_list_delete = (b, G) => { const n = pvar(b, G); return `${n} = list_delete(${n}, ${v(G, PO.NONE, b, 'I', '1')})\n`; };
  P.wedo_list_get = (b, G) => [`list_item(${pvar(b, G)}, ${v(G, PO.NONE, b, 'I', '1')})`, PF];
  P.wedo_list_length = (b, G) => [`list_length(${pvar(b, G)})`, PF];
  P.wedo_list_contains = (b, G) => [`list_contains(${pvar(b, G)}, ${v(G, PO.NONE, b, 'X', '0')})`, PF];
  P.wedo_list_index = (b, G) => [`list_index(${pvar(b, G)}, ${v(G, PO.NONE, b, 'X', '0')})`, PF];
  P.wedo_list_stat = (b, G) => [`${['list_sum', 'list_average', 'list_max', 'list_min'][Number(b.getFieldValue('K'))] || 'list_sum'}(${pvar(b, G)})`, PF];
  P.wedo_list_foreach = (b, G) => `for ${pvar(b, G, 'ITEM')} in list_items(${pvar(b, G)}):\n${G.statementToCode(b, 'DO') || G.INDENT + 'pass\n'}`;

  window.WEDO_GEN = {
    resetSeq() { hatSeq = 0; },
    defineBlocks, COLOR_KEYS
  };
})();
