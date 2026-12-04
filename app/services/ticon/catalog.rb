# frozen_string_literal: true

require 'zlib'

module Ticon
  class Catalog
    ID = /\Aticon-[0-9a-f]{16}\z/
    PATH = Rails.root.join('data/ticon/catalog.json.gz')
    SOURCE_URL = 'https://doi.org/10.17882/109129'
    LICENCE_URL = 'https://creativecommons.org/licenses/by/4.0/'
    DATUM = 'TICON record mean'
    SNAPSHOT_LOCK = Mutex.new
    TIMING_REVIEW = JSON.parse(
      Rails.root.join('data/ticon/withheld_records.json').read, freeze: true
    )
    WITHHELD = TIMING_REVIEW.fetch('stations').index_by { |row| row.fetch('station_id') }.freeze
    WITHHELD_MESSAGE = TIMING_REVIEW.fetch('reason')

    def self.withheld?(id) = WITHHELD.key?(id.to_s)
    def self.withheld_stations = WITHHELD.values

    def self.check_timing!(id)
      raise Noaa::NoData, WITHHELD_MESSAGE if withheld?(id)
    end

    def self.enabled? = ENV['STRANGER_TIDES_TICON_ENABLED'] == '1'

    # This bundled file changes only on deployment. Share one immutable copy across
    # requests instead of deserializing all harmonic constants from Rails.cache.
    def self.snapshot(path)
      return load_snapshot(path) unless path == PATH

      SNAPSHOT_LOCK.synchronize { @snapshot ||= load_snapshot(path) }
    end

    def initialize(path: PATH)
      @path = path
    end

    def stations = records.map { |row| public_station(row) }

    def find(id)
      raise Noaa::NoData, 'Choose a valid TICON-4 location.' unless ID.match?(id.to_s)

      self.class.check_timing!(id)
      records.find { |row| row['station_id'] == id } ||
        raise(Noaa::NoData, 'This location is not in the TICON-4 catalog.')
    end

    def metadata = payload.except('stations')

    def public_station(row) = row.except('constituents')

    def self.load_snapshot(path)
      data = JSON.parse(Zlib::GzipReader.open(path, &:read), freeze: true)
      raise Noaa::Unavailable, 'The TICON-4 catalog could not be read.' unless
        data['version'] == 1 && data['stations'].is_a?(Array)

      # Also protect old/custom snapshots; rebuilding the bundled data is not the only guard.
      rows = data['stations'].reject { |row| withheld?(row['station_id']) }.freeze
      data.merge('stations' => rows).freeze
    rescue SystemCallError, Zlib::Error, JSON::ParserError
      raise Noaa::Unavailable, 'The TICON-4 catalog could not be read.'
    end
    private_class_method :load_snapshot

    private

    def records = payload.fetch('stations')

    def payload
      @payload ||= self.class.snapshot(@path)
    end
  end
end
