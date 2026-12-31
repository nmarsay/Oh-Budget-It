#pragma once
#include <pebble.h>

// Text that follows the watch's Text Size setting. Amounts and messages shrink to fit the screen.
// Categories' names don't: a watch shows them all in one size, and any too long end in dots.

typedef struct { const char *key; int height; } Font;
typedef struct { Font title, hint, row, done; int selected_height, row_height; } TextSizes;

// The sizes for this watch and its setting. Call text_init() first.
extern const TextSizes *g_sizes;
void text_init(int screen_width);

// The room for a centred line of text. That is either a width or, if there is a radius, a
// circle whose middle is some way above or below the line.
typedef struct { int width, radius, from_middle; } Space;

// The largest font, from this one down, in which the text fits
Font fit_bold(Font font, const char *text, Space space);
Font fit_plain(Font font, const char *text, Space space);
// The largest font, from this one down, with room for a category's name
Font fit_name(Font font, Space space);

// This font, or the spare one if the watch's software doesn't have it
Font usable_font(Font font, Font spare);

// How far in from the left a circle starts, at a distance from its middle
int curve_inset(int radius, int from_middle);

// Where to put a line of text so its letters are centred on a height
int text_top(int middle, Font font);

// Centred text, with its first line's letters centred on a height
TextLayer *text_label(Layer *root, int middle, int lines, Font font);

// Three lines in the middle of the screen, the last of which can be a category's name. Changes the
// font to the one they fit in.
TextLayer *text_three_lines(Layer *root, const char *text, bool ends_in_name, Font *font);

// Draws a centred line of text across the screen, with its letters centred on a height
void text_draw_across(GContext *ctx, GRect bounds, int y, const char *text, Font font);

// Draws some lines in the middle of a circle: a name, then the rest, which are all the same size.
void text_draw_lines(GContext *ctx, GPoint middle, int radius, GColor color,
                     const char *const *lines, int count);

// Draws a heading in the middle of a circle, then a row for each name with a dot in its colour.
// Arrows show whether there are more names above or below.
typedef struct { const char *name; GColor color; } KeyRow;
void text_draw_key(GContext *ctx, GPoint middle, int radius, const char *heading,
                   const KeyRow *rows, int count, bool above, bool below);

// A line of small text, some way below the middle, or above it if that is negative
TextLayer *text_hint_line(Layer *root, int from_middle, const char *text);
