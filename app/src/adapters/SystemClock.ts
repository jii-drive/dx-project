import { DateMath } from '../domain/DateMath';
import type { Clock, IdGenerator } from '../domain/model';

/** 진짜 시계 (사용자 컴퓨터의 시간대) */
export class SystemClock implements Clock {
  today() {
    return DateMath.toDay(new Date());
  }
  now() {
    return Date.now();
  }
}

/** 겹치지 않는 무작위 id (브라우저의 crypto.randomUUID). 두 기기가 동시에 만들어도 겹치지 않아 동기화에 안전 */
export class RandomIdGenerator implements IdGenerator {
  nextId() {
    return crypto.randomUUID();
  }
}
