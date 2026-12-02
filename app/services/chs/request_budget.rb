# frozen_string_literal: true

module Chs
  # All app processes share this PostgreSQL advisory lock. Holding it through the
  # cooldown spaces upstream requests by >2 seconds: below both published limits.
  # Contending requests fail promptly; cached responses need no database lock.
  class RequestBudget
    LOCK = 8_253_907_651

    def initialize(sleeper: Kernel)
      @sleeper = sleeper
    end

    def synchronize
      ActiveRecord::Base.connection_pool.with_connection do |connection|
        acquired = connection.select_value("SELECT pg_try_advisory_lock(#{LOCK})")
        unless acquired
          raise Noaa::Unavailable, 'Canadian data requests are busy. Please try again shortly.'
        end

        begin
          yield
        ensure
          begin
            @sleeper.sleep(2.1)
          ensure
            connection.select_value("SELECT pg_advisory_unlock(#{LOCK})")
          end
        end
      end
    end
  end
end
