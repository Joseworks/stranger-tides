# frozen_string_literal: true

module Ronim
  class Series
    SOURCES = { 1 => 'Raw high-frequency', 2 => 'Raw ten-minute', 3 => 'Validated ten-minute',
                4 => 'Validated hourly', 5 => 'Raw hourly' }.freeze
    PRIORITY = { 1 => 1, 2 => 2, 3 => 3, 5 => 1, 4 => 2 }.freeze

    def initialize(station, units:, client: Client.new)
      @station = station
      @units = units
      @client = client
      raise Noaa::NoData, 'Choose supported SHOM units.' unless %w[english metric].include?(units)
    end

    def read(first, last, resolution: 'ten_minute')
      hourly = resolution == 'hourly'
      sources = hourly ? [4, 5] : [1, 2, 3]
      rows = fetch_rows(first, last, sources, hourly ? 60 : 10)
      groups = rows.filter_map { |row| point(row, first, last, sources) }
                   .group_by { |row| row[:timestamp] }.values
      preferred = groups.map do |group|
        # A missing validated value must not be silently replaced by a raw measurement.
        group.max_by { |row| PRIORITY.fetch(row[:source]) }.except(:source)
      end
      preferred.sort_by { |row| row[:timestamp] }
    end

    private

    def fetch_rows(first, last, sources, interval)
      params = { sources: sources.join(','), dtStart: first.iso8601, dtEnd: last.iso8601,
                 interval: }
      payload = @client.get("/observation/json/#{@station.fetch('source_id')}", params)
      rows = payload.is_a?(Hash) && payload['data']
      unless rows.is_a?(Array) && rows.length < 15_000
        raise Noaa::Unavailable, 'The SHOM observations response is invalid or too large.'
      end

      rows
    end

    def valid_row?(row, sources)
      row.is_a?(Hash) && row['idstation'].to_s == @station['source_id'] &&
        sources.include?(row['idsource']) && row['timestamp'].is_a?(String) &&
        %r{\A\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}\z}.match?(row['timestamp'])
    end

    def point(row, first, last, sources)
      return unless valid_row?(row, sources)

      time = Time.strptime("#{row['timestamp']} +0000", '%Y/%m/%d %H:%M:%S %z').utc
      return unless time.strftime('%Y/%m/%d %H:%M:%S') == row['timestamp']
      return unless time.between?(first, last)

      source = row['idsource']
      { time: time.iso8601, timestamp: time.to_i * 1000, value: measurement(row),
        quality: [3, 4].include?(source) ? 'validated' : 'p',
        flags: "SHOM source #{source}: #{SOURCES.fetch(source)}", source: }
    rescue ArgumentError
      nil
    end

    def measurement(row)
      value = row['value'].is_a?(Numeric) ? row['value'].to_f : nil
      value = nil unless value&.finite?
      value /= 0.3048 if value && @units == 'english'
      value
    end
  end
end
