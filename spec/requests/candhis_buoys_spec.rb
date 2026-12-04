# frozen_string_literal: true

require 'rails_helper'

# rubocop:disable-next RSpec/DescribeClass
RSpec.describe 'CANDHIS buoy pilot' do
  let(:endpoint) { Candhis::Client::ORIGIN + Candhis::Client::PATH }
  let(:path) { '/stations/ronim-3/nearby' }
  let(:query) { { camp: '02911', dateDeb: '2026-12-02', dateFin: '2026-12-05' } }
  let(:key) { '00000000-0000-0000-0000-000000000000' } # Test only; WebMock blocks the network.
  let(:header) do
    ['Date', 'Temp. mer (°C)', 'H1/3 (m)', 'TH1/3 (s)', 'Dir. au pic (°)', 'Hmax (m)']
  end
  let(:rows) do
    [['2026-12-04 11:30', '999.9999', '0.3048', '8.5', '0', '0.6096'],
     ['2026-12-04 08:00', '10', '0', '5', '350', '0.1'],
     ['2026-12-04 12:30', '10', '30', '6', '355', '40'],
     ['2026-12-04 11:00', '8', '999.9999', '9', '720', '999.9999'],
     ['2026-11-30 00:00', '10', '1', '8', '355', '1'],
     ['2026-12-04 11:30', '20', '40', '8', '355', '50'],
     ['2026-12-04 10:80', '10', '90', '8', '355', '90']]
  end
  let(:payload) { { success: true, entete: header, results: rows } }
  let(:upstream) { stub_request(:get, endpoint).with(query:, headers: { 'Authorization' => key }) }

  before do
    travel_to Time.utc(2026, 12, 4, 12)
    allow(ENV).to receive(:[]).and_call_original
    allow(ENV).to receive(:fetch).and_call_original
    allow(ENV).to receive(:[]).with('STRANGER_TIDES_FRANCE_ENABLED').and_return('1')
    allow(ENV).to receive(:[]).with('STRANGER_TIDES_CANDHIS_ENABLED').and_return('1')
    allow(ENV).to receive(:fetch).with('CANDHIS_API_KEY', nil).and_return(key)
    origin = Ronim::Client::ORIGIN + Ronim::Client::ROOT
    stub_request(:get, "#{origin}/service/tidegauges")
      .to_return(body: file_fixture('ronim_catalog.json').read)
    stub_request(:get, "#{origin}/service/completetidegauge/3")
      .to_return(body: file_fixture('ronim_brest.json').read)
  end

  it 'makes the pilot discoverable only on eligible tide gauges' do
    get '/stations.json', params: { network: 'france' }
    pilot = response.parsed_body.fetch('stations').select { |station| station['nearby_candhis'] }
    expect(pilot.pluck('station_id')).to eq(['ronim-3'])
    get '/stations/ronim-34/nearby'
    expect(response).to have_http_status(:unprocessable_content)
    expect(WebMock).not_to have_requested(:get, endpoint).with(query:)
  end

  it 'returns the attributed source link without making a request when access is pending' do
    allow(ENV).to receive(:fetch).with('CANDHIS_API_KEY', nil).and_return(nil)
    get path
    expect(response).to have_http_status(:ok)
    expect(response.parsed_body).to include('status' => 'awaiting_access')
    expect(response.parsed_body['buoys'].first).to include(
      'credit' => Candhis::NearbyBuoy::CREDIT, 'id' => '02911'
    )
    expect(WebMock).not_to have_requested(:get, endpoint).with(query:)
  end

  it 'denies the feature when disabled and rejects invalid units' do
    get path, params: { units: 'invalid' }
    expect(response).to have_http_status(:unprocessable_content)
    allow(ENV).to receive(:[]).with('STRANGER_TIDES_CANDHIS_ENABLED').and_return(nil)
    get path
    expect(response).to have_http_status(:unprocessable_content)
    expect(WebMock).not_to have_requested(:get, endpoint).with(query:)
  end

  it 'keeps source meaning and gaps, strips sentinels and bounds timestamps in UTC' do
    upstream.to_return(body: payload.to_json)
    get path, params: { units: 'english' }
    expect(response).to have_http_status(:ok)
    expect(response.body).not_to include(key)
    buoy = response.parsed_body['buoys'].first
    expect(buoy).to include('latest_at' => '2026-12-04T11:30:00Z', 'stale' => false)
    values = buoy.fetch('series').transform_values { |points| points.pluck('value') }
    expect(values).to include('wave_height' => [0, nil, 1],
                              'water_temperature' => [50, 46.4, nil],
                              'significant_wave_period' => [5, 9, 8.5],
                              'wave_direction' => [350, nil, 0])
    expect(values['max_wave_height'].last).to eq(2)
  end

  it 'distinguishes no data from an upstream rejection and hides upstream error details' do
    upstream.to_return({ body: { success: false, nbLig: 0,
                                 message: 'Pas de données pour la campagne `02911`' }.to_json },
                       { status: 401, body: key })
    get path
    expect(response.parsed_body).to include('status' => 'empty')
    get path
    expect(response).to have_http_status(:service_unavailable)
    expect(response.parsed_body).to eq('error' => Candhis::Client::ERROR)
  end
end
