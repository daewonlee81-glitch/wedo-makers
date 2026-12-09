/* ===== AI 카메라: 스켈레톤(몸) · 자세 학습 · 손 모양 · 얼굴 학습 · 사물 · 색깔 인식 (MediaPipe Tasks Vision) =====
 * 좌표는 학생이 보기 쉽게 "거울 화면" 기준: x 0(왼쪽) ~ 100(오른쪽), y 0(아래) ~ 100(위).
 * 보이지 않으면 위치·개수는 -1 / 0, 참거짓은 false 를 돌려준다.
 */
// 저사양 기기(메모리 4GB 이하 · 코어 2개 이하 · 데이터 절약) → 가벼운 모드. 주소 ?lite=1 / ?lite=0 으로 정하고 기억 (워드블럭 에디터와 같은 설정)
window.__wedoLite = (() => {
  try {
    const q = new URLSearchParams(location.search).get('lite');
    if (q === '1' || q === '0') localStorage.setItem('rm.lite', q);
    const s = localStorage.getItem('rm.lite');
    if (s === '1' || s === '0') return s === '1';
  } catch (e) { /* 무시 */ }
  return (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 2 || !!(navigator.connection && navigator.connection.saveData);
})();
if (window.__wedoLite) document.documentElement.classList.add('lite');
(function () {
  const MP_VERSION = '1.2.2';
  // 같은 사이트에 올린 파일을 먼저 쓰고, 없으면 CDN / Google 서버에서 받는다
  const LIB_BASES = ['./vendor/tasks-vision/', `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/`];
  const MODELS = {
    pose: ['./models/pose_landmarker_lite.task', 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'],
    hand: ['./models/gesture_recognizer.task', 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task'],
    object: ['./models/efficientdet_lite0.tflite', 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite'],
    learn: ['./models/mobilenet_v3_small.tflite', 'https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite'],
    face: ['./models/blaze_face_short_range.tflite', 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite']
  };
  MODELS.faceemb = MODELS.learn; // 얼굴 특징은 사물 학습과 같은 특징 추출기(그림 한 장 모드)
  // 얼굴 학습: 찾은 얼굴 상자를 1.4배로 넓힌 정사각형을 112×112 로 잘라 특징 1,024개로 (Python 과 같은 계산)
  const FACE_SIZE = 112, FACE_PAD = 1.4;
  function faceRect(b, W, H) {
    const cx = b.originX + b.width / 2, cy = b.originY + b.height / 2;
    const side = Math.max(b.width, b.height) * FACE_PAD;
    const x0 = Math.max(0, Math.round(cx - side / 2)), y0 = Math.max(0, Math.round(cy - side / 2));
    const x1 = Math.min(W, Math.round(cx + side / 2)), y1 = Math.min(H, Math.round(cy + side / 2));
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }
  const KNN_K = 7, MAX_SAMPLES = 120, CONF_MIN = 60;
  // 특징 벡터 ↔ 문자열 (int8 로 줄여 저장: 프로젝트 파일·Python 과 같은 형식)
  function encodeVec(v) {
    const b = new Int8Array(v.length);
    for (let i = 0; i < v.length; i++) b[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127)));
    let str = ''; const u = new Uint8Array(b.buffer);
    for (let i = 0; i < u.length; i++) str += String.fromCharCode(u[i]);
    return btoa(str);
  }
  function decodeVec(b64) {
    const str = atob(b64), b = new Int8Array(str.length);
    for (let i = 0; i < str.length; i++) b[i] = (str.charCodeAt(i) << 24) >> 24;
    const v = new Float32Array(b.length); let n = 0;
    for (let i = 0; i < b.length; i++) { v[i] = b[i] / 127; n += v[i] * v[i]; }
    n = Math.sqrt(n) || 1; for (let i = 0; i < v.length; i++) v[i] /= n;
    return v;
  }
  const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  let uid = Date.now() % 100000;
  const newId = (p) => p + (++uid).toString(36);
  // MediaPipe 포즈 랜드마크 번호
  const BODY = {
    NOSE: 0, LEFT_SHOULDER: 11, RIGHT_SHOULDER: 12, LEFT_ELBOW: 13, RIGHT_ELBOW: 14,
    LEFT_WRIST: 15, RIGHT_WRIST: 16, LEFT_HIP: 23, RIGHT_HIP: 24, LEFT_KNEE: 25, RIGHT_KNEE: 26, LEFT_ANKLE: 27, RIGHT_ANKLE: 28
  };
  // 자세 학습: 관절 13개를 두 어깨 가운데 기준 · 어깨 너비 1 로 맞춘 X·Y 26개 (워드블럭 에디터 · Python 과 같은 계산)
  const POSE_PTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  function poseFeature(lm) {
    if (!lm || lm.length < 29) return null;
    const ls = lm[11], rs = lm[12];
    if ((ls.visibility ?? 1) < 0.5 || (rs.visibility ?? 1) < 0.5) return null;
    const cx = (ls.x + rs.x) / 2, cy = (ls.y + rs.y) / 2;
    const sc = Math.max(Math.hypot(ls.x - rs.x, ls.y - rs.y), 0.02);
    const f = new Float32Array(POSE_PTS.length * 2);
    POSE_PTS.forEach((k, i) => {
      const p = lm[k];
      const ok = (p.visibility ?? 1) > 0.5 && p.x > -0.05 && p.x < 1.05 && p.y > -0.05 && p.y < 1.05;
      f[i * 2] = ok ? clamp(-(p.x - cx) / sc, -4, 4) : 0;
      f[i * 2 + 1] = ok ? clamp((p.y - cy) / sc, -4, 4) : 4;
    });
    return f;
  }
  // 손 모양 학습: 손 관절 21개를 손목 기준 · 손목~가운뎃손가락 뿌리 길이 1 로 맞춘 X·Y 42개
  function handFeature(lm) {
    if (!lm || lm.length < 21) return null;
    const w = lm[0], m = lm[9];
    const sc = Math.max(Math.hypot(m.x - w.x, m.y - w.y), 0.01);
    const f = new Float32Array(42);
    for (let i = 0; i < 21; i++) { f[i * 2] = clamp(-(lm[i].x - w.x) / sc, -4, 4); f[i * 2 + 1] = clamp((lm[i].y - w.y) / sc, -4, 4); }
    return f;
  }
  const POSE_LINES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [0, 11], [0, 12]];
  const HAND_LINES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
  // HSV 범위 (H 0~360, S·V 0~1)
  const COLOR_RULES = {
    red: (h, s, v) => (h < 15 || h > 340) && s > 0.5 && v > 0.3,
    green: (h, s, v) => h > 85 && h < 160 && s > 0.4 && v > 0.25,
    blue: (h, s, v) => h > 195 && h < 255 && s > 0.45 && v > 0.25,
    yellow: (h, s, v) => h > 42 && h < 68 && s > 0.45 && v > 0.45
  };
  const COLOR_DRAW = { red: '#ff3b30', green: '#34c759', blue: '#0a84ff', yellow: '#ffcc00' };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const r1 = (x) => Math.round(x * 10) / 10;

  async function firstOk(urls) {
    let lastErr;
    for (const u of urls) {
      try {
        const res = await fetch(u);
        if (res.ok) return { url: u, buf: new Uint8Array(await res.arrayBuffer()) };
        lastErr = new Error(res.status + ' ' + u);
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('download failed');
  }

  class Camera extends EventTarget {
    constructor() {
      super();
      this.video = document.createElement('video');
      this.video.playsInline = true; this.video.muted = true;
      this.stream = null; this.running = false;
      this.want = { pose: false, hand: false, object: false, color: false, learn: false, posel: false, handl: false, facel: false };
      // 학습: 사물(클래스별 특징 벡터) · 색(HSV 범위)
      this.classes = []; // { id, name, samples: [Float32Array], thumbs: [dataURL] }
      this.learnedColors = []; // { id, name, h, hr, smin, vmin, rgb }
      this.model = null; // 학습된 모델 { ids, vecs }
      this.pred = null; // { top, conf, scores: { id: % } }
      this.lastEmb = null;
      // 자세 학습: { id, name, samples: [Float32Array(26)] } · 클래스 2개 이상에 3개 이상씩 모이면 바로 알아봄
      this.poseClasses = [];
      this.posePred = null; // { top, conf, scores }
      this.poseRecId = null; // 모으는 중인 자세 클래스
      // 손 모양 학습 (자세 학습과 같은 방식)
      this.handClasses = []; this.handPred = null; this.handRecId = null;
      // 거울 모드 (기본 켜짐): 화면을 거울처럼 좌우 뒤집고 X 값도 화면에 보이는 대로. 끄면 카메라가 본 그대로 (카메라를 바깥쪽으로 둘 때)
      this.mirror = true;
      // 얼굴 학습 (얼굴 사진은 저장하지 않고 특징 숫자만 저장)
      this.faceClasses = []; this.facePred = null; this.faceRecId = null; this.face = null;
      this._faceCv = document.createElement('canvas'); this._faceCv.width = FACE_SIZE; this._faceCv.height = FACE_SIZE;
      this._thumb = document.createElement('canvas'); this._thumb.width = 64; this._thumb.height = 48;
      this.tasks = {}; this.loading = {}; this.errors = {};
      this.vision = null; this.fileset = null;
      this.pose = null; // 33개 랜드마크 (정규화 좌표)
      this.hand = null; // { lm: 21개, gesture }
      this.objects = []; // { name, x, y, w, h, score } (거울 화면 좌표, 0~100)
      this.colors = {};
      this.fps = 0; this._frames = 0; this._fpsT = performance.now();
      this.canvas = null; this.ctx = null;
      this._work = document.createElement('canvas'); this._work.width = 80; this._work.height = 60;
      this._wctx = this._work.getContext('2d', { willReadFrequently: true });
      this._lastTs = 0; this._turn = 0;
    }

    static support() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'unsupported';
      if (!window.isSecureContext) return 'insecure';
      return 'ok';
    }
    attach(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); }
    get on() { return !!this.stream; }

    async start() {
      if (this.stream) return;
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: window.__wedoLite ? 480 : 640 }, height: { ideal: window.__wedoLite ? 360 : 480 }, facingMode: 'user' }, audio: false });
      this.video.srcObject = this.stream;
      await this.video.play();
      this.running = true;
      this._emit();
      this._loop();
    }
    stop() {
      this.running = false;
      if (this.stream) this.stream.getTracks().forEach((tr) => tr.stop());
      this.stream = null; this.video.srcObject = null;
      this.pose = null; this.hand = null; this.objects = []; this.colors = {};
      if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this._emit();
    }

    /* --- 모델 준비 --- */
    async _lib() {
      if (this.vision) return this.vision;
      let lastErr;
      for (const base of LIB_BASES) {
        try {
          const mod = await import(base + 'vision_bundle.mjs');
          this.fileset = await mod.FilesetResolver.forVisionTasks(new URL(base + 'wasm', location.href).href);
          this.vision = mod; return mod;
        } catch (e) { lastErr = e; }
      }
      throw lastErr;
    }
    async enable(mode, on = true) {
      if (mode === 'facel') { // 얼굴 학습은 얼굴 찾기 + 특징 추출 두 모델
        this.want.facel = on; this._emit();
        if (!on) return;
        await Promise.all(['face', 'faceemb'].map((tk) => this._loadTask(tk, 'facel')));
        if (this.errors.facel) this.want.facel = false;
        return;
      }
      this.want[mode] = on;
      this._emit();
      const tk = mode === 'posel' ? 'pose' : mode === 'handl' ? 'hand' : mode; // 자세 학습은 스켈레톤, 손 모양 학습은 손 모델을 같이 씀
      if (!on || mode === 'color') return;
      return this._loadTask(tk, mode);
    }
    _loadTask(tk, mode) {
      if (this.tasks[tk]) return Promise.resolve();
      if (this.loading[tk]) return this.loading[tk];
      this.loading[tk] = (async () => {
        try {
          const v = await this._lib();
          const { buf } = await firstOk(MODELS[tk]);
          const make = async (delegate) => {
            const base = { modelAssetBuffer: buf, delegate };
            if (tk === 'pose') return v.PoseLandmarker.createFromOptions(this.fileset, { baseOptions: base, runningMode: 'VIDEO', numPoses: 1 });
            if (tk === 'hand') return v.GestureRecognizer.createFromOptions(this.fileset, { baseOptions: base, runningMode: 'VIDEO', numHands: 1 });
            if (tk === 'learn') return v.ImageEmbedder.createFromOptions(this.fileset, { baseOptions: base, runningMode: 'VIDEO', l2Normalize: true, quantize: false });
            if (tk === 'faceemb') return v.ImageEmbedder.createFromOptions(this.fileset, { baseOptions: base, runningMode: 'IMAGE', l2Normalize: true, quantize: false });
            if (tk === 'face') return v.FaceDetector.createFromOptions(this.fileset, { baseOptions: base, runningMode: 'VIDEO', minDetectionConfidence: 0.5 });
            return v.ObjectDetector.createFromOptions(this.fileset, { baseOptions: base, runningMode: 'VIDEO', scoreThreshold: 0.4, maxResults: 8 });
          };
          try { this.tasks[tk] = await make('GPU'); } catch (e) { this.tasks[tk] = await make('CPU'); }
          delete this.errors[mode];
        } catch (e) {
          this.errors[mode] = e && e.message ? e.message : String(e);
          if (mode !== 'facel') this.want[mode] = false;
        } finally {
          delete this.loading[tk];
          this._emit();
        }
      })();
      return this.loading[tk];
    }
    isReady(mode) {
      if (mode === 'facel') return !!(this.on && this.tasks.face && this.tasks.faceemb);
      return mode === 'color' ? this.on : !!(this.on && this.tasks[mode === 'posel' ? 'pose' : mode === 'handl' ? 'hand' : mode]);
    }
    status(mode) {
      if (this.errors[mode]) return 'error';
      if (mode === 'facel' ? (this.loading.face || this.loading.faceemb) : this.loading[mode === 'posel' ? 'pose' : mode === 'handl' ? 'hand' : mode]) return 'loading';
      if (!this.want[mode]) return 'off';
      return this.isReady(mode) ? 'ready' : 'loading';
    }
    _emit() { this.dispatchEvent(new Event('change')); }

    /* --- 매 프레임 --- */
    _loop() {
      if (!this.running) return;
      const v = this.video;
      // 기본 초당 15회. 계산이 오래 걸리는 기기(저사양 태블릿 등)는 걸린 시간의 2배만큼 쉬어서(최대 0.5초) 화면·블록 편집이 끊기지 않게
      const t0 = performance.now();
      if (v.readyState >= 2 && t0 - (this._lastRun || 0) >= (this._gap || 66)) {
        this._lastRun = t0;
        const now = t0;
        const ts = Math.max(this._lastTs + 1, Math.round(now));
        this._lastTs = ts;
        // 무거운 모델은 번갈아 돌려 화면이 끊기지 않게 한다
        const heavy = ['pose', 'hand', 'object', 'learn', 'face'].filter((m) => (this.want[m] || (m === 'pose' && this.want.posel) || (m === 'hand' && this.want.handl) || (m === 'face' && this.want.facel && this.tasks.faceemb)) && this.tasks[m]);
        const pick = heavy.length ? heavy[this._turn++ % heavy.length] : null;
        try {
          if (pick === 'pose') {
            const r = this.tasks.pose.detectForVideo(v, ts); this.pose = r.landmarks && r.landmarks[0] ? r.landmarks[0] : null;
            if (this.want.posel) this._poseLearn();
          }
          if (pick === 'hand') {
            const r = this.tasks.hand.recognizeForVideo(v, ts);
            this.hand = r.landmarks && r.landmarks[0] ? { lm: r.landmarks[0], gesture: (r.gestures && r.gestures[0] && r.gestures[0][0] && r.gestures[0][0].categoryName) || 'None' } : null;
            if (this.want.handl) this._handLearn();
          }
          if (pick === 'face') this._faceLearn(this.tasks.face.detectForVideo(v, ts));
          if (pick === 'learn') {
            const r = this.tasks.learn.embedForVideo(v, ts);
            const e = r.embeddings && r.embeddings[0] && r.embeddings[0].floatEmbedding;
            if (e) { this.lastEmb = Float32Array.from(e); this.embSeq = (this.embSeq || 0) + 1; this.pred = this._predict(this.lastEmb); this.dispatchEvent(new Event('embed')); }
          }
          if (pick === 'object') {
            const r = this.tasks.object.detectForVideo(v, ts);
            const W = v.videoWidth || 640, H = v.videoHeight || 480;
            this.objects = (r.detections || []).map((d) => {
              const b = d.boundingBox, c = d.categories[0];
              const cx = (b.originX + b.width / 2) / W, cy = (b.originY + b.height / 2) / H;
              return { name: c.categoryName, score: c.score, x: r1(this._mx(cx) * 100), y: r1((1 - cy) * 100), w: b.width / W, h: b.height / H, bx: this.mirror ? 1 - (b.originX + b.width) / W : b.originX / W, by: b.originY / H };
            });
          }
        } catch (e) { /* 프레임 하나 실패는 무시 */ }
        if (!this.want.pose && !this.want.posel) this.pose = null;
        if (!this.want.posel) this.posePred = null;
        if (!this.want.hand && !this.want.handl) this.hand = null;
        if (!this.want.handl) this.handPred = null;
        if (!this.want.facel) { this.face = null; this.facePred = null; }
        if (!this.want.object) this.objects = [];
        if (!this.want.learn) this.pred = null;
        if (this.want.color || this.learnedColors.length) this._colors(); else this.colors = {};
        this._draw();
        const took = performance.now() - t0;
        this._cost = this._cost ? this._cost * 0.8 + took * 0.2 : took;
        this._gap = Math.min(500, Math.max(window.__wedoLite ? 100 : 66, this._cost * 2));
        this._frames++;
        if (now - this._fpsT > 1000) { this.fps = this._frames; this._frames = 0; this._fpsT = now; this._emit(); }
      }
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => this._loop());
      else requestAnimationFrame(() => this._loop());
    }

    _colors() {
      const c = this._wctx, W = 80, H = 60;
      this._drawVideo(c, W, H);
      const px = c.getImageData(0, 0, W, H).data;
      const rules = Object.assign({}, COLOR_RULES);
      this.learnedColors.forEach((c) => { rules['u:' + c.id] = (h, s, v) => hueDist(h, c.h) <= c.hr && s >= c.smin && v >= c.vmin; });
      const acc = {}; Object.keys(rules).forEach((k) => (acc[k] = { n: 0, sx: 0, sy: 0 }));
      for (let i = 0, p = 0; i < px.length; i += 4, p++) {
        const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
        if (mx < 0.2 || d < 0.15) continue;
        let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h = (h * 60 + 360) % 360;
        const s = d / mx;
        for (const k in rules) if (rules[k](h, s, mx)) { const a = acc[k]; a.n++; a.sx += p % W; a.sy += (p / W) | 0; }
      }
      const out = {};
      for (const k in acc) {
        const a = acc[k], size = a.n / (W * H) * 100;
        out[k] = size >= 1.5 ? { seen: true, x: r1(a.sx / a.n / (W - 1) * 100), y: r1(100 - a.sy / a.n / (H - 1) * 100), size: r1(size) } : { seen: false, x: -1, y: -1, size: r1(size) };
      }
      this.colors = out;
    }

    _draw() {
      const cv = this.canvas; if (!cv) return;
      const ctx = this.ctx, W = cv.width, H = cv.height;
      this._drawVideo(ctx, W, H);
      const P = (lm) => [this._mx(lm.x) * W, lm.y * H];
      if (this.pose) {
        ctx.lineWidth = Math.max(2, W / 120); ctx.strokeStyle = '#00e5ff'; ctx.lineCap = 'round';
        POSE_LINES.forEach(([a, b]) => {
          const A = this.pose[a], Bp = this.pose[b];
          if ((A.visibility ?? 1) < 0.4 || (Bp.visibility ?? 1) < 0.4) return;
          ctx.beginPath(); ctx.moveTo(...P(A)); ctx.lineTo(...P(Bp)); ctx.stroke();
        });
        ctx.fillStyle = '#fff';
        Object.values(BODY).forEach((i) => { const L = this.pose[i]; if ((L.visibility ?? 1) < 0.4) return; const [x, y] = P(L); ctx.beginPath(); ctx.arc(x, y, Math.max(3, W / 90), 0, 7); ctx.fill(); });
      }
      if (this.hand) {
        ctx.lineWidth = Math.max(2, W / 160); ctx.strokeStyle = '#ffd60a';
        HAND_LINES.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(...P(this.hand.lm[a])); ctx.lineTo(...P(this.hand.lm[b])); ctx.stroke(); });
        ctx.fillStyle = '#ff9f0a';
        this.hand.lm.forEach((L) => { const [x, y] = P(L); ctx.beginPath(); ctx.arc(x, y, Math.max(2, W / 140), 0, 7); ctx.fill(); });
      }
      ctx.font = `700 ${Math.max(11, W / 28)}px sans-serif`;
      if (this.pred && this.pred.top) {
        const c = this.classes.find((q) => q.id === this.pred.top);
        if (c) {
          const label = `🧠 ${c.name} ${this.pred.conf}%`;
          const tw = ctx.measureText(label).width + 14;
          ctx.fillStyle = this.pred.conf >= CONF_MIN ? 'rgba(124,58,237,.88)' : 'rgba(60,60,70,.7)';
          ctx.fillRect(8, H - 34, tw, 26); ctx.fillStyle = '#fff'; ctx.fillText(label, 15, H - 15);
        }
      }
      if (this.posePred && this.posePred.top) {
        const c = this.poseClasses.find((q) => q.id === this.posePred.top);
        if (c) {
          const label = `🤸 ${c.name} ${this.posePred.conf}%`;
          const tw = ctx.measureText(label).width + 14;
          ctx.fillStyle = this.posePred.conf >= CONF_MIN ? 'rgba(194,65,12,.9)' : 'rgba(60,60,70,.7)';
          ctx.fillRect(8, H - 64, tw, 26); ctx.fillStyle = '#fff'; ctx.fillText(label, 15, H - 45);
        }
      }
      if (this.face) {
        const b = this.face.box; // 원본 영상 좌표 → 거울 화면
        const sx = W / (this.video.videoWidth || W), sy = H / (this.video.videoHeight || H);
        const x = W - (b.x + b.w) * sx, y = b.y * sy;
        const fc = this.facePred && this.facePred.top && this.faceClasses.find((q) => q.id === this.facePred.top);
        const ok = fc && this.facePred.conf >= CONF_MIN;
        ctx.strokeStyle = ok ? '#f472b6' : 'rgba(255,255,255,.8)'; ctx.lineWidth = 3;
        ctx.strokeRect(x, y, b.w * sx, b.h * sy);
        if (fc) {
          const label = `🙂 ${fc.name} ${this.facePred.conf}%`;
          const tw = ctx.measureText(label).width + 12;
          ctx.fillStyle = ok ? 'rgba(219,39,119,.9)' : 'rgba(60,60,70,.75)';
          ctx.fillRect(x, Math.max(0, y - 24), tw, 24); ctx.fillStyle = '#fff'; ctx.fillText(label, x + 6, Math.max(17, y - 7));
        }
      }
      if (this.handPred && this.handPred.top) {
        const c = this.handClasses.find((q) => q.id === this.handPred.top);
        if (c) {
          const label = `🖐 ${c.name} ${this.handPred.conf}%`;
          const tw = ctx.measureText(label).width + 14;
          ctx.fillStyle = this.handPred.conf >= CONF_MIN ? 'rgba(13,148,136,.9)' : 'rgba(60,60,70,.7)';
          ctx.fillRect(8, H - 94, tw, 26); ctx.fillStyle = '#fff'; ctx.fillText(label, 15, H - 75);
        }
      }
      this.objects.forEach((o) => {
        ctx.strokeStyle = '#30d158'; ctx.lineWidth = 2;
        ctx.strokeRect(o.bx * W, o.by * H, o.w * W, o.h * H);
        const label = `${(window.CAM_LABEL && window.CAM_LABEL(o.name)) || o.name} ${Math.round(o.score * 100)}%`;
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = '#30d158'; ctx.fillRect(o.bx * W, o.by * H - 18, tw, 18);
        ctx.fillStyle = '#000'; ctx.fillText(label, o.bx * W + 4, o.by * H - 4);
      });
      Object.entries(this.colors).forEach(([k, c]) => {
        if (!c.seen) return;
        const x = c.x / 100 * W, y = (1 - c.y / 100) * H;
        const lc = k.startsWith('u:') && this.learnedColors.find((q) => 'u:' + q.id === k);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.fillStyle = lc ? lc.rgb : COLOR_DRAW[k];
        ctx.beginPath(); ctx.arc(x, y, Math.max(6, W / 30), 0, 7); ctx.fill(); ctx.stroke();
      });
    }

    /** 0~1 의 X 를 화면 기준으로 (거울 모드면 뒤집음) */
    _mx(x) { return this.mirror ? 1 - x : x; }
    _drawVideo(ctx, W, H) {
      if (this.mirror) { ctx.save(); ctx.scale(-1, 1); ctx.drawImage(this.video, -W, 0, W, H); ctx.restore(); }
      else ctx.drawImage(this.video, 0, 0, W, H);
    }

    /* --- 블록이 읽는 값 --- */
    _lm(i) { const L = this.pose && this.pose[i]; return L && (L.visibility ?? 1) >= 0.5 ? L : null; }
    personSeen() { return !!(this._lm(11) || this._lm(12) || this._lm(0)); }
    bodyPos(part, axis) {
      const L = this._lm(BODY[part]); if (!L) return -1;
      return r1(clamp(axis === 'x' ? this._mx(L.x) * 100 : (1 - L.y) * 100, 0, 100));
    }
    armUp(side) {
      if (side === 'BOTH') return this.armUp('LEFT') && this.armUp('RIGHT');
      const w = this._lm(BODY[side + '_WRIST']), s = this._lm(BODY[side + '_SHOULDER']);
      return !!(w && s && w.y < s.y - 0.05);
    }
    elbowAngle(side) {
      const s = this._lm(BODY[side + '_SHOULDER']), e = this._lm(BODY[side + '_ELBOW']), w = this._lm(BODY[side + '_WRIST']);
      if (!s || !e || !w) return -1;
      const a = [s.x - e.x, s.y - e.y], b = [w.x - e.x, w.y - e.y];
      const cos = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1);
      return Math.round(Math.acos(clamp(cos, -1, 1)) * 180 / Math.PI);
    }
    shoulderTilt() {
      // 화면 오른쪽으로 몸을 기울이면 +, 왼쪽이면 − (도)
      const l = this._lm(11), r = this._lm(12); if (!l || !r) return 0;
      const L = [this._mx(l.x), l.y], R = [this._mx(r.x), r.y];
      const [a, b] = L[0] < R[0] ? [L, R] : [R, L];
      return Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI);
    }
    handSeen() { return !!this.hand; }
    gestureIs(g) { return !!(this.hand && this.hand.gesture === g); }
    fingerCount() {
      if (!this.hand) return 0;
      const lm = this.hand.lm, d = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
      let n = 0;
      [[8, 6], [12, 10], [16, 14], [20, 18]].forEach(([tip, pip]) => { if (d(tip, 0) > d(pip, 0) * 1.1) n++; });
      if (d(4, 9) > d(3, 9) * 1.12 && d(4, 17) > d(5, 17) * 0.9) n++;
      return n;
    }
    handPos(axis) {
      if (!this.hand) return -1;
      const L = this.hand.lm[9]; // 손바닥 가운데
      return r1(clamp(axis === 'x' ? this._mx(L.x) * 100 : (1 - L.y) * 100, 0, 100));
    }
    _objs(name) { return this.objects.filter((o) => name === 'any' || o.name === name).sort((a, b) => b.score - a.score); }
    objectSeen(name) { return this._objs(name).length > 0; }
    objectPos(name, axis) { const o = this._objs(name)[0]; return o ? o[axis] : -1; }
    objectCount(name) { return this._objs(name).length; }
    colorSeen(c) { return !!(this.colors[c] && this.colors[c].seen); }
    colorPos(c, axis) { const v = this.colors[c]; if (!v) return axis === 'size' ? 0 : -1; return v[axis]; }

    /* --- 사물 학습 (특징 벡터 + 최근접 이웃) --- */
    addClass(name) { const c = { id: newId('k'), name, samples: [], thumbs: [] }; this.classes.push(c); this._changed(); return c; }
    renameClass(id, name) { const c = this.classes.find((q) => q.id === id); if (c) { c.name = name; this._changed(); } }
    removeClass(id) { this.classes = this.classes.filter((q) => q.id !== id); this.model = null; this._changed(); }
    clearSamples(id) { const c = this.classes.find((q) => q.id === id); if (c) { c.samples = []; c.thumbs = []; this.model = null; this._changed(); } }
    addSample(id) {
      const c = this.classes.find((q) => q.id === id);
      if (!c || !this.lastEmb || c.samples.length >= MAX_SAMPLES) return false;
      c.samples.push(this.lastEmb);
      if (c.thumbs.length < 8 || c.samples.length % 6 === 0) {
        const tc = this._thumb.getContext('2d');
        tc.save(); tc.scale(-1, 1); tc.drawImage(this.video, -64, 0, 64, 48); tc.restore();
        const url = this._thumb.toDataURL('image/jpeg', 0.6);
        if (c.thumbs.length >= 8) c.thumbs.shift();
        c.thumbs.push(url);
      }
      this.model = null; this._changed('samples');
      return true;
    }
    canTrain() { return this.classes.filter((c) => c.samples.length >= 3).length >= 2; }
    train() {
      const ids = [], vecs = [];
      this.classes.forEach((c) => { if (c.samples.length >= 3) c.samples.forEach((v) => { ids.push(c.id); vecs.push(v); }); });
      this.model = ids.length ? { ids, vecs, at: Date.now() } : null;
      this._changed();
      return this.model;
    }
    _predict(e) {
      const m = this.model; if (!m) return null;
      const sims = m.vecs.map((v, i) => { let d = 0; for (let j = 0; j < v.length; j++) d += v[j] * e[j]; return [d, m.ids[i]]; });
      sims.sort((a, b) => b[0] - a[0]);
      const k = Math.min(KNN_K, sims.length), votes = {}, sum = {};
      for (let i = 0; i < k; i++) { const [d, id] = sims[i]; votes[id] = (votes[id] || 0) + 1; sum[id] = (sum[id] || 0) + d; }
      const scores = {};
      this.classes.forEach((c) => { scores[c.id] = Math.round((votes[c.id] || 0) / k * 100); });
      let top = null;
      Object.keys(votes).forEach((id) => { if (!top || votes[id] > votes[top] || (votes[id] === votes[top] && sum[id] > sum[top])) top = id; });
      return { top, conf: top ? scores[top] : 0, scores };
    }
    learnedIs(id) { return !!(this.pred && this.pred.top === id && this.pred.conf >= CONF_MIN); }
    learnedName() {
      if (!this.pred || this.pred.conf < CONF_MIN) return '';
      const c = this.classes.find((q) => q.id === this.pred.top); return c ? c.name : '';
    }
    learnedConf(id) { return this.pred && this.pred.scores[id] !== undefined ? this.pred.scores[id] : 0; }

    /* --- 자세 학습 (관절 위치 + 최근접 이웃) --- */
    addPoseClass(name) { const c = { id: newId('p'), name, samples: [] }; this.poseClasses.push(c); this._changed(); return c; }
    renamePoseClass(id, name) { const c = this.poseClasses.find((q) => q.id === id); if (c) { c.name = name; this._changed(); } }
    removePoseClass(id) { this.poseClasses = this.poseClasses.filter((q) => q.id !== id); this._changed(); }
    clearPoseSamples(id) { const c = this.poseClasses.find((q) => q.id === id); if (c) { c.samples = []; this._changed(); } }
    poseReady() { return this.poseClasses.filter((c) => c.samples.length >= 3).length >= 2; }
    _poseLearn() {
      const f = poseFeature(this.pose);
      if (f && this.poseRecId) {
        const c = this.poseClasses.find((q) => q.id === this.poseRecId);
        if (c && c.samples.length < MAX_SAMPLES) { c.samples.push(f); this._changed('samples'); }
      }
      this.posePred = f && this.poseReady() ? this._posePredict(f) : null;
    }
    _posePredict(f) {
      const all = [];
      this.poseClasses.forEach((c) => {
        if (c.samples.length < 3) return;
        c.samples.forEach((s) => { let d = 0; for (let i = 0; i < s.length; i++) d += (s[i] - f[i]) ** 2; all.push([d, c.id]); });
      });
      all.sort((a, b) => a[0] - b[0]);
      const k = Math.min(KNN_K, all.length), votes = {}, sum = {};
      for (let i = 0; i < k; i++) { const [d, id] = all[i]; votes[id] = (votes[id] || 0) + 1; sum[id] = (sum[id] || 0) + d; }
      const scores = {};
      this.poseClasses.forEach((c) => { scores[c.id] = Math.round((votes[c.id] || 0) / k * 100); });
      let top = null;
      Object.keys(votes).forEach((id) => { if (!top || votes[id] > votes[top] || (votes[id] === votes[top] && sum[id] < sum[top])) top = id; });
      return { top, conf: top ? scores[top] : 0, scores };
    }
    poseIs(id) { return !!(this.posePred && this.posePred.top === id && this.posePred.conf >= CONF_MIN); }
    poseName() {
      if (!this.posePred || this.posePred.conf < CONF_MIN) return '';
      const c = this.poseClasses.find((q) => q.id === this.posePred.top); return c ? c.name : '';
    }
    poseConf(id) { return this.posePred && this.posePred.scores[id] !== undefined ? this.posePred.scores[id] : 0; }

    /* --- 손 모양 학습 (손 관절 위치 + 최근접 이웃) --- */
    addHandClass(name) { const c = { id: newId('h'), name, samples: [] }; this.handClasses.push(c); this._changed(); return c; }
    renameHandClass(id, name) { const c = this.handClasses.find((q) => q.id === id); if (c) { c.name = name; this._changed(); } }
    removeHandClass(id) { this.handClasses = this.handClasses.filter((q) => q.id !== id); this._changed(); }
    clearHandSamples(id) { const c = this.handClasses.find((q) => q.id === id); if (c) { c.samples = []; this._changed(); } }
    handReady() { return this.handClasses.filter((c) => c.samples.length >= 3).length >= 2; }
    _handLearn() {
      const f = handFeature(this.hand && this.hand.lm);
      if (f && this.handRecId) {
        const c = this.handClasses.find((q) => q.id === this.handRecId);
        if (c && c.samples.length < MAX_SAMPLES) { c.samples.push(f); this._changed('samples'); }
      }
      this.handPred = f && this.handReady() ? this._handPredict(f) : null;
    }
    _handPredict(f) {
      const all = [];
      this.handClasses.forEach((c) => {
        if (c.samples.length < 3) return;
        c.samples.forEach((s) => { let d = 0; for (let i = 0; i < s.length; i++) d += (s[i] - f[i]) ** 2; all.push([d, c.id]); });
      });
      all.sort((a, b) => a[0] - b[0]);
      const k = Math.min(KNN_K, all.length), votes = {}, sum = {};
      for (let i = 0; i < k; i++) { const [d, id] = all[i]; votes[id] = (votes[id] || 0) + 1; sum[id] = (sum[id] || 0) + d; }
      const scores = {};
      this.handClasses.forEach((c) => { scores[c.id] = Math.round((votes[c.id] || 0) / k * 100); });
      let top = null;
      Object.keys(votes).forEach((id) => { if (!top || votes[id] > votes[top] || (votes[id] === votes[top] && sum[id] < sum[top])) top = id; });
      return { top, conf: top ? scores[top] : 0, scores };
    }
    handIs(id) { return !!(this.handPred && this.handPred.top === id && this.handPred.conf >= CONF_MIN); }
    handName() {
      if (!this.handPred || this.handPred.conf < CONF_MIN) return '';
      const c = this.handClasses.find((q) => q.id === this.handPred.top); return c ? c.name : '';
    }
    handConf(id) { return this.handPred && this.handPred.scores[id] !== undefined ? this.handPred.scores[id] : 0; }

    /* --- 얼굴 학습 (얼굴을 찾아 잘라 낸 그림의 특징 + 최근접 이웃) --- */
    addFaceClass(name) { const c = { id: newId('f'), name, samples: [] }; this.faceClasses.push(c); this._changed(); return c; }
    renameFaceClass(id, name) { const c = this.faceClasses.find((q) => q.id === id); if (c) { c.name = name; this._changed(); } }
    removeFaceClass(id) { this.faceClasses = this.faceClasses.filter((q) => q.id !== id); this._changed(); }
    clearFaceSamples(id) { const c = this.faceClasses.find((q) => q.id === id); if (c) { c.samples = []; this._changed(); } }
    faceReady() { return this.faceClasses.filter((c) => c.samples.length >= 3).length >= 2; }
    _faceLearn(r) {
      const v = this.video, W = v.videoWidth, H = v.videoHeight;
      const dets = (r && r.detections) || [];
      if (!dets.length || !W) { this.face = null; this.facePred = null; return; }
      // 가장 큰 얼굴 하나
      const d = dets.reduce((a, b) => (b.boundingBox.width * b.boundingBox.height > a.boundingBox.width * a.boundingBox.height ? b : a));
      const box = faceRect(d.boundingBox, W, H);
      const c = this._faceCv.getContext('2d');
      c.drawImage(v, box.x, box.y, box.w, box.h, 0, 0, FACE_SIZE, FACE_SIZE);
      const e = this.tasks.faceemb.embed(this._faceCv);
      const f = e && e.embeddings && e.embeddings[0] && e.embeddings[0].floatEmbedding;
      this.face = { box, feature: f ? Float32Array.from(f) : null };
      if (!f) { this.facePred = null; return; }
      if (this.faceRecId) {
        const k = this.faceClasses.find((q) => q.id === this.faceRecId);
        if (k && k.samples.length < MAX_SAMPLES) { k.samples.push(Float32Array.from(f)); this._changed('samples'); }
      }
      this.facePred = this.faceReady() ? this._facePredict(this.face.feature) : null;
    }
    _facePredict(f) {
      const all = [];
      this.faceClasses.forEach((c) => {
        if (c.samples.length < 3) return;
        c.samples.forEach((s) => { let d = 0; for (let i = 0; i < s.length; i++) d += (s[i] - f[i]) ** 2; all.push([d, c.id]); });
      });
      all.sort((a, b) => a[0] - b[0]);
      const k = Math.min(KNN_K, all.length), votes = {}, sum = {};
      for (let i = 0; i < k; i++) { const [d, id] = all[i]; votes[id] = (votes[id] || 0) + 1; sum[id] = (sum[id] || 0) + d; }
      const scores = {};
      this.faceClasses.forEach((c) => { scores[c.id] = Math.round((votes[c.id] || 0) / k * 100); });
      let top = null;
      Object.keys(votes).forEach((id) => { if (!top || votes[id] > votes[top] || (votes[id] === votes[top] && sum[id] < sum[top])) top = id; });
      return { top, conf: top ? scores[top] : 0, scores };
    }
    faceSeen() { return !!this.face; }
    faceIs(id) { return !!(this.facePred && this.facePred.top === id && this.facePred.conf >= CONF_MIN); }
    faceName() {
      if (!this.facePred || this.facePred.conf < CONF_MIN) return '';
      const c = this.faceClasses.find((q) => q.id === this.facePred.top); return c ? c.name : '';
    }
    faceConf(id) { return this.facePred && this.facePred.scores[id] !== undefined ? this.facePred.scores[id] : 0; }

    /* --- 색 학습: 화면 가운데 네모의 색을 잰다 --- */
    sampleCenterColor() {
      if (!this.on) return null;
      const c = this._wctx, W = 80, H = 60;
      c.save(); c.scale(-1, 1); c.drawImage(this.video, -W, 0, W, H); c.restore();
      const px = c.getImageData(W * 0.4, H * 0.375, W * 0.2, H * 0.25).data;
      let sx = 0, sy = 0, n = 0; const ss = [], vs = []; let rr = 0, gg = 0, bb = 0;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
        rr += px[i]; gg += px[i + 1]; bb += px[i + 2];
        if (d < 0.05) continue;
        let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h = (h * 60 + 360) % 360;
        sx += Math.cos(h * Math.PI / 180); sy += Math.sin(h * Math.PI / 180); n++;
        ss.push(d / mx); vs.push(mx);
      }
      const cnt = px.length / 4;
      const rgb = `rgb(${Math.round(rr / cnt)},${Math.round(gg / cnt)},${Math.round(bb / cnt)})`;
      if (n < cnt * 0.5) return { ok: false, rgb };
      ss.sort((a, b) => a - b); vs.sort((a, b) => a - b);
      const med = (a) => a[a.length >> 1];
      const s = med(ss), v = med(vs);
      if (s < 0.2) return { ok: false, rgb, s, v };
      const h = Math.round((Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360);
      return { ok: true, h, s: r1(s), v: r1(v), rgb, hr: 14, smin: Math.round(Math.max(0.2, s * 0.55) * 100) / 100, vmin: Math.round(Math.max(0.15, v * 0.45) * 100) / 100 };
    }
    addColor(name, sample) {
      const c = { id: newId('c'), name, h: sample.h, hr: sample.hr, smin: sample.smin, vmin: sample.vmin, rgb: sample.rgb };
      this.learnedColors.push(c); this._changed(); return c;
    }
    updateColor(id, patch) { const c = this.learnedColors.find((q) => q.id === id); if (c) { Object.assign(c, patch); this._changed(); } }
    removeColor(id) { this.learnedColors = this.learnedColors.filter((q) => q.id !== id); this._changed(); }

    /* --- 저장 형식 (프로젝트 파일 · Python 학습 파일 공용) --- */
    exportLearning() {
      return {
        format: 'wedomakers-learning', version: 1, model: 'mobilenet_v3_small',
        trained: !!this.model,
        classes: this.classes.map((c) => ({ id: c.id, name: c.name, samples: c.samples.map(encodeVec), thumbs: c.thumbs })),
        colors: this.learnedColors.map((c) => Object.assign({}, c)),
        poses: this.poseClasses.map((c) => ({ id: c.id, name: c.name, samples: c.samples.map((v) => Array.from(v, (x) => Math.round(x * 1000) / 1000)) })),
        hands: this.handClasses.map((c) => ({ id: c.id, name: c.name, samples: c.samples.map((v) => Array.from(v, (x) => Math.round(x * 1000) / 1000)) })),
        faces: this.faceClasses.map((c) => ({ id: c.id, name: c.name, samples: c.samples.map(encodeVec) })) // 얼굴 사진 없이 특징 숫자만
      };
    }
    importLearning(o) {
      this.classes = []; this.learnedColors = []; this.model = null; this.pred = null;
      this.poseClasses = []; this.posePred = null; this.handClasses = []; this.handPred = null; this.faceClasses = []; this.facePred = null;
      if (o && o.format === 'wedomakers-learning') {
        // 파일(남이 준 프로젝트일 수 있음)에서 온 값은 화면 HTML 에 들어가므로 형식을 검사해서 받음
        const arr = (x) => (Array.isArray(x) ? x : []);
        const id = (x, p) => (typeof x === 'string' && /^[\w-]{1,40}$/.test(x) ? x : newId(p));
        const name = (x) => String(x == null ? '?' : x).slice(0, 40);
        const num = (x, lo, hi, d) => (Number.isFinite(+x) ? Math.min(hi, Math.max(lo, +x)) : d);
        const vecs = (list) => arr(list).slice(0, MAX_SAMPLES).map((v) => Float32Array.from(arr(v), (x) => +x || 0));
        const thumb = (u) => typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u);
        const rgb = (x) => { const m = /^rgb\((\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\)$/.exec(String(x || '')); return m ? `rgb(${m[1] & 255},${m[2] & 255},${m[3] & 255})` : 'rgb(128,128,128)'; };
        this.handClasses = arr(o.hands).map((c) => ({ id: id(c && c.id, 'h'), name: name(c && c.name), samples: vecs(c && c.samples) }));
        this.poseClasses = arr(o.poses).map((c) => ({ id: id(c && c.id, 'p'), name: name(c && c.name), samples: vecs(c && c.samples) }));
        this.faceClasses = arr(o.faces).map((c) => ({ id: id(c && c.id, 'f'), name: name(c && c.name), samples: arr(c && c.samples).slice(0, MAX_SAMPLES).map((b) => { try { return decodeVec(String(b)); } catch (e) { return null; } }).filter(Boolean) }));
        this.classes = arr(o.classes).map((c) => ({ id: id(c && c.id, 'k'), name: name(c && c.name), samples: arr(c && c.samples).slice(0, MAX_SAMPLES).map((b) => { try { return decodeVec(String(b)); } catch (e) { return null; } }).filter(Boolean), thumbs: arr(c && c.thumbs).filter(thumb).slice(0, 12) }));
        this.learnedColors = arr(o.colors).filter((c) => c && typeof c === 'object').map((c) => ({
          id: id(c.id, 'c'), name: name(c.name), h: num(c.h, 0, 360, 0), hr: num(c.hr, 1, 90, 15), smin: num(c.smin, 0, 1, 0.3), vmin: num(c.vmin, 0, 1, 0.2), rgb: rgb(c.rgb),
        }));
        if (o.trained) this.train();
      }
      this._changed();
    }
    hasLearning() { return this.classes.length > 0 || this.learnedColors.length > 0 || this.poseClasses.length > 0 || this.handClasses.length > 0 || this.faceClasses.length > 0; }
    _changed(kind) { this.dispatchEvent(new CustomEvent('learning', { detail: kind || '' })); }

    summary() {
      return {
        person: this.want.pose ? this.personSeen() : null,
        gesture: this.want.hand ? (this.hand ? this.hand.gesture : null) : undefined,
        fingers: this.want.hand && this.hand ? this.fingerCount() : null,
        objects: this.want.object ? [...new Set(this.objects.map((o) => o.name))] : undefined,
        colors: this.want.color ? Object.keys(this.colors).filter((k) => this.colors[k].seen) : undefined
      };
    }
  }

  window.WeCam = { Camera, BODY, CONF_MIN, poseFeature, handFeature };
})();
