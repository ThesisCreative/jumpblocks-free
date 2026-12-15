=== JumpBlocks ===
Contributors: jumpstarterlabs
Tags: blocks, page builder, layout, responsive, design
Requires at least: 6.9
Tested up to: 7.2
Requires PHP: 8.2
Stable tag: 1.0.2
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

A small set of powerful blocks with a real responsive control system, on any theme.

== Description ==

JumpBlocks is a block plugin built around one idea: a few primitives that do their jobs properly
beat a catalog of widgets that nearly do.

Every design value is responsive by default, with desktop, tablet and mobile on the same control
rather than three separate panels. Spacing, color, typography and radius all flow through a token
system the plugin owns outright, so a brand set once is a brand everywhere — and it survives a theme
switch, because the values live with the plugin rather than in a theme.

**It works on any theme.** Classic, hybrid or block. JumpBlocks ships its own complete set of design
values and never quietly adopts a host theme's, so what you arrange in the editor is what visitors
get. A theme's palette is offered beside ours, clearly labeled, as a choice you make rather than a
substitution we make for you.

= The blocks =

* **Row+** and **Column+** — the layout system, with responsive column counts, background images,
  slideshows, overlays and shaped edges.
* **Text+** — every heading level and paragraph, with the full typography surface.
* **Button+** and **Buttons+** — presets defined once for the site, with hover and focus states.
* **Image+** — the frame, the crop, the treatment.
* **Gallery+** — grid, masonry, tiles or a carousel, with an accessible lightbox.
* **Icon+** — 127 icons, searchable by meaning.
* **List+**, **Table+**, **Accordion+**, **Tabs+**, **Divider+**, **Posts**.

Three starter patterns come with them — an info box, a row of three, and a testimonial. They are
made from the blocks above and stay ordinary blocks once inserted, so you can take one apart.

= Motion, visibility and an escape hatch =

A **Motion** panel sets how the whole site moves on hover and focus — the speed and the curve — and
it is skipped for visitors who have asked their system to reduce motion. Every block can also be
hidden per device.

Scroll animation, and showing a block only to signed-in visitors or to named roles, are part of the
paid JumpBlocks Pro plugin.

Every block carries a **Custom CSS** field for the two or three things per site that no control
covers. Rules are scoped to the block, so nothing can reach the rest of the page, and the field is
only available to users your site already trusts with unfiltered HTML.

= Built to stay out of the way =

Per-block CSS and JavaScript load only on pages that use the block. A typical page stays well under
30KB of CSS and 20KB of JavaScript, gzipped. There is no jQuery, no page-builder shortcode layer,
and nothing left behind in your content but standard block markup.

Accordions and tabs ship **no JavaScript at all** — they are built on the browser's own disclosure
elements. The gallery lightbox is under a kilobyte. The carousel is an ordinary scroll-snap track,
so it works with a swipe, a trackpad or the keyboard before any script loads.

= Accessibility =

Keyboard operability and correct semantics are a requirement, not a setting. The carousel keeps
every image in the page rather than hiding the ones off-screen; the lightbox returns focus to the
image you opened; a slideshow that moves on its own stops for good when you ask it to and never
starts for someone who has asked for reduced motion.

== Installation ==

1. Upload the plugin to `/wp-content/plugins/`, or install it through **Plugins → Add New**.
2. Activate it.
3. Open any page and add a JumpBlocks block. Set your palette, type and spacing under
   **JumpBlocks** in the admin menu.

No theme of ours is required, and none is installed.

== Frequently Asked Questions ==

= Does this work with my theme? =

Yes — that is the point. Classic, hybrid and block themes are all supported, and the plugin does not
depend on `theme.json`, the Site Editor, or any theme feature being declared.

= What happens to my content if I deactivate the plugin? =

Your pages keep their block markup, and your words, links and pictures stay on the page. Text, List,
Button and Image save plain HTML beside their settings, so without the plugin WordPress still shows
them, unstyled. Layout and design (rows, columns, galleries, tabs and the rest) stop rendering until you
reactivate it. Nothing is written into your content but standard WordPress block comments and that
plain HTML.

Settings that hide a block stop working too. Core WordPress blocks inside a hidden JumpBlocks block,
such as a Paragraph in a hidden Row, can then be seen by every visitor. Before you deactivate, move or
remove anything that must stay hidden.

= Does it slow my site down? =

A block's CSS and JavaScript are enqueued only when that block actually renders on the page. A page
with no gallery never downloads the lightbox.

= Can I hide a block from some visitors? =

Yes, per device. Be aware that hiding a block is a presentation choice, not a permission: the
content still reaches the browser, so it is the wrong tool for anything private. Rules for who sees
a block, such as signed-in visitors or named roles, are part of the paid JumpBlocks Pro plugin. They
do not make content private either, and they stop when JumpBlocks Pro is turned off: the blocks they
hid are then shown to everyone.

== External services ==

JumpBlocks sends no data of its own anywhere, and has no tracking. Three features use outside
services, and each only when someone chooses that feature.

**YouTube or Vimeo, for a Row's background video.** A Row can play a video from YouTube or Vimeo
behind its content. On a page with one, each visitor's browser loads that service's video player as
the Row comes near the screen, and the video plays muted on its own. YouTube is loaded from
`youtube-nocookie.com`. The service can see the visitor's IP address and the usual browser details,
and the page they are on. While editing, the editor also shows the YouTube video's still image,
loaded from `i.ytimg.com`. Nothing is loaded from either service on pages without such a Row.

YouTube terms: https://www.youtube.com/t/terms
Google privacy policy: https://policies.google.com/privacy
Vimeo terms: https://vimeo.com/terms
Vimeo privacy policy: https://vimeo.com/privacy

**Google Fonts, listed by WordPress.org.** The font picker lists the Google Fonts families that
WordPress itself provides. When an administrator opens the picker, your site's server gets that list
from WordPress.org (`s.w.org`), and keeps it for a while. If they install a family, its font files are
downloaded once from Google's font servers (`fonts.gstatic.com`) and stored in your own site's uploads
folder, so visitors' browsers never request fonts from Google. No personal data is sent.

WordPress.org privacy policy: https://wordpress.org/about/privacy/
Google Fonts terms: https://developers.google.com/fonts/terms
Google privacy policy: https://policies.google.com/privacy

**Google Maps, as a link only.** One of the footer layouts can include a "Get directions" link to
Google Maps, with the address you entered. Nothing is loaded from Google unless a visitor clicks it.

== Source code ==

The scripts and styles in `build/` are compiled from human-readable source, published with its
build tools at https://github.com/ThesisCreative/jumpblocks-free

To build it, run `npm ci` and then `npm run build` at the repository root. The plugin's own source
is in `packages/jumpblocks/src`. It uses two shared packages from the same repository:
`packages/controls` (the settings controls) and `packages/header-setup` (Header Setup).

== Credits ==

The admin screens use Space Grotesk for titles and big numbers, bundled in `assets/fonts` and never
loaded from Google: Copyright 2020 The Space Grotesk Project Authors
(https://github.com/floriankarsten/space-grotesk), SIL Open Font License 1.1 (`licenses/space-grotesk-OFL.txt`).

== Screenshots ==

1. Button+ on tablet, editing its Hover state: every setting can differ by device and by state.
2. The In Use tab lists every setting changed on a block, each with its own reset.
3. Styles › Colors: brand, surface and neutral colors with contrast ratios and a live preview.
4. Styles › Buttons: five site-wide button presets, shown in each state.
5. Search all settings: type a word to find every setting that matches, wherever it lives.
6. Header+ in the Site Editor: sticky, height when stuck, and transparent on chosen pages.
7. Get Started: logo, styles, header, footer and social profiles in five steps.

== Changelog ==

= 1.0.2 =
* Change: Accents and "Pick colors from your logo" on Styles › Colors, Looks on the Styles page, the motion controls of Stat+, Chart+ and Timeline+, and Dynamic content now ship in JumpBlocks Pro, not in JumpBlocks. Saved accents, styles a look applied, motion settings and bound content keep rendering as before without Pro.

= 1.0.1 =
* New: quicker block toolbars on every block: switch styles, widths, alignment, columns and layouts without opening the sidebar, plus "+ Column", "+ Item" style add buttons on parent blocks.
* New: Copy styles menu adds Paste and replace and Reset styles.

= 1.0.0 =
**Before updating:** take a backup. The changes marked "Changed" can make existing pages look different.

* New: more settings a person can reach without code: Row+ column dividers and slider Transition speed, Image+ focal point, Button+ width, horizontal alignment, line height and letter spacing per screen size, an Icon › Above text position, Link relationship, Gallery+ margin, and Hover transition on Icon+.
* New: a fifth button preset, Ghost, a light outline for dark panels. Link is now always the last preset.
* New: Header+ Arrangement is now Menu position: Left, Center or Right moves only the menu. Center puts the menu in the true middle. Headers that store the older grouped center keep it until changed.
* New: Hide in bar and Hide in drawer moved to the Advanced tab, under Visibility (shown for blocks inside a Header+).
* New: Header+ Vertical alignment per screen size, and a transparent header can push the first section's content below itself (on by default for new transparent headers).
* New: the settings search shows a setting that does nothing right now dimmed, with the reason.
* New: Tabs+ offers "None — all closed when stacked" only while the tabs stack as an accordion.
* New: the AI tools check more: accepted values for fixed choices, icon names, dates, retired and moved settings, and settings nothing renders.
* Changed: in a Header+, every block after the menu (buttons, search, icons, text) sits at the right end. Headers saved with Menu position Left now show their buttons at the right edge, and a saved Spread shows as Center. Push to end is gone; it is no longer needed.
* Changed: with a centered logo, or the menu below, every block but the menu sits on the end side.
* Changed: side margins on a Column now resize it instead of moving it. The Steps timeline pattern is updated; copies inserted before move their last step by 9px.
* Changed: a border width typed while the style is Inherit draws a Solid border.
* Fix: Countdown+ with no deadline shows nothing instead of 00:00:00:00, and a Button+ with no link prints no link.
* Fix: Tabs+ "None — all closed" wins over a tab's own Open on load, and a Drawer radial gradient paints radial.
* Fix: many labels, hints and section names now use the same words across blocks, Styles and Header Setup.

= 0.3.0 =
**Before updating:** take a backup. The changes marked "Changed" can make existing pages look different.

* New: Header Setup, a guided way to build a header, with a live preview. Start it from JumpBlocks › Header or the block editor.
* New: JumpBlocks › Get Started, JumpBlocks › Footer with footer layouts, and a Social profiles pattern they share.
* New: Header+ logo positions (centered, split around the logo, and stacked with the menu below), Push to end, Hide in rail and Hide in drawer, and a pinned last block in the menu panel.
* New: RGB and HSL in the color picker, Double and Glow focus rings, Max width on Gallery and Timeline, and Steps+ and Timeline+ in the inserter.
* New: the editor says when a setting it couldn't read was dropped, and Visibility says when a parent block hides this one.
* New: Posts+ can show its posts as a carousel, with the Gallery's carousel controls. It works with the keyboard, on right-to-left pages, with reduced motion and without scripts.
* New: saved blocks keep readable content, so a page keeps its text if JumpBlocks is turned off.
* Changed: the Heading and Body fonts, and button corners you haven't set, follow the theme's.
* Changed: free block names end in "+" (Text+, Header+).
* Changed: new sites start on the JumpBlocks palette and never copy the theme's colors.
* Changed: Header+ saves in a new format, so its Content and Wide widths line up with a Row's. Headers you already saved keep their layout.
* Changed: hover and per-device styles now show on the page in either saved format. Some styles that were missing before will appear.
* Changed: a Row with no side spacing keeps its columns inside the Layout width, unless Content width is "Same as row".
* Changed: a Column inside another Column no longer shows the outer Column's photo, colors, overlay or shadow. If a design relied on that, set them on the inner Column.
* Changed: a Row with one column on tablet and several on mobile gets its reversed order, sticky Columns and edge-to-edge backgrounds back on mobile.
* Fix: Custom CSS stays inside its block, and CSS in synced patterns is checked against its authors' permissions.
* Fix: settings, Elements and Row settings were sometimes lost while editing. Automatic block changes no longer break IDs, Undo or repeated menus.
* Fix: failed saves now say so, spacing that isn't set says "Not set", and switching between Steps and Custom converts the value.
* Fix: a theme's colors are kept when one of them is changed in the Site Editor.
* Fix: a child theme with no palette of its own keeps its parent's colors, and turning JumpBlocks on no longer saves theme colors you haven't edited.
* Fix: a second color save in the Site Editor no longer undoes the first.
* Fix: the color picker's square, hue and opacity can be changed with the keyboard.
* Fix: running Header Setup again from Done replaces the first result.
* Fix: Rows set to pin to the top or bottom of the screen now pin. A top bar sits below a sticky header, and the page leaves room for it.
* Fix: many smaller fixes to the header, its menu panel, focus and keyboard use, fonts, tables and Styles.

= 0.2.2 =
* New: Row › Content width (Layout, Wide, Same as row, Custom), so a full-width section can run its columns wider than the Layout box.
* Changed: the Layout and Wide widths are the width of the columns; a Row's side padding sits outside them. Sites that set Layout to include the padding should set it back by twice the side padding. Nested Rows fill their parent.
* Fix: a link in a heading keeps the heading's color; Styles › Links applies to running text.
* Fix: a full-width mega menu panel no longer pushes the page sideways; a menu word wider than the drawer wraps instead of running off the screen.
* New: Gravity Forms Submit, Next and Previous buttons take the site's button style.

= 0.2.1 =
* Fix: the header and Count Up scripts no longer load editor code on the front end.

= 0.2.0 =
* Settings UI on one component library across every block; per-state styling (Initial, Hover, Active/Click) on Accordion, Navigation, Icon, Modal and the drawer button.
* New: Chart and Timeline blocks; Table lines and List markers redrawn; gallery carousel styling; pane title icons.
* Styles page: live button samples, Highlight style, list and table defaults, in-text spacing that applies on block themes.
* Fixes across Image sizing, structural block widths, carousel autoplay and in-text spacing.

= 0.1.0 =
* First release.
