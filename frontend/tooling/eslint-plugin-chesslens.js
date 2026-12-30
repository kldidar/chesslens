/**
 * ChessLens's own lint rules.
 *
 * `no-ui-literals` keeps interface text in the message catalogue (ADR-0009, ADR-0015): it reports words
 * written straight into JSX, into text attributes (aria-label, title, placeholder, alt, label…), into
 * object properties that hold labels, and into confirm()/alert() calls. Text without letters ("·", "—",
 * "404") is allowed, and so are the exact words passed in `allow` (names that are never translated).
 */

const TEXT_ATTRIBUTES = new Set([
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
  "title",
  "placeholder",
  "alt",
  "label",
  "description",
  "hint",
  "lead",
  "message",
  "emptyText",
]);
const TEXT_PROPERTIES = new Set(["label", "title", "description", "placeholder", "hint", "lead", "message"]);
const DIALOGS = new Set(["confirm", "alert", "prompt"]);
const LETTER = /\p{L}/u;

/** @param {unknown} node */
function propertyName(node) {
  if (!node || typeof node !== "object") return null;
  const key = /** @type {{ type: string; name?: string; value?: unknown }} */ (node);
  if (key.type === "Identifier") return key.name ?? null;
  if (key.type === "Literal" && typeof key.value === "string") return key.value;
  return null;
}

/** @type {import("eslint").Rule.RuleModule} */
const noUiLiterals = {
  meta: {
    type: "problem",
    docs: { description: "Interface text must come from the message catalogue (src/i18n)." },
    schema: [
      {
        type: "object",
        properties: { allow: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
    messages: {
      literal: 'Interface text "{{text}}" is written in the code. Add it to src/i18n/messages and use t().',
    },
  },
  create(context) {
    const options = /** @type {{ allow?: string[] } | undefined} */ (context.options[0]);
    const allowed = new Set(options?.allow ?? []);

    /** @param {string} text */
    const isText = (text) => {
      const trimmed = text.trim();
      return trimmed.length > 0 && LETTER.test(trimmed) && !allowed.has(trimmed);
    };

    /** @param {import("estree").Node} node @param {string} text */
    const report = (node, text) =>
      context.report({ node, messageId: "literal", data: { text: text.trim().slice(0, 40) } });

    /**
     * Reports string literals that end up as text: the expression itself, either branch of a condition and
     * the right side of `&&` / `??` / `||`.
     * @param {any} node
     */
    const check = (node) => {
      if (!node) return;
      switch (node.type) {
        case "Literal":
          if (typeof node.value === "string" && isText(node.value)) report(node, node.value);
          break;
        case "TemplateLiteral": {
          const text = node.quasis.map((/** @type {any} */ quasi) => quasi.value.cooked ?? "").join(" ");
          if (isText(text)) report(node, text);
          break;
        }
        case "ConditionalExpression":
          check(node.consequent);
          check(node.alternate);
          break;
        case "LogicalExpression":
          check(node.left.type === "Literal" ? node.left : null);
          check(node.right);
          break;
        case "JSXExpressionContainer":
          check(node.expression);
          break;
        default:
          break;
      }
    };

    return {
      /** @param {any} node */
      JSXText(node) {
        if (isText(node.value)) report(node, node.value);
      },
      /** @param {any} node */
      JSXAttribute(node) {
        const name = node.name.type === "JSXIdentifier" ? node.name.name : null;
        if (name && TEXT_ATTRIBUTES.has(name)) check(node.value);
      },
      /** @param {any} node */
      "JSXElement > JSXExpressionContainer, JSXFragment > JSXExpressionContainer"(node) {
        check(node.expression);
      },
      /** @param {any} node */
      Property(node) {
        const name = propertyName(node.key);
        if (name && TEXT_PROPERTIES.has(name) && !node.computed) check(node.value);
      },
      /** @param {any} node */
      CallExpression(node) {
        const callee = node.callee;
        const name =
          callee.type === "Identifier"
            ? callee.name
            : callee.type === "MemberExpression" &&
                callee.object.type === "Identifier" &&
                callee.object.name === "window"
              ? propertyName(callee.property)
              : null;
        if (name && DIALOGS.has(name)) for (const argument of node.arguments) check(argument);
      },
    };
  },
};

export default {
  meta: { name: "eslint-plugin-chesslens" },
  rules: { "no-ui-literals": noUiLiterals },
};
