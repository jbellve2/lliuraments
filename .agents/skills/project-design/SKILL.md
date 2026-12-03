---
name: Project Design
description: Improve the visual design of web pages and interfaces so they stay clean, minimal, readable and easy to use. Use when styling or restyling a page or component, laying out a table or form, fixing cramped spacing or tiny type, choosing colours, or reviewing a UI for clarity and usability.
---

# Project Design

Use this skill whenever the work touches how a screen looks or feels, not just
whether it works. A screen that renders correct data at the wrong size, in the
wrong contrast, or with controls nobody can hit is not finished.

## Design principles

1. **Simple.** One idea per screen. Remove decoration that carries no meaning;
   if an element does not help someone read or act, it should not be there.
2. **Room to breathe.** Whitespace is structure. Group related things together
   and push unrelated things apart so the layout explains itself.
3. **Readable type.** Body text never below 16px, small print never below 14px.
   Keep line length near 65 characters, give it about 1.5 line-height, and let
   headings sit clearly above their section.
4. **Controls that invite a click.** Buttons and links look pressable: solid
   fill or a clear border, a visible label, and a hit area at least 44px tall.
   Never let two controls crowd each other.
5. **Coherent colour.** A short palette, reused everywhere. Status colours always
   repeat the same meaning and never carry meaning alone: pair the colour with a
   label or an icon.
6. **Clear hierarchy.** The most important number on the page is the biggest and
   first thing on it. Secondary data is lighter and smaller, never the same size
   as the headline.
7. **Comfortable reading.** No horizontal scrolling on a phone, no clipped
   labels, no text that needs zooming to decode.

## Workflow

1. Look at the page as it stands, in the browser and at a narrow width, before
   editing anything.
2. Name the one problem you are fixing (a cramped table, an unreadable legend,
   buttons that look like plain text) and fix only that.
3. Write the smallest CSS that fixes it. Reuse existing classes and custom
   properties instead of inventing a second visual language.
4. Check the result at about 360px, 768px and 1280px wide, and with only
   keyboard and screen reader in mind.
5. Say what changed and what still looks rough.

## Defaults

- Base font size 16px, `line-height: 1.5`, `max-width: 65ch` for prose.
- Spacing on a 4px scale: 4, 8, 12, 16, 24, 32, 48. Pick from it, do not invent
  one-off values.
- Body text contrast at least 4.5:1 against its background.
- `padding: 0.625rem 1.25rem` or more on buttons, `border-radius: 6px` or more,
  and a visible `:focus-visible` ring on every interactive element.
- Status colours: green `#2e7d32` for done, orange `#ef6c00` for late, red
  `#c62828` for missing, each with a text label beside it.
- `system-ui` or another readable sans-serif. Never a monospace font for body
  copy.
- Respect `prefers-reduced-motion`; keep any transition under 150ms.

## Avoid

- Gradient backgrounds, heavy shadows, rounded corners everywhere, and borders
  around sections that do not need framing.
- Text smaller than 14px, letter-spacing on body copy, and light grey text on a
  light background.
- Icon-only buttons without a label or tooltip.
- Colour-only status coding, and status text that repeats the colour word.
- Tables that scroll sideways with no sticky header, and sticky headers that hide
  their own column labels.
- A different accent colour for every component type.

## Checklist

- [ ] Nothing scrolls sideways at 360px wide.
- [ ] Every text element passes 4.5:1 contrast.
- [ ] Every interactive element is reachable and visible by keyboard.
- [ ] Status is readable without colour vision.
- [ ] Headings run in order and tables have a caption and `scope` attributes.
- [ ] Repeated elements share one class and one spacing scale.
- [ ] The page still reads correctly with images and colour turned off.
