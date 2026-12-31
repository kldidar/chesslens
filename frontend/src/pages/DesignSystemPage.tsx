import {
  CircleUser,
  Download,
  FlipVertical2,
  Inbox,
  LogOut,
  MoreHorizontal,
  Pencil,
  Settings2,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { BoardThemePreview } from "../components/board/BoardThemePreview";
import { LanguageSwitch } from "../components/layout/LanguageSwitch";
import { Logo, LogoMark } from "../components/layout/Logo";
import { AppearanceSwitch } from "../components/ui/AppearanceSwitch";
import { Badge, ClassificationBadge } from "../components/ui/Badge";
import { Breadcrumbs } from "../components/ui/Breadcrumbs";
import { Button, IconButton } from "../components/ui/Button";
import { Dialog } from "../components/ui/Dialog";
import { EmptyState, ErrorState, InlineError, Notice, ProgressBar, Skeleton, Spinner } from "../components/ui/Feedback";
import { Checkbox, Field, Select, TextArea, TextInput } from "../components/ui/Field";
import { Cluster, Container, Kbd, PageHeader, Stack } from "../components/ui/Layout";
import { Menu } from "../components/ui/Menu";
import { Panel } from "../components/ui/Panel";
import { Reticle } from "../components/ui/Reticle";
import { Segmented } from "../components/ui/Segmented";
import { Tabs } from "../components/ui/Tabs";
import type { MessageKey } from "../i18n/catalogue";
import { useI18n } from "../i18n/context";
import { useAppearance, type Theme } from "../lib/appearance";
import { BOARD_THEMES } from "../lib/theme";
import type { BoardTheme, Classification } from "../lib/types";
import { notify } from "../state/notifications";
import { BREAKPOINT_PX } from "../styles/tokens.gen";

/*
 * The design system's living reference (Day 10, docs/design/DESIGN_SYSTEM.md): every token role and
 * component, rendered by the real code in the current theme. Public, so it can be reviewed without an
 * account; it holds no user data and calls no API.
 */

const COLOUR_GROUPS = [
  { heading: "design.colour.surfaces", roles: ["sunken", "canvas", "surface", "raised"] },
  { heading: "design.colour.lines", roles: ["hairline", "control"] },
  { heading: "design.colour.text", roles: ["primary", "secondary", "muted", "on-accent"] },
  { heading: "design.colour.accent", roles: ["accent", "accent-ink", "focus"] },
  { heading: "design.colour.states", roles: ["success", "warning", "critical"] },
] as const satisfies readonly { heading: MessageKey; roles: readonly string[] }[];
const QUALITY: Classification[] = ["best", "excellent", "good", "forced", "inaccuracy", "mistake", "blunder"];
const TYPE_ROLES = [
  { role: "display-lg", className: "text-display-lg" },
  { role: "display", className: "text-display" },
  { role: "page-title", className: "text-page-title" },
  { role: "title", className: "text-title" },
  { role: "title-sm", className: "text-title-sm" },
  { role: "lead", className: "font-prose text-lead" },
  { role: "body", className: "text-body" },
  { role: "body-ui", className: "text-body-ui" },
  { role: "label", className: "text-label" },
  { role: "caption", className: "text-caption" },
  { role: "mono", className: "font-mono text-mono" },
] as const;
const SPACING = [1, 2, 3, 4, 6, 8, 12] as const;
const RADII = [
  { name: "sm", className: "rounded-sm" },
  { name: "md", className: "rounded-md" },
  { name: "lg", className: "rounded-lg" },
] as const;
const DURATIONS = [
  { name: "fast", use: "design.motion.fast" },
  { name: "base", use: "design.motion.base" },
  { name: "slow", use: "design.motion.slow" },
] as const satisfies readonly { name: string; use: MessageKey }[];
const CONTAINERS = ["content", "reading", "studio-panel", "studio-moves"] as const;
const MARK_SIZES = [16, 24, 32, 48, 64] as const;
const THEMES = Object.keys(BOARD_THEMES) as BoardTheme[];
const DEMO_MOVE = "17. Rd8#"; // Notation reads the same in every language (ADR-0009).
// Token names are code, shown as code; they are never translated.
const PROSE_ROLE = "prose";
const SHADOW_TOKEN = "shadow-popover";

const SECTIONS = [
  ["colour", "design.colour.title"],
  ["type", "design.type.title"],
  ["space", "design.space.title"],
  ["buttons", "design.buttons.title"],
  ["fields", "design.fields.title"],
  ["choice", "design.choice.title"],
  ["overlays", "design.overlays.title"],
  ["panels", "design.panels.title"],
  ["badges", "design.badges.title"],
  ["feedback", "design.feedback.title"],
  ["board", "design.board.title"],
  ["chart", "design.chart.title"],
  ["motion", "design.motion.title"],
  ["mark", "design.mark.title"],
  ["layout", "design.layout.title"],
  ["navigation", "design.nav.title"],
] as const satisfies readonly (readonly [string, MessageKey])[];

const TOKEN_NAMES = [
  ...COLOUR_GROUPS.flatMap((g) => g.roles.map((r) => `--color-${r}`)),
  ...QUALITY.map((q) => `--color-q-${q}`),
  ...TYPE_ROLES.flatMap(({ role }) => [`--text-${role}`, `--text-${role}--line-height`]),
  ...DURATIONS.map(({ name }) => `--duration-${name}`),
  ...CONTAINERS.map((name) => `--container-${name}`),
];

/** The custom properties' current values; the theme is the cache key, so they are read again on a switch. */
function readTokens(theme: Theme, names: string[]): { theme: Theme; values: Record<string, string> } {
  const style = getComputedStyle(document.documentElement);
  return { theme, values: Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name).trim()])) };
}

function Section({ id, title, lead, children }: { id: string; title: string; lead: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-8 border-t border-hairline pt-8">
      <h2 id={`${id}-title`} className="text-title">
        {title}
      </h2>
      <p className="mt-2 max-w-reading text-body text-secondary">{lead}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Subhead({ children }: { children: ReactNode }) {
  return <h3 className="mb-3 text-label font-medium text-primary">{children}</h3>;
}

/** A value from the theme in the mono face, or a dash before the styles have loaded. */
function TokenValue({ value }: { value: string | undefined }) {
  const { t } = useI18n();
  return <span className="block font-mono text-mono-sm text-muted">{value || t("common.none")}</span>;
}

function Swatch({ role, value }: { role: string; value: string | undefined }) {
  return (
    <li className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden
        className="size-10 shrink-0 rounded-sm border border-hairline"
        style={{ background: `var(--color-${role})` }}
      />
      <span className="min-w-0">
        <code className="block truncate font-mono text-mono-sm text-primary">{role}</code>
        <TokenValue value={value} />
      </span>
    </li>
  );
}

/** The chart roles drawn as a chart with a fixed, invented shape: it shows the tokens and measures nothing. */
function ChartIllustration() {
  const { t } = useI18n();
  const width = 480;
  const height = 120;
  const line = "M0 74 C40 70 70 52 110 56 S170 88 210 80 S270 30 310 34 S370 64 400 92 S450 104 480 106";
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-hidden rounded-sm" aria-hidden>
        <rect width={width} height={height} className="fill-chart-black-fill" />
        {[30, 90].map((y) => (
          <line key={y} x1={0} x2={width} y1={y} y2={y} className="stroke-chart-grid" />
        ))}
        <path d={`${line} V${height} H0 Z`} className="fill-chart-white-fill" />
        <line
          x1={0}
          x2={width}
          y1={height / 2}
          y2={height / 2}
          className="stroke-chart-baseline"
          strokeDasharray="3 3"
        />
        <path d={line} fill="none" className="stroke-chart-line" strokeWidth={1.25} />
        <line x1={310} x2={310} y1={0} y2={height} className="stroke-chart-cursor" strokeWidth={1.5} />
        <circle
          cx={210}
          cy={80}
          r={4.5}
          style={{ fill: "var(--color-q-mistake)" }}
          className="stroke-chart-ring"
          strokeWidth={2}
        />
        <circle
          cx={400}
          cy={92}
          r={4.5}
          style={{ fill: "var(--color-q-blunder)" }}
          className="stroke-chart-ring"
          strokeWidth={2}
        />
        <circle cx={310} cy={34} r={5} className="fill-chart-cursor stroke-chart-ring" strokeWidth={2} />
      </svg>
      {/* Says plainly that the shape is invented, so no one reads it as a game's evaluation. */}
      <figcaption className="mt-2 text-caption text-muted">{t("design.chart.illustration")}</figcaption>
    </figure>
  );
}

export default function DesignSystemPage() {
  const { t } = useI18n();
  const { theme, appearance, setAppearance } = useAppearance();
  const tokens = useMemo(() => readTokens(theme, TOKEN_NAMES), [theme]);
  const v = (name: string) => tokens.values[name];
  const [view, setView] = useState<"position" | "best" | "played">("position");
  const [tab, setTab] = useState<"overview" | "openings" | "phases">("overview");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [checked, setChecked] = useState(true);

  return (
    // The public shell draws the bar, with the Appearance switch, and the footer.
    <>
      <Container className="py-10 lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-12">
        <nav aria-label={t("design.contents")} className="hidden lg:block">
          <div className="sticky top-8">
            <p className="mb-2 text-label text-muted">{t("design.contents")}</p>
            <ul className="space-y-0.5">
              {SECTIONS.map(([id, key]) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="block rounded-sm px-2 py-1 text-label text-secondary hover:bg-raised hover:text-primary"
                  >
                    {t(key)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="min-w-0">
          <Stack gap={12}>
            <PageHeader title={t("design.title")} description={t("design.lead")} />

            <Section id="colour" title={t("design.colour.title")} lead={t("design.colour.lead")}>
              <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">
                {COLOUR_GROUPS.map((group) => (
                  <div key={group.heading}>
                    <Subhead>{t(group.heading)}</Subhead>
                    <ul className="space-y-3">
                      {group.roles.map((role) => (
                        <Swatch key={role} role={role} value={v(`--color-${role}`)} />
                      ))}
                    </ul>
                  </div>
                ))}
                <div>
                  <Subhead>{t("design.colour.quality")}</Subhead>
                  <ul className="space-y-2.5">
                    {QUALITY.map((q) => (
                      <li key={q} className="flex items-center justify-between gap-3">
                        <ClassificationBadge value={q} />
                        <TokenValue value={v(`--color-q-${q}`)} />
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Section>

            <Section id="type" title={t("design.type.title")} lead={t("design.type.lead")}>
              <ul className="divide-y divide-hairline">
                {TYPE_ROLES.map(({ role, className }) => (
                  <li key={role} className="grid gap-2 py-4 first:pt-0 md:grid-cols-[10rem_minmax(0,1fr)] md:gap-6">
                    <div>
                      <code className="font-mono text-mono-sm text-primary">{role}</code>
                      <TokenValue
                        value={v(`--text-${role}`) && `${v(`--text-${role}`)} / ${v(`--text-${role}--line-height`)}`}
                      />
                    </div>
                    <p className={`${className} min-w-0 text-primary [overflow-wrap:anywhere]`}>
                      {t("design.type.sample")}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-6 max-w-reading">
                <code className="font-mono text-mono-sm text-primary">{PROSE_ROLE}</code>
                <p className="mt-2 font-prose text-prose text-primary">{t("design.type.prose")}</p>
              </div>
            </Section>

            <Section id="space" title={t("design.space.title")} lead={t("design.space.lead")}>
              <div className="grid gap-8 md:grid-cols-3">
                <div>
                  <Subhead>{t("design.space.scale")}</Subhead>
                  <ul className="space-y-2">
                    {SPACING.map((n) => (
                      <li key={n} className="flex items-center gap-3">
                        <span className="w-14 font-mono text-mono-sm text-muted">
                          {t("design.px", { value: n * 4 })}
                        </span>
                        <span aria-hidden className="h-3 rounded-[1px] bg-secondary" style={{ width: n * 4 }} />
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <Subhead>{t("design.space.radius")}</Subhead>
                  <Cluster gap={4}>
                    {RADII.map(({ name, className }) => (
                      <span key={name} className="text-center">
                        <span aria-hidden className={`block size-14 border border-control bg-surface ${className}`} />
                        <code className="mt-1 block font-mono text-mono-sm text-muted">{name}</code>
                      </span>
                    ))}
                  </Cluster>
                </div>
                <div>
                  <Subhead>{t("design.space.depth")}</Subhead>
                  <div className="rounded-md border border-hairline bg-raised p-4 shadow-popover">
                    <code className="font-mono text-mono-sm text-secondary">{SHADOW_TOKEN}</code>
                  </div>
                </div>
              </div>
            </Section>

            <Section id="buttons" title={t("design.buttons.title")} lead={t("design.buttons.lead")}>
              <Stack gap={4}>
                <Cluster gap={3}>
                  <Button variant="primary">{t("design.buttons.primary")}</Button>
                  <Button variant="secondary">{t("design.buttons.secondary")}</Button>
                  <Button variant="quiet">{t("design.buttons.quiet")}</Button>
                  <Button variant="danger" icon={<Trash2 size={16} aria-hidden />}>
                    {t("design.buttons.danger")}
                  </Button>
                </Cluster>
                <Cluster gap={3}>
                  <Button size="sm">{t("design.buttons.secondary")}</Button>
                  <Button size="md">{t("design.buttons.secondary")}</Button>
                  <Button size="lg">{t("design.buttons.secondary")}</Button>
                </Cluster>
                <Cluster gap={3}>
                  <Button variant="primary" loading>
                    {t("design.buttons.loading")}
                  </Button>
                  <Button disabled>{t("design.buttons.disabled")}</Button>
                  <IconButton label={t("design.buttons.flip")} icon={<FlipVertical2 size={18} aria-hidden />} />
                  <IconButton
                    variant="secondary"
                    label={t("design.buttons.flip")}
                    icon={<FlipVertical2 size={18} aria-hidden />}
                  />
                </Cluster>
              </Stack>
            </Section>

            <Section id="fields" title={t("design.fields.title")} lead={t("design.fields.lead")}>
              <div className="grid max-w-3xl gap-6 md:grid-cols-2">
                <Field label={t("design.fields.name")} hint={t("design.fields.nameHint")}>
                  {(control) => <TextInput {...control} defaultValue="Paul Morphy" />}
                </Field>
                <Field label={t("design.fields.email")} error={t("design.fields.emailError")}>
                  {(control) => <TextInput {...control} type="email" defaultValue="morphy@" />}
                </Field>
                <Field label={t("design.fields.level")}>
                  {(control) => (
                    <Select {...control} defaultValue="intermediate">
                      <option value="beginner">{t("level.beginner")}</option>
                      <option value="intermediate">{t("level.intermediate")}</option>
                      <option value="advanced">{t("level.advanced")}</option>
                    </Select>
                  )}
                </Field>
                <Field label={t("design.buttons.disabled")}>
                  {(control) => <TextInput {...control} disabled defaultValue={DEMO_MOVE} />}
                </Field>
                <Field label={t("design.fields.notes")} className="md:col-span-2">
                  {(control) => <TextArea {...control} rows={3} />}
                </Field>
                <Checkbox
                  label={t("design.fields.check")}
                  description={t("design.fields.checkHint")}
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                />
              </div>
            </Section>

            <Section id="choice" title={t("design.choice.title")} lead={t("design.choice.lead")}>
              <Stack gap={8}>
                <Segmented
                  className="self-start"
                  label={t("design.choice.view")}
                  value={view}
                  onChange={setView}
                  options={[
                    { value: "position", label: t("design.choice.position") },
                    { value: "best", label: t("design.choice.best") },
                    { value: "played", label: t("design.choice.played") },
                  ]}
                />
                <Tabs
                  label={t("design.choice.tabs")}
                  value={tab}
                  onChange={setTab}
                  items={[
                    { value: "overview", label: t("design.choice.overview") },
                    { value: "openings", label: t("design.choice.openings"), count: 12 },
                    { value: "phases", label: t("design.choice.phases") },
                  ]}
                >
                  <p className="text-secondary">{t("design.choice.panel")}</p>
                </Tabs>
              </Stack>
            </Section>

            <Section id="overlays" title={t("design.overlays.title")} lead={t("design.overlays.lead")}>
              <Cluster gap={3}>
                <Menu
                  label={t("design.overlays.menu")}
                  align="start"
                  items={[
                    {
                      id: "rename",
                      label: t("design.overlays.rename"),
                      icon: <Pencil aria-hidden />,
                      onSelect: () => undefined,
                    },
                    {
                      id: "download",
                      label: t("design.overlays.download"),
                      icon: <Download aria-hidden />,
                      onSelect: () => undefined,
                    },
                    {
                      id: "delete",
                      label: t("design.overlays.delete"),
                      icon: <Trash2 aria-hidden />,
                      danger: true,
                      onSelect: () => setDialogOpen(true),
                    },
                  ]}
                />
                <Menu
                  label={t("design.overlays.menu")}
                  iconOnly
                  variant="quiet"
                  icon={<MoreHorizontal size={18} aria-hidden />}
                  items={[
                    {
                      id: "download",
                      label: t("design.overlays.download"),
                      icon: <Download aria-hidden />,
                      onSelect: () => undefined,
                    },
                  ]}
                />
                <IconButton label={t("design.buttons.flip")} icon={<FlipVertical2 size={18} aria-hidden />} />
                <Button onClick={() => setDialogOpen(true)}>{t("design.overlays.open")}</Button>
              </Cluster>
              <Dialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                title={t("design.overlays.dialogTitle")}
                description={t("design.overlays.dialogBody")}
                size="sm"
                footer={
                  <>
                    <Button variant="quiet" onClick={() => setDialogOpen(false)}>
                      {t("common.cancel")}
                    </Button>
                    <Button variant="danger" onClick={() => setDialogOpen(false)}>
                      {t("common.delete")}
                    </Button>
                  </>
                }
              />
            </Section>

            <Section id="panels" title={t("design.panels.title")} lead={t("design.panels.lead")}>
              <Panel
                level={3}
                title={t("design.panels.example")}
                className="max-w-xl"
                actions={<IconButton size="sm" label={t("nav.settings")} icon={<Settings2 size={16} aria-hidden />} />}
              >
                <p className="text-secondary">{t("design.panels.body")}</p>
              </Panel>
            </Section>

            <Section id="badges" title={t("design.badges.title")} lead={t("design.badges.lead")}>
              <Stack gap={6}>
                <Cluster>
                  <Badge>{t("design.badges.neutral")}</Badge>
                  <Badge tone="accent">{t("design.badges.accent")}</Badge>
                  <Badge tone="warning">{t("design.badges.warning")}</Badge>
                  <Badge tone="critical">{t("design.badges.critical")}</Badge>
                </Cluster>
                <Cluster gap={4}>
                  {QUALITY.map((q) => (
                    <ClassificationBadge key={q} value={q} />
                  ))}
                </Cluster>
              </Stack>
            </Section>

            <Section id="feedback" title={t("design.feedback.title")} lead={t("design.feedback.lead")}>
              <div className="grid items-start gap-8 lg:grid-cols-2">
                <Stack gap={3}>
                  <Notice>{t("design.feedback.info")}</Notice>
                  <Notice tone="success">{t("design.feedback.success")}</Notice>
                  <Notice tone="warning">{t("design.feedback.warning")}</Notice>
                  <Notice tone="critical">{t("design.feedback.critical")}</Notice>
                </Stack>
                <Stack gap={6}>
                  <div>
                    <Subhead>{t("design.feedback.progress")}</Subhead>
                    <ProgressBar value={0.62} label={t("design.feedback.progress")} />
                  </div>
                  <Stack gap={2}>
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                  </Stack>
                  <Cluster gap={3}>
                    <Spinner />
                    <InlineError>{t("design.feedback.inline")}</InlineError>
                  </Cluster>
                </Stack>
                <EmptyState
                  level={3}
                  icon={<Inbox size={22} aria-hidden />}
                  title={t("design.feedback.emptyTitle")}
                  action={
                    <Button variant="primary" icon={<Upload size={16} aria-hidden />}>
                      {t("nav.import")}
                    </Button>
                  }
                >
                  {t("design.feedback.emptyBody")}
                </EmptyState>
                <ErrorState error={null} level={3} live={false} onRetry={() => undefined} />
              </div>
            </Section>

            <Section id="board" title={t("design.board.title")} lead={t("design.board.lead")}>
              <ul className="grid max-w-2xl grid-cols-3 gap-4">
                {THEMES.map((key) => (
                  <li key={key}>
                    <BoardThemePreview theme={key} className="h-auto w-full" />
                    <p className="mt-2 text-label text-primary">{t(`boardTheme.${key}`)}</p>
                  </li>
                ))}
              </ul>
            </Section>

            <Section id="chart" title={t("design.chart.title")} lead={t("design.chart.lead")}>
              <div className="max-w-2xl">
                <ChartIllustration />
              </div>
            </Section>

            <Section id="motion" title={t("design.motion.title")} lead={t("design.motion.lead")}>
              <ul className="max-w-2xl divide-y divide-hairline">
                {DURATIONS.map(({ name, use }) => (
                  <li key={name} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3 first:pt-0">
                    <span>
                      <code className="font-mono text-mono-sm text-primary">{name}</code>
                      <TokenValue value={v(`--duration-${name}`)} />
                    </span>
                    <span className="text-body-ui text-secondary">{t(use)}</span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section id="mark" title={t("design.mark.title")} lead={t("design.mark.lead")}>
              <Stack gap={6}>
                <div className="flex flex-wrap items-end gap-6">
                  {MARK_SIZES.map((size) => (
                    <span key={size} className="flex flex-col items-center gap-2">
                      <LogoMark size={size} />
                      <span className="font-mono text-mono-sm text-muted">{t("design.px", { value: size })}</span>
                    </span>
                  ))}
                </div>
                <Logo />
              </Stack>
            </Section>

            <Section id="layout" title={t("design.layout.title")} lead={t("design.layout.lead")}>
              <div className="grid gap-8 md:grid-cols-3">
                <div>
                  <Subhead>{t("design.layout.breakpoints")}</Subhead>
                  <ul className="space-y-1.5">
                    {Object.entries(BREAKPOINT_PX).map(([name, px]) => (
                      <li key={name} className="flex justify-between gap-4 font-mono text-mono-sm">
                        <code className="text-primary">{name}</code>
                        <span className="text-muted">{t("design.px", { value: px })}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <Subhead>{t("design.layout.widths")}</Subhead>
                  <ul className="space-y-1.5">
                    {CONTAINERS.map((name) => (
                      <li key={name} className="flex justify-between gap-4 font-mono text-mono-sm">
                        <code className="text-primary">{name}</code>
                        <span className="text-muted">{v(`--container-${name}`) || t("common.none")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Stack gap={4}>
                  <p className="flex items-center gap-2 text-body-ui text-secondary">
                    <Kbd>→</Kbd>
                    {t("design.layout.shortcut")}
                  </p>
                  <Reticle inset={4}>
                    <span className="rounded-sm bg-raised px-2 py-1 font-mono text-mono text-primary">{DEMO_MOVE}</span>
                  </Reticle>
                </Stack>
              </div>
            </Section>

            <Section id="navigation" title={t("design.nav.title")} lead={t("design.nav.lead")}>
              <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
                <Stack gap={6}>
                  <div>
                    <Subhead>{t("design.nav.breadcrumbs")}</Subhead>
                    <Breadcrumbs
                      items={[{ label: t("nav.games"), to: "/design#navigation" }, { label: t("design.nav.demoGame") }]}
                    />
                  </div>
                  <div>
                    <Subhead>{t("design.nav.switches")}</Subhead>
                    <Cluster gap={3}>
                      <LanguageSwitch />
                      <AppearanceSwitch />
                    </Cluster>
                  </div>
                  <div>
                    <Subhead>{t("design.nav.account")}</Subhead>
                    <Menu
                      label={t("nav.account")}
                      iconOnly
                      align="start"
                      variant="quiet"
                      icon={<CircleUser size={20} aria-hidden />}
                      header={
                        <>
                          <p className="text-label font-semibold text-primary">{t("design.nav.demoName")}</p>
                          <p className="text-caption text-muted">{t("design.nav.demoEmail")}</p>
                        </>
                      }
                      items={[
                        { id: "settings", label: t("nav.settings"), icon: <Settings2 />, onSelect: () => undefined },
                        ...(["graphite", "paper", "system"] as const).map((value) => ({
                          id: value,
                          group: t("appearance.label"),
                          label: t(`appearance.${value}`),
                          checked: appearance === value,
                          onSelect: () => setAppearance(value),
                        })),
                        { id: "sign-out", label: t("nav.signOut"), icon: <LogOut />, onSelect: () => undefined },
                      ]}
                    />
                  </div>
                </Stack>
                <div>
                  <Subhead>{t("design.nav.notices")}</Subhead>
                  <p className="mb-3 max-w-reading text-body-ui text-secondary">{t("design.nav.noticesLead")}</p>
                  <Cluster gap={3}>
                    <Button onClick={() => notify("success", t("design.nav.noticeText"))}>
                      {t("design.nav.showNotice")}
                    </Button>
                    <Button variant="quiet" onClick={() => notify("error", t("language.saveFailed"))}>
                      {t("design.nav.showError")}
                    </Button>
                  </Cluster>
                </div>
              </div>
            </Section>
          </Stack>
        </div>
      </Container>
    </>
  );
}
