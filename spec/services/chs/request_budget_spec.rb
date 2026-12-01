# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Chs::RequestBudget do
  let(:sleeper) { class_double(Kernel, sleep: nil) }
  let(:budget) { described_class.new(sleeper:) }

  it 'rejects a concurrent request from a separate database session' do
    peer = PG.connect(ENV.fetch('DATABASE_URL'))
    peer.exec("SELECT pg_advisory_lock(#{described_class::LOCK})")
    expect { budget.synchronize { nil } }.to raise_error(Noaa::Unavailable, /busy/)
  ensure
    peer&.exec("SELECT pg_advisory_unlock(#{described_class::LOCK})")
    peer&.finish
  end

  it 'releases its shared lock and observes cooldown even when an upstream request fails' do
    expect(sleeper).to receive(:sleep).with(2.1).once
    expect { budget.synchronize { raise Noaa::Unavailable } }.to raise_error(Noaa::Unavailable)
    peer = PG.connect(ENV.fetch('DATABASE_URL'))
    acquired = peer.exec("SELECT pg_try_advisory_lock(#{described_class::LOCK})")
    expect(acquired.getvalue(0, 0)).to eq('t')
  ensure
    peer&.exec("SELECT pg_advisory_unlock(#{described_class::LOCK})")
    peer&.finish
  end
end
