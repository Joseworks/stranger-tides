# frozen_string_literal: true

RSpec.shared_context 'with Canadian API fixtures' do
  let(:chs_rows) { JSON.parse(Rails.root.join('spec/fixtures/files/chs_stations.json').read) }
  let(:chs_metadata) do
    JSON.parse(Rails.root.join('spec/fixtures/files/chs_vancouver_metadata.json').read)
  end
  let(:chs_cache) { ActiveSupport::Cache::MemoryStore.new }
  let(:chs_budget) { instance_double(Chs::RequestBudget) }

  before do
    travel_to Time.utc(2026, 12, 1, 16)
    allow(Rails).to receive(:cache).and_return(chs_cache)
    allow(ENV).to receive(:[]).and_call_original
    allow(ENV).to receive(:[]).with('STRANGER_TIDES_CANADA_ENABLED').and_return('1')
    allow(Chs::RequestBudget).to receive(:new).and_return(chs_budget)
    allow(chs_budget).to receive(:synchronize).and_yield
    base = Chs::Client::ORIGIN + Chs::Client::ROOT
    stub_request(:get, "#{base}/stations").to_return(body: chs_rows.to_json)
    stub_request(:get, "#{base}/phenomena").to_return(
      body: Rails.root.join('spec/fixtures/files/chs_phenomena.json').read
    )
    stub_request(:get, "#{base}/stations/5cebf1de3d0f4a073c4bb943/metadata")
      .to_return(body: chs_metadata.to_json)
    stub_request(:get, %r{#{base}/stations/[a-f0-9]{24}/data}).to_return do |request|
      code = request.uri.query_values.fetch('time-series-code')
      { body: chs_points(code).to_json }
    end
  end

  def chs_points(code)
    return [{ eventDate: 15.minutes.ago.iso8601, qcFlagCode: '1', value: 4.0 }] if code == 'wt1'

    values = code == 'wlo' ? [-0.3048, 0, 0.3048, 9.0] : [-0.1524, 0, 0.1524, 0.3]
    rows = values.map.with_index do |value, index|
      { eventDate: (60 - (index * 15)).minutes.ago.iso8601, value:,
        qcFlagCode: %w[1 2 1 3][index], reviewed: index >= 2 }
    end
    unless code == 'wlo'
      rows << { eventDate: 1.hour.from_now.iso8601, value: 0.6096, qcFlagCode: '2' }
    end
    rows
  end
end
