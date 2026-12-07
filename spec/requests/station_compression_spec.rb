# frozen_string_literal: true

require 'rails_helper'
require 'zlib'

# rubocop:disable-next RSpec/DescribeClass
RSpec.describe 'Station JSON compression' do
  let(:station) { { 'station_id' => '9414290', 'station_name' => 'San Francisco' } }
  let(:payload) { { stations: [station], status: { stale: false } } }

  before do
    catalog = instance_double(StationNetworks, call: payload)
    allow(StationNetworks).to receive(:new).and_call_original
    allow(StationNetworks).to receive(:new).with('noaa').and_return(catalog)
  end

  it 'negotiates gzip and retains the same JSON and weak ETag as the identity response' do
    get '/stations.json', headers: { 'Accept-Encoding' => 'identity' }
    expect(response.headers['Content-Encoding']).to be_nil
    original_body = response.body
    etag = response.headers.fetch('ETag')
    get '/stations.json', headers: { 'Accept-Encoding' => 'gzip' }

    expect(response.headers).to include('Content-Encoding' => 'gzip', 'ETag' => etag)
    expect(response.headers['Vary']).to include('Accept-Encoding')
    expect(Zlib.gunzip(response.body)).to eq(original_body)
  end

  it 'retains the encoding variance on a conditional GET with no response body' do
    get '/stations.json', headers: { 'Accept-Encoding' => 'gzip' }
    etag = response.headers.fetch('ETag')
    get '/stations.json', headers: { 'Accept-Encoding' => 'gzip', 'If-None-Match' => etag }

    expect(response).to have_http_status(:not_modified)
    expect(response.body).to be_empty
    expect(response.headers['Vary']).to include('Accept-Encoding')
  end

  it 'keeps HTML and error responses out of the compression scope' do
    get '/', headers: { 'Accept-Encoding' => 'gzip' }
    expect(response.headers['Content-Encoding']).to be_nil

    get '/stations.json', params: { network: 'invalid' }, headers: { 'Accept-Encoding' => 'gzip' }
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.headers['Content-Encoding']).to be_nil
  end
end
