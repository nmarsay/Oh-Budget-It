#include "tween.h"

int64_t now_ms(void) {
  time_t s;
  uint16_t ms;
  time_ms(&s, &ms);
  return (int64_t)s * 1000 + ms;
}

int ease_out(int distance, int elapsed, int ms) {
  return distance * sin_lookup(TRIG_MAX_ANGLE / 4 * elapsed / ms) / TRIG_MAX_RATIO;
}

void tween_to(Tween *t, int to, int ms) {
  if (t->to == to) return;
  t->from = t->now;
  t->to = to;
  t->ms = ms;
  t->start = now_ms();
}

void tween_jump(Tween *t, int value) { t->from = t->to = t->now = value; }

// Returns true while still moving
bool tween_step(Tween *t, int64_t now) {
  if (t->now == t->to) return false;
  int64_t elapsed = now - t->start;
  if (elapsed < 0 || elapsed >= t->ms) { t->now = t->to; return false; }
  // The ring angle is too large to multiply in 32 bits, so scale it down first
  int distance = t->to - t->from;
  int scale = abs(distance) > 16384 ? 16 : 1;
  t->now = t->from + ease_out(distance / scale, elapsed, t->ms) * scale;
  return true;
}
