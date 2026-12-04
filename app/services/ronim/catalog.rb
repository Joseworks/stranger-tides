# frozen_string_literal: true

module Ronim
  class Catalog
    ID = /\Aronim-([1-9]\d{0,5})\z/
    LICENCE_URL = 'https://www.etalab.gouv.fr/licence-ouverte-open-licence/'
    SOURCE_URL = 'https://doi.org/10.17183/REFMAR#RONIM'
    ATTRIBUTION = 'REFMAR / RONIM — Shom. https://doi.org/10.17183/REFMAR#RONIM. ' \
                  'Open Licence 2.0. Source heights retained; units may be converted.'
    OVERSEAS_ZONES = {
      '30' => 'Indian/Mayotte', '6263' => 'Indian/Mayotte',
      '126' => 'America/Martinique', '125' => 'America/Guadeloupe',
      '749' => 'America/Cayenne', '115' => 'America/Miquelon',
      '659' => 'Pacific/Noumea', '110' => 'Indian/Reunion', '832' => 'Indian/Reunion'
    }.freeze

    def self.enabled? = ENV['STRANGER_TIDES_FRANCE_ENABLED'] == '1'

    def initialize(client: Client.new)
      @client = client
    end

    def stations
      @stations ||= begin
        rows = @client.get('/service/tidegauges', {}, expires_in: 6.hours)
        unless rows.is_a?(Array)
          raise Noaa::Unavailable, 'The SHOM RONIM catalog could not be read.'
        end

        rows.filter_map { |row| normalize(row) }.uniq { |row| row['station_id'] }
            .sort_by { |row| row['station_name'] }
      end
    end

    def find(id)
      raise Noaa::NoData, 'Choose a valid SHOM RONIM station.' unless ID.match?(id.to_s)

      station = stations.find { |row| row['station_id'] == id } ||
                raise(Noaa::NoData, 'This station is not in the SHOM RONIM catalog.')
      reference = metadata_for(station)['verticalRef']
      datum = reference.is_a?(Hash) && reference['zero_hydro'] == 'zero_hydrographique'
      station.merge('datum' => datum ? 'ZH (SHOM)' : 'SHOM gauge reference (unspecified)')
    end

    private

    def metadata_for(station)
      metadata = @client.get("/service/completetidegauge/#{station.fetch('source_id')}", {},
                             expires_in: 1.day)
      unless metadata.is_a?(Hash) && metadata['shom_id'].to_s == station['source_id'] &&
             metadata['reseau'] == 'RONIM' && metadata['gestionnaire'].to_s.casecmp('Shom').zero?
        raise Noaa::NoData, 'This station is not a confirmed Shom-managed RONIM gauge.'
      end

      metadata
    end

    def normalize(row)
      return unless eligible?(row)

      lat, lon = %w[latitude longitude].map { |key| Float(row[key], exception: false) }
      return unless lat&.between?(-90, 90) && lon&.between?(-180, 180)

      build_station(row, lat, lon)
    end

    def eligible?(row)
      row.is_a?(Hash) && row['reseau'] == 'RONIM' && %w[OLD HIDDEN].exclude?(row['state']) &&
        ID.match?("ronim-#{row['shom_id']}") && row['name'].is_a?(String) && row['name'].present?
    end

    def build_station(row, lat, lon)
      id = row['shom_id'].to_s
      zone = OVERSEAS_ZONES[id]
      zone ||= 'Europe/Paris' if lat.between?(40, 52) && lon.between?(-6, 10)
      station_id = "ronim-#{id}"
      station = {
        'station_id' => station_id, 'source_id' => id,
        'station_name' => row['name'].tr('_', ' ').titleize.truncate(200),
        'latitude' => lat, 'longitude' => lon, 'state' => id == '22' ? 'MC' : 'FR',
        'provider' => 'ronim', 'station_timezone' => zone, 'capabilities' => ['waterlevels'],
        'additional_products' => [], 'source_status' => row['state'].to_s.truncate(30),
        'source_url' => "https://refmar.shom.fr/donnees/#{id}"
      }
      station['nearby_candhis'] = true if Candhis::NearbyBuoy.available_for?(station_id)
      station
    end
  end
end
