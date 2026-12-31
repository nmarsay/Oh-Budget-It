#include "line_graph.h"
#include "currency.h"
#include "days.h"
#include "text.h"

#define DASH 8
#define DASH_GAP 6

// Where the graph is on the screen, and what it goes up to
typedef struct { int left, right, top, bottom, days, most; } Plot;

static int plot_x(const Plot *p, int day) {
  return p->left + (p->right - p->left) * day / p->days;
}
static int plot_y(const Plot *p, int amount) {
  if (amount < 0) amount = 0;
  return p->bottom - (int)((int64_t)(p->bottom - p->top) * amount / p->most);
}

// To the nearest pound, as there isn't much room
static void write_pounds(char text[MONEY_SIZE], int amount) {
  if (currency_is_whole()) {
    money_write(text, amount);
    return;
  }
  money_write(text, (amount + 50) / 100 * 100);
  text[strlen(text) - 3] = '\0';  // without the .00
}

static void draw_text(GContext *ctx, GRect bounds, int budget_today, const BudgetLine *line,
                      const char *name, int name_y, int second_y) {
  char text[MONEY_SIZE + 16], cost[MONEY_SIZE];
  int away = line->spent - budget_today, half = bounds.size.h / 2;
  if (line->target <= 0) {
    money_write(cost, line->spent);
    snprintf(text, sizeof(text), "%s spent", cost);
  } else if (abs(away) < (currency_is_whole() ? 1 : 50)) {
    strcpy(text, "On target so far");
  } else {
    write_pounds(cost, abs(away));
    snprintf(text, sizeof(text), "%s %s so far", cost, away > 0 ? "over" : "under");
  }
  Space space = {.width = bounds.size.w - 4, .radius = PBL_IF_ROUND_ELSE(half, 0),
                 .from_middle = half - name_y};
  text_draw_across(ctx, bounds, name_y, name, fit_name(g_sizes->title, space));
  space.from_middle = half - second_y;
  text_draw_across(ctx, bounds, second_y, text, fit_plain(g_sizes->hint, text, space));
}

// A mark for each day, with a longer one and the date on a few of them
static void draw_days(GContext *ctx, const Plot *p, int32_t start, Font font) {
  const int dates[] = {1, p->days / 3, 2 * p->days / 3, p->days};
  for (int day = 1; day <= p->days; day++) {
    int x = plot_x(p, day);
    bool dated = false;
    for (int i = 0; i < (int)ARRAY_LENGTH(dates); i++) dated = dated || dates[i] == day;
    graphics_context_set_stroke_width(ctx, 1);
    graphics_draw_line(ctx, GPoint(x, p->bottom), GPoint(x, p->bottom + (dated ? 6 : 3)));
    if (!dated) continue;
    // The middle of the day, in case the clocks change
    time_t noon = start + (day - 1) * SECONDS_PER_DAY + SECONDS_PER_DAY / 2;
    char text[4];
    snprintf(text, sizeof(text), "%d", localtime(&noon)->tm_mday);
    graphics_draw_text(ctx, text, fonts_get_system_font(font.key),
                       GRect(x - 15, text_top(p->bottom + 8 + font.height / 2, font), 30, font.height * 3 / 2),
                       GTextOverflowModeFill, GTextAlignmentCenter, NULL);
  }
}

static void draw_dashes(GContext *ctx, GPoint from, GPoint to) {
  int across = to.x - from.x, up = to.y - from.y, length = across;
  while (length * length < across * across + up * up) length++;
  for (int at = 0; at < length; at += DASH + DASH_GAP) {
    int end = at + DASH < length ? at + DASH : length;
    graphics_draw_line(ctx, GPoint(from.x + across * at / length, from.y + up * at / length),
                       GPoint(from.x + across * end / length, from.y + up * end / length));
  }
}

// Returns where the line ends
static GPoint draw_spent(GContext *ctx, const Plot *p, const int32_t *spent, int today, int shown) {
  GPoint from = GPoint(p->left, p->bottom);
  int end = p->left + (plot_x(p, today) - p->left) * (int64_t)shown / TRIG_MAX_ANGLE;
  for (int day = 1; day <= today && from.x < end; day++) {
    GPoint to = GPoint(plot_x(p, day), plot_y(p, spent[day]));
    if (to.x > end) {
      to.y = from.y + (to.y - from.y) * (end - from.x) / (to.x - from.x);
      to.x = end;
    }
    graphics_draw_line(ctx, from, to);
    from = to;
  }
  return from;
}

void line_graph_draw(GContext *ctx, GRect bounds, const Budget *b, int number, const char *name,
                     GColor color, int shown) {
  const BudgetLine *line = &b->lines[number];
  int w = bounds.size.w, h = bounds.size.h, today = budget_day(b);
  bool big = w >= 200;
  Font font = big ? (Font){FONT_KEY_GOTHIC_18, 18} : (Font){FONT_KEY_GOTHIC_14, 14};
  int name_y = PBL_IF_ROUND_ELSE(h * 16 / 100, g_sizes->title.height * 2 / 3);
  int second_y = name_y + (g_sizes->title.height + g_sizes->hint.height) * 3 / 5;

  Plot p = {.days = budget_days(b), .right = PBL_IF_ROUND_ELSE(w * 214 / 260, w - 10),
            .top = second_y + g_sizes->hint.height / 2 + (big ? 14 : 8),
            .bottom = PBL_IF_ROUND_ELSE(h * 75 / 100, h - font.height - 10)};
  p.most = line->target > line->spent ? line->target : line->spent;
  if (p.most <= 0) p.most = 1;

  graphics_context_set_fill_color(ctx, GColorWhite);
  graphics_fill_rect(ctx, bounds, 0, GCornerNone);
  graphics_context_set_text_color(ctx, GColorBlack);
  graphics_context_set_stroke_color(ctx, GColorBlack);
  int budget_today = (int64_t)line->target * today / p.days;
  draw_text(ctx, bounds, budget_today, line, name, name_y, second_y);

  // The target goes beside the graph, which starts far enough in to leave room for it
  int marked = line->target > 0 ? line->target : line->spent;
  p.left = w * (big ? 44 : 30) / 260;
  if (marked > 0) {
    char text[MONEY_SIZE];
    write_pounds(text, marked);
    int y = plot_y(&p, marked);
    if (y > p.bottom - font.height / 2) y = p.bottom - font.height / 2;
    int edge = PBL_IF_ROUND_ELSE(curve_inset(w / 2, abs(y - h / 2) + font.height / 2), 0) + 3;
    int width = graphics_text_layout_get_content_size(text, fonts_get_system_font(font.key),
        GRect(0, 0, w, 60), GTextOverflowModeFill, GTextAlignmentLeft).w;
    if (p.left < edge + width + 7) p.left = edge + width + 7;
    graphics_draw_text(ctx, text, fonts_get_system_font(font.key),
                       GRect(p.left - 7 - width, text_top(y, font), width + 1, font.height * 3 / 2),
                       GTextOverflowModeFill, GTextAlignmentRight, NULL);
    graphics_context_set_stroke_width(ctx, 1);
    graphics_draw_line(ctx, GPoint(p.left - 4, plot_y(&p, marked)), GPoint(p.left, plot_y(&p, marked)));
  }
  draw_days(ctx, &p, b->start, font);
  graphics_context_set_stroke_width(ctx, big ? 2 : 1);
  graphics_draw_line(ctx, GPoint(p.left, p.top - 4), GPoint(p.left, p.bottom));
  graphics_draw_line(ctx, GPoint(p.left, p.bottom), GPoint(p.right, p.bottom));

  if (line->target > 0) {
    graphics_context_set_stroke_color(ctx, PBL_IF_COLOR_ELSE(GColorDarkGray, GColorBlack));
    graphics_context_set_stroke_width(ctx, big ? 3 : 1);
    draw_dashes(ctx, GPoint(p.left, p.bottom), GPoint(p.right, plot_y(&p, line->target)));
  }

  int32_t spent[1 + MAX_DAYS];
  days_spent(b, number, spent);
  // With a black edge, so the pale colours show up on white
  graphics_context_set_stroke_color(ctx, GColorBlack);
  graphics_context_set_stroke_width(ctx, big ? 7 : 5);
  GPoint end = draw_spent(ctx, &p, spent, today, shown);
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_circle(ctx, end, big ? 7 : 5);
  graphics_context_set_stroke_color(ctx, color);
  graphics_context_set_stroke_width(ctx, big ? 5 : 3);
  draw_spent(ctx, &p, spent, today, shown);
  graphics_context_set_fill_color(ctx, color);
  graphics_fill_circle(ctx, end, big ? 5 : 3);
}
