# frozen_string_literal: true

module Candhis
  class NearbyBuoy
    HOURS = 48
    CAMPAIGN = '02911'
    SOURCE = 'https://candhis.cerema.fr/_public_/campagne.php?Y2FtcD0wMjkxMQ=='
    LICENCE = 'https://www.data.gouv.fr/datasets/licence-ouverte-2-0'
    CREDIT = 'CANDHIS / Cerema · SHOM · LOPS MARC Ifremer · DIRM NAMO'
    GAUGES = %w[ronim-3 ronim-152].freeze

    def self.enabled? = ENV['STRANGER_TIDES_CANDHIS_ENABLED'] == '1'

    def self.available_for?(id) = enabled? && GAUGES.include?(id)

    def initialize(units:, client: Client.new)
      @units = units
      @client = client
      raise Noaa::NoData, 'Choose a supported history and unit system.' unless
        %w[english metric].include?(units)
    end

    def call
      metadata = { id: CAMPAIGN, name: 'Les Pierres Noires', latitude: 48.2903328,
                   longitude: -4.9683332, source_url: SOURCE, licence_url: LICENCE, credit: CREDIT }
      report = { units: @units, hours: HOURS, buoys: [metadata], status: 'awaiting_access' }
      return report unless @client.configured?

      now = Time.current.utc
      data = @client.recent(CAMPAIGN, now)
      series = Series.new(units: @units, now:, hours: HOURS).read(data)
      recent_points = series.values.filter_map { |points| points.rfind { |point| point[:value] } }
      latest = recent_points.max_by { |point| point[:timestamp] }
      metadata.merge!(series:, latest_at: latest&.fetch(:time),
                      stale: latest && Time.iso8601(latest[:time]) < now - 2.hours)
      report.merge(status: latest ? 'available' : 'empty')
    end
  end
end
