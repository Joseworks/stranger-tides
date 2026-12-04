# frozen_string_literal: true

module Ronim
  class HistoryReport
    def initialize(station, units: 'english', client: Client.new, **options)
      @station = station
      @units = units
      @first, @last = options.values_at(:begin_date, :end_date).map { |value| parse(value) }
      @resolution = options.fetch(:resolution, 'auto')
      @resolution = 'ten_minute' if @resolution == 'auto'
      unless @first.between?(Date.new(1800), @last) &&
             @last <= Time.current.utc.to_date && (@last - @first) < 31 &&
             %w[ten_minute hourly].include?(@resolution)
        raise Noaa::NoData,
              'SHOM history supports up to 31 days at ten-minute or hourly resolution.'
      end

      @series = Series.new(station, units:, client:)
    end

    def call
      observations = @series.read(@first.beginning_of_day.utc,
                                  [@last.end_of_day.utc, Time.current.utc].min,
                                  resolution: @resolution)
      { station: @station, units: @units, datum: @station.fetch('datum'), observations:,
        predictions: [], differences: [], warnings: [], fetched_at: Time.current.utc.iso8601,
        source_name: 'Shom RONIM / REFMAR', source_url: @station.fetch('source_url'),
        licence_url: Catalog::LICENCE_URL, attribution: Catalog::ATTRIBUTION,
        window: { begin_date: @first.iso8601, end_date: @last.iso8601,
                  resolution: @resolution, product: 'water_level',
                  interval_minutes: @resolution == 'hourly' ? 60 : 10, calendar_months: false } }
    end

    private

    def parse(value)
      raise ArgumentError unless value.is_a?(String) && /\A\d{4}-\d{2}-\d{2}\z/.match?(value)

      Date.iso8601(value)
    rescue ArgumentError
      raise Noaa::NoData, 'Enter valid start and end dates (YYYY-MM-DD).'
    end
  end
end
