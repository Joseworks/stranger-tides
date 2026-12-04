# frozen_string_literal: true

require 'rails_helper'
require 'rbconfig'
require 'tempfile'

RSpec.describe Ticon::Prediction do
  let(:station) do
    { 'station_id' => 'ticon-c97784dbcf1c17ff', 'latitude' => 50.103, 'constituents' => {} }
  end
  let(:first) { Time.utc(2026, 12, 1) }

  it 'preserves zero and negative heights and converts metres to feet' do
    reader = described_class.new(station, units: 'english')
    allow(reader).to receive(:run).and_return([0, -0.3048, 0.3048])
    points = reader.read(first, first + 30.minutes)
    expect(points.pluck(:value)).to eq([0, -1, 1])
    expect(points.pluck(:quality).uniq).to eq(['calculated'])
  end

  it 'bounds process work and validates units before launching a worker' do
    reader = described_class.new(station)
    expect { reader.read(first, first + 2.years) }.to raise_error(Noaa::NoData)
    expect { reader.read(first, first + 1.day, interval: 1) }.to raise_error(Noaa::NoData)
    expect { described_class.new(station, units: 'bogus') }.to raise_error(Noaa::NoData)
  end

  it 'rejects every withheld identity even when a previous prediction is cached' do
    cache = ActiveSupport::Cache::MemoryStore.new
    allow(Rails).to receive(:cache).and_return(cache)
    fixture = JSON.parse(Rails.root.join('spec/fixtures/files/ticon_timing_validation.json').read)
    fixture.fetch('stations').each do |id, original|
      key = ['ticon-prediction-v1', id, first.to_i, first.to_i, 900]
      cache.write(key, [1])
      expect(cache.read(key)).to eq([1])
      expect { described_class.new(original).read(first, first) }
        .to raise_error(Noaa::NoData, Ticon::Catalog::WITHHELD_MESSAGE)
    end
  end

  it 'rejects failed, truncated and non-finite worker output' do
    reader = described_class.new(station)
    input = { first: first.to_i, last: first.to_i, interval: 900 }
    expect { reader.send(:validate_output, '[0, 1]', true, input) }.to raise_error(Noaa::Unavailable)
    expect { reader.send(:validate_output, '[0]', false, input) }.to raise_error(Noaa::Unavailable)
    expect { reader.send(:validate_output, '[null]', true, input) }.to raise_error(Noaa::Unavailable)
  end

  it 'passes the hosting runtime library path without inheriting application secrets' do
    keys = %w[TICON_PYTHON LD_LIBRARY_PATH TICON_TEST_SECRET]
    previous = keys.index_with { |key| ENV.fetch(key, nil) }
    Tempfile.create(['ticon-worker', '.rb']) do |file|
      file.write("#!#{RbConfig.ruby}\nrequire 'json'\nSTDIN.read\n" \
                 "puts JSON.generate([ENV['LD_LIBRARY_PATH'].to_s.end_with?('/test/runtime') && " \
                 "!ENV.key?('TICON_TEST_SECRET') ? 1 : 0])\n")
      file.close
      File.chmod(0o700, file.path)
      ENV['TICON_PYTHON'] = file.path
      ENV['LD_LIBRARY_PATH'] = [previous['LD_LIBRARY_PATH'], '/test/runtime'].compact.join(':')
      ENV['TICON_TEST_SECRET'] = 'must-not-reach-worker'
      points = described_class.new(station, units: 'metric').read(first, first)
      expect(points.pluck(:value)).to eq([1])
    end
  ensure
    previous&.each { |key, value| value.nil? ? ENV.delete(key) : ENV[key] = value }
  end
end
