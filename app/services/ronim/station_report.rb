# frozen_string_literal: true

module Ronim
  class StationReport
    def initialize(station, hours: 48, units: 'english', client: Client.new, **_unused)
      @station = station
      @units = units
      @hours = Integer(hours, exception: false)
      unless [24, 48, 72, 168, 720].include?(@hours)
        raise Noaa::NoData, 'Choose a supported SHOM history period (up to 30 days).'
      end

      @series = Series.new(station, units:, client:)
    end

    def call
      now = Time.current.utc.change(sec: 0)
      observations = @series.read(now - @hours.hours, now)
      latest = observations.rfind { |point| point[:value] }
      { station: @station, units: @units, datum: @station.fetch('datum'), hours: @hours,
        observations:, latest:,
        stale: latest.nil? || Time.iso8601(latest[:time]) < now - 45.minutes,
        stale_after_minutes: 45, interval_minutes: 10, predictions: [], future_predictions: [],
        future_hours: 0, differences: [], events: [], weather: {}, weather_series: {}, sensors: [],
        warnings: [], failed_products: [], fetched_at: now.iso8601,
        station_timezone: @station['station_timezone'], source_name: 'Shom RONIM / REFMAR',
        source_url: @station.fetch('source_url'), licence_url: Catalog::LICENCE_URL,
        attribution: Catalog::ATTRIBUTION }
    end
  end
end
