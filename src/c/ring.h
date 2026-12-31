#pragma once
#include <pebble.h>

// The ring around the edge of the screen. Angles go clockwise from the top, up to
// TRIG_MAX_ANGLE. Draw the colours first, then any marks, then the middle.

#define RING_BLANK PBL_IF_COLOR_ELSE(GColorLightGray, GColorWhite)

int ring_inner_radius(GRect bounds);
int ring_deep_radius(GRect bounds);  // the same for a part that reaches further in
void ring_fill(GContext *ctx, GRect bounds, GColor color, int from, int to);
// The same, but only from the middle circle to where the half marks start. It is always a circle.
void ring_fill_inner_half(GContext *ctx, GRect bounds, GColor color, int from, int to);
void ring_fill_middle(GContext *ctx, GRect bounds, GColor color);
// Goes over a finished ring, to make one part of it reach further in. It leaves the middle white.
void ring_fill_deep(GContext *ctx, GRect bounds, GColor color, int from, int to);
// Covers everything outside a circle as wide as the screen, for when the ring moves on a round one
void ring_cut_corners(GContext *ctx, GRect bounds, GColor color);

// A line across the ring, or from half way to its outside edge
typedef enum { RING_HALF, RING_FULL } RingDepth;
void ring_mark(GContext *ctx, GRect bounds, int angle, RingDepth depth, int width, GColor color);