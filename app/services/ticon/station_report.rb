# frozen_string_literal: true

module Ticon
  class StationReport
    def initialize(station, hours: 48, future_hours: 0, units: 'english', reader: nil)
      @station = station
      @hours = Integer(hours, exception: false)
      @future = Integer(future_hours, exception: false)
      unless Noaa::StationReport::HOURS.include?(@hours) &&
             Noaa::StationReport::FUTURE_HOURS.include?(@future)
        raise Noaa::NoData, 'Choose a supported TICON-4 prediction period.'
      end

      @units = units
      @reader = reader || Prediction.new(station, units:)
    end

    def call
      now = Time.current.utc
      finish = Time.at((now.to_i / 900) * 900).utc
      points = @reader.read(finish - @hours.hours, finish + @future.hours)
      metadata.merge(
        hours: @hours, future_hours: @future, fetched_at: now.iso8601,
        predictions: points.select { |p| p[:timestamp] <= finish.to_i * 1000 },
        future_predictions: future(points, finish), events: events(points, finish),
        observations: [], differences: [], latest: nil, stale: false,
        predicted_now: points.find { |p| p[:timestamp] == finish.to_i * 1000 },
        prediction_only: true, station_timezone: nil, interval_minutes: 15,
        weather: {}, weather_series: {}, sensors: [], warnings: [], failed_products: []
      )
    end

    private

    def metadata
      { station: Catalog.new.public_station(@station), provider: 'ticon', units: @units,
        datum: Catalog::DATUM, source_name: 'TICON-4 / DGFI-TUM', source_url: Catalog::SOURCE_URL,
        licence_url: Catalog::LICENCE_URL, attribution: Catalog.new.metadata.fetch('attribution') }
    end

    def future(points, finish)
      return [] if @future.zero?

      points.select { |p| p[:timestamp] >= finish.to_i * 1000 }
    end

    def events(points, finish)
      return [] if @future.zero?

      points.each_cons(3).filter_map do |a, b, c|
        type = if b[:value] > a[:value] && b[:value] > c[:value]
                 'H'
               elsif b[:value] < a[:value] && b[:value] < c[:value]
                 'L'
               end
        next unless type && b[:timestamp] >= finish.to_i * 1000

        b.merge(type:, flags: 'Calculated extremum from fifteen-minute TICON-4 samples')
      end
    end
  end
end
