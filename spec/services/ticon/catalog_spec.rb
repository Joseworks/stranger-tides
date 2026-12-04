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

  it 'shares immutable bundled harmonics across concurrent requests' do
    id = described_class.new.stations.first.fetch('station_id')
    rows = Array.new(5) { Thread.new { described_class.new.find(id) } }.map(&:value)

    expect(rows.map(&:object_id).uniq.size).to eq(1)
    expect { rows.first['constituents'].values.first[0] = 0 }.to raise_error(FrozenError)
    expect(described_class.new.find(id)).to equal(rows.first)
  end

  context 'with source records under timing review' do
    let(:fixture) do
      JSON.parse(Rails.root.join('spec/fixtures/files/ticon_timing_validation.json').read)
    end

    it 'withholds exactly the reviewed source records from the bundled map and direct lookups' do
      catalog = described_class.new
      ids = fixture.fetch('stations').keys
      expect(described_class.withheld_stations.pluck('station_id')).to match_array(ids)
      expect(catalog.stations.pluck('station_id') & ids).to be_empty
      expect(catalog.find('ticon-d17b7b209c051444')['record_source']).to eq('gesla4.CMEMS')
      ids.each do |id|
        expect { catalog.find(id) }.to raise_error(Noaa::NoData, Ticon::Catalog::WITHHELD_MESSAGE)
      end
    end

    it 'also filters a stale snapshot containing all original withheld harmonics' do
      require 'tempfile'
      path = Rails.root.join('spec/fixtures/files/ticon_catalog.json.gz')
      base = Zlib::GzipReader.open(path) do |file|
        JSON.parse(file.read)
      end
      base['stations'].concat(fixture.fetch('stations').values)
      Tempfile.create(['old-ticon', '.json.gz']) do |file|
        file.binmode.write(Zlib.gzip(base.to_json))
        file.flush
        catalog = described_class.new(path: Pathname.new(file.path))
        expect(catalog.stations.size).to eq(4)
        expect { catalog.find(fixture.fetch('stations').keys.first) }
          .to raise_error(Noaa::NoData, Ticon::Catalog::WITHHELD_MESSAGE)
      end
    end
  end
end
