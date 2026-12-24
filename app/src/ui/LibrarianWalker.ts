import type { Point, Rect } from './LibraryMap';
import type { Prop } from './ShelfThemes';

/** 사서가 지금 하는 몸짓: 책 들기 · 생각하기(읽는 중) · 쓰기(위키 · 정리) */
export interface LibrarianPose {
  carrying?: boolean;
  thinking?: boolean;
  writing?: boolean;
  /** LEVEL UP: 새 소품 옆에서 기뻐함 (머리 위 별) */
  cheering?: boolean;
}

/** LEVEL UP 연출: 새 소품이 위에서 "톡" 내려앉음 */
interface FallingProp {
  prop: Prop;
  rect: Rect;
  startedAt: number;
  ms: number;
  landed: () => void;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/**
 * 사서 소냐의 픽셀 그림 (16 × 21). 안경 · 올림머리 · 초록 원피스 · 앞치마.
 * k 머리 · h 머리 윤기 · s 피부 · e 안경테 · l 안경알 · m 입 · g 원피스 · d 원피스 그늘 · w 앞치마 · o 신발
 */
const BODY = [
  '......kkkk......',
  '.....khhhhk.....',
  '....kkkkkkkk....',
  '...kkhkkkkhkk...',
  '...kksssssskk...',
  '...keeesseeek...',
  '...kelesselek...',
  '...kssssssssk...',
  '....sssmmsss....',
  '.....ssssss.....',
  '....gwwwwwwg....',
  '...gggwwwwggg...',
  '..sggwwwwwwggs..',
  '..sgdwwwwwwdgs..',
  '...gdwwwwwwdg...',
  '...gdwwwwwwdg...',
  '..ggdwwwwwwdgg..',
  '..gggddddddggg..',
  '...gggggggggg...',
];
/** 걷는 두 발 모양 (번갈아 그림) */
const FEET = [
  ['....o......o....', '....oo....oo....'],
  ['.....o....o.....', '.....oo..oo.....'],
];
/** 눈 깜빡임: 안경알 줄을 테 색으로 */
const BLINK_ROW = '...keeesseeek...';
const COLORS: Record<string, string> = {
  k: '#5a3520',
  h: '#8a5a32',
  s: '#f0c9a0',
  e: '#3a2416',
  l: '#cfe3f0',
  m: '#c2685a',
  g: '#4f7a5a',
  d: '#3a5e45',
  w: '#f1e4c6',
  o: '#3a2416',
};

/**
 * 지도 위를 걸어 다니는 사서 (프로토타입 v2의 걷기를 옮김).
 * 화면(Home)이 "새로운 도서 방으로 책을 들고 가 줘"처럼 부탁하면 복도를 따라 걸어가고, 도착하면 약속(Promise)을 풀어 줍니다.
 * 탭이 가려져 그림이 멈춰도 화면이 기다리다 멈추지 않게, 걷기는 정해진 시간이 지나면 도착한 것으로 칩니다.
 * 움직임을 줄이도록 설정한 사람(prefers-reduced-motion)에게는 걷지 않고 바로 옮겨 갑니다.
 *
 * 도서관 규칙과는 상관없는 순수한 화면 연출이라, 도장 · 저장은 이 클래스를 기다리지 않습니다.
 */
export class LibrarianWalker {
  private x: number;
  private y: number;
  private path: Point[] = [];
  private facingLeft = false;
  private pose: LibrarianPose = {};
  private arrive: (() => void) | null = null;
  private sparks: Spark[] = [];
  private flash: { room: Rect; until: number } | null = null;
  /** LEVEL UP 연출: 이 방만 밝게, 나머지는 살짝 어둡게 */
  private spot: { room: Rect; until: number } | null = null;
  /** 내려앉는 중인 소품들 (LV 하나에 벽 · 바닥 소품이 함께 생길 수 있어 여럿) */
  private falling: FallingProp[] = [];
  /** 지금 서 있는 곳까지 책상에서 걸어온 길 (돌아갈 때 거꾸로 밟음) */
  private routeFromHome: Point[] = [];
  /** 마지막으로 무언가를 한 때 (한동안 한가하면 서가를 둘러보러 감) */
  lastBusyAt = performance.now();
  /** 끌어 놓기 중이면 사서 둘레에 테두리 */
  highlighted = false;

  private static readonly speed = 1.6;
  private static readonly longestWalkMs = 3200;

  constructor(private home: Point) {
    [this.x, this.y] = home;
  }

  /** 지도 크기가 바뀌어 책상이 옮겨지면 사서도 새 책상으로 (걷던 길은 옛 지도의 길이라 그만둠) */
  moveDesk(home: Point) {
    if (home[0] === this.home[0] && home[1] === this.home[1]) return;
    this.home = home;
    [this.x, this.y] = home;
    this.path = [];
    this.routeFromHome = [];
    this.arrive?.();
  }

  private get reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  get isWalking(): boolean {
    return this.path.length > 0;
  }

  setPose(pose: LibrarianPose) {
    this.pose = pose;
    this.lastBusyAt = performance.now();
  }

  /**
   * 책상에서 시작하는 길(routeFromDesk)을 받아 그곳으로 걸어감.
   * 지금 다른 방에 있으면 먼저 지나온 길을 거꾸로 밟아 로비로 나온 뒤 갑니다.
   */
  walk(routeFromDesk: Point[], pose: LibrarianPose = {}): Promise<void> {
    this.setPose(pose);
    const back = [...this.routeFromHome].reverse().slice(1);
    const points: Point[] = [...back, this.home, ...routeFromDesk];
    this.routeFromHome = routeFromDesk;
    // 앞의 걷기가 끝나지 않았으면 그 약속은 지금 풀어 줌 (화면이 기다리다 멈추지 않게)
    this.arrive?.();
    if (this.reducedMotion || !points.length) {
      const last = points[points.length - 1] ?? this.home;
      [this.x, this.y] = last;
      this.path = [];
      return Promise.resolve();
    }
    this.path = points;
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        if (this.arrive === done) this.arrive = null;
        resolve();
      };
      const timer = setTimeout(() => {
        // 오래 걸리면(탭이 가려져 그림이 멈춤 등) 도착한 것으로
        const last = this.path[this.path.length - 1];
        if (last) [this.x, this.y] = last;
        this.path = [];
        done();
      }, LibrarianWalker.longestWalkMs);
      this.arrive = done;
    });
  }

  /** 책상으로 돌아감 (몸짓은 내려놓음) */
  walkHome(): Promise<void> {
    return this.walk([], {});
  }

  get isHome(): boolean {
    return !this.routeFromHome.length && !this.path.length;
  }

  /** 방 위로 반짝이 (도장 · 꽂기 · 새 서가) */
  sparkle(room: Rect, amount = 60) {
    if (this.reducedMotion) return;
    for (let i = 0; i < amount; i++)
      this.sparks.push({
        x: room.x + room.w / 2 + (Math.random() - 0.5) * room.w * 0.7,
        y: room.y + room.h / 2 + (Math.random() - 0.5) * room.h * 0.6,
        vx: (Math.random() - 0.5) * 0.6,
        vy: -Math.random() * 0.9,
        life: (40 + Math.random() * 50) | 0,
      });
  }

  /** 방 테두리를 잠시 깜빡임 (LEVEL UP) */
  flashRoom(room: Rect, ms = 2400) {
    this.flash = { room, until: performance.now() + ms };
  }

  /** LEVEL UP 연출: 그 방만 밝게 두고 지도의 나머지를 어둡게 (ms 동안) */
  spotlight(room: Rect, ms = 1600) {
    if (this.reducedMotion) return;
    this.spot = { room, until: performance.now() + ms };
  }

  /**
   * LEVEL UP 연출: 새 소품이 제자리 위 14칸에서 내려앉음. 내려앉으면 풀리는 약속.
   * 지도 배경은 아직 소품이 없는 그림이어야 하고(화면이 붙잡아 둠), 내려앉은 뒤 배경을 바꿉니다.
   */
  dropProp(prop: Prop, rect: Rect, ms = 450): Promise<void> {
    if (this.reducedMotion) return Promise.resolve();
    return new Promise((resolve) => {
      const falling: FallingProp = { prop, rect, startedAt: performance.now(), ms, landed: resolve };
      this.falling.push(falling);
      // 탭이 가려져 그림이 멈춰도 연출이 화면을 붙잡지 않게
      setTimeout(() => this.landFallingProp(falling), ms + 400);
    });
  }

  private landFallingProp(falling: FallingProp) {
    if (!this.falling.includes(falling)) return;
    this.falling = this.falling.filter((f) => f !== falling);
    this.sparkle(falling.rect, 30);
    falling.landed();
  }

  /** 한 장면만큼 움직임 */
  step() {
    if (!this.path.length) return;
    const [tx, ty] = this.path[0];
    const dx = tx - this.x;
    const dy = ty - this.y;
    const distance = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.3) this.facingLeft = dx < 0;
    if (distance <= LibrarianWalker.speed) {
      this.x = tx;
      this.y = ty;
      this.path.shift();
      if (!this.path.length) this.arrive?.();
    } else {
      this.x += (dx / distance) * LibrarianWalker.speed;
      this.y += (dy / distance) * LibrarianWalker.speed;
    }
  }

  /** 지도 위(지도 좌표)에 사서 · 말풍선 · 반짝이를 그림 */
  paint(ctx: CanvasRenderingContext2D, now: number) {
    const F = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
    };
    if (this.spot) {
      // 방 둘레 네 조각만 어둡게 칠해 그 방이 "비춰진" 듯 보이게 (지도 전체 크기는 몰라도 되게 넉넉히)
      const { x, y, w, h } = this.spot.room;
      const shade = 'rgba(6,4,12,.55)';
      const far = 4000;
      F(-far, -far, far * 2, far + y - 2, shade);
      F(-far, y + h + 2, far * 2, far, shade);
      F(-far, y - 2, far + x - 2, h + 4, shade);
      F(x + w + 2, y - 2, far, h + 4, shade);
      if (now > this.spot.until) this.spot = null;
    }
    for (const falling of [...this.falling]) {
      const { prop, rect, startedAt, ms } = falling;
      const t = Math.min(1, (now - startedAt) / ms);
      // 떨어지다 마지막에 한 번 살짝 튐
      const drop = t < 0.8 ? (1 - (t / 0.8) ** 2) * 14 : Math.sin(((t - 0.8) / 0.2) * Math.PI) * 2;
      prop.draw(F, rect.x, rect.y - drop);
      if (t >= 1) this.landFallingProp(falling);
    }
    if (this.flash) {
      if (Math.floor(now / 180) % 2) {
        ctx.strokeStyle = '#f4c542';
        ctx.lineWidth = 2;
        const r = this.flash.room;
        ctx.strokeRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
      }
      if (now > this.flash.until) this.flash = null;
    }

    const moving = this.path.length > 0;
    const frame = moving ? Math.floor(now / 150) % 2 : 0;
    // 걸을 때 위아래로 살짝 들썩임, 서 있을 때는 숨쉬듯 천천히
    const bob = moving ? (frame ? -1 : 0) : Math.floor(now / 900) % 2 ? 0 : -0.5;
    const left = Math.round(this.x - 8);
    const top = Math.round(this.y - 20 + bob);
    F(this.x - 6, this.y + 1, 12, 2, 'rgba(0,0,0,.28)');
    const blinking = now % 3600 < 140;
    const rows = [...BODY, ...FEET[frame]];
    rows.forEach((source, j) => {
      const row = blinking && j === 6 ? BLINK_ROW : source;
      for (let i = 0; i < row.length; i++) {
        const color = COLORS[row[this.facingLeft ? row.length - 1 - i : i]];
        if (color) F(left + i, top + j, 1, 1, color);
      }
    });
    if (this.pose.carrying) {
      // 두 손에 든 빨간 책
      F(left + 4, top + 12, 8, 5, '#9b2e1b');
      F(left + 4, top + 12, 8, 1, '#e8dcc4');
      F(left + 7, top + 13, 2, 3, '#d49b35');
    }
    const lift = Math.floor(now / 400) % 2;
    const bubbleY = top - 12 - lift;
    if (this.pose.thinking || this.pose.writing) {
      F(this.x - 6, bubbleY, 13, 10, '#120c08');
      F(this.x - 5, bubbleY + 1, 11, 8, '#fff8f0');
      F(this.x - 1, bubbleY + 10, 3, 2, '#fff8f0');
      if (this.pose.thinking) {
        // 읽는 중: 점 셋이 차례로
        const dots = Math.floor(now / 300) % 4;
        for (let i = 0; i < 3; i++) F(this.x - 3 + i * 3, bubbleY + 4, 2, 2, i < dots ? '#231a12' : '#c9b8a0');
      } else {
        // 쓰는 중: 깃펜
        const tilt = Math.floor(now / 250) % 2;
        for (let i = 0; i < 5; i++) F(this.x - 3 + i + tilt, bubbleY + 6 - i, 1, 1, '#7a1606');
        F(this.x - 4 + tilt, bubbleY + 7, 2, 1, '#231a12');
      }
    } else if (this.pose.cheering) {
      // 기뻐함: 머리 위 노란 별이 반짝
      const big = Math.floor(now / 200) % 2;
      F(this.x - 1, bubbleY + 1, 3, 7, '#f4c542');
      F(this.x - 3, bubbleY + 3, 7, 3, '#f4c542');
      if (big) F(this.x, bubbleY - 1, 1, 11, '#fff3b0');
    } else if (!moving) {
      // 한가할 때: 머리 위 느낌표가 둥실 (눌러 달라는 표시)
      F(this.x - 1, bubbleY + 2, 3, 4, '#d49b35');
      F(this.x - 1, bubbleY + 7, 3, 2, '#d49b35');
    }
    if (this.highlighted && Math.floor(now / 200) % 2) {
      ctx.strokeStyle = '#f4c542';
      ctx.lineWidth = 1;
      ctx.strokeRect(left - 3, top - 3, 22, 30);
    }

    this.sparks = this.sparks.filter((spark) => spark.life > 0);
    for (const spark of this.sparks) {
      spark.x += spark.vx;
      spark.y += spark.vy;
      spark.vy += 0.02;
      spark.life--;
      F(spark.x, spark.y, 1, 1, spark.life % 6 < 3 ? '#f4c542' : '#ffffff');
    }
  }
}
