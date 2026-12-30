---
title: UX design for agents
summary: "How to get good UX from LLM agents: a plan of what shows at rest, budgets that are counted, a quorum of reviewers with one lens each, and field notes."
tags: [design]
slug: ux-design-for-agents
---

# UX design for agents

A process for a screen or an app that LLM agents design and build, with a person who sets the direction. Agents add well and remove badly: each addition is sensible by itself, and nobody asks what the sum looks like. The [principles](./?c=%2Fprinciples.md) say what good is. This card is how to check that you got it.

## 1. Before building: a rest list

Write down everything that shows when nobody is touching the screen, and why. If the reason is not "most people need it here in most sessions", it doesn't show at rest: say where it goes instead ([Where actions go](./?c=%2Fwhere-actions-go.md)).

| Element | Why it is there at rest | Otherwise |
|---|---|---|
| Chapter text | The content | |
| Chapter title | Says where you are | |
| Problem count | Changes what you do next | Hidden at zero |
| Export | | ⋯, and the palette |

Give each surface a budget, and count against it with a script:

| Surface | Start with at most |
|---|---|
| A menu | 11 rows |
| A card or dialog | One main answer, one quiet one, and ⋯ |
| A phone's top bar | 3 buttons |
| A list row | One line, one figure or word at its end |

Going over is allowed, with a reason written beside the number.

## 2. One brief that wins

Put the rules for this app in one short file: about ten rules, then what each screen shows. It overrides every longer specification, and each agent reads it first. Quote the person's own words in it. When they give one example ("problems must not stand in a sidebar while I write"), write the rule behind it for every screen.

When several agents build at once, give each its own files, and name one who owns what falls between them. Before overruling a component, read its card: the odd-looking part often has a reason.

## 3. A quorum of reviewers

Start several reviewers at once. Each has fresh eyes, **one lens**, the same screens, and no sight of the others' answers.

| Lens | Its question | How it works |
|---|---|---|
| **Focus** | What takes attention from the main task? | Looks at pictures, full size |
| **Audit** | Does each control earn its place? What can go? | Counts every control with a script |
| **Craft** | Do edges, sizes, weights and colours agree? | Measures in pixels |
| **Words** | One word for one thing? Does each message say what, where and what next? | Lists every string on the screen |
| **Task** | Can I finish real work? | Uses the running app with real keys and touch |

The first four can work from pictures. The task lens can't, and it finds the worst faults. Use at least three lenses, always including **audit** and **task**. For a small change, those two are enough.

Then settle it:

- What two or more found on their own: do it.
- What only one found: weigh it against the brief. A fault that a task run reproduced counts by itself.
- Where they disagree, one agent decides and writes the decision into the brief.

After the changes, run the task lens again with a reviewer who has seen none of it.

### The reviewer's brief

```text
Your lens: AUDIT. Does each control earn its place? Only this; others cover the rest.
The direction, in the person's words: "…"
Must not be lost: keyboard, contrast, target size, warnings, a way to every action.
Look at: <pictures of every state, phone and desktop, full size>. Run it with: <command>.

For each finding give:
- screen and element, what is wrong, and how you saw it (counted, measured, used, looked)
- one of: remove, move to, show when, merge with, restyle, reword, with exact values
- how serious it is, and how sure you are
- for anything removed: how its job is done afterwards
No new features. List what is good and must stay. End with: if only five things were done, which?
```

## 4. Remove safely

1. Teach the [command palette](./?c=%2Fcommand-palette.md) every action first, and test that it finds each one.
2. Then remove or move the buttons.
3. Leave a trace where something hidden was turned on: a feature that is on has one row that says so.
4. Have someone with a task use the result. Looking at it is not enough.

Write tests that find a control by its command or role, not its words, so a calmer design doesn't break them. Turn each rule that could quietly come undone into a check: rows per menu, the content's left edge on every page, no action twice on a screen.

## Field notes

What was seen while agents built and reviewed real apps with x3. Most come from one writing app used at a desk, so treat them as strong hints, not laws. **Used** means a fault met while doing a task; **measured** means counted or in pixels; **seen** means several reviewers found it separately in pictures.

### Process

- **Knowing the principles is not enough.** An app specified with these cards at hand, prototyped and reviewed twice, still ended with 76 rows in one menu and 34 controls in one card. *Measured.*
- **Reviews of function don't find clutter, and may add it.** Six came before the first one that asked about quiet, and many of their fixes were one more line, row or button.
- **Counting ends the argument.** "76 rows" was settled at once; "is it minimal?" was not.
- **Exact values save a round.** "40px, one line, `fg-muted`" can be built without asking back.
- **Four lenses agreed on the main points** without seeing each other's answers. The four most serious faults came later, from the reviewer who used the app; two of them can't be seen in a picture.
- **Asking what can go only at the end is expensive.** Most screens and about 40 tests had to change.
- **Not known yet:** whether this gives a good design from the start. So far it has mended one.

### Quiet

- The same action twice on a screen is the first thing to remove. *Seen.*
- "All went well" needs no box when the result is already on screen. *Seen.*
- Explanations read once must not stand for ever: "(optional)" by every field, lists of keys, tips. Mark what is required instead. *Seen.*
- State that asks for nothing shouldn't show: "Not read yet" on 60 rows is louder than the rows. *Seen.*
- After things were hidden, a reviewer turned a feature on and couldn't find it again. *Used.*

### Focus and keys

- A panel that opened by itself took the focus from the text, and the next typed letters were lost; a space pressed its button. *Used.*
- Typing an answer in a card replaced the selected words behind it. *Used.*
- Letters typed between opening a page and its field taking focus went to shortcuts. *Used.*
- Three problems in one sentence shared an address, so the third row opened the first. *Used.*

### Place

- Content began at five different left edges across the pages, so it jumped at each step. *Measured.*
- A find bar pushed the line being read down by 101px. *Measured.*
- A floating button covered the last row, the last line and the "Add" button. *Seen.*

### Words

- One thing had four names: reading, recording, take and try. *Seen.*
- "The secret is told" was true and useless. Which words, in which chapter? *Used.*
- A setting that said "show a small handle" replaced most of the interface. Say what changes, not what appears. *Used.*
