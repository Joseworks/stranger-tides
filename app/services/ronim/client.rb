# frozen_string_literal: true

module Ronim
  class Client
    ORIGIN = 'https://services.data.shom.fr'
    ROOT = '/maregraphie'
    PATH = %r{
      \A/(?:service/tidegauges|(?:service/completetidegauge|observation/json)/[1-9]\d{0,5})\z
    }x

    def initialize(cache: Rails.cache)
      @cache = cache
    end

    def get(path, params = {}, expires_in: 5.minutes)
      raise Noaa::NoData, 'Choose a valid SHOM RONIM station.' unless PATH.match?(path)

      @cache.fetch(['ronim-v1', path, params.sort], expires_in:) do
        connection = Faraday.new(url: ORIGIN) do |http|
          http.options.open_timeout = 2
          http.options.timeout = 6
        end
        response = connection.get(ROOT + path, params)
        raise Noaa::Unavailable unless response.success? && response.body.bytesize <= 4.megabytes

        validate(JSON.parse(response.body), path)
      end
    rescue Faraday::Error, JSON::ParserError, Noaa::Unavailable
      raise Noaa::Unavailable, 'SHOM RONIM data are temporarily unavailable. Please retry.'
    end

    private

    def validate(payload, path)
      valid = path == '/service/tidegauges' ? payload.is_a?(Array) : payload.is_a?(Hash)
      valid &&= payload['data'].is_a?(Array) if path.start_with?('/observation/')
      raise Noaa::Unavailable unless valid

      payload
    end
  end
end
