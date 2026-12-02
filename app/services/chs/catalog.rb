# frozen_string_literal: true

module Chs
  class Catalog
    ID = /\Achs-(\d{5})\z/
    SOURCE_ID = /\A[0-9a-f]{24}\z/
    PRODUCTS = { 'wlf' => 'chs_forecast', 'wlf-spine' => 'spine_forecast',
                 'wlf-vtg' => 'chs_forecast', 'wt1' => 'water_temperature',
                 'wt2' => 'water_temperature', 'wt3' => 'water_temperature',
                 'ap1' => 'air_pressure', 'ws1' => 'salinity', 'ws2' => 'salinity',
                 'wcs1' => 'water_current_speed', 'wcs2' => 'water_current_speed',
                 'wcd1' => 'water_current_direction', 'wcd2' => 'water_current_direction',
                 'dvc1' => 'air_gap', 'dvcf-spine1' => 'air_gap' }.freeze

    def initialize(client: Client.new)
      @client = client
    end

    def stations
      return @stations if defined?(@stations)

      rows = @client.get('/stations', {}, expires_in: 6.hours)
      phenomena = @client.get('/phenomena', {}, expires_in: 1.day)
      unless rows.is_a?(Array) && phenomena.is_a?(Array)
        raise Noaa::Unavailable, 'Canadian data could not be read completely.'
      end

      valid_phenomena = phenomena.select do |row|
        row.is_a?(Hash) && row['unit'].is_a?(String)
      end
      @phenomena = valid_phenomena.index_by { |row| row['id'] }
      @stations = rows.filter_map { |row| normalize(row) }.uniq { |row| row['station_id'] }
                      .sort_by { |row| row['station_name'] }
    end

    def find(id)
      raise Noaa::NoData, 'Choose a valid Canadian station.' unless ID.match?(id.to_s)

      stations.find { |station| station['station_id'] == id } ||
        raise(Noaa::NoData, 'This Canadian station is not in the operating-station catalog.')
    end

    private

    def normalize(row)
      return unless valid_identity?(row)

      lat, lon = coordinates(row)
      return unless lat && lon

      series = Array(row['timeSeries']).filter_map { |item| normalize_series(item) }
      build_station(row, lat, lon, series) if series.any?
    end

    def valid_identity?(row)
      row.is_a?(Hash) && row['operating'] == true && ID.match?("chs-#{row['code']}") &&
        SOURCE_ID.match?(row['id'].to_s) && row['officialName'].is_a?(String) &&
        row['officialName'].present? &&
        %w[AB BC MB NB NL NT NS NU ON PE QC SK YT].include?(row['provinceCode'])
    end

    def coordinates(row)
      lat = Float(row['latitude'], exception: false)
      lon = Float(row['longitude'], exception: false)
      [lat&.between?(-90, 90) ? lat : nil, lon&.between?(-180, 180) ? lon : nil]
    end

    def capabilities(codes)
      result = []
      result << 'waterlevels' if codes.include?('wlo')
      result << 'tidepredictions' if codes.include?('wlp')
      result << 'waterlevelsandmet' if codes.include?('wlo') && codes.intersect?(PRODUCTS.keys)
      result
    end

    def build_station(row, lat, lon, series)
      codes = series.pluck('code')
      products = (codes & PRODUCTS.keys).map { |code| PRODUCTS[code] }.uniq
      { 'station_id' => "chs-#{row['code']}", 'source_id' => row['id'],
        'source_code' => row['code'],
        'station_name' => row['officialName'].truncate(200),
        'latitude' => lat, 'longitude' => lon,
        'state' => row['provinceCode'], 'country' => 'CA', 'provider' => 'chs',
        'capabilities' => capabilities(codes), 'additional_products' => products,
        'series' => series, 'datum' => 'CD (CHS)', 'source_status' => 'operating',
        'source_url' => "https://tides.gc.ca/en/stations/#{row['code']}" }
    end

    def normalize_series(item)
      return unless item.is_a?(Hash) && /\A[a-z0-9-]{1,40}\z/.match?(item['code'].to_s)

      phenomenon = @phenomena[item['phenomenonId']]
      return unless phenomenon && SOURCE_ID.match?(item['id'].to_s)

      item.slice('id', 'code', 'nameEn', 'nameFr', 'phenomenonId').merge(
        'unit' => phenomenon['unit'], 'phenomenon' => phenomenon['code']
      )
    end
  end
end
