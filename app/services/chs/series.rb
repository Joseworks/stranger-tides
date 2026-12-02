# frozen_string_literal: true

module Chs
  class Series
    def self.differences(observed, predicted)
      lookup = predicted.index_by { |point| point[:timestamp] }
      observed.map do |point|
        prediction = lookup[point[:timestamp]]
        value = point[:value] - prediction[:value] if point[:value] && prediction&.dig(:value)
        point.merge(value:)
      end
    end

    def initialize(station, units: 'english', client: Client.new)
      raise Noaa::NoData, 'Choose supported measurement units.' unless %w[english
                                                                          metric].include?(units)

      @station = station
      @units = units
      @client = client
    end

    def definition(code)
      @station.fetch('series').find { |series| series['code'] == code } ||
        raise(Noaa::NoData, 'This product is not published for this Canadian station.')
    end

    def unit(code)
      source = definition(code)['unit']
      { 'm' => @units == 'english' ? 'ft' : 'm', 'c' => @units == 'english' ? '°F' : '°C',
        'kn' => @units == 'english' ? 'knots' : 'm/s', 'hpa' => 'hPa', 'deg' => '°' }
        .fetch(source, source)
    end

    def read(code, first, last, resolution: 'FIFTEEN_MINUTES')
      definition(code)
      raise Noaa::NoData, 'Canadian data requests are limited to 31 days.' if last - first > 31.days

      params = { 'time-series-code' => code, from: first.iso8601, to: last.iso8601, resolution: }
      rows = @client.get("/stations/#{@station.fetch('source_id')}/data", params)
      unless rows.is_a?(Array) && rows.length < 3200
        raise Noaa::Unavailable, 'Canadian data could not be read completely.'
      end

      rows.filter_map { |row| normalize(row, code, first, last) }.uniq { |point| point[:timestamp] }
          .sort_by { |point| point[:timestamp] }
    end

    private

    def normalize(row, code, first, last)
      return unless row.is_a?(Hash) && row['eventDate'].is_a?(String) &&
                    /(?:Z|[+-]\d{2}:\d{2})\z/.match?(row['eventDate'])

      time = Time.iso8601(row['eventDate']).utc
      return unless time.between?(first, last)

      normalized_value(row, code).merge(time: time.iso8601, timestamp: time.to_i * 1000)
    rescue ArgumentError
      nil
    end

    def normalized_value(row, code)
      value = row['value'].is_a?(Numeric) ? row['value'].to_f : nil
      value = nil unless value&.finite?
      value = convert(value, definition(code)['unit']) if value
      qc = row['qcFlagCode'].to_s
      quality = { '1' => row['reviewed'] == true ? 'v' : 'good', '2' => 'unreviewed',
                  '3' => 'suspect' }[qc]
      flags = "CHS QC #{qc.presence || 'not supplied'}; reviewed=#{row['reviewed'] == true}"
      flags += "; suspect source value #{value} #{unit(code)} suppressed" if qc == '3' && value
      { value: qc == '3' ? nil : value, quality:, flags:,
        source_uncertainty: row['uncertainty'] }
    end

    def convert(value, source)
      return value / 0.3048 if source == 'm' && @units == 'english'
      return (value * 9 / 5) + 32 if source == 'c' && @units == 'english'
      return value * 0.5144444444 if source == 'kn' && @units == 'metric'

      value
    end
  end
end
