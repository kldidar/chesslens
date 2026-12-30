import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, it } from "vitest";
import plugin from "./eslint-plugin-chesslens.js";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
});

const rule = plugin.rules?.["no-ui-literals"];
if (!rule) throw new Error("no-ui-literals is missing from the plugin");

const literal = { messageId: "literal" };

tester.run("no-ui-literals", rule, {
  valid: [
    { code: "const a = <p>{t('home.title')}</p>;" },
    { code: "const a = <span>·</span>;" },
    { code: "const a = <p className='text-sm font-mono'>404</p>;" },
    { code: "const a = <Icon aria-hidden data-testid='board' role='status' />;" },
    { code: "const a = <b>ChessLens</b>;", options: [{ allow: ["ChessLens"] }] },
    { code: "const nav = [{ to: '/dashboard', key: 'nav.games' }];" },
    { code: "const x = { label: t('nav.games') };" },
    { code: "throw new Error('Root element missing');" },
    { code: "const a = <input type='email' autoComplete='email' />;" },
  ],
  invalid: [
    { code: "const a = <h1>This square is empty</h1>;", errors: [literal] },
    { code: "const a = <button aria-label='Sign out' />;", errors: [literal] },
    { code: "const a = <input placeholder={'Search games'} />;", errors: [literal] },
    { code: "const a = <img alt={`Board after ${san}`} />;", errors: [literal] },
    { code: "const a = <Button title={busy ? 'Saving' : 'Save'} />;", errors: [literal, literal] },
    { code: "const a = <p>{done && 'Saved'}</p>;", errors: [literal] },
    { code: "const a = <p>{name ?? 'Unknown player'}</p>;", errors: [literal] },
    { code: "const a = <>{'Loading…'}</>;", errors: [literal] },
    { code: "const nav = [{ to: '/import', label: 'Import' }];", errors: [literal] },
    { code: "if (confirm('Delete this game?')) remove();", errors: [literal] },
    { code: "window.alert(`Copied ${n}`);", errors: [literal] },
    { code: "const a = <p>Партия</p>;", errors: [literal] },
  ],
});
