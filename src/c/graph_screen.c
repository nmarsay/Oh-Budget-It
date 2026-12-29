#include "graph_screen.h"
#include "budget.h"
#include "menus.h"
#include "ring.h"
#include "screens.h"
#include "text.h"
#include "tween.h"

// The full ring is the target. The category's colour is what has been spent, up to today's
// amount: an even share of the target for the days so far. The gap between the two is green or red.
// Over the target, the red carries on past the start and covers the colour, up to today's amount.
#define UNDER_COLOR PBL_IF_COLOR_ELSE(GColorGreen, GColorWhite)
#define OVER_COLOR PBL_IF_COLOR_ELSE(GColorRed, GColorBlack)

#define FRAME_MS 33
#define RING_MS 400
#define TURN_MS 450

// The graphs are around the rim of a big wheel, which has its middle off to the left. It turns
// to bring the next one round. This is the angle between them, and what is behind them.
#define STEP (TRIG_MAX_ANGLE * 40 / 360)
#define BEHIND GColorBlack

// The one on the screen, and the one coming or going
typedef struct { Layer *layer; int line; bool moving; } Graph;

static Window *s_window;
static Graph s_graphs[2];     // these have layers only while the screen is open
static AppTimer *s_timer;
static Budget s_budget;
static bool s_known;          // whether there is a budget to show
static TotalGraph s_total;    // how to draw the total
static int s_line;            // 0 for the total, then the categories
static Tween s_spent;         // how far round the ring the spending reaches, for that line
static Tween s_turn;          // how far the wheel still has to turn to get to that line

static bool has_target(int line) { return s_known && s_budget.lines[line].target > 0; }

static bool is_donut(int line) { return line == 0 && s_known && s_total != TOTAL_PROGRESS; }

// The donut has a slice for each category, then one for spends in categories that were removed.
// Undoing an old spend can leave less than nothing, which has no slice.
static int slice_spent(int slice) {
  int spent = s_budget.lines[0].spent;
  if (slice < cats_count()) spent = s_budget.lines[slice + 1].spent;
  else for (int i = 0; i < cats_count(); i++) spent -= slice_spent(i);
  return spent > 0 ? spent : 0;
}
static int slices_spent(void) {
  int spent = 0;
  for (int i = 0; i <= cats_count(); i++) spent += slice_spent(i);
  return spent;
}
// What the whole donut stands for. When it is over the target, that is what has been spent.
static int donut_whole(void) {
  int spent = slices_spent(), target = s_budget.lines[0].target;
  return s_total == TOTAL_BUDGET_DONUT && target > spent ? target : spent;
}
static int donut_angle(int spent, int whole) {
  return whole ? (int64_t)TRIG_MAX_ANGLE * spent / whole : 0;
}

// More than a full turn when it is over the target, up to two
static int spent_angle(int line) {
  if (is_donut(line)) return donut_angle(slices_spent(), donut_whole());
  if (!has_target(line)) return 0;
  int target = s_budget.lines[line].target, spent = s_budget.lines[line].spent;
  if (spent < 0) return 0;
  return spent < 2 * target ? (int64_t)TRIG_MAX_ANGLE * spent / target : 2 * TRIG_MAX_ANGLE;
}

// The spent part of the ring, and the marks on it. The total has no colour of its own.
static GColor spent_color(int line) {
  return PBL_IF_COLOR_ELSE(line ? cats_color(line - 1) : GColorDarkGray, GColorBlack);
}
static GColor spent_mark_color(int line) {
  return PBL_IF_COLOR_ELSE(line ? cats_text_color(line - 1) : GColorWhite, GColorWhite);
}

static void draw_ring(GContext *ctx, GRect bounds, int line, int spent) {
  int days = budget_days(&s_budget);
  int today = TRIG_MAX_ANGLE * budget_day(&s_budget) / days;
  ring_fill(ctx, bounds, RING_BLANK, 0, TRIG_MAX_ANGLE);
  if (spent < today) ring_fill(ctx, bounds, UNDER_COLOR, 0, today);
  else ring_fill(ctx, bounds, OVER_COLOR, 0, spent);
  int spent_end = PBL_IF_COLOR_ELSE(spent < today ? spent : today, spent);
  ring_fill(ctx, bounds, spent_color(line), 0, spent_end);
  // Black and white watches have no other colour to show this in
  int past_start = PBL_IF_COLOR_ELSE(spent - TRIG_MAX_ANGLE, 0);
  if (past_start > today) past_start = today;
  ring_fill(ctx, bounds, OVER_COLOR, 0, past_start);

  for (int day = 0; day < days; day++) {
    int angle = TRIG_MAX_ANGLE * day / days;
    ring_mark(ctx, bounds, angle, RING_HALF, bounds.size.w >= 200 ? 2 : 1,
              angle >= past_start && angle < spent_end ? spent_mark_color(line) : GColorBlack);
  }
#ifndef PBL_COLOR
  ring_mark(ctx, bounds, today, RING_FULL, 7, GColorWhite);  // so it shows on black
#endif
  ring_mark(ctx, bounds, today, RING_FULL, PBL_IF_COLOR_ELSE(5, 3), GColorBlack);
}

// Shows the slices up to an angle, so that they can fill the ring one after another
static void draw_donut(GContext *ctx, GRect bounds, int shown) {
  int whole = donut_whole(), starts[MAX_CATS + 2], count = 0, before = 0;
  ring_fill(ctx, bounds, RING_BLANK, 0, TRIG_MAX_ANGLE);
  for (int i = 0; i <= cats_count(); i++) {
    int from = donut_angle(before, whole);
    before += slice_spent(i);
    int to = donut_angle(before, whole);
    if (to > shown) to = shown;
    GColor color = i < cats_count() ? cats_color(i) : GColorDarkGray;
    ring_fill(ctx, bounds, PBL_IF_COLOR_ELSE(color, GColorBlack), from, to);
    // A line would hide a very thin slice
    if (to - from > TRIG_MAX_ANGLE / 90) starts[count++] = from;
  }
  if (count < 2) return;
  for (int i = 0; i < count; i++) {
    ring_mark(ctx, bounds, starts[i], RING_FULL, bounds.size.w >= 200 ? 3 : 2, GColorWhite);
  }
}

// The middle is the category's colour, or white for the total and on black and white watches
static GColor middle_color(int line) {
  return PBL_IF_COLOR_ELSE(line ? cats_color(line - 1) : GColorWhite, GColorWhite);
}
static GColor text_color(int line) {
  return PBL_IF_COLOR_ELSE(line ? cats_text_color(line - 1) : GColorBlack, GColorBlack);
}

// A thin white line keeps the middle apart from the ring, which can be the same colour
static int middle_radius(GRect bounds) {
  int radius = ring_inner_radius(bounds);
  return radius - (radius + 12) / 25;
}
static void draw_middle(GContext *ctx, GRect bounds, int line) {
  ring_fill_middle(ctx, bounds, GColorWhite);
  graphics_context_set_fill_color(ctx, middle_color(line));
  graphics_fill_circle(ctx, grect_center_point(&bounds), middle_radius(bounds));
}

static void draw_text(GContext *ctx, GRect bounds, int number) {
  char first[32], second[32];
  const char *lines[4] = {number ? cats_name(number - 1) : "Total", first, second};
  int count = 3;
  const BudgetLine *line = &s_budget.lines[number];
  int target = line->target, spent = line->spent;
  if (!s_known) {
    strcpy(first, "No totals yet");
    strcpy(second, "Open by phone");
  } else if (is_donut(number) && s_total == TOTAL_SPENDING_DONUT) {
    snprintf(first, sizeof(first), "£%d.%02d spent", spent / 100, abs(spent % 100));
    count = 2;
  } else if (!has_target(number)) {
    snprintf(first, sizeof(first), "£%d.%02d spent", spent / 100, abs(spent % 100));
    strcpy(second, "No target");
  } else if (spent > target) {
    // It reads as one sentence, starting with the name
    int over = spent - target;
    snprintf(first, sizeof(first), "is £%d.%02d over", over / 100, over % 100);
    snprintf(second, sizeof(second), "£%d.%02d", target / 100, target % 100);
    lines[2] = "the budget of";
    lines[3] = second;
    count = 4;
  } else {
    int left = target - spent;
    snprintf(first, sizeof(first), "£%d.%02d left", left / 100, left % 100);
    snprintf(second, sizeof(second), "of £%d.%02d", target / 100, target % 100);
  }
  text_draw_lines(ctx, grect_center_point(&bounds), middle_radius(bounds), text_color(number),
                  lines, count);
}

static void draw(Layer *layer, GContext *ctx) {
  GRect bounds = layer_get_bounds(layer);
  const Graph *graph = &s_graphs[layer == s_graphs[1].layer];
  int line = graph->line;
  int spent = line == s_line ? s_spent.now : spent_angle(line);
  if (is_donut(line)) draw_donut(ctx, bounds, spent);
  else if (has_target(line)) draw_ring(ctx, bounds, line, spent);
  else ring_fill(ctx, bounds, RING_BLANK, 0, TRIG_MAX_ANGLE);
  draw_middle(ctx, bounds, line);
  if (PBL_IF_ROUND_ELSE(graph->moving, false)) ring_cut_corners(ctx, bounds, BEHIND);
  draw_text(ctx, bounds, line);
}

// Puts the two graphs nearest the front of the wheel where they should be
static void place(void) {
  GRect bounds = layer_get_bounds(window_get_root_layer(s_window));
  // They are a screen's height apart when one is at the front, and further as they pass
  int radius = bounds.size.h * TRIG_MAX_RATIO / sin_lookup(STEP);
  int lines = 1 + cats_count(), back = -s_turn.now;
  int first = back >= 0 ? back / STEP : -((STEP - 1 - back) / STEP);  // rounded down
  for (int i = 0; i < 2; i++) {
    Graph *graph = &s_graphs[i];
    int angle = (first + i) * STEP + s_turn.now;
    graph->line = ((s_line + first + i) % lines + lines) % lines;
    graph->moving = angle != 0;
    bounds.origin.x = radius * cos_lookup(angle) / TRIG_MAX_RATIO - radius;
    bounds.origin.y = -radius * sin_lookup(angle) / TRIG_MAX_RATIO;
    layer_set_frame(graph->layer, bounds);
    layer_set_hidden(graph->layer, angle >= STEP);
    layer_mark_dirty(graph->layer);
  }
}

static void frame(void *data) {
  s_timer = NULL;
  int64_t now = now_ms();
  bool filling = tween_step(&s_spent, now), turning = tween_step(&s_turn, now);
  if (filling || turning) s_timer = app_timer_register(FRAME_MS, frame, NULL);
  place();
}
static void animate(void) {
  if (!s_timer) s_timer = app_timer_register(1, frame, NULL);
}

static void move(int by) {
  int lines = 1 + cats_count();
  s_line = (s_line + by + lines) % lines;
  tween_jump(&s_spent, spent_angle(s_line));
  tween_jump(&s_turn, s_turn.now + by * STEP);  // from where it had got to
  tween_to(&s_turn, 0, TURN_MS);
  animate();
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
  if (!s_graphs[0].layer) return;
  s_known = budget_load(&s_budget);
  s_total = total_graph();
  if (s_line > cats_count()) {
    s_line = 0;
    tween_jump(&s_turn, 0);
  }
  tween_to(&s_spent, spent_angle(s_line), RING_MS);
  animate();
}

static void load(Window *w) {
  Layer *root = window_get_root_layer(w);
  window_set_background_color(w, BEHIND);
  for (int i = 0; i < 2; i++) {
    s_graphs[i].layer = layer_create(layer_get_bounds(root));
    layer_set_update_proc(s_graphs[i].layer, draw);
    layer_add_child(root, s_graphs[i].layer);
  }
  s_line = 0;
  tween_jump(&s_spent, 0);
  tween_jump(&s_turn, 0);
  graph_screen_refresh();
  place();
}
static void unload(Window *w) {
  if (s_timer) app_timer_cancel(s_timer);
  s_timer = NULL;
  for (int i = 0; i < 2; i++) {
    layer_destroy(s_graphs[i].layer);
    s_graphs[i].layer = NULL;
  }
}
void graph_screen_create(void) {
  s_window = screen_create((WindowHandlers){.load = load, .unload = unload});
  window_set_click_config_provider(s_window, clicks);
}
void graph_screen_open(void) { window_stack_push(s_window, true); }
