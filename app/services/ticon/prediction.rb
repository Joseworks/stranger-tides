# frozen_string_literal: true

require 'open3'

module Ticon
  # A bounded local process, never a shell or an upstream prediction API.
  class Prediction
    LOCK = Mutex.new
    LIMIT = 9000

    def initialize(station, units: 'english')
      raise Noaa::NoData, 'Choose supported measurement units.' unless %w[english
                                                                          metric].include?(units)

      Catalog.check_timing!(station.fetch('station_id'))
      @station = station
      @units = units
    end

    def read(first, last, interval: 900)
      count = ((last.to_i - first.to_i) / interval) + 1
      unless [900, 3600].include?(interval) && count.between?(1, LIMIT) &&
             first.year >= 1900 && last.year <= 2100
        raise Noaa::NoData, 'Choose a supported TICON-4 prediction period.'
      end

      values = Rails.cache.fetch(cache_key(first, last, interval), expires_in: 1.hour) do
        calculate(first, last, interval)
      end
      values.map.with_index do |value, index|
        time = first + (index * interval)
        { time: time.iso8601, timestamp: time.to_i * 1000,
          value: @units == 'english' ? value / 0.3048 : value,
          quality: 'calculated', flags: 'TICON-4 astronomical calculation; not an observation' }
      end
    end

    private

    def cache_key(first, last, interval)
      ['ticon-prediction-v1', @station.fetch('station_id'), first.to_i, last.to_i, interval]
    end

    def calculate(first, last, interval)
      raise Noaa::Unavailable, 'TICON-4 calculations are busy. Please retry.' unless LOCK.try_lock

      begin
        input = { latitude: @station.fetch('latitude'),
                  constituents: @station.fetch('constituents'),
                  first: first.to_i, last: last.to_i, interval: }
        run(input)
      ensure
        LOCK.unlock
      end
    end

    def run(input)
      python = ENV.fetch('TICON_PYTHON', 'python3')
      script = Rails.root.join('script/ticon/predict.py').to_s
      Open3.popen3(worker_environment, python, '-I', script,
                   unsetenv_others: true) do |stdin, stdout, stderr, process|
        stdin.write(input.to_json)
        stdin.close
        output = Thread.new { stdout.read(250_001) }
        errors = Thread.new { stderr.read(4096) }
        unless process.join(12)
          Process.kill('KILL', process.pid)
          process.join
          raise Noaa::Unavailable, 'TICON-4 calculation timed out. Please retry.'
        end
        data = output.value
        errors.value
        validate_output(data, process.value.success?, input)
      end
    rescue SystemCallError, IOError, JSON::ParserError
      raise Noaa::Unavailable, 'The TICON-4 prediction engine is unavailable.'
    end

    def worker_environment
      # Heroku's Python links its shared runtime through this buildpack-provided path.
      ENV.slice('LD_LIBRARY_PATH').merge('OPENBLAS_NUM_THREADS' => '1', 'OMP_NUM_THREADS' => '1',
                                         'PATH' => ENV.fetch('PATH'))
    end

    def validate_output(data, success, input)
      values = JSON.parse(data) if success && data.bytesize <= 250_000
      count = ((input[:last] - input[:first]) / input[:interval]) + 1
      unless values.is_a?(Array) && values.length == count &&
             values.all? { |v| v.is_a?(Numeric) && v.finite? }
        raise Noaa::Unavailable, 'The TICON-4 prediction engine is unavailable.'
      end

      values
    end
  end
end
