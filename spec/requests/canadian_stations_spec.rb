# frozen_string_literal: true

require 'rails_helper'
# rubocop:disable-next RSpec/DescribeClass
RSpec.describe 'Canadian station explorer' do
  include_context 'with Canadian API fixtures'

  it 'publishes namespaced operating stations, provinces and per-station products' do
    get '/stations.json', params: { network: 'canada' }
    expect(response).to have_http_status(:ok)
    rows = response.parsed_body.fetch('stations')
    expect(rows.pluck('station_id')).to contain_exactly('chs-07735', 'chs-15520')
    expect(rows.find { |s| s['station_id'] == 'chs-07735' })
      .to include('state' => 'BC', 'provider' => 'chs', 'country' => 'CA')
    expect(rows.find { |s| s['station_id'] == 'chs-15520' }['additional_products'])
      .to include('water_temperature', 'spine_forecast')
  end

  it 'preserves negative/zero values and suppresses suspect measurements without verifying unknown QC' do
    get '/stations/chs-07735/report', params: { units: 'english', future_hours: 168 }
    data = response.parsed_body
    expect(data).to include('datum' => 'CD (CHS)', 'station_timezone' => 'America/Vancouver')
    expect(data['observations'].pluck('value')).to eq([-1, 0, 1, nil])
    expect(data['observations'].pluck('quality')).to eq(%w[good unreviewed v suspect])
    expect(data['observations'].last['flags']).to include('suspect source value')
    expect(data['future_predictions'].pluck('value')).to eq([2])
    expect(data['differences'].pluck('value')).to eq([-0.5, 0, 0.5, nil])
  end

  it 'keeps the planning graph empty when planning is off' do
    get '/stations/chs-07735/report', params: { future_hours: 0 }
    expect(response.parsed_body['future_predictions']).to eq([])
  end

  it 'loads only a published extra product, with correct temperature conversion' do
    get '/stations/chs-15520/product', params: { product: 'wt1', units: 'english' }
    expect(response).to have_http_status(:ok)
    expect(response.parsed_body).to include('units' => '°F', 'forecast' => false)
    expect(response.parsed_body['points'].first['value']).to eq(39.2)
  end

  it 'rejects an unpublished product and malformed IDs before a data request' do
    get '/stations/chs-07735/product', params: { product: '../metadata' }
    expect(response).to have_http_status(:unprocessable_content)
    get '/stations/chs-07735-extra/report'
    expect(response).to have_http_status(:unprocessable_content)
    expect(WebMock).not_to have_requested(:get, %r{/data})
  end

  it 'bounds history windows and does not describe hourly data as verified' do
    get '/stations/chs-07735/history', params: {
      begin_date: '2026-11-30', end_date: '2026-12-01', resolution: 'hourly'
    }
    expect(response).to have_http_status(:ok)
    expect(response.parsed_body['window']).to include('resolution' => 'hourly',
                                                      'interval_minutes' => 60)
    expect(response.parsed_body['differences'].pluck('value')).to eq([-0.5, 0, 0.5, nil])
    get '/stations/chs-07735/history', params: { begin_date: '2026-01-01', end_date: '2026-12-01' }
    expect(response).to have_http_status(:unprocessable_content)
  end

  it 'holds the feature behind its preview flag without changing other station networks' do
    allow(ENV).to receive(:[]).with('STRANGER_TIDES_CANADA_ENABLED').and_return(nil)
    get '/stations.json', params: { network: 'canada' }
    expect(response).to have_http_status(:unprocessable_content)
    get '/stations/chs-07735/report'
    expect(response).to have_http_status(:unprocessable_content)
    expect(WebMock).not_to have_requested(:get, /api-iwls/)
  end

  it 'includes the selected UTC day but excludes midnight on the following day' do
    travel_to Time.utc(2026, 12, 2, 12)
    times = %w[2026-11-30T23:45:00Z 2026-12-01T00:00:00Z 2026-12-01T23:45:00Z 2026-12-02T00:00:00Z]
    allow(self).to receive(:chs_points).and_return(times.map do |time|
      { eventDate: time, value: 1.0, qcFlagCode: '1' }
    end)
    get '/stations/chs-07735/history', params: { begin_date: '2026-12-01', end_date: '2026-12-01' }
    expect(response).to have_http_status(:ok)
    expect(response.parsed_body['observations'].pluck('time')).to eq(times[1..2])
    expect(response.parsed_body['predictions'].pluck('time')).to eq(times[1..2])
  end

  it 'retains historical observations with a warning when predictions fail' do
    stub_request(:get, %r{api-iwls.*?/data})
      .with(query: hash_including('time-series-code' => 'wlp')).to_return(status: 503)
    get '/stations/chs-07735/history', params: { begin_date: '2026-11-30', end_date: '2026-12-01' }
    expect(response).to have_http_status(:ok)
    data = response.parsed_body
    expect(data['observations'].size).to eq(4)
    expect(data['predictions']).to eq([])
    expect(data['differences'].pluck('value')).to all(be_nil)
    expect(data['warnings']).to include(hash_including('product' => 'predictions'))
  end

  it 'retains predictions with a warning when historical observations fail' do
    stub_request(:get, %r{api-iwls.*?/data})
      .with(query: hash_including('time-series-code' => 'wlo')).to_return(status: 503)
    get '/stations/chs-07735/history', params: { begin_date: '2026-11-30', end_date: '2026-12-01' }
    expect(response).to have_http_status(:ok)
    data = response.parsed_body
    expect(data['observations']).to eq([])
    expect(data['predictions'].size).to eq(4)
    expect(data['warnings']).to include(hash_including('product' => 'observations'))
  end

  it 'returns an error if every available historical stream fails' do
    stub_request(:get, %r{api-iwls.*?/data}).to_return(status: 503)
    get '/stations/chs-07735/history', params: { begin_date: '2026-11-30', end_date: '2026-12-01' }
    expect(response).to have_http_status(:service_unavailable)
  end

  it 'shows the noncommercial purpose and the complete CHS non-endorsement notice' do
    get '/'
    page = response.parsed_body
    purpose = page.at_css('#noncommercial-notice').text
    expect(purpose).to include('Free, noncommercial demonstration')
    notice = page.at_css('#chs-notice').text
    expect(notice).to include('This product is not to be used for navigation.',
                              'JoseWorks Technologies LLC', 'does not constitute an endorsement')
    expect(page.at_css('#chs-notice a')['href']).to eq('https://tides.gc.ca/en/licence-agreement')
  end
end
