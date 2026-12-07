# frozen_string_literal: true

class StationNetworks
  def initialize(network)
    @network = network
    return if %w[noaa uk canada all all_without_ticon ticon france].include?(network)

    raise Noaa::NoData, 'Choose a supported station network.'
  end

  def call
    return uk if @network == 'uk'
    return noaa if @network == 'noaa'
    return canada if @network == 'canada'
    return ticon if @network == 'ticon'
    return france if @network == 'france'

    all
  end

  private

  def all
    warnings = []
    results = providers.filter_map do |retrieve|
      retrieve.call
    rescue Noaa::Unavailable, Noaa::NoData => e
      warnings << e.message
      nil
    end
    raise Noaa::Unavailable, warnings.join(' ') if results.empty?

    { stations: results.flat_map { |result| result[:stations] }, status: results.first[:status],
      network_warnings: warnings, products_warning: results.any? { |r| r[:products_warning] },
      withheld_stations: results.pluck(:withheld_stations).compact.flatten }
  end

  def providers
    result = [-> { noaa }, -> { uk }]
    result << -> { ticon } if @network == 'all' && Ticon::Catalog.enabled?
    result << -> { canada } if ENV['STRANGER_TIDES_CANADA_ENABLED'] == '1'
    result << -> { france } if Ronim::Catalog.enabled?
    result
  end

  def france
    unless Ronim::Catalog.enabled?
      raise Noaa::NoData, 'The French RONIM network is not enabled on this app.'
    end

    { stations: Ronim::Catalog.new.stations,
      status: { refreshed_at: Time.current.iso8601, stale: false } }
  end

  def ticon
    unless Ticon::Catalog.enabled?
      raise Noaa::NoData, 'The TICON-4 preview is not enabled on this app.'
    end

    catalog = Ticon::Catalog.new
    { stations: catalog.stations, status: { stale: false }, source: catalog.metadata,
      withheld_stations: Ticon::Catalog.withheld_stations }
  end

  def noaa
    catalog = Noaa::Catalog.new
    products = Noaa::ProductCatalog.new
    { stations: products.enrich(catalog.stations), status: catalog.status,
      products_warning: products.warning }
  end

  def uk
    { stations: EnvironmentAgency::Catalog.new.stations,
      status: { refreshed_at: Time.current.iso8601, stale: false } }
  end

  def canada
    unless ENV['STRANGER_TIDES_CANADA_ENABLED'] == '1'
      raise Noaa::NoData, 'The Canadian preview is not enabled on this app.'
    end

    { stations: Chs::Catalog.new.stations, status: { refreshed_at: Time.current.iso8601, stale: false } }
  end
end
