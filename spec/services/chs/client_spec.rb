# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Chs::Client do
  let(:cache) { ActiveSupport::Cache::MemoryStore.new }
  let(:budget) { instance_double(Chs::RequestBudget) }
  let(:client) { described_class.new(cache:, budget:) }
  let(:url) { "#{described_class::ORIGIN}#{described_class::ROOT}/stations" }

  before { allow(budget).to receive(:synchronize).and_yield }

  it 'caches successful data so repeat readers do not consume the upstream budget' do
    expect(budget).to receive(:synchronize).once.and_yield
    request = stub_request(:get, url).to_return(body: '[]')
    2.times { expect(client.get('/stations')).to eq([]) }
    expect(request).to have_been_requested.once
  end

  it 'does not cache malformed responses or temporary upstream errors' do
    request = stub_request(:get, url).to_return(body: 'broken').then.to_return(body: '[]')
    expect { client.get('/stations') }.to raise_error(Noaa::Unavailable)
    expect(client.get('/stations')).to eq([])
    expect(request).to have_been_requested.twice
  end

  it 'backs off after upstream rate limiting without retrying or discarding cached data' do
    request = stub_request(:get, url).to_return(status: 429, headers: { 'Retry-After' => '30' })
    expect { client.get('/stations') }.to raise_error(Noaa::Unavailable)
    expect { client.get('/stations') }.to raise_error(Noaa::Unavailable, /busy/)
    expect(request).to have_been_requested.once
  end
end
