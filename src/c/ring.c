// Adapted from drawing_render and prv_render_progress_ring in Timer+,
// Copyright (c) 2026 Eric Phillips, MIT License (see licenses/timer-plus.txt).
#include "ring.h"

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

// Drawn past the edges, because a ring drawn to fit the screen leaves a thin line around it
void ring_fill(GContext *ctx, GRect bounds, GColor color, int from, int to) {
  if (from >= to) return;
  graphics_context_set_fill_color(ctx, color);
  if (from <= 0 && to >= TRIG_MAX_ANGLE) {
    graphics_fill_rect(ctx, bounds, 0, GCornerNone);
    return;
  }
  int radius = outer_radius(bounds);
  GRect outer = GRect(bounds.origin.x + bounds.size.w / 2 - radius,
                      bounds.origin.y + bounds.size.h / 2 - radius, radius * 2, radius * 2);
  graphics_fill_radial(ctx, outer, GOvalScaleModeFillCircle, radius, from, to);
}

void ring_fill_middle(GContext *ctx, GRect bounds) {
  graphics_context_set_fill_color(ctx, GColorWhite);
  graphics_fill_circle(ctx, grect_center_point(&bounds), ring_inner_radius(bounds));
}

static GPoint point_at(GRect bounds, int radius, int angle) {
  GPoint middle = grect_center_point(&bounds);
  return GPoint(middle.x + sin_lookup(angle) * radius / TRIG_MAX_RATIO,
                middle.y - cos_lookup(angle) * radius / TRIG_MAX_RATIO);
}
void ring_mark(GContext *ctx, GRect bounds, int angle, RingDepth depth, int width, GColor color) {
  int inner = ring_inner_radius(bounds);
  // The ring is narrowest at the sides
  int outer = depth == RING_HALF ? inner + (bounds.size.w / 2 - inner) / 2 : outer_radius(bounds);
  graphics_context_set_stroke_color(ctx, color);
  graphics_context_set_stroke_width(ctx, width);
  graphics_draw_line(ctx, point_at(bounds, inner, angle), point_at(bounds, outer, angle));
}
