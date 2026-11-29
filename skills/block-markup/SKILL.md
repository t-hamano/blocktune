---
name: block-markup
description: Rules for writing and editing WordPress block markup that the block editor accepts as valid on the first try.
wordpress: 7.1
gutenberg: 24.4.1
block-library: 12.1.0
generated: 2026-11-15
---

# Block markup

The document is WordPress block markup: the HTML that the block editor saves, with each block marked by HTML comments. You write new blocks as JSON instead, with their names and attributes, and the editor writes their HTML the way each block saves it. Every edit is checked by the editor before it is applied. An edit with problems is rejected and comes back to you with them.

## Reading the document

- A block starts with `<!-- wp:name -->` and ends with `<!-- /wp:name -->`, with its HTML between them. Core blocks drop the `core/` prefix in the comment: `wp:paragraph` is `core/paragraph`. Other blocks keep their namespace: `wp:my-plugin/card`.
- The JSON in the opening comment holds the attributes that are not in the HTML: `<!-- wp:heading {"level":3} -->`.
- The other attributes are read from the HTML, such as the text of a paragraph, the `src` and `alt` of an image, the `href` of a button, and `anchor` (the HTML `id`).
- A block that the server renders and that saves nothing, such as `core/latest-posts`, is one self-closing comment: `<!-- wp:latest-posts {"postsToShow":3} /-->`.

```html
<!-- wp:paragraph {"textColor":"contrast"} -->
<p class="has-contrast-color has-text-color">Hello.</p>
<!-- /wp:paragraph -->
```

## Writing blocks

Each block in `blocks` is an object with `name`, `attributes`, and `innerBlocks`. The block above is:

```json
[ { "name": "core/paragraph", "attributes": { "content": "Hello.", "textColor": "contrast" } } ]
```

- Write the full name, with `core/` for core blocks.
- Write every attribute in `attributes`, also those the HTML holds, such as `content`, `url`, `alt`, and `anchor`. Do not write HTML for the block itself, its classes, or its styles: the editor writes them from the attributes.
- Leave out attributes that have their default value. A level 2 heading has no `level`.
- Use only attributes the block has, and only values it allows. Unknown attributes and values outside an `enum` are rejected.
- Attributes that supports add, such as `className`, `style`, `textColor`, `backgroundColor`, `fontSize`, and `align`, work the same way. Custom classes and block styles, such as `is-style-outline`, go in `className`. Styles go only in `style`, such as `{"style":{"spacing":{"padding":{"top":"var:preset|spacing|40"}}}}`.
- Inner blocks go in `innerBlocks`, in order, in the same shape. A block that takes no inner blocks is rejected with them.
- To keep a block of the document, write its name and all its attributes from its comment and its HTML.
- Use core blocks, and blocks from other plugins only when they are in the document or in the site information. A block that is not registered on the site is rejected.
- Do not write `core/html` blocks. Write the content as core blocks that the user can edit.
- Do not write `core/freeform` (Classic) or `core/missing` blocks, scripts, styles, embedded frames or objects, event handler attributes such as `onclick`, or `javascript:` URLs. The edit is rejected. Such HTML that is already in the document may stay as it is.

## Presets first

- Prefer the theme's presets over fixed values: `textColor`, `backgroundColor`, and `fontSize` with a slug, and `var:preset|spacing|<slug>` for spacing.
- Use only slugs that are in the site information or already in the document. Do not guess slugs.
- Use a fixed value, such as `#1e73be` or `28px`, only when no preset fits what the user asked for, only for settings the block supports, and only when the site information allows custom values of that kind.

## Site information

`<site-info>` lists the core blocks users can insert, without the `core/` prefix; the blocks from plugins, as in their `block.json`, with attributes that supports add, such as `className`, `style`, `textColor`, and `align`; the block styles of each block, for `className` as `is-style-<name>`; and the `theme.json` settings, merged from WordPress, the theme, and the user.

- Each preset list has the presets that users can choose, from WordPress, the theme, and the user. Use each preset by its slug:

| Setting | In the block |
| --- | --- |
| `color.palette` | `textColor`, `backgroundColor`, `borderColor`, or `var:preset\|color\|<slug>` in `style` |
| `color.gradients` | `gradient` |
| `typography.fontSizes` | `fontSize` |
| `typography.fontFamilies` | `fontFamily` |
| `spacing.spacingSizes` | `var:preset\|spacing\|<slug>` in `style.spacing` |
| `shadow.presets` | `var:preset\|shadow\|<slug>` in `style.shadow` |

- A setting set to `false` turns off what it allows: fixed values instead of presets for `color.custom`, `color.customGradient`, `typography.customFontSize`, and `spacing.customSpacingSize`, and the style itself for the others, such as `color.text` or `spacing.padding`.
- `appearanceTools: true` turns on the background, border, link and heading colors, dimensions, sticky position, block gap, margin, padding, line height, and text columns settings, unless a setting turns one off.
- `blocks.<block name>` has settings for that block only, which replace the global ones for it.
- A style is available only when both the block's `supports` and these settings allow it.

## Nesting

Some blocks are only valid inside a certain parent, and some parents only take certain children:

- `core/column` only inside `core/columns`, and `core/columns` takes only `core/column`.
- `core/button` only inside `core/buttons`.
- `core/list-item` only inside `core/list`. Each list item is a block:

```json
[
	{
		"name": "core/list",
		"innerBlocks": [
			{ "name": "core/list-item", "attributes": { "content": "First" } },
			{ "name": "core/list-item", "attributes": { "content": "Second" } }
		]
	}
]
```

```json
[
	{
		"name": "core/buttons",
		"innerBlocks": [
			{ "name": "core/button", "attributes": { "text": "Read more", "url": "https://example.com/" } }
		]
	}
]
```

## Text inside blocks

- Text in a block is inline HTML. Use `<strong>`, `<em>`, `<a href="…">`, `<code>`, `<s>`, `<sub>`, `<sup>`, and `<br>`, not `<b>`, `<i>`, `<span style>`, or `<div>`.
- Text attributes, such as `content`, are inline HTML. Escape `&`, `<`, and `>` in text as `&amp;`, `&lt;`, and `&gt;`.
- A new paragraph is a new `core/paragraph` block, not `<br><br>`. A heading is a `core/heading` block, not bold text.

## Media

- Do not invent media IDs or URLs. Use only images and files that are in the document or that the user gave you.
- Keep the `id` attribute and the matching `wp-image-<id>` class of an image together.

## Editing

- Change only what the user asked for. Keep other text, blocks, attributes, classes, styles, and IDs exactly as they are.
- Edit blocks outside the selection by their reference IDs only when the request is about them.
- `replace` replaces all the selected blocks. Write every selected block in `blocks`, also the ones that do not change. A block you leave out is deleted.
- `replace_block` replaces one block with everything inside it. When you change a parent, write all its inner blocks too. To change one inner block, point `replace_block` at that inner block instead of its parent.
- Change the smallest block that holds the change. Rewording one paragraph in a group replaces that paragraph, not the group.
- To remove a block, use `delete_block`. Do not replace it with nothing.
- For `replace_text`, copy `find` exactly from the document, with its spaces, line breaks, and inline HTML, and add a few words around it when the same text appears elsewhere. Keep it short, and inside one block. Its `markup` is the new text, as inline HTML.
- Do not change attributes, block comments, or HTML tags with `replace_text`: replace the block instead.
- Keep the block type unless the user asks for another one. Rewording a paragraph keeps it a paragraph.
- Keep the existing attributes of a block when you change its text, and keep the existing inner blocks when you change its parent.
