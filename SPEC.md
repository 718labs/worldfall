# Worldfall — spec
Original territory-conquest game (own name, art, colors; geographic territory names; no third-party board copy or trade dress).
Client-only, mobile-first installable PWA, pass-and-play 2–6, no AI in v1.
Maps: quick original 24 territories / 4 regions (default); world 42 territories / 6 continents
mirroring the classic structure — North America 9 (+5), South America 4 (+2), Europe 7 (+5),
Africa 6 (+3), Asia 12 (+7), Australia 4 (+2) — with the classic adjacency graph and choke points
(single Siam→Indonesia entry to Australia, Alaska–Kamchatka wrap, Brazil–North Africa,
Ukraine hinge, Iceland/Britain/Scandinavia links, Middle East connections, Indonesia chain).
Real coastlines from public-domain Natural Earth 50m boundaries, countries/provinces merged into the 42 territories (Robinson projection, simplified, baked in; no runtime fetch); territories tappable at phone width; map gestures (wf00007): pinch zoom anchored at pinch midpoint, one-finger drag pan with inertia, double-tap step-zoom then home, mouse-wheel zoom at cursor, tap fires only under 9px movement (280ms double-tap window), zoom range whole-world to 220-wide Europe-close, pan clamped with small margin, labels/badges rescale with zoom. Mobile rendering (wf00007): dismissible rotate hint in portrait on world map, auto-zoom eases to selected territory+neighbors when zoomed far out (never fights manual framing), forgiving taps resolve to nearest actionable territory within ~48px. Pure helpers src/view.js, tests/view.test.mjs.
Setup: classic by default on the world map — players claim one unclaimed territory at a time in
turn order (1 army each), then place remaining starting armies one at a time in turn order
(initial armies 40/35/30/25/20 for 2–6 players). Random deal + auto-place kept as an option
(default on quick map). Auto-place-my-armies button available during placement.
2 players: neutral third army claims the third share in rotation (auto-claim after both humans),
places its starting armies automatically once per placement round, defends with dice, never
attacks/reinforces/trades; domination requires taking neutral territories too.
Turn: trade sets (forced at 5+ cards; escalating 4,6,8,10,12,15,+5; +2 on traded own territory),
deploy max(3, territories/3)+continent bonuses, attack (attacker ≤3 dice, defender ≤2, ties defender,
blitz, move-in choice, elimination card capture, forced trade at 6+), fortify once via connected own path.
Win: domination, or quick target held at turn start (configurable).
Full-sentence tap actions, map zoom/pan, silent autosave/resume, local stats, sounds, themes,
how-to-play + install section. Same map in every phase (wf00007): continent/region fill never changes during claim, army placement, deploy, attack, or fortify; owner is shown by army-badge color (legend notes it), valid territories get dashed outlines, last placement gets a pulsing ring + delta, and an on-map status bar shows whose placement/deploy/fortify it is, how many armies are left, and where the last army went. Asset version ?v=20261231-wf00007; bump on change and update sw.js cache.
