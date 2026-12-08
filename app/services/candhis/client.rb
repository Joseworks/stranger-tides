# frozen_string_literal: true

module Candhis
  class Client
    ORIGIN = 'https://candhis.cerema.fr'
    PATH = '/API/v1/getCampTR.php'
    KEY = /\A[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\z/i
    ERROR = 'CANDHIS wave observations are temporarily unavailable.'
    QUOTA = 'CANDHIS has reached its request limit. Please try again later.'

    def initialize(cache: Rails.cache, key: ENV.fetch('CANDHIS_API_KEY', nil))
      @cache = cache
      @key = key
    end

    def configured? = KEY.match?(@key.to_s)

    def recent(campaign, now)
      params = { camp: campaign, dateDeb: (now.to_date - 2).iso8601,
                 dateFin: (now.to_date + 1).iso8601 }
      options = { expires_in: 20.minutes, race_condition_ttl: 10.seconds }
      @cache.fetch(['candhis-v1', params], **options) do
        limit_key = 'candhis/request-limit-v1'
        raise Noaa::Unavailable, QUOTA if @cache.exist?(limit_key)

        request(params, limit_key)
      end
    rescue Faraday::Error, JSON::ParserError
      raise Noaa::Unavailable, ERROR
    end

    private

    def request(params, limit_key)
      connection = Faraday.new(url: ORIGIN) do |http|
        http.options.open_timeout = 2
        http.options.timeout = 6
      end
      headers = { 'Authorization' => @key, 'Accept' => 'application/json' }
      response = connection.get(PATH, params, headers)
      if [423, 429].include?(response.status)
        @cache.write(limit_key, true, expires_in: 1.hour)
        raise Noaa::Unavailable, QUOTA
      end
      unless response.success? && response.body.bytesize <= 256.kilobytes
        raise Noaa::Unavailable, ERROR
      end

      validate(JSON.parse(response.body))
    end

    def validate(payload)
      raise Noaa::Unavailable, ERROR unless payload.is_a?(Hash)

      if [false, 'False'].include?(payload['success']) && payload['nbLig'].eql?(0) &&
         payload['message'].to_s.start_with?('Pas de données pour la campagne')
        return nil
      end
      return payload if [true, 'True'].include?(payload['success']) &&
                        payload['entete'].is_a?(Array) && payload['results'].is_a?(Array) &&
                        payload['results'].length <= 500

      raise Noaa::Unavailable, ERROR
    end
  end
end
