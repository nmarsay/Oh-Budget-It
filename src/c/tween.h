#pragma once
#include <pebble.h>

// Numbers that slide to a new value, quickly at first and then slowing down.
// They need to take well under a second.

typedef struct { int from, to, now; int64_t start; int ms; } Tween;

void tween_to(Tween *t, int to, int ms);
void tween_jump(Tween *t, int value);
bool tween_step(Tween *t, int64_t now);  // true while still moving

// How much of a distance has been covered at a moment
int ease_out(int distance, int elapsed, int ms);

// The time in milliseconds, for timing animations and button holds
int64_t now_ms(void);