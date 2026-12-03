# frozen_string_literal: true

require 'rails_helper'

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

  it 'rejects failed, truncated and non-finite worker output' do
    reader = described_class.new(station)
    input = { first: first.to_i, last: first.to_i, interval: 900 }
    expect { reader.send(:validate_output, '[0, 1]', true, input) }.to raise_error(Noaa::Unavailable)
    expect { reader.send(:validate_output, '[0]', false, input) }.to raise_error(Noaa::Unavailable)
    expect { reader.send(:validate_output, '[null]', true, input) }.to raise_error(Noaa::Unavailable)
  end
end
