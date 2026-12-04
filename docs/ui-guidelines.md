# Stranger Tides interface guidelines

The map and station graphs take priority. Use the existing interface components and
retain all source identities, data capabilities, licence notices and accessibility.

1. **Shared chrome.** The header, search toolbar and footer use the same
   `--chrome-background` colour token. Text, links, hover states and keyboard focus
   must remain clearly visible against that background.
2. **A compact footer.** On desktop, show the permanent free/noncommercial and
   non-navigation notice beside concise links for the currently available data
   sources. Do not stack attribution paragraphs in the default footer. Keep the
   phone footer to its existing single 44px information control, plus safe-area padding.
3. **Complete attribution on demand.** Full NOAA, Environment Agency, CHS and
   TICON-4 credits and licence links belong in the existing About panel, grouped
   by source. Preserve the exact formal Canadian notice, its first-use display,
   its direct desktop-footer reopening control and the notices carried by exports.
4. **Simple, stable interactions.** Cheap searches and filters update directly.
   Keep the current station and scroll position while searching or adjusting graphs.
   Individual pins and radial overlap selection must work without forced zooming.
   Do not draw thousands of indistinguishable pins at the same screen location.
   Use native +/− zoom controls without the camera widget or Street View Pegman;
   retain location centering, fullscreen and map-type controls. Size native controls
   consistently at 44px and use the native map-type dropdown so its labels do not
   collide with centering on 320px screens. Group fullscreen with the top controls, leaving the
   location/zoom stack clear. On maps at most 250px tall, the closed source legend
   becomes its existing 44px information button; opening it reveals all labels
   and the source guide. It must not cover the native map-type menu. Expanded phone maps retain at least 180px height;
   location feedback must not resize that stack. Success feedback is brief, with
   the full status retained in the station list; errors remain visible for retry.
   Success expiry starts when location completes, even before Maps loads; focus
   pauses dismissal and blur resumes it. New messages cancel old dismissal state.
5. **Verify the rendered result.** Check desktop, narrow phones, expanded station
   panels and long translations. Check keyboard/touch targets, contrast, source
   links, notice/focus behaviour and horizontal overflow. Inspect actual browser
   screenshots before release; browser emulation does not certify physical devices
   or complete WCAG conformance.

Manual hosted control acceptance (real SDK, fake geolocation; no physical-device certification):

```sh
LIVE_REQUIRE_MAP_CONTROLS=1 LIVE_CONTROLS_TARGET=staging PLAYWRIGHT_CHANNEL=chrome npm run test:live -- --grep 'native map controls' --project=desktop
```

This checks actual zoom changes, keyboard/touch activation, fullscreen, centering,
chart/scroll preservation and control bounds/overlap at1280×800,390×844,320×568 and844×390,
including expanded station panels. Public live checks remain outside fixture CI.
