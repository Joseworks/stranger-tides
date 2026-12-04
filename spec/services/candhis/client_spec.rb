# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Candhis::Client do
  subject(:client) { described_class.new(cache:, key:) }

  let(:cache) { ActiveSupport::Cache::MemoryStore.new }
  let(:key) { '00000000-0000-0000-0000-000000000000' } # Test only; WebMock blocks the network.
  let(:endpoint) { described_class::ORIGIN + described_class::PATH }
  let(:now) { Time.utc(2026, 12, 4, 12) }
  let(:query) { { camp: '02911', dateDeb: '2026-12-02', dateFin: '2026-12-05' } }
  let(:upstream) { stub_request(:get, endpoint).with(query:, headers: { 'Authorization' => key }) }

  it 'serves cached observations even when upstream requests are temporarily paused' do
    upstream.to_return(body: { success: 'True', entete: ['Date', 'H1/3 (m)'],
                               results: [['2026-12-04 11:30', '1']] }.to_json)
    first = client.recent('02911', now)
    cache.write('candhis/request-limit-v1', true, expires_in: 1.hour)
    expect(client.recent('02911', now + 30.seconds)).to eq(first)
    expect(WebMock).to have_requested(:get, endpoint).with(query:).once
  end

  it 'backs off when Cerema returns a quota or lock response' do
    upstream.to_return(status: 429)
    2.times do
      expect do
        client.recent('02911', now)
      end.to raise_error(Noaa::Unavailable, described_class::QUOTA)
    end
    expect(WebMock).to have_requested(:get, endpoint).with(query:).once
  end
end
