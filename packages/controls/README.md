# @jumpblocks/controls

The shared responsive controls framework. This is what makes the suite feel like one product
rather than a pile of blocks that each grew their own settings panel.

Two layers, deliberately separated:

| Layer | What it is | Depends on |
| ----- | ---------- | ---------- |
| `src/schema/` | Executable implementation of `docs/schema/` — the breakpoint cascade, the token-reference value shape, token→CSS-variable resolution | nothing |
| `src/components/` | The editor UI built on top of it | `@wordpress/components`, `@wordpress/element`, `@wordpress/i18n` (peer) |

The schema layer has **no dependencies at all** — no React, no WordPress. That is on purpose.
The editor, the server-side style generator, and any future machine writer all have to agree on
exactly what a value means, so the rules live in one dependency-free place that can be tested in
isolation and asserted against fixtures shared with PHP.

```sh
npm test --workspace @jumpblocks/controls     # 56 tests, zero dependencies
npm run fixtures --workspace @jumpblocks/controls
```

## The value model in 30 seconds

A design value is a **token reference**. A responsive value wraps it in a **breakpoint
envelope**. Both have a shorthand and an expanded form, and both normalize to exactly one
canonical serialization.

```js
import { normalize, resolve, toCss } from '@jumpblocks/controls';

// Shorthand: one token, every breakpoint.
'spacing.large'

// Expanded: per-breakpoint. Omitted keys inherit.
{ desktop: 'spacing.xx-large', mobile: 'spacing.medium' }

resolve( { desktop: 'spacing.xx-large', mobile: 'spacing.medium' }, 'tablet' )
// => 'spacing.xx-large'   (inherited from desktop)

toCss( 'spacing.large' )
// => 'var(--wp--preset--spacing--large)'

// A custom value keeps the token it came from (Locked Decision 6).
toCss( { token: 'spacing.large', custom: '23px' } )
// => '23px'
```

### Normalization is the point

```js
normalize( { desktop: 'a', tablet: 'a', mobile: 'b' } )
// => { desktop: 'a', mobile: 'b' }        tablet restated what it inherits — dropped

normalize( { desktop: 'x', tablet: 'x', mobile: 'x' } )
// => 'x'                                  every breakpoint agrees — collapsed to shorthand

normalize( {} )
// => undefined                            nothing to store — attribute is dropped
```

One design → exactly one serialization. That is what makes the markup snapshot tests meaningful,
and it is a hard requirement for the generator: two prompts producing the same page must produce
the same markup, or every downstream diff is noise.

The invariant is asserted directly:
`normalize( expand( normalize( x ) ) ) === normalize( x )`.

## Using the controls

Every control is responsive by being wrapped, not by growing its own breakpoint handling:

```jsx
import { SpacingControl, TypographyControl, ResponsiveControl, TokenControl } from '@jumpblocks/controls';

<SpacingControl
	label={ __( 'Padding top', 'jumpblocks' ) }
	value={ attributes.paddingBlockStart }
	onChange={ ( paddingBlockStart ) => setAttributes( { paddingBlockStart } ) }
/>
```

Anything can be made responsive the same way — `ResponsiveControl` takes a render prop and hands
back the value for the selected breakpoint:

```jsx
<ResponsiveControl label="Columns" value={ attributes.columns } onChange={ setColumns }>
	{ ( { value, onChange, isInherited } ) => (
		<RangeControl value={ value ?? 1 } onChange={ onChange } min={ 1 } max={ 6 } />
	) }
</ResponsiveControl>
```

### The inheritance indicator

When a breakpoint has no value of its own, the control shows the **inherited** value and names
where it came from, rather than an empty field. An empty field would read as "nothing here",
which is wrong — and it is exactly how a designer ships a phone layout they never looked at.
Breakpoint buttons carry a dot when that breakpoint holds a value of its own, so the whole
responsive state of a control is legible at a glance.

## Cross-language agreement

`src/schema/__fixtures__/tokens.json` is generated, never hand-edited, and is asserted by
**both** the JS resolver here and `JumpBlocks\Styles\Tokens::to_css_var()` in PHP. Two
implementations that can silently disagree is how generated CSS and editor preview drift apart.

Regenerate after any change to the scales:

```sh
npm run fixtures --workspace @jumpblocks/controls
```

## Notes on things that look odd

**Imports carry explicit `.js` extensions.** The schema layer runs under native Node ESM so its
tests need no build step and no test framework. Extensionless imports would work under webpack
and fail under Node.

**Slugs never begin with a digit.** Core rewrites preset slugs through `_wp_to_kebab_case()`
when generating custom properties, turning `2xl` into `2-xl` — the token id would stop matching
its own variable. See ADR-004. A test enforces it.

**`vw` is not an accepted unit for font size.** It ignores both the user's browser font-size
preference and browser zoom, which is a WCAG 1.4.4 failure. The fluid type tokens already do
what people reach for `vw` to achieve, and do it correctly.

## Not done yet

- **Component tests.** The schema layer is fully covered; the React components need the
  `@wordpress/scripts` toolchain and a DOM, which lands with the tooling in Milestone 1 step 5.
- **Interactive demo.** The controls need a block to live in. It arrives with the first
  primitive in step 4 rather than being faked here.
