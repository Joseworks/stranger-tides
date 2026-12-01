# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Chs::StationTimeZone do
  it 'uses canonical IANA names when a runtime omits legacy Canada aliases' do
    allow(TZInfo::Timezone).to receive(:get).and_call_original
    expect(TZInfo::Timezone).not_to receive(:get).with('Canada/Pacific')
    expect(described_class.resolve('Canada/Pacific')).to eq('America/Vancouver')
    expect(described_class.resolve('Canada/Newfoundland')).to eq('America/St_Johns')
  end

  it 'preserves seasonal and half-hour offsets rather than using a fixed offset' do
    zones = %w[Canada/Pacific Canada/Newfoundland].map do |source|
      TZInfo::Timezone.get(described_class.resolve(source))
    end
    offsets = zones.map do |zone|
      [1, 7].map { |month| zone.period_for_utc(Time.utc(2026, month)).utc_total_offset / 3600.0 }
    end
    expect(offsets).to eq([[-8, -7], [-3.5, -2.5]])
  end

  it 'retains canonical names and leaves invalid or missing zones unavailable' do
    expect(described_class.resolve('America/Halifax')).to eq('America/Halifax')
    expect(described_class.resolve('Unknown/Station')).to be_nil
    expect(described_class.resolve(nil)).to be_nil
  end
end
