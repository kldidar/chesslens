/** The design-system page (/design): the tokens and components every screen is built from. */
export const en = {
  "design.title": "Design system",
  "design.lead":
    "The tokens and components every ChessLens screen is built from. Colour values are read from the live theme, so switch the appearance to compare Graphite and Paper.",
  "design.contents": "On this page",
  "design.px": "{value} px",

  "design.colour.title": "Colour",
  "design.colour.lead":
    "Roles, not raw colours: each name says what the colour is for. Quality colours appear only as small marks; the symbol and the word carry the meaning.",
  "design.colour.surfaces": "Surfaces",
  "design.colour.lines": "Lines",
  "design.colour.text": "Text",
  "design.colour.accent": "Accent and focus",
  "design.colour.states": "States",
  "design.colour.quality": "Move quality",

  "design.type.title": "Type",
  "design.type.lead":
    "Geologica for the interface, Literata for reading, JetBrains Mono for moves and numbers. Sizes are in rem, so they follow the reader's browser setting.",
  "design.type.sample": "The knight on f5 decides the game",
  "design.type.prose":
    "White's 17th move gives up the queen to open the d-file. Every Black reply loses: the rook mates on d8, because the bishop on g5 covers the escape square.",

  "design.space.title": "Space, radius and depth",
  "design.space.lead":
    "Space steps by 4 px and follows meaning: tight inside a group, wider between groups. Corners stay small, and only floating layers cast a shadow.",
  "design.space.scale": "Spacing scale",
  "design.space.radius": "Corner radius",
  "design.space.depth": "Floating layer",

  "design.buttons.title": "Buttons",
  "design.buttons.lead":
    "One primary action per view. Secondary and quiet buttons carry the rest; danger is kept for actions that delete.",
  "design.buttons.primary": "Analyse game",
  "design.buttons.secondary": "Share",
  "design.buttons.quiet": "Cancel",
  "design.buttons.danger": "Delete game",
  "design.buttons.loading": "Saving",
  "design.buttons.disabled": "Unavailable",
  "design.buttons.flip": "Flip board",

  "design.fields.title": "Fields",
  "design.fields.lead":
    "A label above every control, one message below it. An error replaces the hint and is announced with the field.",
  "design.fields.name": "Display name",
  "design.fields.nameHint": "Shown on your shared games.",
  "design.fields.email": "Email",
  "design.fields.emailError": "Enter an email address, such as name@example.com.",
  "design.fields.notes": "Notes",
  "design.fields.level": "Coaching level",
  "design.fields.check": "Show engine arrows",
  "design.fields.checkHint": "Arrows for the best move and the strongest reply.",

  "design.choice.title": "Choice and navigation",
  "design.choice.lead":
    "Segmented controls switch a setting; tabs switch between views of the same thing. Both move with the arrow keys.",
  "design.choice.view": "Board view",
  "design.choice.position": "Position",
  "design.choice.best": "Best line",
  "design.choice.played": "Played line",
  "design.choice.tabs": "Insights sections",
  "design.choice.overview": "Overview",
  "design.choice.openings": "Openings",
  "design.choice.phases": "Phases",
  "design.choice.panel": "The selected tab's content sits here, below a hairline.",

  "design.overlays.title": "Menus, tooltips and dialogs",
  "design.overlays.lead":
    "Floating layers are the only ones with a shadow. Each closes with Escape and returns focus to what opened it.",
  "design.overlays.menu": "Game actions",
  "design.overlays.rename": "Rename",
  "design.overlays.download": "Download PGN",
  "design.overlays.delete": "Delete",
  "design.overlays.open": "Open dialog",
  "design.overlays.dialogTitle": "Delete this game?",
  "design.overlays.dialogBody": "Its analyses, videos and public links are deleted with it. This cannot be undone.",

  "design.panels.title": "Panels",
  "design.panels.lead":
    "A panel is a region of a screen: the surface step and a hairline. Panels are not nested; inside one, group with space.",
  "design.panels.example": "Engine lines",
  "design.panels.body": "Depth 22 · three lines. The panel's own actions sit in its header.",

  "design.badges.title": "Badges and move quality",
  "design.badges.lead":
    "Badges are outlined and short. A move's quality is a mark, a symbol and a word together, never colour alone.",
  "design.badges.neutral": "Not analysed",
  "design.badges.accent": "Analysing",
  "design.badges.warning": "Critical",
  "design.badges.critical": "Failed",

  "design.feedback.title": "Feedback and states",
  "design.feedback.lead":
    "Loading keeps the layout still, errors say what happened and what to do, and empty states lead to the next step.",
  "design.feedback.info": "Analyses run on the server; you can close this page.",
  "design.feedback.success": "Analysis finished.",
  "design.feedback.warning": "The engine is busy, so this may take longer than usual.",
  "design.feedback.critical": "The analysis stopped before the end.",
  "design.feedback.progress": "Analysis progress",
  "design.feedback.emptyTitle": "No games yet",
  "design.feedback.emptyBody": "Import a PGN to start.",
  "design.feedback.inline": "This field is required.",

  "design.board.title": "Board",
  "design.board.lead":
    "Each theme is shown with everything that will sit on it: the last move, a check, the engine's arrow and the reticle on the studied square.",

  "design.chart.title": "Charts",
  "design.chart.lead":
    "Charts use their own roles: White's share in the light fill, Black's in the dark, a baseline at even, and the cursor in the accent.",
  "design.chart.illustration": "An illustration of the chart roles, not an analysis.",

  "design.motion.title": "Motion",
  "design.motion.lead":
    "Motion confirms a change and never decorates. With reduced motion every duration is zero; the values below are the ones in effect now.",
  "design.motion.fast": "Hover, the cursor and the reticle following the selection",
  "design.motion.base": "Panels, menus and the evaluation bar",
  "design.motion.slow": "The reticle drawing in at the start of a study",

  "design.mark.title": "Mark",
  "design.mark.lead":
    "The lens reticle around one studied square. Below 40 px it uses a drawing hinted to whole pixels; the favicon set is generated from the same shapes.",

  "design.layout.title": "Layout",
  "design.layout.lead":
    "Three viewport classes, one content column of at most 1440 px, and gutters of 16, 24 and 32 px.",
  "design.layout.breakpoints": "Breakpoints",
  "design.layout.widths": "Widths",
  "design.layout.shortcut": "Next move",
  "design.nav.title": "Navigation",
  "design.nav.lead":
    "The parts of the frame around every page: where you are, the way back, the language and appearance, and the notices that confirm what you did. Below 768 px the four sections move to a tab bar at the bottom edge.",
  "design.nav.breadcrumbs": "Breadcrumbs",
  "design.nav.demoGame": "Paul Morphy vs Duke Karl / Count Isouard",
  "design.nav.switches": "Language and appearance",
  "design.nav.account": "Account menu",
  "design.nav.demoName": "A. Player",
  "design.nav.demoEmail": "player@example.com",
  "design.nav.notices": "Notices",
  "design.nav.noticesLead":
    "A notice confirms something already done, or says that a part of it failed. It never holds the only copy of an error a form needs: the form shows that in place. Errors stay nine seconds, the rest five; hovering or focusing one pauses it.",
  "design.nav.showNotice": "Show a notice",
  "design.nav.showError": "Show an error",
  "design.nav.noticeText": "Game deleted.",
} as const;
