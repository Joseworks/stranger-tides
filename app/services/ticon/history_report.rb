# frozen_string_literal: true

module Ticon
  class HistoryReport
    def initialize(station, units: 'english', resolution: 'auto', reader: nil, **options)
      @first = parse(options[:begin_date])
      @last = parse(options[:end_date])
      days = (@last - @first).to_i + 1
      @resolution = if resolution == 'auto'
                      days <= 31 ? 'fifteen_minute' : 'hourly'
                    else
                      resolution
                    end
      unless @first >= Date.new(1900) && @last <= Time.current.utc.to_date &&
             days.between?(1, 365) && %w[fifteen_minute hourly].include?(@resolution) &&
             (@resolution != 'fifteen_minute' || days <= 31)
        raise Noaa::NoData,
              'Use TICON-4 fifteen-minute predictions for 31 days or hourly for 365 days.'
      end

      @station = station
      @units = units
      @reader = reader || Prediction.new(station, units:)
    end

    def call
      interval = @resolution == 'hourly' ? 3600 : 900
      first = @first.beginning_of_day.utc
      last = [@last.end_of_day.utc, Time.current.utc].min
      last = Time.at((last.to_i / interval) * interval).utc
      { station: Catalog.new.public_station(@station), units: @units, datum: Catalog::DATUM,
        observations: [], predictions: @reader.read(first, last, interval:), differences: [],
        warnings: [], prediction_only: true, fetched_at: Time.current.utc.iso8601,
        source_name: 'TICON-4 / DGFI-TUM', source_url: Catalog::SOURCE_URL,
        licence_url: Catalog::LICENCE_URL, attribution: Catalog.new.metadata.fetch('attribution'),
        window: { begin_date: @first.iso8601, end_date: @last.iso8601, resolution: @resolution,
                  product: 'predictions', interval_minutes: interval / 60,
                  calendar_months: false } }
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
