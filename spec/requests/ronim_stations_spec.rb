# frozen_string_literal: true

require 'rails_helper'

# rubocop:disable-next RSpec/DescribeClass
RSpec.describe 'French RONIM observations' do
  let(:origin) { Ronim::Client::ORIGIN + Ronim::Client::ROOT }
  let(:metadata) { JSON.parse(file_fixture('ronim_brest.json').read) }
  let(:now) { Time.utc(2026, 12, 4, 12) }

  let(:mixed_readings) do
    [reading('2026/12/04 11:30:00', -0.3048), reading('2026/12/04 11:40:00', 99),
     reading('2026/12/04 11:40:00', 0, source: 3), reading('2026/12/04 11:50:00', 3),
     reading('2026/12/04 11:50:00', nil, source: 3),
     reading('2026/12/04 12:00:00', 8, station: 999),
     reading('2026/12/04 12:00:00', 8, source: 4),
     reading('2026/02/30 12:00:00', 8), reading('2026/12/04 12:10:00', 8)]
  end

  before do
    travel_to now
    allow(ENV).to receive(:[]).and_call_original
    allow(ENV).to receive(:[]).with('STRANGER_TIDES_FRANCE_ENABLED').and_return('1')
    stub_request(:get, "#{origin}/service/tidegauges")
      .to_return(body: file_fixture('ronim_catalog.json').read)
    stub_request(:get, "#{origin}/service/completetidegauge/3").to_return(body: metadata.to_json)
  end

  def reading(time, value, source: 1, station: 3)
    { timestamp: time, value:, idsource: source, idstation: station }
  end

  it 'provides a distinct catalog without credentials, NOAA requests or database mutation' do
    expect { get '/stations.json', params: { network: 'france' } }.not_to change(Station, :count)
    expect(response).to have_http_status(:ok)
    expect(response.parsed_body['stations'].pluck('provider').uniq).to eq(['ronim'])
    expect(WebMock).not_to have_requested(:get, /noaa/)
  end

  it 'rejects disabled or unsupported product requests before contacting any source' do
    %w[photo nearby context product].each do |product|
      get "/stations/ronim-3/#{product}"
      expect(response).to have_http_status(:unprocessable_content)
    end
    allow(ENV).to receive(:[]).with('STRANGER_TIDES_FRANCE_ENABLED').and_return(nil)
    get '/stations/ronim-3/report'
    expect(response).to have_http_status(:unprocessable_content)
    get '/stations.json', params: { network: 'france' }
    expect(response).to have_http_status(:unprocessable_content)
    expect(WebMock).not_to have_requested(:get, /maregraphie/)
  end

  it 'keeps UTC, zero, negative and missing values, preferring validated duplicates without datum shifts' do
    stub_request(:get, "#{origin}/observation/json/3")
      .with(query: hash_including(sources: '1,2,3', interval: '10', dtEnd: now.iso8601))
      .to_return(body: { data: mixed_readings }.to_json)
    get '/stations/ronim-3/report', params: { units: 'english', hours: 48, future_hours: 168 }
    expect(response).to have_http_status(:ok)
    data = response.parsed_body
    expect(data['observations'].pluck('value')).to eq([-1.0, 0.0, nil])
    expect(data['observations'][1]).to include('time' => '2026-12-04T11:40:00Z',
                                               'quality' => 'validated',
                                               'flags' => 'SHOM source 3: Validated ten-minute')
    expect(data).to include('datum' => 'ZH (SHOM)', 'station_timezone' => 'Europe/Paris',
                            'interval_minutes' => 10, 'future_predictions' => [],
                            'predictions' => [], 'differences' => [], 'weather' => {})
    expect(data['latest']['value']).to eq(0.0)
  end

  it 'bounds hourly history to the requested UTC day and retains source quality and attribution' do
    rows = [reading('2020/10/01 00:00:00', 3.442, source: 4),
            reading('2020/10/01 23:00:00', 0, source: 5),
            reading('2020/10/02 00:00:00', 5, source: 4)]
    stub_request(:get, "#{origin}/observation/json/3")
      .with(query: hash_including(sources: '4,5', interval: '60', dtEnd: '2020-10-01T23:59:59Z'))
      .to_return(body: { data: rows }.to_json)
    get '/stations/ronim-3/history', params: {
      begin_date: '2020-10-01', end_date: '2020-10-01', resolution: 'hourly', units: 'metric'
    }
    expect(response).to have_http_status(:ok)
    data = response.parsed_body
    expect(data['observations'].pluck('value')).to eq([3.442, 0.0])
    expect(data['observations'].pluck('quality')).to eq(%w[validated p])
    expect(data['licence_url']).to eq(Ronim::Catalog::LICENCE_URL)
    expect(data['attribution']).to include('REFMAR', 'RONIM', 'Shom')
    expect(data['window']).to include('interval_minutes' => 60, 'resolution' => 'hourly')
  end

  it 'rejects invalid dates, oversized windows, future dates and invented resolutions without readings' do
    [%w[2026-01-01 2026-02-01 ten_minute], %w[bad 2026-12-04 hourly],
     %w[2026-12-04 2026-12-05 hourly], %w[2026-12-01 2026-12-04 monthly]].each do |a, b, r|
      get '/stations/ronim-3/history', params: { begin_date: a, end_date: b, resolution: r }
      expect(response).to have_http_status(:unprocessable_content)
    end
    expect(WebMock).not_to have_requested(:get, /observation/)
  end

  it 'distinguishes missing observations from transport failures and explains stale readings' do
    stub_request(:get, "#{origin}/observation/json/3")
      .with(query: hash_including(sources: '1,2,3')).to_return(body: { data: [] }.to_json)
    get '/stations/ronim-3/report'
    expect(response.parsed_body).to include('stale' => true, 'latest' => nil, 'observations' => [])
    stub_request(:get, "#{origin}/observation/json/3")
      .with(query: hash_including(sources: '1,2,3')).to_timeout
    get '/stations/ronim-3/report'
    expect(response).to have_http_status(:service_unavailable)
    expect(response.parsed_body['error']).to eq(
      'SHOM RONIM data are temporarily unavailable. Please retry.'
    )
  end
end
