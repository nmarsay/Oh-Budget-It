#include "graph_screen.h"
#include "currency.h"
#include "budget.h"
#include "days.h"
#include "line_graph.h"
#include "menus.h"
#include "ring.h"
#include "screens.h"
#include "settings.h"
#include "storage_keys.h"
#include "text.h"
#include "tween.h"

// The full ring is the target. The category's colour is what has been spent, up to today's
// amount: an even share of the target for the days so far. The gap between the two is green or red,
// as deep as the marks for the days, with white inside it to keep it apart from the other colours.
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

#define THINNEST (TRIG_MAX_ANGLE / 120)  // the slice picked on a donut
#define KEY_ROWS 3                       // how many names show at once on the spending donut

// The one on the screen, and the one coming or going
typedef struct { Layer *layer; int line; bool moving; } Graph;

static Window *s_window;
static Graph s_graphs[2];     // these have layers only while the screen is open
static AppTimer *s_timer;
static Budget s_budget;
static bool s_known;          // whether there is a budget to show
static TotalGraph s_total;    // how to draw the total
static bool s_skipping;       // whether to leave out categories with no target
static int s_line;            // 0 for the total, then the categories. Always 0 with a donut.
static int s_place;           // where Up and Down have got to on a donut; see press()
static Tween s_spent;         // how far round the ring the spending reaches, for that line
static Tween s_turn;          // how far the wheel still has to turn to get to that line

static bool has_target(int line) { return s_known && s_budget.lines[line].target > 0; }

// The total is always on the wheel
static bool is_on_wheel(int line) {
  return line == 0 || !s_skipping || !s_known || has_target(line);
}
// The line that is this many places round the wheel from another one
static int line_from(int line, int places) {
  int lines = 1 + cats_count(), step = places < 0 ? lines - 1 : 1;
  for (int i = abs(places); i > 0; i--) {
    do line = (line + step) % lines; while (!is_on_wheel(line));
  }
  return line;
}

// Only colours tell the slices apart, so black and white watches never draw a donut
static bool is_donut(int line) {
  return PBL_IF_COLOR_ELSE(line == 0 && s_known && (s_total == TOTAL_BUDGET_DONUT || s_total == TOTAL_SPENDING_DONUT), false);
}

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
// Finds the slices that show, in the order they go round. Returns how many there are.
static int find_slices(int slices[MAX_CATS + 1]) {
  int count = 0;
  for (int i = 0; i <= cats_count(); i++) if (slice_spent(i)) slices[count++] = i;
  return count;
}
static const char *slice_name(int slice) { return slice < cats_count() ? cats_name(slice) : "Other"; }
static GColor slice_color(int slice) {
  return slice < cats_count() ? cats_color(slice) : GColorDarkGray;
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
  if (s_total == TOTAL_LINES) return TRIG_MAX_ANGLE;  // all of the line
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

static void fill_gap(GContext *ctx, GRect bounds, GColor color, int to) {
  ring_fill(ctx, bounds, color, 0, to);
  ring_fill_inner_half(ctx, bounds, GColorWhite, 0, to);
}

static void draw_ring(GContext *ctx, GRect bounds, int line, int spent) {
  int days = budget_days(&s_budget);
  int today = TRIG_MAX_ANGLE * budget_day(&s_budget) / days;
  ring_fill(ctx, bounds, RING_BLANK, 0, TRIG_MAX_ANGLE);
  if (spent < today) fill_gap(ctx, bounds, UNDER_COLOR, today);
  else fill_gap(ctx, bounds, OVER_COLOR, spent);
  int spent_end = PBL_IF_COLOR_ELSE(spent < today ? spent : today, spent);
  // How far the red carries on. Black and white watches have no other colour to show this in.
  int past_start = PBL_IF_COLOR_ELSE(spent > TRIG_MAX_ANGLE ? spent - TRIG_MAX_ANGLE : 0, 0);
  ring_fill(ctx, bounds, spent_color(line), past_start, spent_end);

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

// The slice that the budget donut is showing at its full depth, or -1 for all of them
static int picked_slice(void) {
  int slices[MAX_CATS + 1];
  if (s_total != TOTAL_BUDGET_DONUT || s_place < 1 || s_place > find_slices(slices)) return -1;
  return slices[s_place - 1];
}

// Shows the slices up to an angle, so that they can fill the ring one after another
static void draw_donut(GContext *ctx, GRect bounds, int shown) {
  int whole = donut_whole(), before = 0, picked = picked_slice(), picked_from = 0, picked_to = 0;
  ring_fill(ctx, bounds, RING_BLANK, 0, TRIG_MAX_ANGLE);
  for (int i = 0; i <= cats_count(); i++) {
    int from = donut_angle(before, whole);
    before += slice_spent(i);
    int to = donut_angle(before, whole);
    if (to > shown) to = shown;
    ring_fill(ctx, bounds, slice_color(i), from, to);
    if (i == picked) {
      picked_from = from;
      picked_to = to;
    }
  }
  if (picked < 0) return;
  // The others are half as deep, with white inside them, like the green and red on a ring
  int end = donut_angle(before, whole);
  if (end > shown) end = shown;
  // Stop short of the last slice if it is the one picked, or a thin white line shows after it
  if (picked_to == end && end < TRIG_MAX_ANGLE) end = picked_from;
  ring_fill_inner_half(ctx, bounds, GColorWhite, 0, end);
  // Wide enough to see, however little was spent
  if (picked_to < picked_from + THINNEST) picked_to = picked_from + THINNEST;
  if (picked_to > TRIG_MAX_ANGLE) picked_to = TRIG_MAX_ANGLE;
  if (picked_from > picked_to - THINNEST) picked_from = picked_to - THINNEST;
  ring_fill(ctx, bounds, slice_color(picked), picked_from, picked_to);
}

// The middle is the category's colour, or white for the total and on black and white watches
static GColor middle_color(int line) {
  return PBL_IF_COLOR_ELSE(line ? cats_color(line - 1) : GColorWhite, GColorWhite);
}
static GColor text_color(int line) {
  return PBL_IF_COLOR_ELSE(line ? cats_text_color(line - 1) : GColorBlack, GColorBlack);
}

// The names on the spending donut, with the most spent first
static void draw_key(GContext *ctx, GRect bounds, const int slices[], int count) {
  int order[MAX_CATS + 1];
  for (int i = 0; i < count; i++) {
    int at = i;
    for (; at > 0 && slice_spent(order[at - 1]) < slice_spent(slices[i]); at--) order[at] = order[at - 1];
    order[at] = slices[i];
  }
  KeyRow rows[KEY_ROWS];
  int shown = 0;
  for (int i = s_place; i < count && shown < KEY_ROWS; i++) {
    rows[shown++] = (KeyRow){slice_name(order[i]), slice_color(order[i])};
  }
  char heading[32], cost[MONEY_SIZE];
  money_write(cost, s_budget.lines[0].spent);
  snprintf(heading, sizeof(heading), "%s spent", cost);
  text_draw_key(ctx, grect_center_point(&bounds), ring_inner_radius(bounds), heading, rows, shown,
                s_place > 0, s_place + shown < count);
}

static void draw_text(GContext *ctx, GRect bounds, int number) {
  char first[32], second[32], cost[MONEY_SIZE];
  const char *lines[4] = {number ? cats_name(number - 1) : "Total", first, second};
  int count = 3;
  const BudgetLine *line = &s_budget.lines[number];
  int target = line->target, spent = line->spent;
  int slices[MAX_CATS + 1], slice_count = is_donut(number) ? find_slices(slices) : 0;
  int picked = slice_count ? picked_slice() : -1;
  if (slice_count && s_total == TOTAL_SPENDING_DONUT) {
    draw_key(ctx, bounds, slices, slice_count);
    return;
  }
  if (picked >= 0) {
    lines[0] = slice_name(picked);
    spent = slice_spent(picked);
    money_write(cost, spent);
    snprintf(first, sizeof(first), "%s spent", cost);
    if (picked == cats_count()) count = 2;  // these categories are gone, and their targets with them
    else if (!has_target(picked + 1)) strcpy(second, "No target");
    else snprintf(second, sizeof(second), "%d%% of target",
                  (int)((int64_t)100 * spent / s_budget.lines[picked + 1].target));
  } else if (!s_known) {
    strcpy(first, "No totals yet");
    strcpy(second, "Open by phone");
  } else if (is_donut(number) && s_total == TOTAL_SPENDING_DONUT) {
    money_write(cost, spent);
    snprintf(first, sizeof(first), "%s spent", cost);
    count = 2;
  } else if (!has_target(number)) {
    money_write(cost, spent);
    snprintf(first, sizeof(first), "%s spent", cost);
    strcpy(second, "No target");
  } else if (spent > target) {
    // It reads as one sentence, starting with the name
    money_write(cost, spent - target);
    snprintf(first, sizeof(first), "is %s over", cost);
    money_write(second, target);
    lines[2] = "the budget of";
    lines[3] = second;
    count = 4;
  } else {
    money_write(cost, target - spent);
    snprintf(first, sizeof(first), "%s left", cost);
    money_write(cost, target);
    snprintf(second, sizeof(second), "of %s", cost);
  }
  text_draw_lines(ctx, grect_center_point(&bounds), ring_inner_radius(bounds), text_color(number),
                  lines, count);
}

static GColor line_color(int line) {
  return PBL_IF_COLOR_ELSE(line ? cats_color(line - 1) : GColorDukeBlue, GColorBlack);
}

static void draw(Layer *layer, GContext *ctx) {
  GRect bounds = layer_get_bounds(layer);
  const Graph *graph = &s_graphs[layer == s_graphs[1].layer];
  int line = graph->line;
  int spent = line == s_line ? s_spent.now : spent_angle(line);
  bool is_line = s_known && s_total == TOTAL_LINES;
  if (is_line) {
    line_graph_draw(ctx, bounds, &s_budget, line, line ? cats_name(line - 1) : "Total",
                    line_color(line), spent);
  } else {
    if (is_donut(line)) draw_donut(ctx, bounds, spent);
    else if (has_target(line)) draw_ring(ctx, bounds, line, spent);
    else ring_fill(ctx, bounds, RING_BLANK, 0, TRIG_MAX_ANGLE);
    ring_fill_middle(ctx, bounds, middle_color(line));
  }
  if (PBL_IF_ROUND_ELSE(graph->moving, false)) ring_cut_corners(ctx, bounds, BEHIND);
  if (!is_line) draw_text(ctx, bounds, line);
}

// Puts the two graphs nearest the front of the wheel where they should be
static void place(void) {
  GRect bounds = layer_get_bounds(window_get_root_layer(s_window));
  // They are a screen's height apart when one is at the front, and further as they pass
  int radius = bounds.size.h * TRIG_MAX_RATIO / sin_lookup(STEP);
  int back = -s_turn.now;
  int first = back >= 0 ? back / STEP : -((STEP - 1 - back) / STEP);  // rounded down
  for (int i = 0; i < 2; i++) {
    Graph *graph = &s_graphs[i];
    int angle = (first + i) * STEP + s_turn.now;
    graph->line = line_from(s_line, first + i);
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
  int line = line_from(s_line, by);
  if (line == s_line) return;  // the total is the only one
  s_line = line;
  tween_jump(&s_spent, spent_angle(s_line));
  tween_jump(&s_turn, s_turn.now + by * STEP);  // from where it had got to
  tween_to(&s_turn, 0, TURN_MS);
  animate();
}
// Keeps the place on a donut within the slices it has now
static void check_place(void) {
  int slices[MAX_CATS + 1], count = find_slices(slices);
  int last = s_total == TOTAL_BUDGET_DONUT ? count : count - KEY_ROWS;
  if (s_place > last) s_place = last;
  if (s_place < 0) s_place = 0;
}
// Up goes to the next category, as it does in the list of them. On the budget donut, Down goes
// clockwise round all the slices, then the total, and Up goes back. The spending donut scrolls its
// names, so there Up goes up.
static void press(int by) {
  if (!is_donut(0)) {
    move(by);
    return;
  }
  int slices[MAX_CATS + 1], places = 1 + find_slices(slices);
  if (s_total == TOTAL_BUDGET_DONUT) s_place = (s_place - by + places) % places;
  else s_place -= by;
  check_place();
  place();
}
static void up(ClickRecognizerRef r, void *c) { press(1); }
static void down(ClickRecognizerRef r, void *c) { press(-1); }
static void open_menu(ClickRecognizerRef r, void *c) { menus_open_options(); }
static void clicks(void *ctx) {
  window_single_repeating_click_subscribe(BUTTON_ID_UP, 300, up);
  window_single_repeating_click_subscribe(BUTTON_ID_DOWN, 300, down);
  window_single_click_subscribe(BUTTON_ID_SELECT, open_menu);
}

void graph_screen_refresh(void) {
  if (!s_graphs[0].layer) return;
  s_known = budget_load(&s_budget);
  days_load();
  if (s_total != total_graph()) s_place = 0;
  s_total = total_graph();
  s_skipping = setting_is_on(KEY_SKIP_NO_TARGET);
  check_place();
  if (s_line > cats_count() || is_donut(0) || !is_on_wheel(s_line)) {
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
  s_place = 0;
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
