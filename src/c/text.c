#include "text.h"

// Text sizes for the watch's Text Size setting. The amount itself stays the same.
// The category list has the row heights of the Round 2's own app menu. Amounts and messages
// that are too wide for the screen step down a size; see fit_font().
static const TextSizes TEXT_SMALL = {
  .title = {FONT_KEY_GOTHIC_18_BOLD, 18}, .hint = {FONT_KEY_GOTHIC_14, 14},
  .row = {FONT_KEY_GOTHIC_18_BOLD, 18}, .done = {FONT_KEY_GOTHIC_24_BOLD, 24},
  .selected_height = 52, .row_height = 38};
static const TextSizes TEXT_MEDIUM = {
  .title = {FONT_KEY_GOTHIC_24_BOLD, 24}, .hint = {FONT_KEY_GOTHIC_18, 18},
  .row = {FONT_KEY_GOTHIC_24_BOLD, 24}, .done = {FONT_KEY_GOTHIC_28_BOLD, 28},
  .selected_height = 55, .row_height = 45};
// The watch has this font for its own big titles, but the SDK doesn't list it.
// Software without it would give a tiny font, so usable_font() checks for that.
#define FONT_KEY_BIG_ROW "RESOURCE_ID_GOTHIC_36_BOLD"
static const TextSizes TEXT_LARGE = {
  .title = {FONT_KEY_GOTHIC_28_BOLD, 28}, .hint = {FONT_KEY_GOTHIC_24, 24},
  .row = {FONT_KEY_BIG_ROW, 36}, .done = {FONT_KEY_BITHAM_42_BOLD, 42},
  .selected_height = 66, .row_height = 56};
const TextSizes *g_sizes;

// Sizes to step down through
static const Font BOLD_FONTS[] = {
  {FONT_KEY_BITHAM_42_BOLD, 42}, {FONT_KEY_GOTHIC_28_BOLD, 28}, {FONT_KEY_GOTHIC_24_BOLD, 24},
  {FONT_KEY_GOTHIC_18_BOLD, 18}, {FONT_KEY_GOTHIC_14_BOLD, 14}};
static const Font PLAIN_FONTS[] = {
  {FONT_KEY_GOTHIC_24, 24}, {FONT_KEY_GOTHIC_18, 18}, {FONT_KEY_GOTHIC_14, 14}};

Font usable_font(Font font, Font spare) {
  GSize size = graphics_text_layout_get_content_size("A", fonts_get_system_font(font.key),
      GRect(0, 0, 100, 100), GTextOverflowModeWordWrap, GTextAlignmentLeft);
  return size.h < font.height ? spare : font;
}

static int text_width(const char *text, Font font) {
  return graphics_text_layout_get_content_size(text, fonts_get_system_font(font.key),
      GRect(0, 0, 500, 60), GTextOverflowModeWordWrap, GTextAlignmentLeft).w;
}

// How far in from the left a circle starts, at a distance from its middle
int curve_inset(int radius, int from_middle) {
  int x = 0;
  while (x < radius &&
         (radius - x) * (radius - x) + from_middle * from_middle > radius * radius) x++;
  return x;
}
// The first font, from this one down, in which a centred line of text fits the space.
// That is either a width or, if there is a radius, a circle whose middle is some way
// above or below the line. The circle has to be wide enough at the line's far edge.
static Font fit_font(Font font, const Font *smaller, int count, const char *text, Space space) {
  for (int i = 0; i < count; i++) {
    int width = space.width;
    if (space.radius) {
      width = 2 * (space.radius - curve_inset(space.radius, space.from_middle + font.height / 2));
    }
    if (text_width(text, font) <= width) break;
    if (smaller[i].height < font.height) font = smaller[i];
  }
  return font;
}
Font fit_bold(Font font, const char *text, Space space) {
  return fit_font(font, BOLD_FONTS, ARRAY_LENGTH(BOLD_FONTS), text, space);
}
Font fit_plain(Font font, const char *text, Space space) {
  return fit_font(font, PLAIN_FONTS, ARRAY_LENGTH(PLAIN_FONTS), text, space);
}
// This is about as wide as names of 10 letters get
#define WIDE_NAME "Takeaways"
Font fit_name(Font font, Space space) { return fit_bold(font, WIDE_NAME, space); }

// The Time 2 and Round 2 report their Small, Medium and Large settings one step up
static const TextSizes *sizes_for(PreferredContentSize size, int screen_width) {
  int step = (int)size - (screen_width >= 200 ? 1 : 0);
  if (step >= (int)PreferredContentSizeLarge) return &TEXT_LARGE;
  if (step == (int)PreferredContentSizeMedium) return &TEXT_MEDIUM;
  return &TEXT_SMALL;
}

// Where to put a line of text so its letters are centred on a point
int text_top(int middle, Font font) { return middle - font.height * 16 / 25; }

void text_init(int screen_width) {
  g_sizes = sizes_for(preferred_content_size(), screen_width);
}

// Centred text, with its first line's letters centred on a height
TextLayer *text_label(Layer *root, int middle, int lines, Font font) {
  TextLayer *t = text_layer_create(GRect(0, text_top(middle, font), layer_get_bounds(root).size.w,
                                         lines * font.height + font.height / 2));
  text_layer_set_text_alignment(t, GTextAlignmentCenter);
  text_layer_set_background_color(t, GColorClear);
  text_layer_set_font(t, fonts_get_system_font(font.key));
  layer_add_child(root, text_layer_get_layer(t));
  return t;
}

// Three centred lines, in the largest font, from this one down, in which each of them fits
TextLayer *text_three_lines(Layer *root, const char *text, bool ends_in_name, Font *font) {
  GSize size = layer_get_bounds(root).size;
  int mid = size.h / 2;
  char line[32];
  const char *start = text;
  for (int i = 0; i < 3; i++) {
    int length = 0;
    while (start[length] && start[length] != '\n' && length < (int)sizeof(line) - 1) length++;
    memcpy(line, start, length);
    line[length] = '\0';
    start += length + 1;
    Space space = {.width = size.w - 4, .radius = PBL_IF_ROUND_ELSE(size.w / 2, 0),
                   .from_middle = i == 1 ? 0 : font->height};
    *font = ends_in_name && i == 2 ? fit_name(*font, space) : fit_bold(*font, line, space);
  }
  // The second line goes in the middle of the screen
  TextLayer *t = text_label(root, mid - font->height, 3, *font);
  text_layer_set_overflow_mode(t, GTextOverflowModeTrailingEllipsis);
  text_layer_set_text(t, text);
  return t;
}

static void draw_line(GContext *ctx, GPoint middle, int radius, int down, const char *text,
                      Font font) {
  int half = radius - curve_inset(radius, abs(down) + font.height / 2);
  graphics_draw_text(ctx, text, fonts_get_system_font(font.key),
                     GRect(middle.x - half, text_top(middle.y + down, font), 2 * half,
                           font.height * 3 / 2),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
}
void text_draw_across(GContext *ctx, GRect bounds, int y, const char *text, Font font) {
  int half = bounds.size.w / 2;
  int inset = PBL_IF_ROUND_ELSE(curve_inset(half, abs(y - half) + font.height / 2), 2);
  graphics_draw_text(ctx, text, fonts_get_system_font(font.key),
                     GRect(inset, text_top(y, font), 2 * (half - inset), font.height * 3 / 2),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
}
// How far a line is below the middle, or above it if this is negative
static int line_down(int line, int count, Font font) {
  return (2 * line - (count - 1)) * font.height * 6 / 5 / 2;
}
void text_draw_lines(GContext *ctx, GPoint middle, int radius, GColor color,
                     const char *const *lines, int count) {
  Font font = g_sizes->title;
  for (int i = 1; i < count; i++) {
    font = fit_bold(font, lines[i],
                    (Space){.radius = radius, .from_middle = abs(line_down(i, count, font))});
  }
  int name_down = line_down(0, count, font);
  Font name_font = fit_name(font, (Space){.radius = radius, .from_middle = abs(name_down)});
  graphics_context_set_text_color(ctx, color);
  draw_line(ctx, middle, radius, name_down, lines[0], name_font);
  for (int i = 1; i < count; i++) {
    draw_line(ctx, middle, radius, line_down(i, count, font), lines[i], font);
  }
}

// A small triangle, with its point this far below the middle, or above it if this is negative
static void draw_arrow(GContext *ctx, GPoint middle, int down) {
  int back = down > 0 ? -1 : 1;
  for (int i = 0; i < 6; i++) {
    int y = middle.y + down + back * i;
    graphics_draw_line(ctx, GPoint(middle.x - i, y), GPoint(middle.x + i, y));
  }
}
void text_draw_key(GContext *ctx, GPoint middle, int radius, const char *heading,
                   const KeyRow *rows, int count, bool above, bool below) {
  Font font = g_sizes->title;
  int edge = line_down(count, count + 1, font);
  int dot = font.height / 4, indent = 3 * dot;
  int half = radius - curve_inset(radius, edge + font.height / 2);
  font = fit_name(font, (Space){.width = 2 * half - indent});
  edge = line_down(count, count + 1, font);
  graphics_context_set_text_color(ctx, GColorBlack);
  draw_line(ctx, middle, radius, -edge, heading,
            fit_bold(font, heading, (Space){.radius = radius, .from_middle = edge}));
  // Every name starts in the same place, so that they stay in line as they scroll
  int left = middle.x - (indent + text_width(WIDE_NAME, font)) / 2;
  for (int i = 0; i < count; i++) {
    int y = middle.y + line_down(i + 1, count + 1, font);
    graphics_context_set_fill_color(ctx, rows[i].color);
    graphics_fill_circle(ctx, GPoint(left + dot, y), dot);
    graphics_draw_text(ctx, rows[i].name, fonts_get_system_font(font.key),
                       GRect(left + indent, text_top(y, font), middle.x + half - left - indent,
                             font.height * 3 / 2),
                       GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
  }
  graphics_context_set_stroke_color(ctx, GColorBlack);
  graphics_context_set_stroke_width(ctx, 1);
  int arrow = edge + font.height / 2 + 10;
  if (above) draw_arrow(ctx, middle, -arrow);
  if (below) draw_arrow(ctx, middle, arrow);
}

TextLayer *text_hint_line(Layer *root, int from_middle, const char *text) {
  GSize size = layer_get_bounds(root).size;
  Space space = {.width = size.w, .radius = PBL_IF_ROUND_ELSE(size.w / 2, 0),
                 .from_middle = abs(from_middle)};
  TextLayer *t = text_label(root, size.h / 2 + from_middle, 1, fit_plain(g_sizes->hint, text, space));
  text_layer_set_text(t, text);
  return t;
}
