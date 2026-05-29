/**
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 *  NEW PAGE TEMPLATE  —  Design System Quick-Start Guide
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 *
 *  HOW TO USE THIS FILE
 *  ─────────────────────
 *  1. Copy this file, rename it (e.g. `DashboardPage.tsx`).
 *  2. Replace every TODO comment with your real content.
 *  3. Add the route in App.tsx.
 *  4. Delete this comment block.
 *
 *  DESIGN SYSTEM RULES — read once, apply everywhere
 *  ────────────────────────────────────────────────────
 *
 *  NEVER write inline styles or hardcoded hex values.
 *  Instead, use the CSS variables defined in global.css:
 *
 *  ┌─────────────────────┬──────────────────────────────────────────────────┐
 *  │ Variable            │ Purpose                                          │
 *  ├─────────────────────┼──────────────────────────────────────────────────┤
 *  │ --bg-primary        │ Full-page background (auto Light/Dark)           │
 *  │ --bg-surface        │ Card / modal / panel backgrounds                 │
 *  │ --text-main         │ Primary headings and important body text         │
 *  │ --text-muted        │ Descriptions, labels, captions                   │
 *  │ --brand             │ Signature indigo/purple — buttons, links, icons  │
 *  │ --border-default    │ Dividers, input borders, card edges              │
 *  │ --primary-glow      │ Focus rings (box-shadow on inputs)               │
 *  └─────────────────────┴──────────────────────────────────────────────────┘
 *
 *  UTILITY CLASSES (apply directly in JSX — no extra CSS needed)
 *  ──────────────────────────────────────────────────────────────
 *
 *    Containers
 *      .page              — standard padded page wrapper
 *      .container         — max-width 900 px, centred
 *      .container-wide    — max-width 1180 px
 *      .container-sm      — max-width 480 px
 *
 *    Cards
 *      .card-standard     — white/dark card with border + shadow + hover lift
 *                           → use for quizzes, profile sections, settings
 *
 *    Inputs
 *      .input-field       — consistent text input / textarea / select style
 *                           → pairs with <label className="label"> above it
 *
 *    Buttons  (always combine with .btn base class)
 *      .btn .btn-primary  — filled brand button (main CTA)
 *      .btn .btn-ghost    — outlined secondary button
 *      .btn .btn-soft     — tinted subtle button
 *      .btn .btn-danger   — destructive action (red)
 *      .btn .btn-icon     — square icon-only button (34 × 34 px)
 *
 *    Status / feedback
 *      .badge .badge-green / .badge-violet / .badge-sky / .badge-blush
 *      .alert .alert-info / .alert-success / .alert-error / .alert-warn
 *      .spinner           — loading indicator
 *
 *  THEMING
 *  ────────
 *  Light and Dark mode are handled entirely by the ThemeContext.
 *  As long as you use the variables and classes above, your page
 *  will look correct in both modes with zero extra work.
 *
 *  The active theme is `[data-theme="dark"]` on <html>.
 *  You never need to read it directly in a component.
 *
 *  RTL / Arabic
 *  ────────────
 *  Set `lang="ar"` on <html> (handled by LangContext) and the
 *  font switches to Cairo automatically via --font-ar.
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 */

import React from 'react';

const NewPageTemplate: React.FC = () => {
  return (
    /*
     * .page       — applies standard padding + var(--bg-app) background
     * .container  — caps content width and centres it
     * Both classes live in global.css and use design-system variables,
     * so no inline style is ever needed here.
     */
    <div className="page">
      <div className="container">

        {/* ── Page header ───────────────────────────────────── */}
        <div className="page-header" style={{ marginBottom: '1.5rem' }}>
          <div>
            {/*
             * Use inline CSS variables when a one-off style is unavoidable.
             * Always reference a token — never a raw hex value.
             */}
            <h1 style={{ color: 'var(--text-main)', fontSize: '1.5rem', fontWeight: 700 }}>
              {/* TODO: page title */}
              Page Title
            </h1>
            <p style={{ color: 'var(--text-muted)', marginTop: '.25rem' }}>
              {/* TODO: subtitle / description */}
              A short description of what this page does.
            </p>
          </div>

          {/* Primary action */}
          <button className="btn btn-primary">
            {/* TODO: action label */}
            Create New
          </button>
        </div>

        {/* ── Example card ──────────────────────────────────── */}
        {/*
         * .card-standard gives you: bg-surface bg, border, shadow, hover lift.
         * No additional styling needed for the shell of the card.
         */}
        <div className="card-standard">
          <h2 style={{ color: 'var(--text-main)', fontSize: '1rem', fontWeight: 600, marginBottom: '.75rem' }}>
            {/* TODO: section heading */}
            Section Title
          </h2>

          {/* ── Example form field ──────────────────────────── */}
          <div className="field">
            <label className="label" htmlFor="example-input">
              {/* TODO: label text */}
              Field Label
            </label>
            {/*
             * .input-field: consistent across all inputs, textareas, selects.
             * Handles focus ring, dark-mode background, placeholder colour.
             */}
            <input
              id="example-input"
              className="input-field"
              type="text"
              placeholder="Type something…"
            />
          </div>

          {/* ── Example textarea ────────────────────────────── */}
          <div className="field">
            <label className="label" htmlFor="example-textarea">
              Description
            </label>
            <textarea
              id="example-textarea"
              className="input-field"
              rows={4}
              placeholder="Optional description…"
            />
          </div>

          {/* ── Action row ──────────────────────────────────── */}
          <div style={{ display: 'flex', gap: '.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
            <button className="btn btn-ghost">Cancel</button>
            <button className="btn btn-primary">Save</button>
          </div>
        </div>

        {/* ── Example grid of cards ─────────────────────────── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: '1rem',
            marginTop: '1.5rem',
          }}
        >
          {/* TODO: map over your real data */}
          {[1, 2, 3].map((item) => (
            <div key={item} className="card-standard">
              <p style={{ color: 'var(--text-main)', fontWeight: 600 }}>Card {item}</p>
              <p style={{ color: 'var(--text-muted)', fontSize: '.875rem', marginTop: '.25rem' }}>
                Supporting detail text goes here.
              </p>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
};

export default NewPageTemplate;
