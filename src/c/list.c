#include "list.h"
#include "screens.h"

static int item_in_row(const List *list, int row) { return list->count() - 1 - row; }
static uint16_t rows(MenuLayer *m, uint16_t s, void *c) { return ((List *)c)->count(); }
static int16_t row_height(MenuLayer *m, MenuIndex *i, void *c) {
  // On round screens the selected row, which stays in the middle, is taller
  bool taller = PBL_IF_ROUND_ELSE(menu_layer_is_index_selected(m, i), false);
  return taller ? g_sizes->selected_height : g_sizes->row_height;
}

static int row_indent(int width) { return PBL_IF_ROUND_ELSE(width / 10, width / 20); }

// Left-aligned like the watch's own menu, which follows the curve of a round screen
static void draw_row(GContext *g, const Layer *cell, MenuIndex *i, void *c) {
  const List *list = c;
  GSize size = layer_get_bounds(cell).size;
  int x = row_indent(size.w), right = size.w;
#ifdef PBL_ROUND
  int radius = size.w / 2;
  int row_middle = layer_convert_point_to_screen(cell, GPoint(0, size.h / 2)).y;
  int inset = curve_inset(radius, abs(row_middle - radius));
  x += inset;
  right -= inset;
#endif
  int item = item_in_row(list, i->row);
  bool highlighted = menu_cell_layer_is_highlighted(cell);
  if (highlighted) {
    graphics_context_set_fill_color(g, list->color(item));
    graphics_fill_rect(g, layer_get_bounds(cell), 0, GCornerNone);
  }
  graphics_context_set_text_color(g, highlighted ? list->text_color(item) : GColorBlack);
  // Only tall enough for one line, so a name that is too long ends in dots
  graphics_draw_text(g, list->name(item),
                     fonts_get_system_font(list->font.key),
                     GRect(x, text_top(size.h / 2, list->font), right - x,
                           list->font.height * 3 / 2),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
}
static void pick_row(MenuLayer *m, MenuIndex *i, void *c) {
  const List *list = c;
  list->pick(item_in_row(list, i->row));
}

// The largest size in which every name fits, but no smaller than the other text
static void choose_row_font(List *list, int width) {
  // On round screens, names have to fit the rows above and below the selected one
  Space space = {.width = width - 2 * row_indent(width), .radius = PBL_IF_ROUND_ELSE(width / 2, 0),
                 .from_middle = (g_sizes->selected_height + g_sizes->row_height) / 2};
  Font font = usable_font(g_sizes->row, g_sizes->title);
  for (int i = 0; i < list->count(); i++) font = fit_bold(font, list->name(i), space);
  list->font = font.height < g_sizes->title.height ? g_sizes->title : font;
}
static void start_at_bottom(const List *list) {
  menu_layer_set_selected_index(list->menu, MenuIndex(0, list->count() - 1),
                                PBL_IF_ROUND_ELSE(MenuRowAlignCenter, MenuRowAlignBottom), false);
}
static void load(Window *w) {
  List *list = window_get_user_data(w);
  Layer *root = window_get_root_layer(w);
  // On round screens, only as tall as the rows that fit whole, like the watch's own menu
  GRect frame = layer_get_bounds(root);
  choose_row_font(list, frame.size.w);
  int margin = PBL_IF_ROUND_ELSE(
      (frame.size.h - g_sizes->selected_height) % (2 * g_sizes->row_height) / 2, 0);
  list->menu = menu_layer_create(grect_inset(frame, GEdgeInsets(margin, 0)));
  menu_layer_set_callbacks(list->menu, list, (MenuLayerCallbacks){
    .get_num_rows = rows, .get_cell_height = row_height, .draw_row = draw_row,
    .select_click = pick_row});
  menu_layer_set_click_config_onto_window(list->menu, w);
  layer_add_child(root, menu_layer_get_layer(list->menu));
  start_at_bottom(list);
}
static void unload(Window *w) {
  List *list = window_get_user_data(w);
  menu_layer_destroy(list->menu);
  list->menu = NULL;
}

Window *list_create(List *list) {
  Window *w = screen_create((WindowHandlers){.load = load, .unload = unload});
  window_set_user_data(w, list);
  return w;
}

void list_refresh(List *list) {
  if (!list->menu) return;
  choose_row_font(list, layer_get_bounds(menu_layer_get_layer(list->menu)).size.w);
  menu_layer_reload_data(list->menu);
  start_at_bottom(list);
}
