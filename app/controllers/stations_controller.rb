# frozen_string_literal: true

class StationsController < ApplicationController
  rescue_from Noaa::NoData, with: :no_data
  rescue_from Noaa::Unavailable, with: :unavailable

  def show_stations; end

  # Old open browser tabs receive a clear refresh instruction instead of executing legacy JS.
  def show_graph
    render json: { error: 'Please reload the page to use the updated station explorer.' },
           status: :gone
  end

  def catalog
    render json: StationNetworks.new(params.fetch(:network, 'noaa')).call
  end

  def report
    station = find_station
    provider = station_provider
    options = { hours: params.fetch(:hours, 48), units: params.fetch(:units, 'english'),
                future_hours: params.fetch(:future_hours, 0) }
    render json: provider::StationReport.new(station, **options).call
  end

  def context
    station = noaa_station
    render json: Noaa::StationContext.new(station, units: params.fetch(:units, 'english')).call
  end

  def history
    station = find_station
    provider = station_provider
    options = { begin_date: params[:begin_date], end_date: params[:end_date],
                resolution: params.fetch(:resolution, 'auto'),
                units: params.fetch(:units, 'english') }
    render json: provider::HistoryReport.new(station, **options).call
  end

  def nearby
    return candhis_nearby if french_station? && Candhis::NearbyBuoy.available_for?(params[:id])

    station = noaa_station
    render json: Noaa::NearbyBuoys.new(station, units: params.fetch(:units, 'english'),
                                                hours: params.fetch(:hours, 48)).call
  end

  def photo
    station = noaa_station
    render json: Noaa::StationPhotos.new(station).call
  end

  def product
    raise Noaa::NoData, 'Choose a valid Canadian station.' unless canadian_station?

    station = find_station
    render json: Chs::ProductReport.new(station, product: params.expect(:product),
                                                 units: params.fetch(:units, 'english'),
                                                 hours: params.fetch(:hours, 48)).call
  end

  private

  def candhis_nearby
    find_station
    render json: Candhis::NearbyBuoy.new(units: params.fetch(:units, 'english')).call
  end

  def uk_station? = params[:id].to_s.start_with?('ea-')
  def canadian_station? = params[:id].to_s.start_with?('chs-')

  def ticon_station? = params[:id].to_s.start_with?('ticon-')
  def french_station? = params[:id].to_s.start_with?('ronim-')

  def station_provider
    return Ronim if french_station?
    return Ticon if ticon_station?
    return EnvironmentAgency if uk_station?
    return Chs if canadian_station?

    Noaa
  end

  def find_station
    if french_station? && !Ronim::Catalog.enabled?
      raise Noaa::NoData, 'The French RONIM network is not enabled on this app.'
    end
    if ticon_station? && !Ticon::Catalog.enabled?
      raise Noaa::NoData, 'The TICON-4 preview is not enabled on this app.'
    end

    if canadian_station? && ENV['STRANGER_TIDES_CANADA_ENABLED'] != '1'
      raise Noaa::NoData, 'The Canadian preview is not enabled on this app.'
    end

    station_provider::Catalog.new.find(params.expect(:id))
  end

  def noaa_station
    if french_station?
      raise Noaa::NoData, 'The free SHOM RONIM service supplies observations, not this product.'
    end
    if ticon_station?
      raise Noaa::NoData,
            'TICON-4 supplies calculated tides, not live measurements or extra sensors.'
    end

    raise Noaa::NoData, 'This product is not supplied by the UK tide-gauge API.' if uk_station?
    if canadian_station?
      raise Noaa::NoData, 'Choose an available product from the Canadian station report.'
    end

    find_station
  end

  def no_data(error)
    render json: { error: translated_error(error) }, status: :unprocessable_content
  end

  def unavailable(error)
    render json: { error: translated_error(error) }, status: :service_unavailable
  end

  def translated_error(error)
    I18n.t('messages', locale: @app_locale || :en,
                       default: {})[error.message.to_sym] || error.message
  end
end
