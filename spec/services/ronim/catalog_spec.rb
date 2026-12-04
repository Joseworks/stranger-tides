# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Ronim::Catalog do
  let(:origin) { Ronim::Client::ORIGIN + Ronim::Client::ROOT }
  let(:rows) { JSON.parse(file_fixture('ronim_catalog.json').read) }
  let(:metadata) { JSON.parse(file_fixture('ronim_brest.json').read) }
  let(:client) { Ronim::Client.new(cache: ActiveSupport::Cache::MemoryStore.new) }
  let(:catalog) { described_class.new(client:) }

  before do
    stub_request(:get, "#{origin}/service/tidegauges").to_return(body: rows.to_json)
    stub_request(:get, "#{origin}/service/completetidegauge/3").to_return(body: metadata.to_json)
  end

  it 'publishes only RONIM, retaining disrupted gauges but excluding retired and partner records' do
    expect(catalog.stations.pluck('station_id')).to contain_exactly('ronim-3', 'ronim-34',
                                                                    'ronim-125')
    expect(catalog.stations.find { |s| s['station_id'] == 'ronim-34' }['source_status']).to eq('KO')
    expect(catalog.stations.find { |s| s['station_id'] == 'ronim-125' }['station_timezone'])
      .to eq('America/Guadeloupe')
    expect(WebMock).not_to have_requested(:get, /completetidegauge/)
  end

  it 'confirms Shom management and height reference without adding the geodetic offset to readings' do
    expect(catalog.find('ronim-3')).to include('provider' => 'ronim', 'station_name' => 'Brest',
                                               'datum' => 'ZH (SHOM)',
                                               'station_timezone' => 'Europe/Paris')
    expect(catalog.find('ronim-3')).not_to have_key('zh_ref')
    expect(WebMock).to have_requested(:get, "#{origin}/service/completetidegauge/3").once
  end

  it 'uses an explicit unspecified reference when no chart datum is supplied' do
    stub_request(:get, "#{origin}/service/completetidegauge/3")
      .to_return(body: metadata.except('verticalRef').to_json)
    expect(catalog.find('ronim-3')['datum']).to eq('SHOM gauge reference (unspecified)')
  end

  it 'rejects malformed IDs, partner records and unknown gauges before metadata or readings' do
    %w[ronim-../private ronim-999 ronim-123456 https://evil.example].each do |id|
      expect { catalog.find(id) }.to raise_error(Noaa::NoData)
    end
    expect(WebMock).not_to have_requested(:get, /completetidegauge|observation|evil/)
    expect { client.get('https://evil.example') }.to raise_error(Noaa::NoData)
  end

  it 'rejects metadata that identifies a different source or unconfirmed manager' do
    [{ 'shom_id' => '34' }, { 'reseau' => 'REFMAR' },
     { 'gestionnaire' => 'Partner' }].each do |change|
      local = Ronim::Client.new(cache: ActiveSupport::Cache::NullStore.new)
      stub_request(:get, "#{origin}/service/completetidegauge/3")
        .to_return(body: metadata.merge(change).to_json)
      expect { described_class.new(client: local).find('ronim-3') }.to raise_error(Noaa::NoData)
    end
    expect(WebMock).not_to have_requested(:get, /observation/)
  end

  it 'rejects invalid coordinates and refuses to cache malformed or failed source responses' do
    stub_request(:get, "#{origin}/service/tidegauges").to_return(
      { status: 503 }, { body: '{}' },
      { body: [rows.first.merge('latitude' => 100), rows.first].to_json }
    )
    2.times { expect { catalog.stations }.to raise_error(Noaa::Unavailable) }
    expect(catalog.stations.size).to eq(1)
    expect(WebMock).to have_requested(:get, "#{origin}/service/tidegauges").times(3)
  end
end
