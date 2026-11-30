import { html } from '../../scripts/lib/html.mjs';
import { pageHead, crumbsLd } from '../layout.mjs';

// The live release grid. Everything except this shell is computed in the browser by assets/release-activity.js
// from the public nuget.org registration API; the script's header says what it fetches.
export default function releaseActivity(ctx) {
  const crumbs = [{ label: 'Home', href: '/' }, { label: 'Release activity', href: '/release-activity/' }];
  const main = html`
${pageHead({ crumbs, h1: 'Release activity' })}
<section class="sec ra" aria-label="Release activity"><div class="wrap">
  <div class="ra-controls">
    <label for="ra-zone">Time zone</label>
    <select id="ra-zone"><option value="Europe/London" selected>UK local time</option><option value="UTC">UTC</option></select>
    <button class="btn btn-ghost btn-sm" type="button" id="ra-csv" disabled>Download CSV</button>
  </div>
  <p class="ra-status" id="ra-status" role="status" aria-live="polite">Loading from nuget.org...</p>
  <div class="callout warn ra-error" id="ra-error" role="alert" hidden>
    <p id="ra-error-text"></p>
    <button class="btn btn-ghost btn-sm" type="button" id="ra-retry">Retry</button>
  </div>
  <div id="ra-body" hidden>
    <section class="ra-block" aria-labelledby="ra-grid-h">
      <h2 class="ra-h" id="ra-grid-h">Releases by weekday and hour</h2>
      <ul class="ra-legend" id="ra-legend"></ul>
      <div class="ra-scroll"><table class="ra-grid" id="ra-grid"></table></div>
    </section>
    <section class="ra-block" aria-labelledby="ra-weeks-h">
      <h2 class="ra-h" id="ra-weeks-h">Releases per week (weeks starting Monday)</h2>
      <div class="ra-chart">
        <div class="ra-yaxis" aria-hidden="true"><span id="ra-ymax"></span><span>0</span></div>
        <div class="ra-weeks" id="ra-weeks"></div>
      </div>
    </section>
    <section class="ra-block" aria-labelledby="ra-table-h">
      <div class="ra-table-head">
        <h2 class="ra-h" id="ra-table-h">Every release</h2>
        <div class="ra-search">
          <label for="ra-filter">Search</label>
          <input id="ra-filter" type="search" autocomplete="off" placeholder="Package or version">
          <span class="ra-count" id="ra-count" aria-live="polite"></span>
        </div>
      </div>
      <div class="tbl-wrap ra-table-wrap"><table class="tbl ra-table">
        <caption class="sr-only">Every release, newest first</caption>
        <thead><tr><th scope="col">Published (UTC)</th><th scope="col" id="ra-zone-col">Published (UK local time)</th><th scope="col">Package</th><th scope="col">Version</th></tr></thead>
        <tbody id="ra-rows"></tbody>
      </table></div>
    </section>
  </div>
  <div class="ra-foot">
    <p class="ra-fetched" id="ra-fetched"></p>
    <p>Source: nuget.org registration API, the published field of each version.</p>
  </div>
</div></section>`;
  return {
    url: '/release-activity/', type: 'release-activity', section: null,
    title: 'Release activity', description: 'Every public release of every Evaluated Applications package, by day and hour.',
    crumbs, jsonld: [crumbsLd(ctx, crumbs)], main,
    scripts: ['/assets/release-activity.js'],
  };
}
