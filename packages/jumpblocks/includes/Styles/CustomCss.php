<?php
/**
 * The escape hatch: a block's own CSS, scoped to that block.
 *
 * ADR-056, ADR-094.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Scopes and sanitizes author-supplied CSS.
 *
 * ## Why this exists at all
 *
 * The validated Kadence site used `kadenceBlockCSS` three times in 19 pages — for `position:
 * sticky` and a parallax override. Small, and not zero. An escape hatch used three times is an
 * escape hatch that earned its place: without one, the three things it did are three things the
 * plugin simply cannot express, and the user's answer is a different plugin.
 *
 * It started on Row and Column only (ADR-056), on the argument that every other block sits inside a
 * Row, so a rule written there can reach it. ADR-094 put it on **every block**, by human decision:
 * reaching a button from its row means writing a selector for markup the designer did not write,
 * and the sanitizer and scoping below are one implementation however many blocks call it — the
 * cost ADR-056 counted per block was never per block.
 *
 * ## Why this is not a lie under Principle 5
 *
 * Principle 5 forbids settings that change output invisibly. This one is maximally visible: the
 * user typed the CSS, in a field on the block it applies to. The canvas mirrors it — `useCustomCssPreview`, applied to
 * every block by one editor filter, puts the same rules in the editor iframe, scoped to `[data-block=…]`
 * instead of to the instance class — so what a designer sees is still what ships.
 *
 * ## The security boundary
 *
 * This text is content. It is written by whoever can edit a post and it is interpolated into a
 * `<style>` element, so it gets treated as hostile:
 *
 * 1. **Capability gate, checked against the post's author.** Same bar core sets for `core/html`:
 *    `unfiltered_html`. The control does not render in the inspector without it, and this class
 *    refuses to emit CSS on a post whose author does not have it — which closes the hole the
 *    editor-side check alone would leave, because block attributes reach the database through the
 *    REST API and a hidden control is not a boundary.
 *
 *    It is the *author's* capability rather than the *viewer's* on purpose. A page that looks
 *    different depending on who is reading it is Principle 5's problem in a new costume, and it is
 *    also how you get a rule that works for administrators and silently does nothing for everyone
 *    else. Deterministic per post is the property worth having. The value is always stored, so
 *    lowering somebody's role hides their CSS rather than destroying it.
 *
 *    Inside a synced pattern, that is the page's author **and** the author of every pattern around
 *    the block (`within()`, 2026-11-30).
 * 2. **No closing the element, and nothing that reads as a tag.** `</style>` in the middle of
 *    generated CSS ends the element and starts markup, which is a script injection with extra
 *    steps; `</` is the boundary and goes first. Tag openings go too — inert inside raw text, but
 *    a `<script>` left sitting in a stylesheet alarms every reader who meets it. A `<` followed by
 *    anything not tag-like survives, because `@media (width < 600px)` is real CSS.
 * 3. **No at-rules that fetch.** `@import` is removed *with its URL*, up to the semicolon; it makes
 *    the page load a stylesheet from anywhere. `@media` and friends are untouched — they fetch
 *    nothing.
 * 4. **No legacy expression syntax.** `expression(` and `javascript:` are removed. Both are dead
 *    in evergreen browsers (Principle 1), and removing dead syntax costs nothing.
 * 5. **Nothing unfinished, and nothing that closes more than it opened.** The text is read as CSS
 *    tokens (`tokenize()`), so a brace in a string, a `url()` or an escape is not a brace. A value
 *    that ends inside a comment, string, escape or block would swallow the next block's CSS, and one
 *    that closes our rule first would style the page: both are refused whole. A stray `)` or `]`
 *    stays, because CSS ignores it.
 * 6. **No selector that leaves the block.** A prefix does not stop `selector + p`, or a nested
 *    `body:has(&)`, so `stays_inside()` refuses those.
 *
 * Every check runs on the text as it will be emitted, after everything above has been removed:
 * removing something can join what was either side of it into the thing being refused.
 *
 * ## Scoping
 *
 * The token `selector` stands for this block instance, exactly as Kadence's does — it is the
 * vocabulary a migrating user already has. CSS with no braces is treated as a declaration list and
 * wrapped in the instance rule, so the common case is three lines with no boilerplate:
 *
 *     position: sticky;
 *     top: 2rem;
 *
 * CSS *with* braces must say where each rule applies, and every selector is prefixed, so a rule
 * cannot escape the block even when it wants to.
 */
final class CustomCss {

	/**
	 * The token an author writes to mean "this block".
	 */
	private const TOKEN = 'selector';

	/**
	 * Longest input we will process, in bytes.
	 *
	 * Not a security limit — the sanitizer is linear — but a sanity limit. Generated instance CSS
	 * for the most elaborate Row in the corpus is under 2KB, so 8KB of hand-written CSS on one
	 * block means something has gone wrong that a larger buffer will not fix.
	 */
	private const MAX_LENGTH = 8192;

	/**
	 * A character that continues a CSS name, as a negative lookahead. The same in `customCss.js`.
	 */
	private const NAME_ENDS = '(?![A-Za-z0-9_\\\\-]|[^\x00-\x7f])';

	/**
	 * What `trim()` strips in both languages. JavaScript's own also takes a no-break space, which is
	 * part of a CSS name.
	 */
	private const SPACE = " \t\n\r\v";

	/**
	 * May every pattern around the block being rendered use custom CSS? True outside patterns.
	 *
	 * @var boolean
	 */
	private static bool $patterns_allowed = true;

	/**
	 * The callback `track_patterns()` last put on `core/block`.
	 *
	 * @var callable|null
	 */
	private static $tracked = null;

	/**
	 * Track synced patterns as they render.
	 *
	 * Around `core/block`'s own render callback, not between two render hooks: `render_block` fires
	 * twice for a pattern that renders (core renders the same instance again for its inner blocks),
	 * once for one that does not, and a block rendered with `WP_Block::render()` skips
	 * `pre_render_block`. The callback is the one thing that always surrounds the pattern's blocks.
	 *
	 * Twice: innermost at registration, so a plugin that changes `ref` on the way in is checked
	 * against the pattern core really renders, and outermost before a render, so a plugin that
	 * replaces the callback is still inside.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_filter(
			'register_block_type_args',
			static function ( $args, $name ) {
				if ( 'core/block' === $name && is_callable( $args['render_callback'] ?? null ) ) {
					$args['render_callback'] = self::track( $args['render_callback'] );
				}
				return $args;
			},
			PHP_INT_MIN,
			2
		);
		add_filter( 'pre_render_block', array( self::class, 'track_patterns' ), PHP_INT_MIN );
	}

	/**
	 * Keep the tracking outermost, whatever has changed `core/block`'s callback since.
	 *
	 * @param string|null $pre_render Passed through.
	 * @return string|null
	 */
	public static function track_patterns( $pre_render ) {
		$type = \WP_Block_Type_Registry::get_instance()->get_registered( 'core/block' );
		if ( null !== $type && $type->render_callback !== self::$tracked && is_callable( $type->render_callback ) ) {
			$type->render_callback = self::track( $type->render_callback );
		}
		return $pre_render;
	}

	/**
	 * Wrap a `core/block` render callback in `within()`.
	 *
	 * @param callable $render The callback to wrap.
	 * @return callable
	 */
	private static function track( callable $render ): callable {
		self::$tracked = static function ( $attributes, ...$rest ) use ( $render ) {
			// `get_post( 0 )` is the current post, so an empty ref must not reach it.
			$ref = $attributes['ref'] ?? 0;
			return self::within(
				empty( $ref ) ? null : get_post( $ref ),
				static fn() => call_user_func( $render, $attributes, ...$rest )
			);
		};
		return self::$tracked;
	}

	/**
	 * Render content that comes from another post, such as a synced pattern.
	 *
	 * Custom CSS inside it needs the author of the page around it, of this post, and of every pattern
	 * around both. The page's author is asked here as well as in `css()`, because a Query Loop inside
	 * the pattern changes which post is current. Restored in `finally`, so no exit leaves it behind.
	 *
	 * @param \WP_Post|null $source The post the content comes from. Null is nobody, so no CSS.
	 * @param callable      $render Renders it.
	 * @return mixed What `$render` returned.
	 */
	public static function within( ?\WP_Post $source, callable $render ) {
		$outer                  = self::$patterns_allowed;
		self::$patterns_allowed = $outer && self::is_allowed_for( get_post() ) && self::is_allowed_for( $source );
		try {
			return $render();
		} finally {
			self::$patterns_allowed = $outer;
		}
	}

	/**
	 * Build the scoped CSS for one block instance.
	 *
	 * @param string               $selector   Instance selector, including the leading dot.
	 * @param array<string, mixed> $attributes Stored attributes.
	 * @return string CSS, or an empty string when there is nothing safe to emit.
	 */
	public static function css( string $selector, array $attributes ): string {
		$raw = $attributes['customCss'] ?? null;
		if ( ! is_string( $raw ) || '' === trim( $raw ) ) {
			return '';
		}

		if ( ! self::$patterns_allowed || ! self::is_allowed_for( get_post() ) ) {
			return '';
		}

		if ( strlen( $raw ) > self::MAX_LENGTH ) {
			return '';
		}

		$css = self::sanitize( $raw, $selector );
		if ( '' === $css ) {
			return '';
		}

		return self::scope( $selector, $css );
	}

	/**
	 * May this post's custom CSS be rendered?
	 *
	 * **The one definition**, asked twice: here at render, and by `Editor\Settings`, which hands the
	 * same answer to the editor so the control appears exactly where it will work. Two gates
	 * computed two ways is how a control ends up offering something the page then drops, which is
	 * Principle 5's failure with an extra step.
	 *
	 * Rendering also asks about every pattern around the block (`within()`). The editor has no such
	 * answer to give: there a pattern's blocks are edited as their own post.
	 *
	 * Checked against the post's **author** rather than the viewer, for the reasons in the class
	 * docblock. Outside a post — the Site Editor, a widget area, a REST render with no post context
	 * — there is no author to ask, so the answer is no: an escape hatch that fails closed where it
	 * cannot identify who opened it is the only version worth shipping.
	 *
	 * @param \WP_Post|null $post Post being rendered or edited.
	 * @return boolean True when the CSS may be emitted.
	 */
	public static function is_allowed_for( ?\WP_Post $post ): bool {
		if ( ! $post instanceof \WP_Post || 0 === (int) $post->post_author ) {
			return false;
		}

		return author_can( $post, 'unfiltered_html' );
	}

	/**
	 * Strip everything that could leave the `<style>` element or the block.
	 *
	 * @param string $css      Author-supplied CSS.
	 * @param string $selector Instance selector, which an author may have written out instead of the token.
	 * @return string Sanitized CSS, or '' when it cannot be made safe.
	 */
	private static function sanitize( string $css, string $selector = self::TOKEN ): string {
		/*
		 * Anything that looks like the start of a tag.
		 *
		 * Only `</` can actually end a `<style>` element — its content is raw text until then — so
		 * that is the security boundary and it is the first thing this catches. Tag *openings* go
		 * too, not because they can escape but because leaving `<script>` sitting in a stylesheet
		 * is the kind of inert residue that alarms every reader and every scanner that meets it.
		 *
		 * A bare `<` survives when what follows is not tag-like, which is what keeps
		 * `@media (width < 600px)` working. A sanitizer that breaks valid CSS gets worked around
		 * rather than used.
		 */
		$css = (string) preg_replace( '#<(?=\s*[/!?a-zA-Z])#', '', $css );

		/*
		 * `@import` in full, up to its terminating semicolon — the URL with it.
		 *
		 * Removing only the keyword leaves `url( … ); color: red;` behind. That is inert, because a
		 * value with no property is dropped by the CSS parser and fetches nothing, but "inert"
		 * is a claim about a parser rather than about this code, and the at-rule is the unit that
		 * was rejected.
		 */
		$css = (string) preg_replace( '/@import[^;{}]*;?/i', '', $css );
		$css = (string) preg_replace( '/expression\s*\(/i', '', $css );
		$css = (string) preg_replace( '/javascript\s*:/i', '', $css );

		// Comments go, but not from inside a string or a `url()`, where they are text.
		$tokens = self::tokenize( $css );
		if ( null === $tokens ) {
			return '';
		}
		$css = '';
		foreach ( $tokens as list( $token ) ) {
			$css .= str_starts_with( $token, '/*' ) ? '' : $token;
		}
		$css = trim( $css, self::SPACE );

		/*
		 * Now the text that will be emitted. Removing a comment can make another (`//**` + `/*`), and
		 * removing an `@import` can make a closing tag (`<@import;/style>`), so both are looked for
		 * again. Refusing the whole value is right: a partial fix would emit CSS the author did not
		 * write.
		 */
		$tokens = self::tokenize( $css );
		if ( null === $tokens || in_array( '/*', array_map( static fn( array $one ): string => substr( $one[0], 0, 2 ), $tokens ), true ) ) {
			return '';
		}
		if ( 1 === preg_match( '#<(?=\s*[/!?a-zA-Z])#', $css ) || ! self::stays_inside( $tokens, $selector ) ) {
			return '';
		}

		return $css;
	}

	/**
	 * Split CSS into tokens, by the rules of CSS Syntax Level 3 §4, as far as they decide where a
	 * block ends: comments, strings, names with their escapes, and unquoted `url()` are one token
	 * each, and everything else is one character.
	 *
	 * Each comes with its depth: how many brackets of any kind are open around it. A bracket has the
	 * depth outside it. As in CSS, only its own closer ends a bracket, so a `}` inside `(` closes
	 * nothing.
	 *
	 * The same expression as `customCss.js`, except that repeats here are possessive (`++`, `*+`):
	 * they cannot match any other way, and PCRE would otherwise run out of stack on a long `url()`.
	 *
	 * @param string $css CSS.
	 * @return array<int, array{0: string, 1: int}>|null Tokens, or null when something is unfinished
	 *                                                   or a `}` closes what it did not open.
	 */
	private static function tokenize( string $css ): ?array {
		$newline = '(?:\r\n|[ \t\n\r\f])?';
		// `url` can be spelled with escapes, and `u\72 l(` is still a `url(`.
		$url = "(?:[uU]|\\\\0{0,4}[57]5{$newline}|\\\\[uU])(?:[rR]|\\\\0{0,4}[57]2{$newline}|\\\\[rR])(?:[lL]|\\\\0{0,4}[46][cC]{$newline}|\\\\[lL])";
		// With a quote it is a function holding a string. Without one, everything up to `)` is text.
		$unquoted = $url . '\((?![ \t\n\r\f]*["\'])';
		$escape   = '\\\\(?:[0-9a-fA-F]{1,6}' . $newline . '|[^0-9a-fA-F\n\r\f])';
		// A newline ends a string unless it is escaped, or is the space that ends a hex escape.
		$quoted = '\\\\(?:[0-9a-fA-F]{1,6}(?:\r\n|[\n\r\f])|\r\n|[\s\S])';

		$pattern = '~\G(?:'
			. '/\*[\s\S]*?\*/'
			. "|\"(?:[^\"\\\\\n\r\f]|{$quoted})*+\""
			. "|'(?:[^'\\\\\n\r\f]|{$quoted})*+'"
			. "|{$unquoted}(?:[^)\\\\]|\\\\[\s\S])*+\)"
			// Not the start of any of those, so that one left unfinished matches nothing.
			. "|(?!/\*|{$unquoted})(?:[#@]?(?:[A-Za-z0-9_-]|[^\\x00-\\x7f]|{$escape})++|[^\"'\\\\\\x00])"
			. ')~';

		preg_match_all( $pattern, $css, $matches );
		if ( implode( '', $matches[0] ) !== $css ) {
			return null;
		}

		$tokens  = array();
		$closers = array();
		$trimmed = false;
		$name    = '';
		foreach ( $matches[0] as $token ) {
			/*
			 * `scope()` trims around names and drops empty selectors, so an escaped space or comma
			 * just before a brace or the end would leave its backslash there to escape what follows.
			 */
			if ( $trimmed && ( '{' === $token || '}' === $token ) ) {
				return null;
			}
			$trimmed = 1 === preg_match( '/\\\\[ \t\v,]$/D', $token ) || ( $trimmed && '' === trim( $token, self::SPACE . ',' ) );

			// Browsers disagree on whether some non-ASCII characters belong to a name, so on whether
			// this is a `url(`.
			if ( '(' === $token && 1 === preg_match( "~[^\\x00-\\x7f]{$url}$~D", $name ) ) {
				return null;
			}
			$name = $token;

			if ( array() !== $closers && end( $closers ) === $token ) {
				array_pop( $closers );
			} elseif ( '}' === $token ) {
				return null;
			}

			$tokens[] = array( $token, count( $closers ) );

			if ( '{' === $token || '(' === $token || '[' === $token ) {
				$closers[] = array(
					'{' => '}',
					'(' => ')',
					'[' => ']',
				)[ $token ];
			}
		}

		return $trimmed || array() !== $closers ? null : $tokens;
	}

	/**
	 * Can every selector only match the block and what is in it?
	 *
	 * A prefix covers most of it. What it leaves is a **sibling** of the block (`selector + p`, or
	 * `& ~ p` nested under it), and a nested `&` that is not the element being matched or an ancestor
	 * of it: `body:has(&)` gets no prefix from the browser, and matches the page.
	 *
	 * @param array<int, array{0: string, 1: int}> $tokens   From `tokenize()`.
	 * @param string                               $selector Instance selector.
	 * @return boolean
	 */
	private static function stays_inside( array $tokens, string $selector ): bool {
		$block = '~^(?:' . self::TOKEN . '|' . preg_quote( $selector, '~' ) . ')' . self::NAME_ENDS . '~';
		// What the rules at each depth are nested in: no style rule, one that can match the block
		// itself, or one that can only match something in it.
		$within = array( 'page' );
		// The selector being read at each depth, with anything deeper left out.
		$heads = array( '' );

		foreach ( $tokens as list( $token, $depth ) ) {
			if ( '{' === $token ) {
				$inner = self::reach( trim( $heads[ $depth ], self::SPACE . "\f" ), $within[ $depth ], $block );
				if ( null === $inner ) {
					return false;
				}
				$within[ $depth + 1 ] = $inner;
				$heads[ $depth + 1 ]  = '';
				$heads[ $depth ]      = '';
				continue;
			}
			if ( '}' === $token || ';' === $token ) {
				$heads[ $depth ] = '';
				continue;
			}
			if ( '(' === $token || '[' === $token ) {
				$within[ $depth + 1 ] = $within[ $depth ];
				$heads[ $depth + 1 ]  = '';
			}
			if ( '&' === $token ) {
				// Inside `:has()` or `:not()`, all that matters is that there is one.
				for ( $i = 0; $i < $depth; $i++ ) {
					$heads[ $i ] .= "\0";
				}
			}

			// A string, `url()` or escape can hold any character, and none of them is a combinator.
			$opaque           = strlen( $token ) > 1 && false !== strpbrk( $token, '\\"\'(' );
			$heads[ $depth ] .= $opaque ? ( '@' === $token[0] ? '@x' : 'x' ) : $token;
		}

		return true;
	}

	/**
	 * What a rule's nested rules are within, from its selector. See `stays_inside()`.
	 *
	 * @param string $head   The selector or at-rule, with what is in brackets left out and a NUL
	 *                       (never in the CSS itself) for each `&` there.
	 * @param string $within What the rule itself is within: 'page', 'block' or 'inside'.
	 * @param string $block  Pattern for a selector that starts with the block.
	 * @return string|null The same for its nested rules, or null when the selector leaves the block.
	 */
	private static function reach( string $head, string $within, string $block ): ?string {
		if ( str_starts_with( $head, '@' ) ) {
			// `@scope (:root:has(&))` starts again from the page. `@supports selector(&)` only asks.
			return false === strpbrk( $head, "&\0" ) || 0 === stripos( $head, '@supports' ) ? $within : null;
		}

		$inner = 'inside';
		foreach ( explode( ',', $head ) as $one ) {
			$one = trim( $one, self::SPACE . "\f" );

			// `$rest` is what follows the block (or the parent rule's element) in this selector.
			if ( 'page' === $within ) {
				$rest = 1 === preg_match( $block, $one ) ? (string) preg_replace( $block, '', $one ) : " {$one}";
			} elseif ( str_contains( $one, '&' ) ) {
				$rest = substr( $one, strrpos( $one, '&' ) + 1 );
			} elseif ( str_contains( $one, "\0" ) ) {
				return null;
			} else {
				$rest = " {$one}";
			}

			if ( 'inside' === $within ) {
				continue;
			}
			if ( 1 === preg_match( '/^[^\s>+~]*\s*[+~]/', $rest ) ) {
				return null;
			}
			if ( 1 === preg_match( '/^[^\s>+~]*$/D', $rest ) ) {
				$inner = 'block';
			}
		}

		return $inner;
	}

	/**
	 * Scope sanitized CSS to one instance.
	 *
	 * @param string $selector Instance selector, including the leading dot.
	 * @param string $css      Sanitized CSS.
	 * @return string Scoped CSS.
	 */
	private static function scope( string $selector, string $css ): string {
		list( $loose, $rules ) = self::split( $css );

		$out = '';

		// Declarations that belong to no rule are the block's own, and are the common case: three
		// lines and no boilerplate.
		if ( '' !== $loose ) {
			$out .= sprintf( '%s{%s}', $selector, self::replace_token( $loose, $selector ) );
		}

		foreach ( $rules as $rule ) {
			list( $selectors, $body ) = $rule;

			// At-rules with a block of their own — `@media`, `@supports`, `@container`. The
			// contents are scoped by the recursive pass; this only re-wraps.
			if ( str_starts_with( $selectors, '@' ) ) {
				$out .= sprintf( '%s{%s}', $selectors, self::scope( $selector, $body ) );
				continue;
			}

			/*
			 * `selector` is replaced first, so an author who used the token gets what they asked
			 * for. Anything left that is not already scoped is prefixed, which is what stops a
			 * stray `body { display: none }` from taking the page with it. `.jb-row-abc123x` is
			 * another element's class, not this block's, so it is prefixed too.
			 */
			$scoped = array();
			foreach ( explode( ',', $selectors ) as $one ) {
				$one = trim( self::replace_token( $one, $selector ), self::SPACE );
				if ( '' === $one ) {
					continue;
				}
				$scoped[] = 1 === preg_match( '~^' . preg_quote( $selector, '~' ) . self::NAME_ENDS . '~', $one ) ? $one : $selector . ' ' . $one;
			}

			if ( array() === $scoped || '' === trim( $body, self::SPACE ) ) {
				continue;
			}

			$out .= sprintf( '%s{%s}', implode( ',', $scoped ), trim( $body, self::SPACE ) );
		}

		return $out;
	}

	/**
	 * Put the block's selector where the author wrote `selector`.
	 *
	 * Only as a whole name. Part of another one (`.my-selector`) is not the token, and replacing it
	 * would join the two into a name neither of them is: in the canvas, `selectorurl(` became a
	 * `url(`, which is read by different rules.
	 *
	 * @param string $css      CSS.
	 * @param string $selector Instance selector.
	 * @return string
	 */
	private static function replace_token( string $css, string $selector ): string {
		return (string) preg_replace( '~(?<![A-Za-z0-9_\\\\-])(?<![^\x00-\x7f])' . self::TOKEN . self::NAME_ENDS . '~', $selector, $css );
	}

	/**
	 * Split CSS into loose declarations and `[ selectors, body ]` pairs.
	 *
	 * ## Loose declarations, and why they are separated here rather than assumed away
	 *
	 * An author writes what reads naturally:
	 *
	 *     outline: 3px solid red;
	 *     p { color: rebeccapurple; }
	 *
	 * An earlier version handled "all declarations" and "all rules" and nothing in between, so
	 * everything before the first brace became part of that rule's *selector* — and since selector
	 * lists split on commas, `rgb(9, 8, 7)` was torn into three of them. It produced CSS that was
	 * syntactically fine and meant nothing, in both languages, and the canvas mirror is what caught
	 * it: the page and the editor agreed perfectly on the same nonsense.
	 *
	 * The split point is the **last `;` before the opening brace** that is not inside brackets or a
	 * string. Everything up to it is declarations; everything after it is the selector.
	 *
	 * @param string $css Sanitized CSS.
	 * @return array{0: string, 1: array<int, array{0: string, 1: string}>} Loose declarations, then rules.
	 */
	private static function split( string $css ): array {
		$rules   = array();
		$loose   = '';
		$current = '';
		$prelude = '';

		foreach ( self::tokenize( $css ) ?? array() as list( $token, $depth ) ) {
			if ( 0 === $depth && '{' === $token ) {
				$prelude = trim( $current, self::SPACE );
				$current = '';
			} elseif ( 0 === $depth && '}' === $token ) {
				$rules[] = array( $prelude, $current );
				$current = '';
			} else {
				$current .= $token;
				if ( 0 === $depth && ';' === $token ) {
					$loose  .= $current;
					$current = '';
				}
			}
		}

		// Anything after the last rule is loose as well.
		$loose .= $current;

		return array( trim( $loose, self::SPACE ), $rules );
	}
}
