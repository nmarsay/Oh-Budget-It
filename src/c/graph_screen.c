#include "graph_screen.h"
#include "budget.h"
#include "menus.h"
#include "ring.h"
#include "screens.h"
#include "text.h"
#include "tween.h"

// The full ring is the target. Yellow is what has been spent, up to today's amount: an even
// share of the target for the days so far. The gap between the two is green or red.
#define SPENT_COLOR PBL_IF_COLOR_ELSE(GColorYellow, GColorBlack)
#define UNDER_COLOR PBL_IF_COLOR_ELSE(GColorGreen, GColorWhite)
#define OVER_COLOR PBL_IF_COLOR_ELSE(GColorRed, GColorBlack)

#define FRAME_MS 33
#define RING_MS 400

static Window *s_window;
static Layer *s_layer;        // only while the screen is open
static AppTimer *s_timer;
static Budget s_budget;
static bool s_known;          // whether there is a budget to show
static int s_line;            // 0 for the total, then the categories
static Tween s_spent;         // how far round the ring the spending reaches

static bool has_target(void) { return s_known && s_budget.lines[s_line].target > 0; }

static void draw_ring(GContext *ctx, GRect bounds) {
  int days = budget_days(&s_budget);
  int today = TRIG_MAX_ANGLE * budget_day(&s_budget) / days, spent = s_spent.now;
  ring_fill(ctx, bounds, RING_BLANK, 0, TRIG_MAX_ANGLE);
  if (spent < today) ring_fill(ctx, bounds, UNDER_COLOR, 0, today);
  else ring_fill(ctx, bounds, OVER_COLOR, 0, spent);
  ring_fill(ctx, bounds, SPENT_COLOR, 0, spent < today ? spent : today);
  ring_fill_middle(ctx, bounds);

  for (int day = 0; day < days; day++) {
    int angle = TRIG_MAX_ANGLE * day / days;
    bool on_black = PBL_IF_COLOR_ELSE(false, angle < spent);
    ring_mark(ctx, bounds, angle, RING_HALF, bounds.size.w >= 200 ? 2 : 1,
              on_black ? GColorWhite : GColorBlack);
  }
#ifndef PBL_COLOR
  ring_mark(ctx, bounds, today, RING_FULL, 7, GColorWhite);  // so it shows on black
#endif
  ring_mark(ctx, bounds, today, RING_FULL, PBL_IF_COLOR_ELSE(5, 3), GColorBlack);
}

static void draw_text(GContext *ctx, GRect bounds) {
  char first[24], second[24];
  const BudgetLine *line = &s_budget.lines[s_line];
  int target = line->target, spent = line->spent;
  int difference = abs(target - spent);
  if (!s_known) {
    strcpy(first, "No totals yet");
    strcpy(second, "Open by phone");
  } else if (!has_target()) {
    snprintf(first, sizeof(first), "£%d.%02d spent", spent / 100, abs(spent % 100));
    strcpy(second, "No target");
  } else {
    bool over = spent > target;
    snprintf(first, sizeof(first), "£%d.%02d %s", difference / 100, difference % 100,
             over ? "over" : "left");
    snprintf(second, sizeof(second), "%s£%d.%02d", over ? "" : "of ", target / 100, target % 100);
  }
  text_draw_lines(ctx, grect_center_point(&bounds), ring_inner_radius(bounds),
                  s_line ? cats_name(s_line - 1) : "Total", first, second);
}

static void draw(Layer *layer, GContext *ctx) {
  GRect bounds = layer_get_bounds(layer);
  if (has_target()) draw_ring(ctx, bounds);
  else {
    ring_fill(ctx, bounds, RING_BLANK, 0, TRIG_MAX_ANGLE);
    ring_fill_middle(ctx, bounds);
  }
  draw_text(ctx, bounds);
}

static void frame(void *data) {
  s_timer = NULL;
  if (tween_step(&s_spent, now_ms())) s_timer = app_timer_register(FRAME_MS, frame, NULL);
  layer_mark_dirty(s_layer);
}

static void show(void) {
  int angle = 0;
  if (has_target()) {
    const BudgetLine *line = &s_budget.lines[s_line];
    int spent = line->spent < 0 ? 0 : line->spent < line->target ? line->spent : line->target;
    angle = (int64_t)TRIG_MAX_ANGLE * spent / line->target;
  }
  tween_to(&s_spent, angle, RING_MS);
  if (!s_timer) s_timer = app_timer_register(1, frame, NULL);
}

static void move(int by) {
  int lines = 1 + cats_count();
  s_line = (s_line + by + lines) % lines;
  show();
}
// Up goes to the next category, as it does in the list of them
static void up(ClickRecognizerRef r, void *c) { move(1); }
static void down(ClickRecognizerRef r, void *c) { move(-1); }
static void open_menu(ClickRecognizerRef r, void *c) { menus_open_options(); }
static void clicks(void *ctx) {
  window_single_repeating_click_subscribe(BUTTON_ID_UP, 300, up);
  window_single_repeating_click_subscribe(BUTTON_ID_DOWN, 300, down);
  window_single_click_subscribe(BUTTON_ID_SELECT, open_menu);
}

void graph_screen_refresh(void) {
  if (!s_layer) return;
  s_known = budget_load(&s_budget);
  if (s_line > cats_count()) s_line = 0;
  show();
}

static void load(Window *w) {
  Layer *root = window_get_root_layer(w);
  s_layer = layer_create(layer_get_bounds(root));
  layer_set_update_proc(s_layer, draw);
  layer_add_child(root, s_layer);
  s_line = 0;
  tween_jump(&s_spent, 0);
  graph_screen_refresh();
}
static void unload(Window *w) {
  if (s_timer) app_timer_cancel(s_timer);
  s_timer = NULL;
  layer_destroy(s_layer);
  s_layer = NULL;
}

void graph_screen_create(void) {
  s_window = screen_create((WindowHandlers){.load = load, .unload = unload});
  window_set_click_config_provider(s_window, clicks);
}
void graph_screen_open(void) { window_stack_push(s_window, true); }
