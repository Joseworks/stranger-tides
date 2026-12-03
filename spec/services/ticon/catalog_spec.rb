# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Ticon::Catalog do
  subject(:catalog) do
    described_class.new(path: Rails.root.join('spec/fixtures/files/ticon_catalog.json.gz'))
  end

  it 'retains provenance and all constants internally without publishing harmonics in the map catalog' do
    expect(catalog.stations.size).to eq(4)
    station = catalog.stations.find { |row| row['station_name'] == 'Newlyn' }
    expect(station).to include('provider' => 'ticon', 'country' => 'GBR',
                               'capabilities' => ['tidepredictions'], 'prediction_only' => true)
    expect(station).not_to have_key('constituents')
    expect(catalog.find(station['station_id'])['constituents'].size).to eq(50)
    expect(catalog.metadata['licence_url']).to eq('https://creativecommons.org/licenses/by/4.0/')
  end

  it 'rejects malformed and unknown identities without accepting file paths' do
    expect { catalog.find('../catalog') }.to raise_error(Noaa::NoData)
    expect { catalog.find('ticon-0000000000000000') }.to raise_error(Noaa::NoData)
  end

  it 'fails explicitly when the local snapshot is missing' do
    missing = described_class.new(path: Rails.root.join('tmp/no-ticon-snapshot.gz'))
    expect { missing.stations }.to raise_error(Noaa::Unavailable)
  end
end
