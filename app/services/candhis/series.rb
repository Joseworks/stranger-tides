# frozen_string_literal: true

module Candhis
  class Series
    COLUMNS = {
      'H1/3 (m)' => ['wave_height', 0..70], 'Hmax (m)' => ['max_wave_height', 0..100],
      'TH1/3 (s)' => ['significant_wave_period', 0.01..100],
      'Dir. au pic (°)' => ['wave_direction', 0..360],
      'Temp. mer (°C)' => ['water_temperature', -5..45]
    }.freeze

    def initialize(units:, now:, hours:)
      @units = units
      @now = now
      @first = now - hours.hours
    end

    def read(payload)
      return {} unless payload

      header = payload.fetch('entete')
      unless header.uniq == header && header.include?('Date') && header.include?('H1/3 (m)')
        raise Noaa::Unavailable, Client::ERROR
      end

      rows = payload.fetch('results').filter_map { |row| parse(row, header) }
                    .uniq(&:first).sort_by(&:first)
      series_for(rows, header)
    end

    private

    def parse(row, header)
      return unless row.is_a?(Array) && row.size == header.size

      stamp = row[header.index('Date')]
      return unless stamp.is_a?(String) && /\A\d{4}-\d{2}-\d{2} \d{2}:\d{2}\z/.match?(stamp)

      time = Time.strptime("#{stamp} +0000", '%Y-%m-%d %H:%M %z').utc
      return unless time.strftime('%Y-%m-%d %H:%M') == stamp && time.between?(@first, @now)

      [time, row]
    rescue ArgumentError
      nil
    end

    def series_for(rows, header)
      COLUMNS.filter_map do |column, (product, range)|
        index = header.index(column)
        next unless index

        points = rows.map { |time, row| point(time, row[index], product, range) }
        [product, points] if points.any? { |sample| sample[:value] }
      end.to_h
    end

    def point(time, cell, product, range)
      value = Float(cell, exception: false) if cell.is_a?(String) || cell.is_a?(Numeric)
      value = value&.finite? && range.cover?(value) ? convert(product, value) : nil
      { time: time.iso8601, timestamp: time.to_i * 1000, value: }
    end

    def convert(product, value)
      return value if @units == 'metric'
      return (value / 0.3048).round(4) if %w[wave_height max_wave_height].include?(product)
      return ((value * 9 / 5) + 32).round(4) if product == 'water_temperature'

      value
    end
  end
end
