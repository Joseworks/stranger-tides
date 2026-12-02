# frozen_string_literal: true

module Chs
  class HistoryReport
    def initialize(station, units: 'english', resolution: 'auto', client: Client.new, **options)
      @first = parse(options[:begin_date])
      @last = parse(options[:end_date])
      unless @first <= @last && (@last - @first).to_i < 31 && @last <= Time.current.utc.to_date &&
             %w[auto fifteen_minute hourly].include?(resolution)
        raise Noaa::NoData,
              'Choose up to 31 days of Canadian history at fifteen-minute or hourly resolution.'
      end

      @station = station
      @units = units
      @resolution = resolution == 'hourly' ? 'hourly' : 'fifteen_minute'
      @reader = Series.new(station, units:, client:)
    end

    def call
      @warnings = []
      @transport_error = nil
      first = @first.beginning_of_day.utc
      last = [@last.end_of_day.utc, Time.at((Time.current.to_i / 900) * 900).utc].min
      source_resolution = @resolution == 'hourly' ? 'SIXTY_MINUTES' : 'FIFTEEN_MINUTES'
      observations = read_available('wlo', first, last, source_resolution)
      predictions = read_available('wlp', first, last, source_resolution)
      raise @transport_error if @transport_error && observations.empty? && predictions.empty?

      { station: @station, units: @units, datum: @station['datum'], observations:, predictions:,
        differences: Series.differences(observations, predictions), warnings: @warnings,
        fetched_at: Time.current.utc.iso8601,
        source_name: 'Canadian Hydrographic Service', source_url: @station['source_url'],
        window: { begin_date: @first.iso8601, end_date: @last.iso8601, resolution: @resolution,
                  product: 'water_level', interval_minutes: @resolution == 'hourly' ? 60 : 15,
                  calendar_months: false } }
    end

    private

    def read_available(code, first, last, resolution)
      return [] unless @station.fetch('series').any? { |series| series['code'] == code }

      @reader.read(code, first, last, resolution:)
    rescue Noaa::Unavailable => e
      @transport_error = e
      @warnings << { product: code == 'wlo' ? 'observations' : 'predictions', message: e.message }
      []
    end

    def parse(value)
      raise ArgumentError unless value.is_a?(String) && /\A\d{4}-\d{2}-\d{2}\z/.match?(value)

      Date.iso8601(value)
    rescue ArgumentError
      raise Noaa::NoData, 'Enter valid start and end dates (YYYY-MM-DD).'
    end
  end
end
