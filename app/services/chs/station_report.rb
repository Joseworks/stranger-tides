# frozen_string_literal: true

module Chs
  class StationReport
    HOURS = [24, 48, 72, 168, 720].freeze
    FUTURE_HOURS = [0, 24, 72, 168, 720].freeze

    def initialize(station, hours: 48, future_hours: 0, units: 'english', client: Client.new)
      @station = station
      @units = units
      @client = client
      @hours = Integer(hours, exception: false)
      @future_hours = Integer(future_hours, exception: false)
      unless HOURS.include?(@hours) && FUTURE_HOURS.include?(@future_hours)
        raise Noaa::NoData, 'Choose a supported Canadian history and planning period.'
      end

      @reader = Series.new(station, units:, client:)
    end

    def call
      now = Time.current.utc
      finish = Time.at((now.to_i / 900) * 900).utc
      first = finish - @hours.hours
      metadata = load_metadata
      observations = available?('wlo') ? @reader.read('wlo', first, finish) : []
      predictions, future, warnings = prediction_windows(first, finish)
      source_fields(metadata, now).merge(
        measurement_fields(observations, predictions, future, warnings, now)
      )
    end

    private

    def load_metadata
      metadata = @client.get("/stations/#{@station.fetch('source_id')}/metadata", {},
                             expires_in: 6.hours)
      unless metadata.is_a?(Hash) && metadata['id'] == @station['source_id']
        raise Noaa::Unavailable, 'Canadian data could not be read completely.'
      end

      metadata
    end

    def source_fields(metadata, now)
      notice = I18n.locale == :fr ? 'publicNotificationFr' : 'publicNotificationEn'
      { station: @station, units: @units, datum: @station.fetch('datum'), hours: @hours,
        station_timezone: timezone(metadata['timeZoneCode']), fetched_at: now.iso8601,
        source_name: 'Canadian Hydrographic Service', source_url: @station.fetch('source_url'),
        provider: 'chs', is_tidal: metadata['isTidal'], source_status: metadata['status'],
        reference_datums: metadata['datums'], public_notice: metadata[notice] }
    end

    def measurement_fields(observations, predictions, future, warnings, now)
      latest = observations.rfind { |point| !point[:value].nil? }
      { observations:, latest:, predictions:, future_predictions: future,
        future_hours: @future_hours, differences: Series.differences(observations, predictions),
        events: [],
        stale: latest.nil? || Time.iso8601(latest[:time]) < now - 45.minutes,
        stale_after_minutes: 45, interval_minutes: 15, weather: {}, weather_series: {}, sensors: [],
        warnings:, failed_products: warnings.any? ? %w[predictions future_predictions] : [] }
    end

    def available?(code) = @station.fetch('series').any? { |series| series['code'] == code }

    def prediction_windows(first, finish)
      return [[], [], []] unless available?('wlp')

      last = finish + @future_hours.hours
      if last - first <= 31.days
        all = @reader.read('wlp', first, last)
        past = all.select { |point| point[:timestamp] <= finish.to_i * 1000 }
        future = if @future_hours.zero?
                   []
                 else
                   all.select do |point|
                     point[:timestamp] >= finish.to_i * 1000
                   end
                 end
        return [past, future, []]
      end
      [@reader.read('wlp', first, finish), @reader.read('wlp', finish, last), []]
    rescue Noaa::Unavailable => e
      [[], [], [{ product: 'predictions', message: e.message }]]
    end

    def timezone(value)
      TZInfo::Timezone.get(value).identifier if value.is_a?(String)
    rescue TZInfo::InvalidTimezoneIdentifier
      nil
    end
  end
end
