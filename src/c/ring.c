// Adapted from drawing_render and prv_render_progress_ring in Timer+,
// Copyright (c) 2026 Eric Phillips, MIT License (see licenses/timer-plus.txt).
#include "ring.h"
#include <limits.h>

// The size of the middle circle follows Timer+: a share of the screen's height, a little
// smaller on rectangular screens so that the ring shows at the sides.
int ring_inner_radius(GRect bounds) {
  return PBL_IF_ROUND_ELSE(bounds.size.h * 102 / 260, bounds.size.h * 375 / 1000);
}

// How far the corners are from the middle
static int outer_radius(GRect bounds) {
  const int PADDING = 1;
  int32_t corner = atan2_lookup(bounds.size.h, bounds.size.w);
  return (int32_t)bounds.size.h * TRIG_MAX_RATIO / sin_lookup(corner) / 2 + PADDING;
}

static GRect outer_square(GRect bounds) {
  int radius = outer_radius(bounds);
  return GRect(bounds.origin.x + bounds.size.w / 2 - radius,
               bounds.origin.y + bounds.size.h / 2 - radius, radius * 2, radius * 2);
}

// Drawn past the edges, because a ring drawn to fit the screen leaves a thin line around it
void ring_fill(GContext *ctx, GRect bounds, GColor color, int from, int to) {
  if (from >= to) return;
  graphics_context_set_fill_color(ctx, color);
  if (from <= 0 && to >= TRIG_MAX_ANGLE) {
    graphics_fill_rect(ctx, bounds, 0, GCornerNone);
    return;
  }
  graphics_fill_radial(ctx, outer_square(bounds), GOvalScaleModeFillCircle, outer_radius(bounds),
                       from, to);
}

void ring_cut_corners(GContext *ctx, GRect bounds, GColor color) {
  graphics_context_set_fill_color(ctx, color);
  graphics_fill_radial(ctx, outer_square(bounds), GOvalScaleModeFillCircle,
                       outer_radius(bounds) - bounds.size.w / 2, 0, TRIG_MAX_ANGLE);
}

void ring_fill_middle(GContext *ctx, GRect bounds, GColor color) {
  graphics_context_set_fill_color(ctx, color);
  graphics_fill_circle(ctx, grect_center_point(&bounds), ring_inner_radius(bounds));
}

static GPoint point_at(GRect bounds, int radius, int angle) {
  GPoint middle = grect_center_point(&bounds);
  return GPoint(middle.x + sin_lookup(angle) * radius / TRIG_MAX_RATIO,
                middle.y - cos_lookup(angle) * radius / TRIG_MAX_RATIO);
}
// How far the edge of the screen is from the middle, in one direction
static int edge_radius(GRect bounds, int angle) {
#ifdef PBL_ROUND
  return bounds.size.w / 2;
#else
  int across = abs((int)sin_lookup(angle)), up = abs((int)cos_lookup(angle));
  int side = across ? bounds.size.w / 2 * TRIG_MAX_RATIO / across : INT_MAX;
  int top = up ? bounds.size.h / 2 * TRIG_MAX_RATIO / up : INT_MAX;
  return side < top ? side : top;
#endif
}
static int half_radius(GRect bounds, int angle) {
  return (ring_inner_radius(bounds) + edge_radius(bounds, angle)) / 2;
}

// A shape with short straight sides, because half way is not a circle on a rectangular screen
void ring_fill_inner_half(GContext *ctx, GRect bounds, GColor color, int from, int to) {
  enum { SIDES = 120 };
  static GPoint points[SIDES + 2];
  if (from >= to) return;
  bool whole = from <= 0 && to >= TRIG_MAX_ANGLE;
  if (whole) to = TRIG_MAX_ANGLE;
  int count = 0;
  if (!whole) points[count++] = grect_center_point(&bounds);
  for (int angle = from; angle < to; angle += TRIG_MAX_ANGLE / SIDES + 1) {
    points[count++] = point_at(bounds, half_radius(bounds, angle), angle);
  }
  // About a pixel further, or a thin line of the colour under it shows at the end
  to += TRIG_MAX_ANGLE / 800;
  if (!whole) points[count++] = point_at(bounds, half_radius(bounds, to), to);
  graphics_context_set_fill_color(ctx, color);
  gpath_draw_filled(ctx, &(GPath){.num_points = count, .points = points});
}

void ring_mark(GContext *ctx, GRect bounds, int angle, RingDepth depth, int width, GColor color) {
  int from = depth == RING_HALF ? half_radius(bounds, angle) : ring_inner_radius(bounds);
  graphics_context_set_stroke_color(ctx, color);
  graphics_context_set_stroke_width(ctx, width);
  graphics_draw_line(ctx, point_at(bounds, from, angle),
                     point_at(bounds, outer_radius(bounds), angle));
}
