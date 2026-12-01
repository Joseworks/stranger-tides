# frozen_string_literal: true

module Chs
  class StationTimeZone
    # IWLS uses legacy names. Minimal Linux tzdata may omit these optional links.
    # Canonical targets: https://data.iana.org/time-zones/tzdb/backward
    ALIASES = {
      'Canada/Atlantic' => 'America/Halifax', 'Canada/Central' => 'America/Winnipeg',
      'Canada/Eastern' => 'America/Toronto', 'Canada/Mountain' => 'America/Edmonton',
      'Canada/Newfoundland' => 'America/St_Johns', 'Canada/Pacific' => 'America/Vancouver',
      'Canada/Saskatchewan' => 'America/Regina', 'Canada/Yukon' => 'America/Whitehorse'
    }.freeze

    def self.resolve(value)
      return unless value.is_a?(String)

      TZInfo::Timezone.get(ALIASES.fetch(value, value)).identifier
    rescue TZInfo::InvalidTimezoneIdentifier
      nil
    end
  end
end
