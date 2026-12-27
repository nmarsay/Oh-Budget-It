#pragma once
#include <pebble.h>

// The ring around the edge of the screen. Angles go clockwise from the top, up to
// TRIG_MAX_ANGLE. Draw the colours first, then the middle, then any marks.

#define RING_BLANK PBL_IF_COLOR_ELSE(GColorLightGray, GColorWhite)

int ring_inner_radius(GRect bounds);
void ring_fill(GContext *ctx, GRect bounds, GColor color, int from, int to);
void ring_fill_middle(GContext *ctx, GRect bounds);

// A line across the ring, or from half way to its outside edge
typedef enum { RING_HALF, RING_FULL } RingDepth;
void ring_mark(GContext *ctx, GRect bounds, int angle, RingDepth depth, int width, GColor color);