### Spec Compliance
- ✅ Spec compliant. Items 1, 2, 4 match the brief; item 3 (no source change, e2e added) is consistent with "fix only if broken".
- ⚠️ Cannot verify from diff: the morph itself (180 ms transition) was not seen in a browser; lesson e2e (scripts/e2e/lessons.mjs) result is reported, not re-run by me.

Checks I ran
- Risk 1, screenshots read: desktop-dark-mid-season, phone-light-mid-season (Journal), desktop-light-pre-game, phone-dark-pre-game (Game day). Journal desktop: the strip's NEXT card reads "02 NEXT" with no name; the rail "Next game" card holds Redmond, record, style, date/time, Go scout; the scorebug chip names Redmond. So opponent shows once plus the scorebug. Nothing broken; the NEXT card has some empty space but it is highlighted and reads fine. Phone Journal: no scorebug chip in the band, so Redmond appears only in the rail card at the foot of the page (the report's stated trade-off); strip card shows "02 NEXT". Game day (desktop light, phone dark) renders normally; this change is motion only.
- Risk 2: `git log -S"to !== 'game'"` points to bae7b18 (introduced the morph). Its message: "Never on Continue, the purple way forward, Game day's tab or Tip off". The guard was written because Tip off was assumed to be on Game day; but Tip off and the purple way forward use `data-action`, not `.main-nav .nav-item, .subnav .sub-item`, and tabMorphs requires `nav: true`. The code test `nav:false, to:'game'` is false and passes. So removal does not reintroduce a Tip-off morph; it only enables the nav-button path, as the brief asks. from===to is still excluded.
- Diff: navMotion.js change is correct (`!!from && from !== 'landing' && from !== to`); reduced/unsupported still return false first. Tests cover to/from game, reduced motion, and non-nav.

### Strengths
- Minimal, well-reasoned fix with a RED/GREEN test and an updated comment.
- seasonStrip change is data-level, tested, keeps `.strip-card.next` for scroll-into-view; i18n and styles untouched.
- Notes doc and CLAUDE.md line match the brief.

### Issues
#### Critical (Must Fix)
None.
#### Important (Should Fix)
None.
#### Minor (Nice to Have)
- src/ui/navMotion.js:~190 comment line exceeds the neighbouring wrap width (prettier passed per report, so cosmetic only).
- Phone Journal: opponent name sits at page bottom, far from the strip, with no scorebug chip in the phone band; accepted by the brief's ruling, but worth the owner knowing.
- src/ui/screens/season.js: the next card is now a nearly empty box; optional to show only "NEXT" plus the number as done. Fine.
- Report says it did not open Game day shots; I did, no problem found.

### Assessment
**Task quality:** Approved
**Reasoning:** The changes match the brief, the removed Game day exclusion guarded only the Tip-off path, which never goes through nav buttons, and the Journal and Game day screenshots show the opponent once and no breakage.
