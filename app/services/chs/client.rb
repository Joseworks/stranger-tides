# frozen_string_literal: true

module Chs
  class Client
    ORIGIN = 'https://api-iwls.dfo-mpo.gc.ca'
    ROOT = '/api/v1'
    BACKOFF_KEY = 'chs-api-backoff'

    def initialize(cache: Rails.cache, budget: RequestBudget.new)
      @cache = cache
      @budget = budget
    end

    def get(path, params = {}, expires_in: 10.minutes)
      @cache.fetch(['chs-v1', path, params.transform_keys(&:to_s).sort], expires_in:) do
        if @cache.exist?(BACKOFF_KEY)
          raise Noaa::Unavailable, 'Canadian data requests are busy. Please try again shortly.'
        end

        @budget.synchronize { retrieve(path, params) }
      end
    rescue Faraday::Error, JSON::ParserError
      raise Noaa::Unavailable, 'Canadian Hydrographic Service data are temporarily unavailable.'
    end

    private

    def retrieve(path, params)
      connection = Faraday.new(url: ORIGIN) do |http|
        http.options.open_timeout = 2
        http.options.timeout = 5
      end
      response = connection.get(ROOT + path, params)
      if response.status == 429
        seconds = Integer(response.headers['retry-after'], exception: false) || 30
        @cache.write(BACKOFF_KEY, true, expires_in: seconds.clamp(1, 3600).seconds)
      end
      unless response.success? && response.body.bytesize <= 8.megabytes
        raise Noaa::Unavailable, 'Canadian Hydrographic Service data are temporarily unavailable.'
      end

      payload = JSON.parse(response.body)
      return payload if payload.is_a?(Hash) || payload.is_a?(Array)

      raise Noaa::Unavailable, 'Canadian Hydrographic Service data are temporarily unavailable.'
    end
  end
end
