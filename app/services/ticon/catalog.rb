# frozen_string_literal: true

require 'zlib'

module Ticon
  class Catalog
    ID = /\Aticon-[0-9a-f]{16}\z/
    PATH = Rails.root.join('data/ticon/catalog.json.gz')
    SOURCE_URL = 'https://doi.org/10.17882/109129'
    LICENCE_URL = 'https://creativecommons.org/licenses/by/4.0/'
    DATUM = 'TICON record mean'

    def self.enabled? = ENV['STRANGER_TIDES_TICON_ENABLED'] == '1'

    def initialize(path: PATH)
      @path = path
    end

    def stations = records.map { |row| public_station(row) }

    def find(id)
      raise Noaa::NoData, 'Choose a valid TICON-4 location.' unless ID.match?(id.to_s)

      records.find { |row| row['station_id'] == id } ||
        raise(Noaa::NoData, 'This location is not in the TICON-4 catalog.')
    end

    def metadata = payload.except('stations')

    def public_station(row) = row.except('constituents')

    private

    def records = payload.fetch('stations')

    def payload
      @payload ||= Rails.cache.fetch(['ticon-catalog-v1', @path.to_s], expires_in: 1.day) do
        data = JSON.parse(Zlib::GzipReader.open(@path, &:read))
        raise Noaa::Unavailable, 'The TICON-4 catalog could not be read.' unless
          data['version'] == 1 && data['stations'].is_a?(Array)

        data
      end
    rescue SystemCallError, Zlib::Error, JSON::ParserError
      raise Noaa::Unavailable, 'The TICON-4 catalog could not be read.'
    end
  end
end
