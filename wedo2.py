"""
wedo2.py — LEGO WeDo 2.0 허브를 Python 으로 제어하는 라이브러리
(위두 메이커스에서 생성한 Python 코드를 그대로 실행하기 위한 짝 라이브러리)

필요: Python 3.9+, `pip install bleak`
     키보드 블록을 쓰면 `pip install pynput`
     AI 카메라 블록을 쓰면 `pip install mediapipe opencv-python`
사용 예:

    from wedo2 import *

    @on_start
    def main():
        light_color(GREEN)
        motor_on_for(1, 2)

    run()
"""
import asyncio
import sys
import threading
import time

try:
    from bleak import BleakClient, BleakScanner
except ImportError:  # pragma: no cover
    sys.exit("bleak 패키지가 필요합니다.  pip install bleak  를 먼저 실행하세요.")

__all__ = [
    "on_start", "on_button", "on_key", "when", "run", "is_key_pressed",
    "Hub", "on_message", "send_message", "send_message_and_wait",
    "motor_on", "motor_off", "motor_on_for", "motor_power", "motor_direction", "motor_reverse",
    "light_color", "light_rgb", "light_off", "play_tone", "stop_sound",
    "distance", "is_tilted", "tilt_angle", "is_button_pressed", "timer", "reset_timer",
    "wait", "wait_until", "stop_all",
    "ALL", "CLOCKWISE", "COUNTERCLOCKWISE", "UP", "DOWN", "LEFT", "RIGHT", "ANY",
    "RED", "ORANGE", "YELLOW", "GREEN", "CYAN", "BLUE", "PURPLE", "PINK", "WHITE",
    # AI 카메라
    "BOTH", "is_person_seen", "is_arm_up", "body_x", "body_y", "elbow_angle", "shoulder_tilt",
    "is_hand_seen", "is_gesture", "finger_count", "hand_x", "hand_y",
    "is_object_seen", "object_x", "object_y", "object_count",
    "is_color_seen", "color_x", "color_y", "color_size",
    # AI 학습
    "load_learning", "learn_color", "is_learned", "learned_name", "learned_confidence",
    "is_pose", "pose_name", "pose_confidence",
    "is_hand_shape", "hand_shape_name", "hand_shape_confidence",
    "is_face_seen", "is_face", "face_name", "face_confidence",
    # 리스트
    "list_add", "list_insert", "list_replace", "list_delete", "list_item", "list_length", "list_contains",
    "list_index", "list_sum", "list_average", "list_max", "list_min", "list_items", "list_from_text",
]

# ---------------------------------------------------------------- 상수
ALL = 0
CLOCKWISE, COUNTERCLOCKWISE = 1, -1
UP, DOWN, LEFT, RIGHT, ANY = "UP", "DOWN", "LEFT", "RIGHT", "ANY"
BOTH = "BOTH"
RED = (255, 0, 0)
ORANGE = (255, 70, 0)
YELLOW = (255, 190, 0)
GREEN = (0, 255, 0)
CYAN = (0, 200, 255)
BLUE = (0, 0, 255)
PURPLE = (140, 0, 255)
PINK = (255, 0, 110)
WHITE = (255, 255, 255)


def _u(short):
    return f"0000{short}-1212-efde-1523-785feabcd123"


SVC_DEVICE = _u("1523")
CH_BUTTON = _u("1526")
CH_ATTACHED_IO = _u("1527")
CH_INPUT_VALUES = _u("1560")
CH_INPUT_COMMAND = _u("1563")
CH_OUTPUT_COMMAND = _u("1565")
DEV_MOTOR, DEV_LED, DEV_TILT, DEV_DISTANCE = 1, 23, 34, 35
TILT_THRESHOLD = 15


class _Stopped(Exception):
    pass


# ---------------------------------------------------------------- 허브 연결 (백그라운드 이벤트 루프)
class _Loop:
    """BLE 통신용 백그라운드 이벤트 루프 (허브 여러 대가 함께 씀)"""
    loop = None

    @classmethod
    def get(cls):
        if cls.loop is None:
            cls.loop = asyncio.new_event_loop()
            threading.Thread(target=cls.loop.run_forever, daemon=True).start()
        return cls.loop


_HUB_COLORS = [(0, 0, 255), (0, 255, 0), (140, 0, 255), (255, 190, 0), (0, 200, 255), (255, 255, 255)]
_ORDINAL = {1: "첫 번째", 2: "두 번째", 3: "세 번째", 4: "네 번째", 5: "다섯 번째", 6: "여섯 번째"}


class _Conn:
    """허브 한 대와의 블루투스 연결"""
    def __init__(self, index):
        self.index = index
        self.loop = _Loop.get()
        self.client = None
        self.address = None
        self.ports = {1: None, 2: None}
        self.distance = 0
        self.tilt_x = 0
        self.tilt_y = 0
        self.button = False
        self.lock = threading.Lock()
        self.color = _HUB_COLORS[(index - 1) % len(_HUB_COLORS)]
        self.last = {6: [6, 4, 3, *self.color]}  # 연결 직후 LED 는 허브 번호 색 (허브 1 파랑)

    def call(self, coro, timeout=20):
        return asyncio.run_coroutine_threadsafe(coro, self.loop).result(timeout)

    async def _connect(self, timeout, exclude=(), name=None, many=False):
        if many:
            print(f"허브 {self.index} 을(를) 찾는 중… ({_ORDINAL.get(self.index, str(self.index))} 허브의 초록 버튼을 눌러 주세요)")
        else:
            print("WeDo 2.0 허브를 찾는 중… (허브의 초록 버튼을 눌러 주세요)")

        def match(d, adv):
            if SVC_DEVICE.lower() not in [u.lower() for u in (adv.service_uuids or [])]:
                return False
            if d.address in exclude:
                return False
            return name is None or (d.name or adv.local_name or "") == name

        dev = await BleakScanner.find_device_by_filter(match, timeout=timeout)
        if dev is None:
            raise RuntimeError(f"허브 {self.index} 을(를) 찾지 못했습니다. 허브 버튼을 누르고 다시 실행하세요."
                               if many else "허브를 찾지 못했습니다. 허브 버튼을 누르고 다시 실행하세요.")
        self.address = dev.address
        self.client = BleakClient(dev)
        await self.client.connect()
        await self.client.start_notify(CH_INPUT_VALUES, self._on_input)
        await self.client.start_notify(CH_ATTACHED_IO, self._on_attached)
        try:
            await self.client.start_notify(CH_BUTTON, self._on_button)
        except Exception:
            pass
        await self._write(CH_INPUT_COMMAND, [1, 2, 6, DEV_LED, 1, 1, 0, 0, 0, 0, 0])  # LED → RGB 모드
        await self._write(CH_OUTPUT_COMMAND, [6, 4, 3, *self.color])  # 연결됨 표시: 허브 번호 색
        await asyncio.sleep(0.5)  # 포트 정보 수신 대기
        print(f"연결됨{f' (허브 {self.index})' if many else ''}: {dev.name or dev.address}")

    async def _write(self, char, data):
        await self.client.write_gatt_char(char, bytes(data))

    def _on_attached(self, _sender, data):
        port = data[0]
        if port not in (1, 2):
            return
        dtype = data[3] if data[1] == 1 and len(data) > 3 else None
        self.ports[port] = dtype
        if dtype == DEV_DISTANCE:
            self.loop.create_task(self._write(CH_INPUT_COMMAND, [1, 2, port, DEV_DISTANCE, 0, 1, 0, 0, 0, 1, 1]))
        elif dtype == DEV_TILT:
            self.loop.create_task(self._write(CH_INPUT_COMMAND, [1, 2, port, DEV_TILT, 0, 1, 0, 0, 0, 0, 1]))

    def _on_input(self, _sender, data):
        if len(data) < 3:
            return
        dtype = self.ports.get(data[1])
        if dtype == DEV_DISTANCE:
            self.distance = min(100, data[2])  # 센서가 0~100 (10 단위) 백분율로 보냄
        elif dtype == DEV_TILT and len(data) >= 4:
            self.tilt_x, self.tilt_y = data[2], data[3]

    def _on_button(self, _sender, data):
        self.button = data[0] == 1

    @property
    def connected(self):
        return bool(self.client and self.client.is_connected)

    def output(self, data):
        if not self.connected:
            return
        # 모터·LED 는 같은 값이면 다시 보내지 않는다 (반복문 안에서 BLE 과부하 방지)
        key = data[0] if data[0] in (1, 2, 6) else None
        with self.lock:
            if key is not None and self.last.get(key) == list(data):
                return
            if key is not None:
                self.last[key] = list(data)
            self.call(self._write(CH_OUTPUT_COMMAND, data))

    def disconnect(self):
        if self.connected:
            try:
                self.call(self.client.disconnect(), timeout=5)
            except Exception:
                pass


_hubs = {}  # 번호 → Hub
_running = threading.Event()
_handlers = {"start": [], "button": [], "when": [], "key": [], "msg": []}
_t0 = time.monotonic()
_keys = set()
_key_events = []  # 눌린 키 이름 대기열 (메인 루프에서 처리)
_key_listener = None


def _check():
    if not _running.is_set():
        raise _Stopped()


def _ports(p):
    return [1, 2] if int(p) == 0 else [max(1, min(2, int(p)))]


class Hub:
    """WeDo 2.0 허브 한 대.  허브 1 은 motor_on(…) 처럼 함수 이름만으로,
    허브 2 부터는  hub2 = Hub(2)  로 만든 뒤  hub2.motor_on(…)  처럼 씁니다.
    run() 을 하면 번호 순서대로 허브를 하나씩 찾습니다 (그 허브의 버튼을 눌러 주세요).
    name="허브 이름" 을 주면 그 이름의 허브만 연결합니다."""

    def __init__(self, index=1, name=None):
        index = int(index)
        if index < 1 or index > len(_HUB_COLORS):
            raise ValueError(f"허브 번호는 1~{len(_HUB_COLORS)} 입니다")
        self.index = index
        self.name = name
        self._conn = _Conn(index)
        self._m_power = {1: 100, 2: 100}
        self._m_dir = {1: 1, 2: 1}
        self._m_on = {1: False, 2: False}
        _hubs[index] = self

    def __repr__(self):
        return f"Hub({self.index})"

    # --- 모터
    def _send_motor(self, port):
        if not self._m_on[port]:
            val = 0
        else:
            p = max(0, min(100, float(self._m_power[port])))
            val = 0 if p == 0 else round(10 + (p - 1) * 90 / 99)
            val *= self._m_dir[port]
        self._conn.output([port, 1, 1, int(val) & 0xFF])

    def motor_on(self, port=ALL):
        _check()
        for k in _ports(port):
            self._m_on[k] = True
            self._send_motor(k)

    def motor_off(self, port=ALL):
        _check()
        for k in _ports(port):
            self._m_on[k] = False
            self._conn.output([k, 1, 1, 127])  # 브레이크

    def motor_on_for(self, port, seconds):
        self.motor_on(port)
        wait(seconds)
        self.motor_off(port)

    def motor_power(self, port, power):
        _check()
        for k in _ports(port):
            self._m_power[k] = max(0, min(100, float(power)))
            if self._m_on[k]:
                self._send_motor(k)

    def motor_direction(self, port, direction):
        _check()
        for k in _ports(port):
            self._m_dir[k] = -1 if float(direction) < 0 else 1
            if self._m_on[k]:
                self._send_motor(k)

    def motor_reverse(self, port=ALL):
        _check()
        for k in _ports(port):
            self._m_dir[k] *= -1
            if self._m_on[k]:
                self._send_motor(k)

    # --- 불빛 · 소리
    def light_rgb(self, r, g, b):
        _check()
        c = [max(0, min(255, int(round(float(x))))) for x in (r, g, b)]
        self._conn.output([6, 4, 3] + c)

    def light_color(self, color):
        self.light_rgb(*color)

    def light_off(self):
        self.light_rgb(0, 0, 0)

    def play_tone(self, frequency, seconds):
        _check()
        f = max(20, min(20000, int(round(float(frequency)))))
        ms = max(0, min(65535, int(round(float(seconds) * 1000))))
        self._conn.output([5, 2, 4, f & 0xFF, (f >> 8) & 0xFF, ms & 0xFF, (ms >> 8) & 0xFF])
        wait(ms / 1000)

    def stop_sound(self):
        _check()
        self._conn.output([5, 3, 0])

    # --- 센서
    def distance(self):
        return round(self._conn.distance)

    def tilt_angle(self, direction):
        x, y = self._conn.tilt_x, self._conn.tilt_y
        if direction == UP:
            return 256 - y if y > 45 else -y
        if direction == DOWN:
            return y - 256 if y > 45 else y
        if direction == LEFT:
            return 256 - x if x > 45 else -x
        if direction == RIGHT:
            return x - 256 if x > 45 else x
        return 0

    def is_tilted(self, direction=ANY):
        if direction == ANY:
            return any(self.tilt_angle(d) >= TILT_THRESHOLD for d in (UP, DOWN, LEFT, RIGHT))
        return self.tilt_angle(direction) >= TILT_THRESHOLD

    def is_button_pressed(self):
        return bool(self._conn.button)

    # --- 이벤트
    def on_button(self, fn):
        """@hub2.on_button — 이 허브의 버튼을 누를 때마다 실행"""
        _handlers["button"].append({"fn": fn, "busy": False, "hub": self, "prev": False})
        return fn

    def _all_stop(self):
        for k in (1, 2):
            self._m_on[k] = False
            try:
                self._conn.output([k, 1, 1, 0])
            except Exception:  # noqa: BLE001
                pass
        try:
            self._conn.output([5, 3, 0])
        except Exception:  # noqa: BLE001
            pass


def _h1():
    return _hubs.get(1) or Hub(1)


# ---------------------------------------------------------------- 블록과 1:1 로 대응하는 함수 (허브 1)
def motor_on(port=ALL):
    _h1().motor_on(port)


def motor_off(port=ALL):
    _h1().motor_off(port)


def motor_on_for(port, seconds):
    _h1().motor_on_for(port, seconds)


def motor_power(port, power):
    _h1().motor_power(port, power)


def motor_direction(port, direction):
    _h1().motor_direction(port, direction)


def motor_reverse(port=ALL):
    _h1().motor_reverse(port)


def light_rgb(r, g, b):
    _h1().light_rgb(r, g, b)


def light_color(color):
    _h1().light_color(color)


def light_off():
    _h1().light_off()


def play_tone(frequency, seconds):
    _h1().play_tone(frequency, seconds)


def stop_sound():
    _h1().stop_sound()


def distance():
    return _h1().distance()


def tilt_angle(direction):
    return _h1().tilt_angle(direction)


def is_tilted(direction=ANY):
    return _h1().is_tilted(direction)


def is_button_pressed():
    return _h1().is_button_pressed()


# ---------------------------------------------------------------- 리스트 (번호는 1부터 · 없는 번호는 0 / 무시)
def _lst(l):
    return l if isinstance(l, list) else []


def _num(i):
    try:
        return int(float(i))
    except (TypeError, ValueError):
        return 0


def list_add(l, x):
    l = _lst(l)
    l.append(x)
    return l


def list_insert(l, i, x):
    l = _lst(l)
    l.insert(max(0, min(len(l), _num(i) - 1)), x)
    return l


def list_replace(l, i, x):
    l = _lst(l)
    i = _num(i)
    if 1 <= i <= len(l):
        l[i - 1] = x
    return l


def list_delete(l, i):
    l = _lst(l)
    i = _num(i)
    if 1 <= i <= len(l):
        del l[i - 1]
    return l


def list_item(l, i):
    l = _lst(l)
    i = _num(i)
    return l[i - 1] if 1 <= i <= len(l) else 0


def list_length(l):
    return len(_lst(l))


def _same(a, b):
    return a == b or (type(a) != type(b) and str(a) == str(b))


def list_contains(l, x):
    return any(_same(y, x) for y in _lst(l))


def list_index(l, x):
    for k, y in enumerate(_lst(l)):
        if _same(y, x):
            return k + 1
    return 0


def _nums(l):
    return [y for y in _lst(l) if isinstance(y, (int, float)) and not isinstance(y, bool)]


def list_sum(l):
    return sum(_nums(l))


def list_average(l):
    a = _nums(l)
    return sum(a) / len(a) if a else 0


def list_max(l):
    a = _nums(l)
    return max(a) if a else 0


def list_min(l):
    a = _nums(l)
    return min(a) if a else 0


def list_items(l):
    return list(_lst(l))


def list_from_text(s):
    out = []
    for w in str(s).split(','):
        w = w.strip()
        if not w:
            continue
        try:
            out.append(int(w))
        except ValueError:
            try:
                out.append(float(w))
            except ValueError:
                out.append(w)
    return out


# ---------------------------------------------------------------- PC 키보드
def _key_name(key):
    """pynput 키 → 블록에서 쓰는 이름 ('space', 'up', 'a', '1' …). 한/영 상태와 무관하게 동작."""
    from pynput import keyboard as kb
    special = {kb.Key.space: "space", kb.Key.enter: "enter", kb.Key.up: "up",
               kb.Key.down: "down", kb.Key.left: "left", kb.Key.right: "right"}
    if key in special:
        return special[key]
    vk = getattr(key, "vk", None)
    if vk is not None:
        if 65 <= vk <= 90:   # Windows 가상키 A~Z
            return chr(vk).lower()
        if 48 <= vk <= 57:
            return chr(vk)
        if 96 <= vk <= 105:  # 숫자 키패드
            return str(vk - 96)
    ch = getattr(key, "char", None)
    if ch and ch.isascii() and ch.isalnum():
        return ch.lower()
    return None


def _start_keyboard():
    global _key_listener
    if _key_listener is not None:
        return
    try:
        from pynput import keyboard as kb
    except ImportError:
        print("키보드 블록을 쓰려면  pip install pynput  을 먼저 실행하세요.")
        return

    def press(key):
        k = _key_name(key)
        if k and k not in _keys:
            _keys.add(k)
            _key_events.append(k)

    def release(key):
        _keys.discard(_key_name(key))

    _key_listener = kb.Listener(on_press=press, on_release=release)
    _key_listener.daemon = True
    _key_listener.start()


def is_key_pressed(key="any"):
    _start_keyboard()
    return bool(_keys) if key == "any" else key in _keys


def timer():
    return round(time.monotonic() - _t0, 2)


def reset_timer():
    global _t0
    _t0 = time.monotonic()


def wait(seconds):
    _check()
    end = time.monotonic() + max(0.0, float(seconds))
    while True:
        left = end - time.monotonic()
        if left <= 0:
            break
        time.sleep(min(left, 0.04))
        _check()


def wait_until(condition):
    _check()
    while not condition():
        time.sleep(0.02)
        _check()


def stop_all():
    _running.clear()
    raise _Stopped()



# ---------------------------------------------------------------- AI 카메라 (mediapipe + opencv)
# 웹의 위두 메이커스와 같은 규칙: 거울 화면 기준 x 0(왼쪽)~100(오른쪽), y 0(아래)~100(위), 안 보이면 -1
_MODEL_URLS = {
    "pose": "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    "hand": "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
    "object": "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite",
    "learn": "https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite",
    "face": "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
}
_FACE_SIZE, _FACE_PAD = 112, 1.4   # 웹과 같은 얼굴 자르기
_KNN_K, _CONF_MIN = 7, 60
_learn_classes = []   # [(name, numpy 배열 N×D)]
_learn_colors = {}    # name → (hue, hue_range, min_s, min_v)
_learn_poses = []     # [(name, numpy 배열 N×26)]  자세 학습
_learn_hands = []     # [(name, numpy 배열 N×42)]  손 모양 학습
_learn_faces = []     # [(name, numpy 배열 N×D)]  얼굴 학습 (사진 없이 특징 숫자만)
_POSE_PTS = (0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28)
_BODY = {"NOSE": 0, "LEFT_SHOULDER": 11, "RIGHT_SHOULDER": 12, "LEFT_ELBOW": 13, "RIGHT_ELBOW": 14,
         "LEFT_WRIST": 15, "RIGHT_WRIST": 16, "LEFT_HIP": 23, "RIGHT_HIP": 24, "LEFT_KNEE": 25,
         "RIGHT_KNEE": 26, "LEFT_ANKLE": 27, "RIGHT_ANKLE": 28}
_POSE_LINES = [(11, 12), (11, 13), (13, 15), (12, 14), (14, 16), (11, 23), (12, 24), (23, 24),
               (23, 25), (25, 27), (24, 26), (26, 28)]
_HAND_LINES = [(0, 1), (1, 2), (2, 3), (3, 4), (0, 5), (5, 6), (6, 7), (7, 8), (5, 9), (9, 10), (10, 11),
               (11, 12), (9, 13), (13, 14), (14, 15), (15, 16), (13, 17), (17, 18), (18, 19), (19, 20), (0, 17)]
_COLOR_RULES = {  # H 0~360, S·V 0~1
    "red": lambda h, s, v: ((h < 15) | (h > 340)) & (s > 0.5) & (v > 0.3),
    "green": lambda h, s, v: (h > 85) & (h < 160) & (s > 0.4) & (v > 0.25),
    "blue": lambda h, s, v: (h > 195) & (h < 255) & (s > 0.45) & (v > 0.25),
    "yellow": lambda h, s, v: (h > 42) & (h < 68) & (s > 0.45) & (v > 0.45),
}


class _Camera:
    def __init__(self):
        self.lock = threading.Lock()
        self.cap = None
        self.tasks = {}
        self.want = set()
        self.pose = None
        self.hand = None      # (landmarks, gesture)
        self.objects = []     # dict(name, x, y, score, box)
        self.colors = {}
        self.view = None
        self.thread = None
        self.closed = False
        self.done = set()   # 한 번 이상 처리된 기능
        self.pred = None     # (클래스 이름, 확신도 %, {이름: %})
        self.pose_pred = None  # 자세 학습 결과 (같은 형식)
        self.hand_pred = None  # 손 모양 학습 결과 (같은 형식)
        self.face = None       # 찾은 얼굴 상자 (x, y, w, h) — 원본 영상 좌표
        self.face_pred = None  # 얼굴 학습 결과 (같은 형식)

    # --- 준비 ---
    def _libs(self):
        try:
            import cv2  # noqa: F401
            import mediapipe  # noqa: F401
        except ImportError:
            raise SystemExit("AI 카메라 블록을 쓰려면  pip install mediapipe opencv-python  을 먼저 실행하세요.")

    def _model(self, mode):
        import os
        import urllib.request
        folder = os.path.join(os.path.expanduser("~"), ".wedo2_models")
        os.makedirs(folder, exist_ok=True)
        path = os.path.join(folder, _MODEL_URLS[mode].rsplit("/", 1)[1])
        if not os.path.exists(path):
            print(f"AI 모델 받는 중… ({mode})")
            urllib.request.urlretrieve(_MODEL_URLS[mode], path + ".part")
            os.replace(path + ".part", path)
        return path

    def need(self, mode):
        if mode == "posel":
            # 자세 학습은 스켈레톤 모델을 같이 씀
            self.need("pose")
            self.want.add("posel")
            return
        if mode == "handl":
            # 손 모양 학습은 손 모델을 같이 씀
            self.need("hand")
            self.want.add("handl")
            return
        if mode == "facel":
            # 얼굴 학습: 얼굴 찾기(face) + 잘라 낸 얼굴의 특징 추출(faceemb)
            self.need("face")
            self.want.add("facel")
            return
        if mode in self.want or self.closed:
            return
        self._libs()
        with self.lock:
            if mode in self.want:
                return
            import cv2
            from mediapipe.tasks import python as mpt
            from mediapipe.tasks.python import vision
            if self.cap is None:
                self.cap = cv2.VideoCapture(0)
                if not self.cap.isOpened():
                    raise RuntimeError("카메라를 열 수 없습니다.")
            if mode != "color":
                base = mpt.BaseOptions(model_asset_path=self._model(mode))
                video = vision.RunningMode.VIDEO
                if mode == "pose":
                    self.tasks[mode] = vision.PoseLandmarker.create_from_options(
                        vision.PoseLandmarkerOptions(base_options=base, running_mode=video, num_poses=1))
                elif mode == "hand":
                    self.tasks[mode] = vision.GestureRecognizer.create_from_options(
                        vision.GestureRecognizerOptions(base_options=base, running_mode=video, num_hands=1))
                elif mode == "learn":
                    self.tasks[mode] = vision.ImageEmbedder.create_from_options(
                        vision.ImageEmbedderOptions(base_options=base, running_mode=video, l2_normalize=True, quantize=False))
                elif mode == "face":
                    self.tasks[mode] = vision.FaceDetector.create_from_options(
                        vision.FaceDetectorOptions(base_options=base, running_mode=video, min_detection_confidence=0.5))
                    self.tasks["faceemb"] = vision.ImageEmbedder.create_from_options(
                        vision.ImageEmbedderOptions(base_options=mpt.BaseOptions(model_asset_path=self._model("learn")),
                                                    running_mode=vision.RunningMode.IMAGE, l2_normalize=True, quantize=False))
                else:
                    self.tasks[mode] = vision.ObjectDetector.create_from_options(
                        vision.ObjectDetectorOptions(base_options=base, running_mode=video,
                                                     score_threshold=0.4, max_results=8))
            self.want.add(mode)
            if self.thread is None:
                self.thread = threading.Thread(target=self._loop, daemon=True)
                self.thread.start()
        # 이 기능의 첫 결과가 나올 때까지 기다린다 (최대 5초)
        end = time.monotonic() + 5
        while mode not in self.done and time.monotonic() < end and not self.closed:
            time.sleep(0.02)

    # --- 매 프레임 ---
    def _loop(self):
        import cv2
        import numpy as np
        import mediapipe as mp
        turn = 0
        last_ts = 0
        while not self.closed:
            ok, frame = self.cap.read()
            if not ok:
                time.sleep(0.02)
                continue
            ts = max(last_ts + 1, int(time.monotonic() * 1000))
            last_ts = ts
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            heavy = [m for m in ("pose", "hand", "object", "learn", "face") if m in self.want]
            pick = heavy[turn % len(heavy)] if heavy else None
            turn += 1
            try:
                if pick == "pose":
                    r = self.tasks["pose"].detect_for_video(image, ts)
                    self.pose = r.pose_landmarks[0] if r.pose_landmarks else None
                    if "posel" in self.want:
                        f = _pose_feature(self.pose)
                        self.pose_pred = _pose_knn(f) if f is not None else None
                    self.done.add("pose")
                elif pick == "hand":
                    r = self.tasks["hand"].recognize_for_video(image, ts)
                    if r.hand_landmarks:
                        g = r.gestures[0][0].category_name if r.gestures and r.gestures[0] else "None"
                        self.hand = (r.hand_landmarks[0], g)
                    else:
                        self.hand = None
                    if "handl" in self.want:
                        f = _hand_feature(self.hand[0]) if self.hand else None
                        self.hand_pred = _vec_knn(_learn_hands, f) if f is not None else None
                    self.done.add("hand")
                elif pick == "face":
                    r = self.tasks["face"].detect_for_video(image, ts)
                    if r.detections:
                        h, w = rgb.shape[:2]
                        b = max(r.detections, key=lambda d: d.bounding_box.width * d.bounding_box.height).bounding_box
                        cx, cy = b.origin_x + b.width / 2, b.origin_y + b.height / 2
                        side = max(b.width, b.height) * _FACE_PAD
                        x0, y0 = max(0, round(cx - side / 2)), max(0, round(cy - side / 2))
                        x1, y1 = min(w, round(cx + side / 2)), min(h, round(cy + side / 2))
                        crop = np.ascontiguousarray(cv2.resize(rgb[y0:y1, x0:x1], (_FACE_SIZE, _FACE_SIZE), interpolation=cv2.INTER_AREA))
                        e = self.tasks["faceemb"].embed(mp.Image(image_format=mp.ImageFormat.SRGB, data=crop))
                        self.face = (x0, y0, x1 - x0, y1 - y0)
                        if e.embeddings and _learn_faces:
                            f = np.asarray(e.embeddings[0].embedding, dtype=np.float32)
                            self.face_pred = _vec_knn(_learn_faces, f)
                        else:
                            self.face_pred = None
                    else:
                        self.face, self.face_pred = None, None
                    self.done.add("face")
                elif pick == "learn":
                    r = self.tasks["learn"].embed_for_video(image, ts)
                    if r.embeddings:
                        self.pred = _knn(np.asarray(r.embeddings[0].embedding, dtype=np.float32))
                    self.done.add("learn")
                elif pick == "object":
                    r = self.tasks["object"].detect_for_video(image, ts)
                    h, w = frame.shape[:2]
                    objs = []
                    for d in r.detections:
                        b, c = d.bounding_box, d.categories[0]
                        cx, cy = (b.origin_x + b.width / 2) / w, (b.origin_y + b.height / 2) / h
                        objs.append({"name": c.category_name, "score": c.score,
                                     "x": round((1 - cx) * 100, 1), "y": round((1 - cy) * 100, 1),
                                     "box": (b.origin_x, b.origin_y, b.width, b.height)})
                    self.objects = objs
                    self.done.add("object")
            except Exception:  # noqa: BLE001
                pass
            if "color" in self.want or _learn_colors:
                small = cv2.flip(cv2.resize(frame, (80, 60)), 1)
                hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV).astype(np.float32)
                H, S, V = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
                ys, xs = np.mgrid[0:60, 0:80]
                out = {}
                rules = dict(_COLOR_RULES)
                for nm, (hue, hr, smin, vmin) in _learn_colors.items():
                    dist = np.abs(H - hue) % 360
                    dist = np.minimum(dist, 360 - dist)
                    rules[nm] = (lambda d, r, a, b: (lambda h, s, v: (d <= r) & (s >= a) & (v >= b)))(dist, hr, smin, vmin)
                for k, rule in rules.items():
                    m = rule(H, S, V)
                    n = int(m.sum())
                    size = round(n / 4800 * 100, 1)
                    if size >= 1.5:
                        out[k] = {"seen": True, "x": round(xs[m].mean() / 79 * 100, 1),
                                  "y": round(100 - ys[m].mean() / 59 * 100, 1), "size": size}
                    else:
                        out[k] = {"seen": False, "x": -1, "y": -1, "size": size}
                self.colors = out
                self.done.add("color")
            self.view = self._draw(frame)

    def _draw(self, frame):
        import cv2
        h, w = frame.shape[:2]
        img = cv2.flip(frame, 1)
        P = lambda lm: (int((1 - lm.x) * w), int(lm.y * h))  # noqa: E731
        if self.pose:
            for a, b in _POSE_LINES:
                if self.pose[a].visibility > 0.4 and self.pose[b].visibility > 0.4:
                    cv2.line(img, P(self.pose[a]), P(self.pose[b]), (255, 229, 0), 3)
            for i in _BODY.values():
                if self.pose[i].visibility > 0.4:
                    cv2.circle(img, P(self.pose[i]), 5, (255, 255, 255), -1)
        if self.hand:
            lm = self.hand[0]
            for a, b in _HAND_LINES:
                cv2.line(img, P(lm[a]), P(lm[b]), (10, 214, 255), 2)
            cv2.putText(img, self.hand[1], (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (10, 214, 255), 2)
        if self.pred and self.pred[0]:
            cv2.putText(img, f"{self.pred[0]} {self.pred[1]}%", (10, h - 16), cv2.FONT_HERSHEY_SIMPLEX, 0.9,
                        (237, 58, 124) if self.pred[1] >= _CONF_MIN else (160, 160, 160), 2)
        if self.hand_pred and self.hand_pred[0]:
            cv2.putText(img, f"hand: {self.hand_pred[0]} {self.hand_pred[1]}%", (10, h - 76), cv2.FONT_HERSHEY_SIMPLEX, 0.9,
                        (136, 148, 13) if self.hand_pred[1] >= _CONF_MIN else (160, 160, 160), 2)
        if self.pose_pred and self.pose_pred[0]:
            cv2.putText(img, f"pose: {self.pose_pred[0]} {self.pose_pred[1]}%", (10, h - 46), cv2.FONT_HERSHEY_SIMPLEX, 0.9,
                        (12, 65, 194) if self.pose_pred[1] >= _CONF_MIN else (160, 160, 160), 2)
        if self.face:
            x, y, bw, bh = self.face
            x = w - x - bw
            ok = bool(self.face_pred and self.face_pred[1] >= _CONF_MIN)
            col = (182, 114, 244) if ok else (230, 230, 230)
            cv2.rectangle(img, (int(x), int(y)), (int(x + bw), int(y + bh)), col, 3)
            if self.face_pred and self.face_pred[0]:
                cv2.putText(img, f"face: {self.face_pred[0]} {self.face_pred[1]}%", (int(x), max(20, int(y) - 8)),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.8, col, 2)
        for o in self.objects:
            x, y, bw, bh = o["box"]
            x = w - x - bw
            cv2.rectangle(img, (int(x), int(y)), (int(x + bw), int(y + bh)), (88, 209, 48), 2)
            cv2.putText(img, f'{o["name"]} {int(o["score"] * 100)}%', (int(x), int(y) - 6),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.6, (88, 209, 48), 2)
        for k, c in self.colors.items():
            if c["seen"]:
                cv2.circle(img, (int(c["x"] / 100 * w), int((1 - c["y"] / 100) * h)), 12, (255, 255, 255), 3)
        return img

    def show(self):
        """메인 스레드에서 부른다 (macOS 는 창을 메인 스레드에서만 그릴 수 있음)."""
        if self.view is None or self.closed:
            return
        import cv2
        cv2.imshow("WeDo Makers - AI Camera (Q: close)", self.view)
        if cv2.waitKey(1) & 0xFF in (ord("q"), ord("Q")):
            self.close()
            _running.clear()

    def close(self):
        self.closed = True
        if self.thread is not None:
            self.thread.join(timeout=1)
        for task in self.tasks.values():
            try:
                task.close()
            except Exception:  # noqa: BLE001
                pass
        self.tasks = {}
        try:
            import cv2
            if self.cap is not None:
                self.cap.release()
            cv2.destroyAllWindows()
        except Exception:  # noqa: BLE001
            pass

    # --- 값 읽기 ---
    def lm(self, part):
        if not self.pose:
            return None
        L = self.pose[_BODY[part]]
        return L if L.visibility >= 0.5 else None


_cam = _Camera()


def _clamp100(v):
    return round(max(0.0, min(100.0, v)), 1)


def is_person_seen():
    _cam.need("pose")
    return any(_cam.lm(p) for p in ("LEFT_SHOULDER", "RIGHT_SHOULDER", "NOSE"))


def body_x(part):
    _cam.need("pose")
    L = _cam.lm(part)
    return _clamp100((1 - L.x) * 100) if L else -1


def body_y(part):
    _cam.need("pose")
    L = _cam.lm(part)
    return _clamp100((1 - L.y) * 100) if L else -1


def is_arm_up(side=RIGHT):
    _cam.need("pose")
    if side == BOTH:
        return is_arm_up(LEFT) and is_arm_up(RIGHT)
    w, s = _cam.lm(side + "_WRIST"), _cam.lm(side + "_SHOULDER")
    return bool(w and s and w.y < s.y - 0.05)


def elbow_angle(side=RIGHT):
    import math
    _cam.need("pose")
    s, e, w = _cam.lm(side + "_SHOULDER"), _cam.lm(side + "_ELBOW"), _cam.lm(side + "_WRIST")
    if not (s and e and w):
        return -1
    a, b = (s.x - e.x, s.y - e.y), (w.x - e.x, w.y - e.y)
    cos = (a[0] * b[0] + a[1] * b[1]) / ((math.hypot(*a) * math.hypot(*b)) or 1)
    return round(math.degrees(math.acos(max(-1.0, min(1.0, cos)))))


def shoulder_tilt():
    """화면 오른쪽으로 몸을 기울이면 +, 왼쪽이면 − (도)"""
    import math
    _cam.need("pose")
    l, r = _cam.lm("LEFT_SHOULDER"), _cam.lm("RIGHT_SHOULDER")
    if not (l and r):
        return 0
    L, R = (1 - l.x, l.y), (1 - r.x, r.y)
    a, b = (L, R) if L[0] < R[0] else (R, L)
    return round(math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])))


def is_hand_seen():
    _cam.need("hand")
    return _cam.hand is not None


def is_gesture(name):
    """'Closed_Fist', 'Open_Palm', 'Pointing_Up', 'Thumb_Up', 'Thumb_Down', 'Victory', 'ILoveYou'"""
    _cam.need("hand")
    return bool(_cam.hand and _cam.hand[1] == name)


def finger_count():
    import math
    _cam.need("hand")
    if not _cam.hand:
        return 0
    lm = _cam.hand[0]
    d = lambda a, b: math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y)  # noqa: E731
    n = sum(1 for tip, pip in ((8, 6), (12, 10), (16, 14), (20, 18)) if d(tip, 0) > d(pip, 0) * 1.1)
    if d(4, 9) > d(3, 9) * 1.12 and d(4, 17) > d(5, 17) * 0.9:
        n += 1
    return n


def hand_x():
    _cam.need("hand")
    return _clamp100((1 - _cam.hand[0][9].x) * 100) if _cam.hand else -1


def hand_y():
    _cam.need("hand")
    return _clamp100((1 - _cam.hand[0][9].y) * 100) if _cam.hand else -1


def _objs(name):
    _cam.need("object")
    return sorted((o for o in _cam.objects if name == "any" or o["name"] == name), key=lambda o: -o["score"])


def is_object_seen(name):
    """COCO 이름: 'person', 'cup', 'bottle', 'sports ball', 'cell phone', 'book' … 또는 'any'"""
    return bool(_objs(name))


def object_x(name):
    o = _objs(name)
    return o[0]["x"] if o else -1


def object_y(name):
    o = _objs(name)
    return o[0]["y"] if o else -1


def object_count(name):
    return len(_objs(name))


def _color(name):
    """기본 색 'red'·'green'·'blue'·'yellow' 또는 learn_color 로 등록한 이름"""
    _cam.need("color")
    return _cam.colors.get(name, {"seen": False, "x": -1, "y": -1, "size": 0})


def is_color_seen(name):
    """'red', 'green', 'blue', 'yellow'"""
    return _color(name)["seen"]


def color_x(name):
    return _color(name)["x"]


def color_y(name):
    return _color(name)["y"]


def color_size(name):
    return _color(name)["size"]



# ---------------------------------------------------------------- AI 학습 (위두 메이커스 '학습 파일'과 같은 형식)
def load_learning(path):
    """위두 메이커스의 'Python용 학습 파일 저장' 으로 받은 .json 을 불러온다 (사물 학습 + 학습한 색)."""
    import base64
    import json
    import os
    import numpy as np
    if not os.path.isabs(path):
        main = sys.modules.get("__main__")
        base = os.path.dirname(os.path.abspath(getattr(main, "__file__", "") or "."))
        if os.path.exists(os.path.join(base, path)):
            path = os.path.join(base, path)
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    _learn_classes.clear()
    for c in data.get("classes", []):
        rows = []
        for b64 in c.get("samples", []):
            v = np.frombuffer(base64.b64decode(b64), dtype=np.int8).astype(np.float32) / 127
            n = float(np.linalg.norm(v)) or 1.0
            rows.append(v / n)
        if len(rows) >= 3:
            _learn_classes.append((c["name"], np.stack(rows)))
    for c in data.get("colors", []):
        learn_color(c["name"], c["h"], c["hr"], c["smin"], c["vmin"])
    _learn_poses.clear()
    for c in data.get("poses", []):
        rows = [np.asarray(v, dtype=np.float32) for v in c.get("samples", []) if len(v) == 2 * len(_POSE_PTS)]
        if len(rows) >= 3:
            _learn_poses.append((c["name"], np.stack(rows)))
    if len(_learn_poses) < 2:
        _learn_poses.clear()   # 웹과 같이: 자세 2개 이상에 3개 이상씩 있어야 알아봄
    _learn_hands.clear()
    for c in data.get("hands", []):
        rows = [np.asarray(v, dtype=np.float32) for v in c.get("samples", []) if len(v) == 42]
        if len(rows) >= 3:
            _learn_hands.append((c["name"], np.stack(rows)))
    if len(_learn_hands) < 2:
        _learn_hands.clear()
    _learn_faces.clear()
    for c in data.get("faces", []):
        rows = []
        for b64 in c.get("samples", []):
            v = np.frombuffer(base64.b64decode(b64), dtype=np.int8).astype(np.float32) / 127
            n = float(np.linalg.norm(v)) or 1.0
            rows.append(v / n)
        if len(rows) >= 3:
            _learn_faces.append((c["name"], np.stack(rows)))
    if len(_learn_faces) < 2:
        _learn_faces.clear()
    print(f"학습 파일을 불러왔습니다: 사물 {len(_learn_classes)}개, 색 {len(data.get('colors', []))}개, "
          f"자세 {len(_learn_poses)}개, 손 모양 {len(_learn_hands)}개, 얼굴 {len(_learn_faces)}명")


def learn_color(name, hue, hue_range=14, min_s=0.3, min_v=0.2):
    """학습한 색 등록 — hue 0~360, hue_range ±도, min_s·min_v 0~1"""
    _learn_colors[name] = (float(hue), float(hue_range), float(min_s), float(min_v))


def _knn(e):
    import numpy as np
    if not _learn_classes:
        return None
    names, sims = [], []
    for nm, mat in _learn_classes:
        sims.append(mat @ e)
        names += [nm] * len(mat)
    sims = np.concatenate(sims)
    k = min(_KNN_K, len(sims))
    top = np.argsort(-sims)[:k]
    votes, total = {}, {}
    for i in top:
        votes[names[i]] = votes.get(names[i], 0) + 1
        total[names[i]] = total.get(names[i], 0) + float(sims[i])
    best = max(votes, key=lambda n: (votes[n], total[n]))
    scores = {nm: round(votes.get(nm, 0) / k * 100) for nm, _ in _learn_classes}
    return best, scores[best], scores


def _pose_feature(lm):
    """스켈레톤 → 자세 특징 26개 (위두 메이커스 웹 · 워드블럭 에디터와 같은 계산).
    두 어깨 가운데가 원점, 어깨 너비가 1. 안 보이는 관절은 (0, 4). X 는 거울 화면 기준."""
    import numpy as np
    if lm is None or len(lm) < 29:
        return None
    vis = lambda p: getattr(p, "visibility", 1.0) if getattr(p, "visibility", None) is not None else 1.0  # noqa: E731
    ls, rs = lm[11], lm[12]
    if vis(ls) < 0.5 or vis(rs) < 0.5:
        return None
    cx, cy = (ls.x + rs.x) / 2, (ls.y + rs.y) / 2
    sc = max(((ls.x - rs.x) ** 2 + (ls.y - rs.y) ** 2) ** 0.5, 0.02)
    f = np.zeros(2 * len(_POSE_PTS), dtype=np.float32)
    for i, k in enumerate(_POSE_PTS):
        p = lm[k]
        ok = vis(p) > 0.5 and -0.05 < p.x < 1.05 and -0.05 < p.y < 1.05
        f[2 * i] = min(4, max(-4, -(p.x - cx) / sc)) if ok else 0
        f[2 * i + 1] = min(4, max(-4, (p.y - cy) / sc)) if ok else 4
    return f


def _hand_feature(lm):
    """손 관절 21개 → 손 모양 특징 42개 (웹과 같은 계산). 손목이 원점, 손목~가운뎃손가락 뿌리 길이가 1."""
    import numpy as np
    if lm is None or len(lm) < 21:
        return None
    w, m = lm[0], lm[9]
    sc = max(((m.x - w.x) ** 2 + (m.y - w.y) ** 2) ** 0.5, 0.01)
    f = np.zeros(42, dtype=np.float32)
    for i in range(21):
        f[2 * i] = min(4, max(-4, -(lm[i].x - w.x) / sc))
        f[2 * i + 1] = min(4, max(-4, (lm[i].y - w.y) / sc))
    return f


def _pose_knn(f):
    return _vec_knn(_learn_poses, f)


def _vec_knn(_learn_poses, f):
    import numpy as np
    if not _learn_poses:
        return None
    names, dists = [], []
    for nm, mat in _learn_poses:
        dists.append(((mat - f) ** 2).sum(axis=1))
        names += [nm] * len(mat)
    dists = np.concatenate(dists)
    k = min(_KNN_K, len(dists))
    top = np.argsort(dists)[:k]
    votes, total = {}, {}
    for i in top:
        votes[names[i]] = votes.get(names[i], 0) + 1
        total[names[i]] = total.get(names[i], 0) + float(dists[i])
    best = max(votes, key=lambda n: (votes[n], -total[n]))
    scores = {nm: round(votes.get(nm, 0) / k * 100) for nm, _ in _learn_poses}
    return best, scores[best], scores


def is_pose(name):
    """학습한 자세가 name 인가? (확신도 60% 이상)"""
    _cam.need("posel")
    p = _cam.pose_pred
    return bool(p and p[0] == name and p[1] >= _CONF_MIN)


def pose_name():
    _cam.need("posel")
    p = _cam.pose_pred
    return p[0] if p and p[1] >= _CONF_MIN else ""


def pose_confidence(name):
    _cam.need("posel")
    p = _cam.pose_pred
    return p[2].get(name, 0) if p else 0


def is_hand_shape(name):
    """학습한 손 모양이 name 인가? (확신도 60% 이상)"""
    _cam.need("handl")
    p = _cam.hand_pred
    return bool(p and p[0] == name and p[1] >= _CONF_MIN)


def hand_shape_name():
    _cam.need("handl")
    p = _cam.hand_pred
    return p[0] if p and p[1] >= _CONF_MIN else ""


def hand_shape_confidence(name):
    _cam.need("handl")
    p = _cam.hand_pred
    return p[2].get(name, 0) if p else 0


def is_face_seen():
    """카메라에 얼굴이 보이는가?"""
    _cam.need("facel")
    return _cam.face is not None


def is_face(name):
    """학습한 얼굴이 name 인가? (확신도 60% 이상) — 얼굴은 이 PC 안에서만 처리"""
    _cam.need("facel")
    p = _cam.face_pred
    return bool(p and p[0] == name and p[1] >= _CONF_MIN)


def face_name():
    _cam.need("facel")
    p = _cam.face_pred
    return p[0] if p and p[1] >= _CONF_MIN else ""


def face_confidence(name):
    _cam.need("facel")
    p = _cam.face_pred
    return p[2].get(name, 0) if p else 0


def is_learned(name):
    """학습한 사물이 name 인가? (확신도 60% 이상)"""
    _cam.need("learn")
    p = _cam.pred
    return bool(p and p[0] == name and p[1] >= _CONF_MIN)


def learned_name():
    _cam.need("learn")
    p = _cam.pred
    return p[0] if p and p[1] >= _CONF_MIN else ""


def learned_confidence(name):
    _cam.need("learn")
    p = _cam.pred
    return p[2].get(name, 0) if p else 0


# ---------------------------------------------------------------- 이벤트 데코레이터
def on_start(fn):
    _handlers["start"].append(fn)
    return fn


def on_button(fn):
    """@on_button — 허브 1 의 버튼을 누를 때마다 실행 (다른 허브는 @hub2.on_button)"""
    return _h1().on_button(fn)


def on_message(name):
    """@on_message('출발') — send_message('출발') 을 받을 때마다 실행 (PC 가 허브끼리 메시지를 전달)"""
    def deco(fn):
        _handlers["msg"].append({"name": str(name), "fn": fn, "busy": False, "thread": None})
        return fn
    return deco


def send_message(name):
    """메시지를 보냅니다. 이 메시지를 기다리는 @on_message 함수들이 바로 실행됩니다."""
    _check()
    threads = []
    for h in _handlers["msg"]:
        if h["name"] == str(name):
            if h["busy"] and h["thread"] is not None:
                threads.append(h["thread"])
                continue
            h["busy"] = True
            h["thread"] = _thread(h["fn"], h)
            threads.append(h["thread"])
    return threads


def send_message_and_wait(name):
    """메시지를 보내고, 받은 함수들이 모두 끝날 때까지 기다립니다."""
    for t in send_message(name):
        while t.is_alive():
            _check()
            t.join(0.05)
    _check()


def on_key(key):
    """@on_key('space') — PC 키보드의 키를 누를 때마다 실행"""
    def deco(fn):
        _handlers["key"].append({"key": key, "fn": fn, "busy": False})
        return fn
    return deco


def when(condition):
    def deco(fn):
        _handlers["when"].append({"cond": condition, "fn": fn, "busy": False, "prev": True})
        return fn
    return deco


def _thread(fn, holder=None):
    def target():
        try:
            fn()
        except _Stopped:
            pass
        except Exception as e:  # noqa: BLE001
            print(f"오류: {e!r}")
            _running.clear()
        finally:
            if holder is not None:
                holder["busy"] = False

    t = threading.Thread(target=target, daemon=True)
    t.start()
    return t


def _fire(h):
    if h["busy"]:
        return
    h["busy"] = True
    _thread(h["fn"], h)


def _safe(cond):
    try:
        return bool(cond())
    except Exception:  # noqa: BLE001
        return False


def _all_stop():
    for h in list(_hubs.values()):
        h._all_stop()


def run(scan_timeout=15):
    """허브에 연결하고 등록된 이벤트 함수들을 실행합니다. Ctrl+C 로 멈춥니다.
    허브를 여러 대 쓰면 (hub2 = Hub(2) …) 번호 순서대로 하나씩 찾습니다."""
    _h1()
    order = [_hubs[k] for k in sorted(_hubs)]
    many = len(order) > 1
    used = []
    for h in order:
        try:
            h._conn.call(h._conn._connect(scan_timeout, exclude=tuple(used), name=h.name, many=many),
                         timeout=scan_timeout + 20)
            used.append(h._conn.address)
        except Exception as e:  # noqa: BLE001
            print(f"연결 실패: {e}")
            for x in order:
                x._conn.disconnect()
            return
    reset_timer()
    if _handlers["key"]:
        _start_keyboard()
    _running.set()
    starts = [_thread(fn) for fn in _handlers["start"]]
    for h in _handlers["when"]:
        h["prev"] = _safe(h["cond"])
    for h in _handlers["button"]:
        h["prev"] = h["hub"].is_button_pressed()
    has_events = bool(_handlers["button"] or _handlers["when"] or _handlers["key"] or _handlers["msg"])
    try:
        while _running.is_set():
            for h in _handlers["button"]:  # 허브마다 따로
                btn = h["hub"].is_button_pressed()
                if btn and not h["prev"]:
                    _fire(h)
                h["prev"] = btn
            while _key_events:
                k = _key_events.pop(0)
                for h in _handlers["key"]:
                    if h["key"] in (k, "any"):
                        _fire(h)
            for h in _handlers["when"]:
                c = _safe(h["cond"])
                if c and not h["prev"]:
                    _fire(h)
                h["prev"] = c
            if not has_events and not any(t.is_alive() for t in starts):
                break
            if _cam.thread is not None:
                _cam.show()
            lost = [h for h in order if not h._conn.connected]
            if lost:
                print(f"허브 {lost[0].index} 연결이 끊어졌습니다." if many else "허브 연결이 끊어졌습니다.")
                break
            time.sleep(0.025)
    except KeyboardInterrupt:
        print("\n멈춤")
    finally:
        _running.clear()
        time.sleep(0.1)
        _all_stop()
        if _cam.thread is not None:
            _cam.close()
        for h in order:
            h._conn.disconnect()
        print("프로그램 종료")
