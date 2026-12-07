# frozen_string_literal: true

require_relative 'boot'

require 'rails/all'
require 'rack/deflater'
require "sprockets/railtie"

# Require the gems listed in Gemfile, including any gems
# you've limited to :test, :development, or :production.
Bundler.require(*Rails.groups)

module StrangerTidesRails7
  class Application < Rails::Application
    # Initialize configuration defaults for originally generated Rails version.
    config.load_defaults 7.0
    config.active_support.cache_format_version = 7.1
    config.active_storage.variant_processor = :disabled

    # Compute a weak ETag on the plain JSON and vary on encoding before conditional GET.
    # Keep pages with CSRF tokens and other responses outside this compression scope.
    station_json = %r{
      \A/stations(?:\.json|/[\w-]+/(?:report|history|context|nearby|photo|product))\z
    }x
    compress_station_response = lambda do |env, status, _headers, _body|
      env['REQUEST_METHOD'] == 'GET' && status == 200 && station_json.match?(env['PATH_INFO'])
    end
    config.middleware.insert_before Rack::ETag, Rack::Deflater,
                                    include: ['application/json'], sync: false,
                                    if: compress_station_response

    # Configuration for the application, engines, and railties goes here.
    #
    # These settings can be overridden in specific environments using the files
    # in config/environments, which are processed later.
    #
    # config.time_zone = "Central Time (US & Canada)"
    # config.eager_load_paths << Rails.root.join("extras")
  end
end
