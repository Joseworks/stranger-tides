# frozen_string_literal: true

require 'rails_helper'

# rubocop:disable-next RSpec/DescribeClass
RSpec.describe 'TICON-4 calculated tides' do
  let(:catalog) { Ticon::Catalog.new(path: Rails.root.join('spec/fixtures/files/ticon_catalog.json.gz')) }
  let(:reader) { instance_double(Ticon::Prediction) }
  let(:id) { 'ticon-c97784dbcf1c17ff' }

  before do
    travel_to Time.utc(2026, 12, 2, 12)
    allow(ENV).to receive(:[]).and_call_original
    allow(ENV).to receive(:[]).with('STRANGER_TIDES_TICON_ENABLED').and_return('1')
    allow(Ticon::Catalog).to receive(:new).and_return(catalog)
    allow(Ticon::Prediction).to receive(:new).and_return(reader)
    allow(reader).to receive(:read) do |first, last, interval: 900|
      count = ((last.to_i - first.to_i) / interval) + 1
      Array.new(count) do |i|
        time = first + (i * interval)
        { time: time.iso8601, timestamp: time.to_i * 1000, value: i.zero? ? 0 : -0.5,
          quality: 'calculated', flags: 'not an observation' }
      end
    end
  end

  it 'publishes the calculated network and source licence separately from reporting stations' do
    get '/stations.json', params: { network: 'ticon' }
    expect(response).to have_http_status(:ok)
    data = response.parsed_body
    expect(data['stations'].size).to eq(4)
    expect(data['stations'].flat_map { |r| r['capabilities'] }.uniq).to eq(['tidepredictions'])
    expect(data['source']).to include('licence_url' => Ticon::Catalog::LICENCE_URL)
  end

  it 'serves the combined catalog without loading the enabled TICON-4 catalog' do
    expect(Ticon::Catalog).not_to receive(:new)
    uk = instance_double(EnvironmentAgency::Catalog, stations: [{ station_id: 'ea-E70039' }])
    allow(EnvironmentAgency::Catalog).to receive(:new).and_return(uk)

    get '/stations.json', params: { network: 'all_without_ticon' }

    expect(response).to have_http_status(:ok)
    expect(response.parsed_body['stations'].pluck('station_id')).to include('ea-E70039')
    expect(response.parsed_body).to include('withheld_stations' => [])
  end

  it 'rejects report and history links for each withheld record before starting a worker' do
    expect(reader).not_to receive(:read)
    Ticon::Catalog.withheld_stations.each do |station|
      %w[report history].each do |product|
        get "/stations/#{station.fetch('station_id')}/#{product}"
        expect(response).to have_http_status(:unprocessable_content)
        expect(response.parsed_body).to eq('error' => Ticon::Catalog::WITHHELD_MESSAGE)
      end
    end
  end

  it 'publishes withheld identities separately and explains old links in every locale' do
    get '/stations.json', params: { network: 'ticon' }
    expect(response.parsed_body['withheld_stations'].size).to eq(5)
    %i[en es fr de].each do |locale|
      get "/stations/#{Ticon::Catalog.withheld_stations.first.fetch('station_id')}/report",
          params: { locale: }
      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body['error']).to eq(
        I18n.t('messages', locale:)[Ticon::Catalog::WITHHELD_MESSAGE.to_sym]
      )
    end
  end

  it 'returns past/future predictions and a calculated current value, never observations or residuals' do
    get "/stations/#{id}/report", params: { hours: 24, future_hours: 24, units: 'metric' }
    expect(response).to have_http_status(:ok)
    data = response.parsed_body
    expect(data).to include('prediction_only' => true, 'datum' => 'TICON record mean',
                            'stale' => false)
    expect(data.values_at('observations', 'differences')).to eq([[], []])
    expect(data['predictions'].first).to include('value' => 0, 'quality' => 'calculated')
    expect(data['future_predictions'].size).to eq(97)
    expect(data['station']).not_to have_key('constituents')
  end

  it 'honors planning Off and rejects unbounded requests' do
    get "/stations/#{id}/report", params: { future_hours: 0 }
    expect(response.parsed_body['future_predictions']).to eq([])
    get "/stations/#{id}/report", params: { future_hours: 999_999 }
    expect(response).to have_http_status(:unprocessable_content)
  end

  it 'bounds fixed-date hourly calculations to the selected UTC day' do
    get "/stations/#{id}/history", params: {
      begin_date: '2026-12-01', end_date: '2026-12-01', resolution: 'hourly'
    }
    data = response.parsed_body
    expect(response).to have_http_status(:ok)
    expect(data['predictions'].size).to eq(24)
    expect(data['predictions'].last['time']).to eq('2026-12-01T23:00:00Z')
    expect(data['observations']).to eq([])
    expect(data['attribution']).to include('Hart-Davis', 'CC BY 4.0')
  end

  it 'rejects monthly means, oversized intervals, future historical dates and unsupported products' do
    params = { begin_date: '2026-01-01', end_date: '2026-12-01', resolution: 'monthly' }
    get "/stations/#{id}/history", params: params
    expect(response).to have_http_status(:unprocessable_content)
    get "/stations/#{id}/history", params: params.merge(resolution: 'fifteen_minute')
    expect(response).to have_http_status(:unprocessable_content)
    get "/stations/#{id}/history",
        params: params.merge(end_date: '2027-01-01', resolution: 'hourly')
    expect(response).to have_http_status(:unprocessable_content)
    get "/stations/#{id}/context"
    expect(response).to have_http_status(:unprocessable_content)
    expect(WebMock).not_to have_requested(:get, /noaa/)
  end

  %w[hourly fifteen_minute].each do |resolution|
    it "reuses the same #{resolution} sampling boundary within the current interval" do
      params = { begin_date: '2026-12-02', end_date: '2026-12-02', resolution: }
      interval = resolution == 'hourly' ? 3600 : 900
      expect(reader).to receive(:read).with(Time.utc(2026, 12, 2),
                                            Time.utc(2026, 12, 2, 12), interval:).twice
      travel_to Time.utc(2026, 12, 2, 12, 7, 5)
      get "/stations/#{id}/history", params: params
      travel_to Time.utc(2026, 12, 2, 12, 7, 45)
      get "/stations/#{id}/history", params: params

      expect(response.parsed_body['predictions'].last['time']).to eq('2026-12-02T12:00:00Z')
    end
  end

  it 'keeps the feature disabled until its flag is explicitly enabled' do
    allow(ENV).to receive(:[]).with('STRANGER_TIDES_TICON_ENABLED').and_return(nil)
    expect(reader).not_to receive(:read)
    get '/stations.json', params: { network: 'ticon' }
    expect(response).to have_http_status(:unprocessable_content)
    get "/stations/#{id}/report"
    expect(response).to have_http_status(:unprocessable_content)
  end

  it 'reports engine failures without leaking process output or serving fabricated measurements' do
    allow(reader).to receive(:read).and_raise(Noaa::Unavailable,
                                              'The TICON-4 prediction engine is unavailable.')
    get "/stations/#{id}/report"
    expect(response).to have_http_status(:service_unavailable)
    expect(response.parsed_body).to eq('error' => 'The TICON-4 prediction engine is unavailable.')
  end
end
