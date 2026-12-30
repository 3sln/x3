---
title: Charts
summary: "Small line, area and bar charts and sparklines for usage over time, drawn as SVG on theme tokens, with a data table as their text."
tags: [composition]
slug: chart
---

# Charts

A chart shows a few numbers over time: storage over 30 days, spend per month, requests by client. Use a card chart (a title, a sentence, a few gridlines and axis labels, one to three series) on a usage or billing page, and a sparkline (a small line with no axes) beside a number in running text. For anything bigger, such as many series, zooming or brushing, use a charting library.

<deck-demo id="x3-chart" src="/demos/chart.js"></deck-demo>

```js
import {install, norm, details, focus} from '@3sln/x3';
import {install as installCharts, chart, charts} from '@3sln/x3/chart';

const ui = install(document);
installCharts(ui); // adopts the chart sheet into the document: {dispose()}

const storage = chart(document.querySelector('#storage'), {
  kind: 'area',
  label: 'Storage',
  summary: 'Grew from 2.3 GB to 4.7 GB over 30 days.',
  x: days,                                   // Dates or timestamps
  series: [{label: 'Used', values: usedGB}],
  y: {style: 'unit', unit: 'gigabyte', maximumFractionDigits: 1},
});
```

A shadow root that shows charts adopts the sheet itself, with `details` for the data table's summary and `focus` for the focus ring:

```js
root.adoptedStyleSheets = [norm(root), details(root), focus(root), charts(root)];
```

## `chart(el, spec, options)`

Renders the chart into `el`, replacing its children, and returns `{update(spec), dispose()}`. `dispose()` stops listening and leaves the chart as it is.

| `spec` field | What it is |
|---|---|
| `kind` | `'line'`, `'area'` or `'bar'` |
| `size` | `'card'` (default) or `'spark'` |
| `label` | The chart's name: its title, and the name of its points |
| `summary` | One sentence saying what the data shows ("Highest in November: $412."). Write one for every chart: it is what most readers take away |
| `x` | The x values, in order: Dates or timestamps (shown as UTC dates), or strings shown as they are |
| `series` | Up to three `{label, values}`. `values` line up with `x`; `null` is a gap (a line breaks there) |
| `y` | `Intl.NumberFormat` options for the values: `{style: 'currency', currency: 'USD'}`, `{style: 'unit', unit: 'gigabyte'}`, `{notation: 'compact'}` |
| `xFormat` | `Intl.DateTimeFormat` options for the x values (default `{month: 'short', day: 'numeric'}`, in UTC; set `timeZone` to change it) |
| `xLabel` | The heading of the data table's first column ("Day") |
| `min` | The lowest value the axis must show (default 0; it goes lower for negative values) |
| `empty` | The sentence shown when there is no data ("No usage yet") |

`spec`, `x`, `series` and each series' `values` can be plain values or cells (`{onDirty, getValue}`, such as dodo's `cell`): the chart draws again when one changes, without the draw-in. It also draws again when the page's language changes. Numbers, dates and the data table's "Show data" are in the language of `el` (its nearest `lang`); `options.tableLabel` replaces "Show data".

The chart never fetches anything: give it the data.

## What people see

- **Card chart**: the title and the summary, a key when there are several series, the plot with three or four gridlines and their values (compact: "4 GB", "$12.5K"), the first, middle and last dates under it (for bars, up to six), and a closed "Show data" with the values in a table. The plot is 8rem tall by default; set a height on the chart's `<figure>` or a width on its container and it fills them. The last value of each line has a marker.
- **Sparkline**: an inline image 5em by 1.25em, sized by the text around it (set `font-size`, or a width and height on `.x3-spark`). Its name is the label and the summary; it has no points to focus.
- **Series** differ by more than colour: lines are solid, dashed and dotted, with a disc, a square and a diamond as markers; bars are filled, lightly filled with an edge, and an edge alone.
- **With reduced motion**, nothing animates. Otherwise the marks draw in once, when the chart first renders.

## Keyboard, pointer and screen readers

A card chart's points are one tab stop, on the latest point. The arrow keys move along the time axis, Home and End go to its ends, and a readout shows the date and each value; Escape hides it. Each point is named in words ("Nov 4, API 9K, Web 3.3K"), so a screen reader reads the same as the readout.

With a mouse or a trackpad, hovering the plot shows the nearest point and its readout. On touch, and in touch mode, there is no hover readout: the summary and the data table carry the values.

The plot itself is hidden from screen readers. The figure is named by its title, and the summary and the "Show data" table are its text alternative.

## Right-to-left

In right-to-left text the plot keeps its left-to-right axes: time runs left to right, the latest value is on the right, the y labels are on the left, and the right arrow key goes forward in time. Everything that is text reads right to left: the title, the summary, the key, each label, the readout and the data table. This is the common practice in Arabic and Hebrew charts and what Hebrew readers prefer for charts and trend graphs.

## Server-rendered pages

`ssr.chart(spec, {locale, tableLabel})` writes the same chart as a string, with no script: plain arrays, and the labels in `locale` ([Server-rendered pages](./?c=%2Fserver-pages.md)). It needs the chart sheet in the head: `ssr.head({chart: true})`. Without script it has no points or readout; to add them, call `chart(el, spec)` on the element that holds it, with the same spec.

```js
ssr.head({chart: true});
ssr.chart({kind: 'bar', label: 'Spend per month', summary: 'Highest in November: $412.', x: months, xFormat: {month: 'short'},
  y: {style: 'currency', currency: 'USD'}, series: [{label: 'Spend', values: spend}]}, {locale: 'en'});
```

`chart()` works under a content security policy that blocks style attributes. The markup of `ssr.chart` places its markers and labels with them, so there the policy needs `style-src-attr` to allow them.

## Tokens

| Token | Use |
|---|---|
| `--x3-chart-1` | The first series: the accent's graphic colour |
| `--x3-chart-2` | The second series: teal, or magenta when the accent is close to teal |
| `--x3-chart-3` | The third series: the muted ink |
| `--x3-chart-grid` | Gridlines (the hairline) |
| `--x3-chart-axis` | The baseline and the crosshair (the field boundary) |

The theme generator writes them for light and dark and for more contrast, and the series and the baseline reach 3:1 on every surface ([Theming](./?c=%2Ftheming.md)). In forced colours the series and the baseline are the system text colour and the gridlines grey, so the dashes, markers and fills tell the series apart.
