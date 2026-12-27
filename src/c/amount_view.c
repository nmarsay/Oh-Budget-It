// The animations are modelled on Timer+ by Eric Phillips
// (https://github.com/YclepticStudios/pebble-timer-plus).
#include "amount_view.h"

// Ring colours. Each band runs from the end of the one before it (in pence), and
// the ring goes from empty to full across it.
typedef struct { int end; uint8_t ring, text; } Band;
static const Band BANDS[] = {
  {100, GColorBlueARGB8, GColorWhiteARGB8},             // under 1 pound
  {1000, GColorGreenARGB8, GColorBlackARGB8},           // 1 to 10
  {10000, GColorChromeYellowARGB8, GColorBlackARGB8},   // 10 to 100 (amber)
  {100000, GColorRedARGB8, GColorWhiteARGB8},           // 100 to 1,000
  {1000000, GColorBlackARGB8, GColorWhiteARGB8},        // 1,000 to 10,000
};
#define NUM_BANDS ((int)ARRAY_LENGTH(BANDS))

// Sizes on the Round 2, whose middle circle has a radius of 102. amount_view_scale()
// converts them for other screens.
#define BASE_RADIUS 102
#define TEXT_MAX_WIDTH 184    // widest amount that fits inside the ring
#define BOX_HALF_HEIGHT 24
#define BOUNCE_HEIGHT 12
#define BOX_PAD 4

// Fonts for the amount, largest first. A font is used if the amount fits the circle and
// its digits fit the box. The top is how far above the middle to draw it.
typedef struct { const char *key; int digit_height, top; } AmountFont;
static const AmountFont FONTS[] = {
  {FONT_KEY_BITHAM_42_BOLD, 30, 28},
  {FONT_KEY_BITHAM_30_BLACK, 21, 20},
  {FONT_KEY_GOTHIC_28_BOLD, 18, 18},
  {FONT_KEY_GOTHIC_24_BOLD, 15, 15},
};
#define NUM_FONTS ((int)ARRAY_LENGTH(FONTS))

#define FRAME_MS 33
#define RING_MS 250
#define SLIDE_MS 150
#define BOUNCE_OUT_MS 70
#define BOUNCE_BACK_MS 140
#define BOX_DELAY_MS 70       // the box follows the number, which looks like stretching

typedef struct { int from, to, now; int64_t start; int ms; } Tween;

enum { POUNDS, DOT, PENCE, NUM_PARTS };

static Layer *s_layer;
static AppTimer *s_timer;
static char s_text[NUM_PARTS][12];
static int s_width[NUM_PARTS];
static Tween s_x[NUM_PARTS], s_box_x, s_box_w, s_ring;
static int s_active = POUNDS, s_band, s_bounce_dir;
static int64_t s_bounce_start;
static const AmountFont *s_font = FONTS;
static bool s_ready;
static int s_radius = BASE_RADIUS;

int64_t now_ms(void) {
  time_t s;
  uint16_t ms;
  time_ms(&s, &ms);
  return (int64_t)s * 1000 + ms;
}

// The size of the middle circle follows Timer+: a share of the screen's height, a little
// smaller on rectangular screens so that the ring shows at the sides.
static int circle_radius(GRect bounds) {
  return PBL_IF_ROUND_ELSE(bounds.size.h * BASE_RADIUS / 260, bounds.size.h * 375 / 1000);
}

int amount_view_scale(int size) { return size * s_radius / BASE_RADIUS; }

static int ease_out(int distance, int elapsed, int ms) {
  return distance * sin_lookup(TRIG_MAX_ANGLE / 4 * elapsed / ms) / TRIG_MAX_RATIO;
}

static void tween_to(Tween *t, int to, int ms) {
  if (t->to == to) return;
  t->from = t->now;
  t->to = to;
  t->ms = ms;
  t->start = now_ms();
}

static void tween_jump(Tween *t, int value) { t->from = t->to = t->now = value; }

// Returns true while still moving
static bool tween_step(Tween *t, int64_t now) {
  if (t->now == t->to) return false;
  int64_t elapsed = now - t->start;
  if (elapsed < 0 || elapsed >= t->ms) { t->now = t->to; return false; }
  // The ring angle is too large to multiply in 32 bits, so scale it down first
  int distance = t->to - t->from;
  int scale = abs(distance) > 16384 ? 16 : 1;
  t->now = t->from + ease_out(distance / scale, elapsed, t->ms) * scale;
  return true;
}

// Height of the bounce at a moment: quickly out, then slowly back
static int bounce_at(int64_t elapsed) {
  int height = amount_view_scale(BOUNCE_HEIGHT);
  if (elapsed <= 0 || elapsed >= BOUNCE_OUT_MS + BOUNCE_BACK_MS) return 0;
  if (elapsed < BOUNCE_OUT_MS) return ease_out(height, elapsed, BOUNCE_OUT_MS);
  return height - ease_out(height, elapsed - BOUNCE_OUT_MS, BOUNCE_BACK_MS);
}

static bool bouncing(int64_t now) {
  int64_t elapsed = now - s_bounce_start;
  return s_bounce_dir && elapsed >= 0 &&
         elapsed < BOX_DELAY_MS + BOUNCE_OUT_MS + BOUNCE_BACK_MS;
}

static void frame(void *data) {
  s_timer = NULL;
  int64_t now = now_ms();
  bool moving = bouncing(now);
  for (int i = 0; i < NUM_PARTS; i++) moving |= tween_step(&s_x[i], now);
  moving |= tween_step(&s_box_x, now);
  moving |= tween_step(&s_box_w, now);
  moving |= tween_step(&s_ring, now);
  layer_mark_dirty(s_layer);
  if (moving) s_timer = app_timer_register(FRAME_MS, frame, NULL);
}

static void animate(void) {
  if (!s_timer) s_timer = app_timer_register(1, frame, NULL);
}

static GFont font(void) { return fonts_get_system_font(s_font->key); }

static int measure(void) {
  int total = 0;
  for (int i = 0; i < NUM_PARTS; i++) {
    s_width[i] = graphics_text_layout_get_content_size(
        s_text[i], font(), GRect(0, 0, 300, 60), GTextOverflowModeFill, GTextAlignmentLeft).w;
    total += s_width[i];
  }
  return total;
}

// Picks the largest font that fits, and returns the width of the amount in it
static int choose_font(void) {
  int total = 0;
  for (int i = 0; i < NUM_FONTS; i++) {
    s_font = &FONTS[i];
    total = measure();
    if (total <= amount_view_scale(TEXT_MAX_WIDTH) &&
        s_font->digit_height + 7 <= 2 * amount_view_scale(BOX_HALF_HEIGHT)) break;
  }
  return total;
}

// Which colour an amount belongs to, and how far round the ring it reaches.
// An amount exactly on a boundary starts the next colour with an empty ring.
static int ring_for(int amount, int *angle) {
  int band = 0;
  while (band < NUM_BANDS - 1 && amount >= BANDS[band].end) band++;
  int low = band ? BANDS[band - 1].end : 0;
  int high = BANDS[band].end;
  if (amount > high) amount = high;
  *angle = (int64_t)TRIG_MAX_ANGLE * (amount - low) / (high - low);
  return band;
}

void amount_view_set(int pounds, int pence, bool editing_pence) {
  snprintf(s_text[POUNDS], sizeof(s_text[POUNDS]), "£%d", pounds);
  snprintf(s_text[DOT], sizeof(s_text[DOT]), ".");
  snprintf(s_text[PENCE], sizeof(s_text[PENCE]), "%02d", pence);
  s_active = editing_pence ? PENCE : POUNDS;

  int total = choose_font();
  int x = (layer_get_bounds(s_layer).size.w - total) / 2;
  for (int i = 0; i < NUM_PARTS; i++) {
    if (s_ready) tween_to(&s_x[i], x, SLIDE_MS); else tween_jump(&s_x[i], x);
    if (i == s_active) {
      int box_x = x - BOX_PAD, box_w = s_width[i] + 2 * BOX_PAD;
      if (s_ready) { tween_to(&s_box_x, box_x, SLIDE_MS); tween_to(&s_box_w, box_w, SLIDE_MS); }
      else { tween_jump(&s_box_x, box_x); tween_jump(&s_box_w, box_w); }
    }
    x += s_width[i];
  }

  int angle;
  int band = ring_for(pounds * 100 + pence, &angle);
  if (band != s_band) tween_jump(&s_ring, band > s_band ? 0 : TRIG_MAX_ANGLE);
  s_band = band;
  tween_to(&s_ring, angle, RING_MS);
  s_ready = true;
  animate();
}

void amount_view_bounce(int dir) {
  s_bounce_dir = dir;
  s_bounce_start = now_ms();
  animate();
}

// Black and white watches have a black ring on white, whatever the amount
GColor amount_view_ring_color(void) {
  return PBL_IF_COLOR_ELSE((GColor){.argb = BANDS[s_band].ring}, GColorBlack);
}
GColor amount_view_text_color(void) {
  return PBL_IF_COLOR_ELSE((GColor){.argb = BANDS[s_band].text}, GColorWhite);
}

// Adapted from drawing_render and prv_render_progress_ring in Timer+,
// Copyright (c) 2026 Eric Phillips, MIT License (see licenses/timer-plus.txt).
// The colour fills the whole screen, the empty part is drawn past the edges, and a
// circle covers the middle. A ring drawn to fit the screen leaves a thin line around it.
static void draw_ring(GContext *ctx, GRect bounds) {
  const int PADDING = 1;
  graphics_context_set_fill_color(ctx, amount_view_ring_color());
  graphics_fill_rect(ctx, bounds, 0, GCornerNone);

  if (s_ring.now < TRIG_MAX_ANGLE) {
    int32_t corner = atan2_lookup(bounds.size.h, bounds.size.w);
    int32_t radius = (int32_t)bounds.size.h * TRIG_MAX_RATIO / sin_lookup(corner) / 2 + PADDING;
    GRect outer = GRect(bounds.origin.x + bounds.size.w / 2 - radius,
                        bounds.origin.y + bounds.size.h / 2 - radius, radius * 2, radius * 2);
    graphics_context_set_fill_color(ctx, PBL_IF_COLOR_ELSE(GColorLightGray, GColorWhite));
    graphics_fill_radial(ctx, outer, GOvalScaleModeFillCircle, radius, s_ring.now, TRIG_MAX_ANGLE);
  }

  graphics_context_set_fill_color(ctx, GColorWhite);
  graphics_fill_circle(ctx, grect_center_point(&bounds), s_radius);
}

static void draw(Layer *layer, GContext *ctx) {
  GRect bounds = layer_get_bounds(layer);
  int mid = bounds.size.h / 2;

  draw_ring(ctx, bounds);
  graphics_context_set_fill_color(ctx, amount_view_ring_color());

  int64_t elapsed = now_ms() - s_bounce_start;
  int stretch = s_bounce_dir ? bounce_at(elapsed - BOX_DELAY_MS) : 0;
  int half = amount_view_scale(BOX_HALF_HEIGHT);
  GRect box = GRect(s_box_x.now, mid - half, s_box_w.now, 2 * half + stretch);
  if (s_bounce_dir > 0) box.origin.y -= stretch;
  graphics_fill_rect(ctx, box, 4, GCornersAll);

  int text_y = mid - s_font->top;
  for (int i = 0; i < NUM_PARTS; i++) {
    int y = text_y;
    if (i == s_active && s_bounce_dir) y -= (s_bounce_dir > 0 ? 1 : -1) * bounce_at(elapsed);
    graphics_context_set_text_color(
        ctx, i == s_active ? amount_view_text_color() : GColorBlack);
    graphics_draw_text(ctx, s_text[i], font(), GRect(s_x[i].now, y, s_width[i] + 4, 50),
                       GTextOverflowModeFill, GTextAlignmentLeft, NULL);
  }
}

Layer *amount_view_create(GRect frame_rect) {
  s_radius = circle_radius(frame_rect);
  s_layer = layer_create(frame_rect);
  layer_set_update_proc(s_layer, draw);
  return s_layer;
}
