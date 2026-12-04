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
   retain location centering, fullscreen and map-type controls.
5. **Verify the rendered result.** Check desktop, narrow phones, expanded station
   panels and long translations. Check keyboard/touch targets, contrast, source
   links, notice/focus behaviour and horizontal overflow. Inspect actual browser
   screenshots before release; browser emulation does not certify physical devices
   or complete WCAG conformance.
