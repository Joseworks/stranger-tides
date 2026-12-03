[![Maintainability](https://api.codeclimate.com/v1/badges/29184c02a0f52a69800c/maintainability)](https://codeclimate.com/github/Joseworks/stranger-tides/maintainability)
[![Test Coverage](https://api.codeclimate.com/v1/badges/29184c02a0f52a69800c/test_coverage)](https://codeclimate.com/github/Joseworks/stranger-tides/test_coverage)
[![Ruby Style Guide](https://img.shields.io/badge/code_style-rubocop-brightgreen.svg)](https://github.com/rubocop/rubocop)
[![Ruby Style Guide](https://img.shields.io/badge/code_style-community-brightgreen.svg)](https://rubystyle.guide)

See the live version: [stranger-tides.com](https://www.stranger-tides.com/)

> **Purpose:** Stranger Tides is and will remain a free, noncommercial demonstration by JoseWorks Technologies LLC. It is not for navigation and is not affiliated with or endorsed by NOAA, CHS, or any government institution. Upstream data licences and required credits apply separately from the software licence.

---

## Table of Contents
- [About](#about)
- [Quick Start](#quick-start)
- [System Dependencies](#system-dependencies)
- [Database](#database)
- [Usage](#usage)
- [Rake Tasks](#rake-tasks)
- [Testing](#testing)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [License](#license)

---

## About
The Canadian IWLS preview adds operating CHS stations behind `STRANGER_TIDES_CANADA_ENABLED=1`, with observations, compatible predictions, historical CSV and on-demand additional series. Products load automatically when More data is opened or its selection changes. Non-tidal stations can display published model forecasts in the planning panel; these are kept distinct from astronomical tide predictions and observed-minus-predicted tide comparisons. No API key or paid service is required. See [Canadian provider scope, request budget and attribution](docs/canada-iwls-spine-investigation.md).

Search NOAA water-level, tide-prediction, and weather locations on a map or accessible station list. Selecting a station opens the water-level graph and current reading immediately. The map-first interface retains Now, Tides, Weather/More data and History tabs, plus on-demand station/filter drawers. View observed/predicted levels, freshness and quality, next predicted high/low events, available wind/temperature, unit/time controls, and shareable station links. The catalog comes from current NOAA APIs, replacing the historical manual text list. Plan future tides, compare observed and predicted levels, explore longer history, and view available forecasts, flood outlooks and nearby buoy graphs. Purple pins highlight your selected product, defaulting to specialized sensors rather than ubiquitous one-minute data. Product filters and matching-only mode are shareable. Open station reports refresh every six minutes while visible/online, with pause and refresh controls that preserve chart interactions. The map’s “Center on your location” control uses the browser’s location permission flow and also sorts nearby stations. Individual pins remain visible; overlapping pins spread radially on tap so stations can be selected without zooming. Explore fixed historical dates at six-minute, verified hourly or monthly resolution and export all loaded water-level measurements to CSV. See [NOAA products](docs/noaa-products.md) and [catalog operations and rollout](docs/station-catalog.md).

---

## Quick Start

```sh
# Clone the repo
 git clone https://github.com/Joseworks/stranger-tides.git
 cd stranger-tides

# Install dependencies
 bundle install

# Set up the database
 rails db:create db:migrate

# (Optional) Seed or process station data
 bin/rails stations:refresh # dry run
 bin/rails stations:refresh APPLY=1 # publish validated snapshot

# Start the server
 rails server
```

---

## System Dependencies
- Ruby 4.0.9
- Rails 8.1.4.1
- PostgreSQL
- Bundler 4.0.24 (JavaScript assets use Sprockets; Node.js is not required)
- [Puma](https://github.com/puma/puma) (web server)
- [Foreman](https://github.com/ddollar/foreman) (Procfile manager)
- [gon](https://github.com/gazay/gon) (JS data sharing)
- [Rspec](https://rspec.info/) (testing)
- [CircleCI](https://circleci.com/) (CI/CD)

---

## Database
- Uses PostgreSQL
- Station metadata is stored as a `jsonb` column for efficient querying

---

## Usage
- Visit the app in your browser (default: http://localhost:3000)
- Click a station on the map to view tide data

---

## Rake Tasks
- `bin/rails stations:refresh` — Validate current NOAA catalogs and print a dry-run diff
- `bin/rails stations:refresh APPLY=1` — Publish a validated snapshot, preserving history
- Legacy manual imports/deletion are disabled outside tests; see the [catalog runbook](docs/station-catalog.md).
- `rake highcharts:update` — Update HighCharts assets

---

## Testing
- Run all tests:
  ```sh
  bundle exec rspec
  ```
- Code style:
  ```sh
  rubocop
  ```
- Security:
  ```sh
  bundle exec bundler-audit check --update
  bundle exec brakeman
  ```

---

## Deployment
Follow [the upgrade and Heroku rollout procedure](docs/upgrading.md). Both Heroku apps auto-deploy `main`; test the upgrade branch on staging before any merge. The old production deployment task is disabled.

Do not run migrations or station deletion/reseeding tasks against the live database during this dependency upgrade.

---

## Contributing
1. Fork the repo and create your branch from `main`
2. Run tests and Rubocop before submitting PRs
3. Open an issue for major changes
4. All contributions welcome!

---

## License
Copyright (c) 2015 [Jose C Fernandez](https://www.joseworks.org/) — MIT License

---

## Stargazers over time
[![Stargazers over time](https://starchart.cc/Joseworks/stranger-tides.svg?variant=adaptive)](https://starchart.cc/Joseworks/stranger-tides) 

Physical phone/tablet verification uses the [Brave Android and Safari acceptance checklist](docs/device-acceptance.md); browser emulation does not certify native permission or fullscreen behavior.

UI changes follow the [project interface guidelines](docs/ui-guidelines.md), including shared header/footer styling, compact source links and complete attribution in About.
