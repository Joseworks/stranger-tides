# frozen_string_literal: true

module Chs
  class ProductReport
    def initialize(station, product:, units: 'english', hours: 48, client: Client.new)
      @station = station
      @product = product
      @units = units
      @hours = Integer(hours, exception: false)
      unless StationReport::HOURS.include?(@hours)
        raise Noaa::NoData, 'Choose a supported Canadian history and planning period.'
      end

      @reader = Series.new(station, units:, client:)
      @definition = @reader.definition(product)
    end

    def call
      now = Time.at((Time.current.to_i / 900) * 900).utc
      forecast = @product.start_with?('wlf', 'wlp', 'wcp', 'dvcf')
      first, last = forecast ? [now, now + @hours.hours] : [now - @hours.hours, now]
      points = @reader.read(@product, first, last)
      { station_id: @station['station_id'], product: @product, units: @reader.unit(@product),
        title: @definition[I18n.locale == :fr ? 'nameFr' : 'nameEn'], points:, forecast:,
        interval_minutes: 15,
        datum: @product.start_with?('wlo', 'wlp', 'wlf') ? @station['datum'] : nil,
        source_name: 'Canadian Hydrographic Service', fetched_at: Time.current.utc.iso8601 }
    end
  end
end
