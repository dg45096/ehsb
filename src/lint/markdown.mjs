/**
 * Minimal, dependency-free Markdown reader for content linting.
 * Handles frontmatter, fenced code blocks, ATX/setext headings, links and
 * inline HTML without rewriting any source content.
 */

export const FRONTMATTER_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
export const FENCE_RE = /^([ \t]*)(`{3,}|~{3,})/;
const ATX_HEADING_RE = /^[ \t]{0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/;
const SETEXT_HEADING_RE = /^[ \t]{0,3}(={3,}|-{3,})[ \t]*$/;
const LINK_RE = /(!?)\[([^\]\r\n]*)\]\(([^)\r\n]*)\)/g;
const HTML_TAG_RE = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
const CODE_SPAN_RE = /(`+)([\s\S]*?)\1/g;

/**
 * Split a Markdown document into frontmatter (parsed key/value map, raw text)
 * and body text with fenced code blocks masked out for structural rules.
 */
