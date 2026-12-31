#pragma once

// Where everything is stored on the watch. Never reuse a number for something else: watches
// keep what older versions stored.
#define KEY_QUEUE 1           // which spends in the queue are waiting
#define KEY_NUM_CATS 2
#define KEY_SPLITTING 3       // whether to ask how a spend is split
#define KEY_HISTORY 4         // the latest spends, for undo
// 5 and 6 were whether to ask where and what after the category, up to 2.8.0
#define KEY_BUDGET 7          // the targets and what has been spent, for the graphs
// 8 was the categories' colours, up to 2.4.0
#define KEY_TOTAL_GRAPH 9     // how to draw the graph of the total
#define KEY_FIRST_SPEND 10    // the queue, up to 39
#define KEY_SKIP_NO_TARGET 40 // whether to leave out the graphs of categories with no target
#define KEY_CURRENCY 41
#define KEY_WHERE_FIRST 42    // whether to ask where and what before the category
#define KEY_SHOPS 43          // the most used shops
#define KEY_DAYS 44           // what had been spent by each day, up to 47
#define KEY_FIRST_CAT 100     // the categories' names, up to 119
